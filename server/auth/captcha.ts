const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Without a secret (local dev, tests) the check is off so nothing breaks before the owner sets it.
// A network failure counts as a failed check.
export async function captchaRejected(secret: string | undefined, request: Request, token: unknown): Promise<boolean> {
  if (!secret) return false;
  if (typeof token !== "string" || !token) return true;
  const form = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body: form });
    const outcome = (await res.json()) as { success?: boolean };
    return outcome.success !== true;
  } catch {
    return true;
  }
}
