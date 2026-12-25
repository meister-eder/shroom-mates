/** Seconds after which crawlers may ask again. */
const RETRY_AFTER = "120";

/** Marks a page rendered without the backend as temporary (503). */
export function markUnavailable(response: {
  status?: number;
  headers: Headers;
}): void {
  response.status = 503;
  response.headers.set("Retry-After", RETRY_AFTER);
}

/** The error page as a 503, so search engines keep the shop pages. */
export async function unavailable(
  rewrite: (path: string) => Promise<Response>,
): Promise<Response> {
  const page = await rewrite("/500/");
  const headers = new Headers(page.headers);
  headers.set("Retry-After", RETRY_AFTER);
  return new Response(page.body, { status: 503, headers });
}
