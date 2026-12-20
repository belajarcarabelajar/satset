import { describe, expect, it } from "bun:test";
import { onRequest } from "../../functions/_middleware";

async function cspFor(path = "/"): Promise<{ csp: string; nonce: string }> {
  const context = {
    request: new Request(`https://satset.test${path}`),
    next: async () =>
      new Response("<html><head><script>window.x=1</script></head></html>", {
        headers: { "content-type": "text/html" },
      }),
  };
  const response = await (onRequest as unknown as (ctx: typeof context) => Promise<Response>)(context);
  const csp = response.headers.get("Content-Security-Policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1] ?? "";
  return { csp, nonce };
}

function directive(csp: string, name: string): string[] {
  const entry = csp.split("; ").find((d) => d.split(" ")[0] === name);
  return entry ? entry.split(" ").slice(1) : [];
}

describe("CSP middleware", () => {
  it("allows no wildcard host in connect-src and img-src", async () => {
    const { csp } = await cspFor();
    const wildcards = [...directive(csp, "connect-src"), ...directive(csp, "img-src")].filter((s) => s.includes("*."));
    expect(wildcards).toEqual([]);
  });

  it("allows no sentry.io host in any directive", async () => {
    const { csp } = await cspFor();
    expect(csp.toLowerCase()).not.toContain("sentry");
  });

  it("keeps every other directive and source unchanged", async () => {
    const { csp, nonce } = await cspFor();
    expect(nonce.length).toBeGreaterThan(0);
    expect(csp.split("; ")).toEqual([
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' 'nonce-${nonce}' https://static.cloudflareinsights.com https://challenges.cloudflare.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com https://api.belajarcarabelajar.com https://cdn.belajarcarabelajar.com https://media.belajarcarabelajar.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https://api.belajarcarabelajar.com wss://api.belajarcarabelajar.com https://api.telegram.org https://lh3.googleusercontent.com https://static.cloudflareinsights.com https://challenges.cloudflare.com https://cdn.belajarcarabelajar.com https://media.belajarcarabelajar.com https://api.exchangerate-api.com",
      "media-src 'self' blob:",
      "worker-src 'self'",
      "frame-src 'self' https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      "upgrade-insecure-requests",
    ]);
  });
});
