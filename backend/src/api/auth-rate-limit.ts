import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { clientKey, createLimiter } from "./rate-limit";

const MAX_ATTEMPTS = 20;
const allow = createLimiter(15 * 60 * 1000);

/**
 * Admin logins are public and Medusa doesn't throttle them. Every attempt also
 * costs a scrypt hash.
 */
export function authRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  if (allow(clientKey(req), MAX_ATTEMPTS)) return next();
  res.status(429).json({
    type: "not_allowed",
    message: "Zu viele Anmeldeversuche. Bitte in 15 Minuten erneut versuchen.",
  });
}
