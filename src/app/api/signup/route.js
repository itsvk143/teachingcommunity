import User from "../../../model/User";
import dbConnect from "../../../lib/dbConnect";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const signupRateLimitStore = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = signupRateLimitStore.get(ip);
  if (!entry || now > entry.resetAt) {
    signupRateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function POST(request) {
  try {
    const forwardedFor = request.headers.get("x-forwarded-for") || "";
    const clientIp = forwardedFor.split(",")[0].trim() || "unknown";
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json(
        { message: "Too many signup attempts. Please try again later." },
        { status: 429 }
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
    const user = new User({
      name: rawName,
      email: rawEmail,
      password: hashedPassword,
      role: "user",
    });
    await user.save();

    return NextResponse.json({ message: "User created" }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json({ message: "User already exists" }, { status: 400 });
    }
    console.error("Signup error:", error);
    return NextResponse.json({ message: "Failed to create user" }, { status: 500 });
  }
}
