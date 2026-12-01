import { timingSafeEqual } from "crypto";

/**
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
 * Fails closed: if CRON_SECRET isn't configured, nothing is authorised
 * (otherwise "Bearer undefined" would match a header an attacker can send).
 */
export function isCronAuthorized(request: Request): boolean {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 16) return false;
    const got = Buffer.from(request.headers.get("authorization") ?? "");
    const want = Buffer.from(`Bearer ${secret}`);
    return got.length === want.length && timingSafeEqual(got, want);
}
