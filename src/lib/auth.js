import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import User from "../model/User";
import dbConnect from "./dbConnect";
import bcrypt from "bcryptjs";
import { checkSharedRateLimit, getRequestClientIp } from "./rateLimit";

export const PERSISTENT_SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days
export const SHORT_SESSION_MAX_AGE = 12 * 60 * 60; // 12 hours for shared-device login
export const SESSION_UPDATE_AGE = 24 * 60 * 60; // Sliding refresh window (24 hours)

function escapeEmailRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isUserSuspended(dbUser) {
  if (!dbUser?.isSuspended) return false;
  if (!dbUser.suspensionEndDate) return true;
  return new Date() < new Date(dbUser.suspensionEndDate);
}

export const authOptions = {
  providers: [
    /* ================= GOOGLE ================= */
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),

    /* ================= CREDENTIALS ================= */
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Keep me signed in", type: "text" },
      },

      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password are required");
        }

        const normalizedEmail = credentials.email.trim().toLowerCase();
        if (!normalizedEmail) {
          throw new Error("Invalid email or password");
        }

        const clientIp = getRequestClientIp(req);
        const [ipAllowed, emailAllowed] = await Promise.all([
          checkSharedRateLimit(`login:ip:${clientIp}`, 25, 15 * 60_000),
          checkSharedRateLimit(`login:email:${normalizedEmail}`, 10, 15 * 60_000),
        ]);
        if (!ipAllowed || !emailAllowed) {
          throw new Error("Too many login attempts. Please try again later.");
        }

        await dbConnect();

        // Match exact normalized email via unique index first; fall back to case-insensitive regex for legacy records
        let user = await User.findOne({ email: normalizedEmail });
        if (!user) {
          user = await User.findOne({
            email: new RegExp(`^${escapeEmailRegex(normalizedEmail)}$`, "i"),
          });
        }

        if (!user || !user.password) {
          throw new Error("Invalid email or password");
        }

        if (isUserSuspended(user)) {
          throw new Error("Account is suspended");
        }

        const isValid = bcrypt.compareSync(
          String(credentials.password),
          user.password
        );

        if (!isValid) {
          throw new Error("Invalid email or password");
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email.toLowerCase(),
          role: user.role,
          emailVerified: user.emailVerified !== false,
          rememberMe: credentials?.rememberMe !== "false",
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: PERSISTENT_SESSION_MAX_AGE,
    updateAge: SESSION_UPDATE_AGE,
  },

  jwt: {
    maxAge: PERSISTENT_SESSION_MAX_AGE,
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  debug: process.env.NODE_ENV === "development",

  callbacks: {
    /* ================= SIGN IN (Auto-Register) ================= */
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        try {
          if (!user?.email || profile?.email_verified === false) {
            return false;
          }

          await dbConnect();
          const email = user.email.trim().toLowerCase();
          let existingUser = await User.findOne({ email });
          if (!existingUser) {
            existingUser = await User.findOne({
              email: new RegExp(`^${escapeEmailRegex(email)}$`, "i"),
            });
          }

          if (!existingUser) {
            existingUser = await User.create({
              name: user.name,
              email,
              role: "user",
              emailVerified: true,
              emailVerifiedAt: new Date(),
            });
          } else if (isUserSuspended(existingUser)) {
            return false;
          } else if (existingUser.emailVerified === false) {
            await User.updateOne(
              { _id: existingUser._id },
              {
                $set: {
                  emailVerified: true,
                  emailVerifiedAt: new Date(),
                  verificationTokenHash: null,
                  verificationTokenExpiresAt: null,
                },
              }
            );
          }

          return true;
        } catch (error) {
          console.error("Error in SignIn Callback:", error);
          // Fail closed on DB/auth verification errors
          return false;
        }
      }
      return true;
    },

    /* ================= JWT ================= */
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.id = user.id || user._id;
        token.emailVerified = user.emailVerified !== false;
        const rememberMe = user.rememberMe !== false;
        token.rememberMe = rememberMe;
        token.expired = false;
        if (!rememberMe) {
          token.shortSessionExpiresAt = Date.now() + SHORT_SESSION_MAX_AGE * 1000;
        } else {
          delete token.shortSessionExpiresAt;
        }
      }

      if (
        token.rememberMe === false &&
        token.shortSessionExpiresAt &&
        Date.now() > Number(token.shortSessionExpiresAt)
      ) {
        token.expired = true;
      }

      if (token.email) {
        try {
          await dbConnect();
          const normalizedEmail = token.email.trim().toLowerCase();
          let dbUser = await User.findOne({ email: normalizedEmail })
            .select("role isSuspended suspensionEndDate emailVerified")
            .lean();
          if (!dbUser) {
            dbUser = await User.findOne({
              email: new RegExp(`^${escapeEmailRegex(normalizedEmail)}$`, "i"),
            })
              .select("role isSuspended suspensionEndDate emailVerified")
              .lean();
          }

          if (dbUser) {
            if (isUserSuspended(dbUser)) {
              token.suspended = true;
            } else {
              token.suspended = false;
            }
            token.role = dbUser.role;
            token.id = dbUser._id.toString();
            // Legacy User records without emailVerified remain verified seamlessly
            token.emailVerified = dbUser.emailVerified !== false;
          }
        } catch (error) {
          console.error("Error in JWT callback (DB fetch):", error);
        }
      }

      return token;
    },

    /* ================= SESSION ================= */
    async session({ session, token }) {
      if (token?.suspended || token?.expired) {
        return null;
      }
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.emailVerified = token.emailVerified !== false;
        session.rememberMe = token.rememberMe !== false;
      }
      return session;
    },
  },

  secret: process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET,
};
