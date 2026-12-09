/**
 * @file Email verification and email-change landing page.
 *
 * @route /auth/confirm?token=...
 * @access Public, opened from the verification link mailed at signup (ev1. token) or from the
 * email-change link mailed to the new address (ec1. token).
 * @exports AuthConfirm, the page that confirms the email when the user presses the button.
 * @see Auth.tsx for the sign-up flow that sends the link.
 */

import { useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api/client";
import { rateLimitMessage } from "@/lib/rateLimitMessage";

type Status = "idle" | "verifying" | "verified" | "failed";

const INVALID_LINK = "Link verifikasi tidak valid atau sudah kedaluwarsa. Minta link baru dari halaman login.";

const EMAIL_CHANGE_FAILURES: Record<string, string> = {
  email_taken: "Alamat email ini sudah dipakai akun lain.",
  legacy_notes: "Buka aplikasi dengan email lama sampai enkripsi ulang catatan selesai, lalu buka tautan ini lagi.",
};

const SIGNUP_COPY = {
  heading: "Verifikasi email",
  text: "Masukkan password yang kamu pakai saat mendaftar, lalu tekan tombol di bawah untuk mengaktifkan akun Satset kamu.",
  button: "Verifikasi email",
  wrongPassword: "Password salah. Masukkan password yang kamu pakai saat mendaftar.",
  doneHeading: "Email terverifikasi",
  doneText: "Akun kamu sudah aktif. Silakan login dengan email dan password kamu.",
  failedHeading: "Verifikasi gagal",
};

const EMAIL_CHANGE_COPY: typeof SIGNUP_COPY = {
  heading: "Konfirmasi email baru",
  text: "Masukkan password akun Satset kamu untuk memindahkan akun ke alamat email ini.",
  button: "Konfirmasi email",
  wrongPassword: "Password salah. Coba lagi.",
  doneHeading: "Email berhasil diganti",
  doneText: "Silakan login dengan email baru dan password kamu.",
  failedHeading: "Konfirmasi gagal",
};

// Verification waits for a click: mail scanners open links on their own, and that must not
// confirm an address for whoever signed up with it. The password ties the click to the
// credentials the account holds now, in case someone signed up again with this email.
const AuthConfirm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const token = new URLSearchParams(location.search).get("token") ?? "";
  const [status, setStatus] = useState<Status>(token ? "idle" : "failed");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState(INVALID_LINK);
  const isEmailChange = token.startsWith("ec1.");
  const copy = isEmailChange ? EMAIL_CHANGE_COPY : SIGNUP_COPY;

  const verify = async () => {
    setStatus("verifying");
    setPasswordError(null);
    const { error } = isEmailChange
      ? await api.auth.confirmEmailChange(token, password)
      : await api.auth.verifyEmail(token, password);
    const waitText = error ? rateLimitMessage(error) : null;
    if (error?.code === "wrong_password" || waitText) {
      setPasswordError(waitText ?? copy.wrongPassword);
      setStatus("idle");
      return;
    }
    if (error && isEmailChange) {
      setFailedText(EMAIL_CHANGE_FAILURES[error.code ?? ""] ?? INVALID_LINK);
    }
    setStatus(error ? "failed" : "verified");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
      <Helmet>
        <title>Verifikasi Email | Satset Notes</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="p-8 bg-white dark:bg-black shadow-sm rounded-xl text-center max-w-sm">
        {status === "verified" ? (
          <>
            <h2 className="text-2xl font-bold mb-3">{copy.doneHeading}</h2>
            <p className="mb-6">{copy.doneText}</p>
            <Button onClick={() => navigate("/auth", { replace: true })} className="w-full">
              Ke halaman login
            </Button>
          </>
        ) : status === "failed" ? (
          <>
            <h2 className="text-2xl font-bold mb-3">{copy.failedHeading}</h2>
            <p className="mb-6">{failedText}</p>
            <Button onClick={() => navigate("/auth", { replace: true })} className="w-full">
              Ke halaman login
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold mb-3">{copy.heading}</h2>
            <p className="mb-4">{copy.text}</p>
            <div className="space-y-1 mb-4 text-left">
              <label htmlFor="verify-password" className="text-sm font-medium">
                Password
              </label>
              <Input
                id="verify-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {passwordError && <p className="text-sm text-destructive">{passwordError}</p>}
            </div>
            <Button onClick={verify} disabled={status === "verifying" || !password} className="w-full">
              {copy.button}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default AuthConfirm;
