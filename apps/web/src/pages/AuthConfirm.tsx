/**
 * @file Email verification landing page.
 *
 * @route /auth/confirm?token=...
 * @access Public, opened from the verification link mailed at signup.
 * @exports AuthConfirm, the page that confirms the email when the user presses the button.
 * @see Auth.tsx for the sign-up flow that sends the link.
 */

import { useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Status = "idle" | "verifying" | "verified" | "failed";

const INVALID_LINK = "Link verifikasi tidak valid atau sudah kedaluwarsa. Minta link baru dari halaman login.";

const WRONG_PASSWORD = "Password salah. Masukkan password yang kamu pakai saat mendaftar.";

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

  const verify = async () => {
    setStatus("verifying");
    setPasswordError(null);
    const { error } = await supabase.auth.verifyEmail(token, password);
    if (error?.code === "wrong_password") {
      setPasswordError(WRONG_PASSWORD);
      setStatus("idle");
      return;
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
            <h2 className="text-2xl font-bold mb-3">Email terverifikasi</h2>
            <p className="mb-6">Akun kamu sudah aktif. Silakan login dengan email dan password kamu.</p>
            <Button onClick={() => navigate("/auth", { replace: true })} className="w-full">
              Ke halaman login
            </Button>
          </>
        ) : status === "failed" ? (
          <>
            <h2 className="text-2xl font-bold mb-3">Verifikasi gagal</h2>
            <p className="mb-6">{INVALID_LINK}</p>
            <Button onClick={() => navigate("/auth", { replace: true })} className="w-full">
              Ke halaman login
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold mb-3">Verifikasi email</h2>
            <p className="mb-4">Masukkan password yang kamu pakai saat mendaftar, lalu tekan tombol di bawah untuk mengaktifkan akun Satset kamu.</p>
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
              Verifikasi email
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default AuthConfirm;
