
import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyAccessPassword,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const password = body?.password;

    if (typeof password !== "string" || password.length > 256) {
      return NextResponse.json(
        { success: false, message: "Invalid password input." },
        { status: 400 }
      );
    }

    if (!verifyAccessPassword(password)) {
      return NextResponse.json(
        { success: false, message: "ACCESS DENIED" },
        { status: 401 }
      );
    }

    const token = createSessionToken();

    const response = NextResponse.json({
      success: true,
      message: "ACCESS GRANTED",
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      // No maxAge or expires: browser-session cookie.
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: "Authentication service unavailable." },
      { status: 500 }
    );
  }
}
