import User from "../../../model/User";
import dbConnect from "../../../lib/dbConnect";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { checkSharedRateLimitWithMeta, getRequestClientIp } from "@/lib/rateLimit";
import { buildVerificationEmailContent, generateOpaqueToken } from "@/lib/authTokens";
import { sendTransactionalEmail } from "@/lib/email";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;

async function checkRateLimit(ip) {
  return checkSharedRateLimitWithMeta(
    `signup:${ip}`,
    RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_MS
  );
}

export async function POST(request) {
  try {
    const clientIp = getRequestClientIp(request);
    const rateCheck = await checkRateLimit(clientIp);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { message: "Too many signup attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
        }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ message: "Invalid JSON payload" }, { status: 400 });
    }

    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const rawPassword = typeof body?.password === "string" ? body.password : "";

    if (!rawName || rawName.length < 2 || rawName.length > 100) {
      return NextResponse.json(
        { message: "Please provide a valid name (2-100 characters)." },
        { status: 400 }
      );
    }

    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json(
        { message: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (rawPassword.length < 8 || rawPassword.length > 128) {
      return NextResponse.json(
        { message: "Password must be between 8 and 128 characters." },
        { status: 400 }
      );
    }

    await dbConnect();

    const existingUser = await User.findOne({ email: rawEmail });
    if (existingUser) {
      return NextResponse.json({ message: "User already exists" }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const { rawToken, tokenHash } = generateOpaqueToken();
    const verificationTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = new User({
      name: rawName,
      email: rawEmail,
      password: hashedPassword,
      role: "user",
      emailVerified: false,
      verificationTokenHash: tokenHash,
      verificationTokenExpiresAt,
    });
    await user.save();

    const emailPayload = buildVerificationEmailContent(rawName, rawToken);
    const emailResult = await sendTransactionalEmail({
      to: rawEmail,
      ...emailPayload,
    });

    return NextResponse.json(
      {
        message: emailResult.sent
          ? "Account created! Please check your inbox to verify your email address."
          : "Account created successfully.",
        requiresEmailVerification: true,
        verificationSent: emailResult.sent,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json({ message: "User already exists" }, { status: 400 });
    }
    console.error("Signup error:", error);
    return NextResponse.json({ message: "Failed to create user" }, { status: 500 });
  }
}
