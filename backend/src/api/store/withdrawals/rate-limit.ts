import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { clientKey, createLimiter } from "../../rate-limit";

const MAX_PER_CLIENT = 10;
const MAX_PER_EMAIL = 3;
const MAX_CONFIRMATIONS = 50;

const allow = createLimiter(60 * 60 * 1000);

/** a+x@b.de and a@b.de reach the same inbox. */
const inbox = (email: string) => email.trim().toLowerCase().replace(/\+[^@]*(?=@)/, "");

/**
 * Every withdrawal sends an email to the address given, so cap how often one
 * client and one recipient can trigger it.
 */
export function withdrawalRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const email = inbox(String((req.body as { email?: unknown })?.email ?? ""));
  const ok =
    allow(`client:${clientKey(req)}`, MAX_PER_CLIENT) &&
    (!email || allow(`email:${email}`, MAX_PER_EMAIL));

  if (!ok) {
    res.status(429).json({
      type: "not_allowed",
      message:
        "Zu viele Widerrufe in kurzer Zeit. Bitte versuche es später erneut oder schreib uns an hey@shroom-mates.de.",
    });
    return;
  }
  next();
}

/**
 * Shop-wide cap for confirmations to customers, so a distributed flood can't
 * use up the email quota that order confirmations need. The declaration is
 * stored and the shop notified either way.
 */
export const confirmationAllowed = () => allow("confirmations", MAX_CONFIRMATIONS);
