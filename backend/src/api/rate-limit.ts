import type { MedusaRequest } from "@medusajs/framework/http";

/**
 * Sliding-window limiter. In-memory: resets on restart and is per instance,
 * which is enough for a single backend container.
 */
export function createLimiter(windowMs: number) {
  const hits = new Map<string, number[]>();

  /** Records a hit for `key` and returns whether it is still within `max`. */
  return function allow(key: string, max: number, now = Date.now()): boolean {
    if (hits.size > 10_000) {
      for (const [k, times] of hits) {
        if (times.every((t) => now - t >= windowMs)) hits.delete(k);
      }
    }
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    // Blocked hits are not recorded: memory per key stays bounded and a client
    // gets through again once its earlier requests have aged out.
    if (recent.length >= max) return false;
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

/** First four groups of an IPv6 address: one customer owns the whole /64. */
function ipv6Prefix(ip: string): string {
  const [head, tail] = ip.split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups
    .slice(0, 4)
    .map((g) => Number.parseInt(g || "0", 16).toString(16))
    .join(":")}::/64`;
}

/**
 * Rate-limit key for the client behind Caddy. Caddy replaces any client-sent
 * X-Forwarded-For (no trusted proxies configured), so the last entry is the
 * real client.
 */
export function clientKey(req: Pick<MedusaRequest, "headers" | "ip">): string {
  const forwarded = req.headers["x-forwarded-for"];
  const ip =
    (Array.isArray(forwarded) ? forwarded.join(",") : (forwarded ?? ""))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .at(-1) ||
    req.ip ||
    "unknown";
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (v4) return v4;
  return ip.includes(":") ? ipv6Prefix(ip) : ip;
}
