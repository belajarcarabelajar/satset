import { describe, expect, test } from "bun:test";
import { createVerificationToken } from "../auth/emailVerification";
import { createLinkToken, type LinkPurpose, readLinkToken } from "../auth/linkToken";
import { emailChangedNotice, emailChangeEmail, passwordResetEmail } from "../email/resend";

const SECRET = "test-secret";
const SUB = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const BINDING = "user@example.com.hash-1";
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const HOUR = 60 * 60 * 1000;

const bindingIs = (value: string | null) => async (sub: string) => (sub === SUB ? value : null);

describe("link token round trip", () => {
  test("an email-change token reads back its sub and email", async () => {
    const token = await createLinkToken("email-change", { sub: SUB, email: "new@example.com" }, BINDING, SECRET, NOW);
    expect(token.startsWith("ec1.")).toBe(true);
    expect(await readLinkToken("email-change", token, bindingIs(BINDING), SECRET, NOW)).toEqual({ sub: SUB, email: "new@example.com" });
  });

  test("a password-reset token reads back its sub", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(token.startsWith("pr1.")).toBe(true);
    expect(await readLinkToken("password-reset", token, bindingIs(BINDING), SECRET, NOW)).toEqual({ sub: SUB });
  });

  test("the binding is not in the payload", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    const payload = token.slice(4).split(".")[0];
    expect(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).not.toContain("hash-1");
  });
});

describe("link token purpose", () => {
  test("an email-change token read as password-reset is null", async () => {
    const token = await createLinkToken("email-change", { sub: SUB, email: "new@example.com" }, BINDING, SECRET, NOW);
    expect(await readLinkToken("password-reset", token, bindingIs(BINDING), SECRET, NOW)).toBeNull();
  });

  test("a password-reset token read as email-change is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("email-change", token, bindingIs(BINDING), SECRET, NOW)).toBeNull();
  });

  test("a relabelled token (prefix swapped) is null", async () => {
    const token = await createLinkToken("email-change", { sub: SUB }, BINDING, SECRET, NOW);
    const swapped = `pr1.${token.slice(4)}`;
    expect(await readLinkToken("password-reset", swapped, bindingIs(BINDING), SECRET, NOW)).toBeNull();
  });

  test("an email verification token (ev1.) is null for both purposes", async () => {
    const token = await createVerificationToken({ sub: SUB, email: "user@example.com" }, SECRET, NOW);
    for (const purpose of ["email-change", "password-reset"] as LinkPurpose[]) {
      expect(await readLinkToken(purpose, token, bindingIs(BINDING), SECRET, NOW)).toBeNull();
      expect(await readLinkToken(purpose, `${purpose === "email-change" ? "ec1." : "pr1."}${token.slice(4)}`, bindingIs(BINDING), SECRET, NOW)).toBeNull();
    }
  });
});

describe("link token binding", () => {
  test("a changed binding is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("password-reset", token, bindingIs("user@example.com.hash-2"), SECRET, NOW)).toBeNull();
  });

  test("an unknown sub (binding lookup null) is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("password-reset", token, bindingIs(null), SECRET, NOW)).toBeNull();
  });

  test("the binding lookup gets the sub from the payload", async () => {
    const token = await createLinkToken("email-change", { sub: SUB, email: "new@example.com" }, BINDING, SECRET, NOW);
    const asked: string[] = [];
    await readLinkToken("email-change", token, async (sub) => (asked.push(sub), BINDING), SECRET, NOW);
    expect(asked).toEqual([SUB]);
  });

  test("another secret is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("password-reset", token, bindingIs(BINDING), "other-secret", NOW)).toBeNull();
  });
});

describe("link token expiry", () => {
  test("an email-change token is valid just under 24 hours and null at 24 hours", async () => {
    const token = await createLinkToken("email-change", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("email-change", token, bindingIs(BINDING), SECRET, NOW + 24 * HOUR - 1)).toEqual({ sub: SUB });
    expect(await readLinkToken("email-change", token, bindingIs(BINDING), SECRET, NOW + 24 * HOUR)).toBeNull();
  });

  test("a password-reset token is valid just under 1 hour and null at 1 hour", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    expect(await readLinkToken("password-reset", token, bindingIs(BINDING), SECRET, NOW + HOUR - 1)).toEqual({ sub: SUB });
    expect(await readLinkToken("password-reset", token, bindingIs(BINDING), SECRET, NOW + HOUR)).toBeNull();
  });
});

describe("link token shape", () => {
  const toB64url = (s: string) => btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

  test("a tampered payload is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    const sig = token.slice(4).split(".")[1];
    const forged = toB64url(JSON.stringify({ sub: SUB, exp: NOW + 1000 * HOUR }));
    expect(await readLinkToken("password-reset", `pr1.${forged}.${sig}`, bindingIs(BINDING), SECRET, NOW + 2 * HOUR)).toBeNull();
  });

  test("a tampered signature is null", async () => {
    const token = await createLinkToken("password-reset", { sub: SUB }, BINDING, SECRET, NOW);
    const [payload, sig] = token.slice(4).split(".");
    // The first character carries six full bits; the last one also holds discarded padding bits.
    const flipped = (sig[0] === "A" ? "B" : "A") + sig.slice(1);
    expect(await readLinkToken("password-reset", `pr1.${payload}.${flipped}`, bindingIs(BINDING), SECRET, NOW)).toBeNull();
  });

  test("non-string and malformed tokens are null", async () => {
    for (const bad of [undefined, null, 42, {}, "", "pr1.", "pr1.abc", "pr1.a.b.c", "pr1.!!!.???", `pr1.${toB64url("not json")}.AAAA`, `pr1.${toB64url("{}")}.AAAA`]) {
      expect(await readLinkToken("password-reset", bad, bindingIs(BINDING), SECRET, NOW)).toBeNull();
    }
  });
});

describe("link mail templates", () => {
  const TOKEN = "ec1.eyJzdWIiOiJ4In0.c2ln";

  test("the email-change mail links /auth/confirm with the token in text and html", () => {
    const mail = emailChangeEmail("new@example.com", TOKEN);
    const link = `https://satset.belajarcarabelajar.com/auth/confirm?token=${TOKEN}`;
    expect(mail.to).toBe("new@example.com");
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.text).toContain("24 jam");
    expect(mail.text).toContain("password");
  });

  test("the password-reset mail links /auth/reset with the token, valid 1 hour, and names the passphrase", () => {
    const mail = passwordResetEmail("user@example.com", "pr1.abc.def");
    const link = "https://satset.belajarcarabelajar.com/auth/reset?token=pr1.abc.def";
    expect(mail.to).toBe("user@example.com");
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.text).toContain("1 jam");
    expect(mail.text).toContain("passphrase enkripsi");
  });

  test("the changed notice names the new address and escapes it in html", () => {
    const mail = emailChangedNotice("old@example.com", 'x"<b>@example.com');
    expect(mail.to).toBe("old@example.com");
    expect(mail.text).toContain('x"<b>@example.com');
    expect(mail.html).toContain("x&quot;&lt;b&gt;@example.com");
    expect(mail.html).not.toContain("<b>");
  });

  test("no template uses an em dash and every one signs off as Satset", () => {
    for (const mail of [emailChangeEmail("a@example.com", TOKEN), emailChangedNotice("a@example.com", "b@example.com"), passwordResetEmail("a@example.com", TOKEN)]) {
      for (const part of [mail.subject, mail.text, mail.html]) expect(part).not.toContain("\u2014");
      expect(mail.text.trimEnd().endsWith("Satset")).toBe(true);
      expect(mail.html).toContain("<p>Satset</p>");
    }
  });
});
