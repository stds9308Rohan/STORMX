
import {
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";

export const SESSION_COOKIE_NAME = "stormx_secure_session";

const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function getSessionSecret(): string {
  const secret = process.env.STORMX_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("STORMX_SESSION_SECRET is missing or invalid.");
  }

  return secret;
}

export function verifyAccessPassword(password: string): boolean {
  const expectedPassword = process.env.STORMX_ACCESS_PASSWORD;

  if (!expectedPassword || !password) {
    return false;
  }

  const submittedHash = createHash("sha256")
    .update(password)
    .digest();

  const expectedHash = createHash("sha256")
    .update(expectedPassword)
    .digest();

  return timingSafeEqual(submittedHash, expectedHash);
}

export function createSessionToken(): string {
  const expiresAt =
    Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;

  const payload = Buffer.from(
    JSON.stringify({ expiresAt })
  ).toString("base64url");

  const signature = createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string): boolean {
  try {
    const [payload, suppliedSignature, ...extra] = token.split(".");

    if (!payload || !suppliedSignature || extra.length > 0) {
      return false;
    }

    const expectedSignature = createHmac(
      "sha256",
      getSessionSecret()
    )
      .update(payload)
      .digest();

    const actualSignature = Buffer.from(
      suppliedSignature,
      "base64url"
    );

    if (
      actualSignature.length !== expectedSignature.length ||
      !timingSafeEqual(actualSignature, expectedSignature)
    ) {
      return false;
    }

    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );

    return (
      typeof decoded.expiresAt === "number" &&
      decoded.expiresAt > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}
