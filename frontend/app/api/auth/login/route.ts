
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

    if (
      typeof password !== "string" ||
      password.length > 256
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 400 }
      );
    }

    if (!verifyAccessPassword(password)) {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 401 }
      );
    }

    const token = createSessionToken();

    const response = NextResponse.json({
      success: true,
      message: "Access granted.",
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    return response;

  } catch {
    return NextResponse.json(
      { success: false, message: "Authentication error." },
      { status: 500 }
    );
  }
}
