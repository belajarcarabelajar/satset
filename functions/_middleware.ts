/**
 * Cloudflare Pages Middleware
 *
 * Runs on every request. Generates a per-request CSP nonce and:
 * 1. Injects `nonce="..."` into the anti-flicker inline <script> in index.html
 * 2. Sets Content-Security-Policy header with that nonce
 *
 * This replaces the security headers previously set in `_headers` and/or
 * Cloudflare dashboard — CSP is now the single source of truth here.
 *
 * Other security headers (HSTS, X-Frame-Options, etc.) are still set in
 * Cloudflare dashboard → your-site → Rules → HTTP Response Headers.
 */

const CONNECT_SRC = [
  "'self'",
  "https://api.belajarcarabelajar.com",
  "wss://api.belajarcarabelajar.com",
  "https://api.telegram.org",
  "https://lh3.googleusercontent.com",
  "https://static.cloudflareinsights.com",
  "https://challenges.cloudflare.com",
  "https://cdn.belajarcarabelajar.com",
  "https://media.belajarcarabelajar.com",
  "https://*.sentry.io",
  "https://api.exchangerate-api.com",
  "https://*.supabase.co",
  "wss://*.supabase.co",
].join(" ");

const IMG_SRC = [
  "'self'",
  "data:",
  "blob:",
  "https://storage.googleapis.com",
  "https://lh3.googleusercontent.com",
  "https://api.belajarcarabelajar.com",
  "https://cdn.belajarcarabelajar.com",
  "https://media.belajarcarabelajar.com",
  "https://*.supabase.co",
].join(" ");

function buildCSP(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'nonce-${nonce}' https://static.cloudflareinsights.com https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    `img-src ${IMG_SRC}`,
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src ${CONNECT_SRC}`,
    "media-src 'self' blob:",
    "worker-src 'self'",
    "frame-src 'self' https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export const onRequest: PagesFunction = async (context) => {
  const { next, request } = context;

  // Generate a cryptographically random nonce (URL-safe base64)
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...nonceBytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");

  const response = await next();
  const contentType = response.headers.get("content-type") ?? "";
  const url = new URL(request.url);

  // Prevent SPA fallback for static assets (return a true 404 instead of index.html)
  if (
    (url.pathname.startsWith("/assets/") || 
     /\.(js|css|map|wasm|json|png|jpg|jpeg|webp|ico|svg|woff2?|ttf|eot)$/.test(url.pathname)) &&
    contentType.includes("text/html")
  ) {
    return new Response("Asset not found", {
      status: 404,
      headers: { 
        "Content-Type": "text/plain",
        "Cache-Control": "no-cache, no-store, must-revalidate"
      }
    });
  }

  // For non-HTML responses (static assets) or API endpoints, only add Permissions-Policy
  if (url.pathname.startsWith("/api/") || !contentType.includes("text/html")) {
    const newHeaders = new Headers(response.headers);
    newHeaders.set(
      "Permissions-Policy",
      "camera=(), microphone=*, geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()"
    );
    if (url.pathname === '/sw.js' || /\/workbox-[a-f0-9]+\.js$/i.test(url.pathname) || response.status >= 400) {
      newHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }

  // Inject nonce into all JavaScript script tags (<script> and <script type="module">)
  let html = await response.text();
  html = html.replace(
    /(<script(?!\s+type="application\/ld\+json"))/g,
    `$1 nonce="${nonce}" data-cfasync="false"`
  );

  // Also handle the JSON-LD script (type="application/ld+json") — not needed
  // for CSP but harmless, and some strict validators expect it.

  const newHeaders = new Headers(response.headers);
  newHeaders.set("Content-Security-Policy", buildCSP(nonce));
  newHeaders.set(
    "Permissions-Policy",
    "camera=(), microphone=*, geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()"
  );
  // Ensure correct content type with charset
  newHeaders.set("Content-Type", "text/html; charset=utf-8");
  // Prevent browser/CDN caching index.html to avoid 404s on updated JS chunk hashes after deployment
  newHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");

  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
};
