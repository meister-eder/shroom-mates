import { clientKey, createLimiter } from "../../api/rate-limit";

const key = (xff?: string, ip = "172.18.0.2") =>
  clientKey({ headers: { "x-forwarded-for": xff }, ip } as never);

describe("rate limit", () => {
  it("allows max hits per window and recovers afterwards", () => {
    const allow = createLimiter(1000);
    expect([0, 1, 2].map((t) => allow("a", 2, t))).toEqual([true, true, false]);
    expect(allow("b", 2, 2)).toBe(true);
    expect(allow("a", 2, 1001)).toBe(true);
  });

  it("uses the last forwarded entry (the one Caddy adds)", () => {
    expect(key("1.2.3.4, 10.0.0.7")).toBe("10.0.0.7");
    expect(key(undefined)).toBe("172.18.0.2");
    expect(key("::ffff:10.0.0.7")).toBe("10.0.0.7");
  });

  it("treats an IPv6 /64 as one client", () => {
    expect(key("2001:db8:1:2:aaaa::1")).toBe(key("2001:0db8:1:2:bbbb:1:2:3"));
    expect(key("2001:db8::1")).toBe(key("2001:db8::ffff"));
    expect(key("2001:db8:1:2::1")).not.toBe(key("2001:db8:1:3::1"));
  });
});
