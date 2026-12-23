
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";

import {
  verifySessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

import SecureAccessGateway from "./components/secureAccessGateway";
import "./globals.css";

export const instant = false;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "STORMX | Geospatial Weather Intelligence",
  description:
    "STORMX — Advanced Geospatial Weather Intelligence Platform",
  icons: {
    icon: "/stormx-logo.png",
    shortcut: "/stormx-logo.png",
    apple: "/stormx-logo.png",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const isAuthenticated = sessionToken
    ? verifySessionToken(sessionToken)
    : false;

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {isAuthenticated ? children : <SecureAccessGateway />}
      </body>
    </html>
  );
}
