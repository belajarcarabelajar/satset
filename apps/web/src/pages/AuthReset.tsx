/**
 * @file Password reset landing page.
 *
 * @route /auth/reset?token=...
 * @access Public, opened from the reset link mailed from the forgot-password form on /auth.
 * @exports AuthReset, the page that sets a new password for the account the link belongs to.
 * @see Auth.tsx for the form that requests the link.
 */

import { useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api/client";
import { passwordSchema, validateField } from "@/lib/validation";

type Status = "idle" | "saving" | "done" | "failed";

interface FieldErrors {
  password: string | null;
  confirm: string | null;
}

const NO_ERRORS: FieldErrors = { password: null, confirm: null };

const INVALID_LINK = "Link reset tidak valid atau sudah kedaluwarsa. Minta link baru dari halaman login.";

const validate = (password: string, confirm: string): FieldErrors => ({
  password: validateField(passwordSchema, password),
  confirm: password === confirm ? null : "Password tidak sama",
});

function useResetPassword(token: string) {
  const [status, setStatus] = useState<Status>(token ? "idle" : "failed");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);

  const submit = async () => {
    const found = validate(password, confirm);
    setErrors(found);
    if (found.password !== null || found.confirm !== null) return;
    setStatus("saving");
    const { error } = await api.auth.resetPassword(token, password);
    if (error?.code === "weak_password") {
      setErrors({ password: error.message, confirm: null });
      setStatus("idle");
      return;
    }
    setStatus(error ? "failed" : "done");
  };

  return { status, password, setPassword, confirm, setConfirm, errors, submit };
}

type ResetState = ReturnType<typeof useResetPassword>;

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}

const PasswordField = ({ id, label, value, error, onChange }: PasswordFieldProps) => (
  <div className="space-y-1 text-left">
    <label htmlFor={id} className="text-sm font-medium">
      {label}
    </label>
    <Input
      id={id}
      type="password"
      autoComplete="new-password"
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
    {error !== null && <p className="text-sm text-destructive">{error}</p>}
  </div>
);

const ResetForm = ({ form }: { form: ResetState }) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      void form.submit();
    }}
  >
    <h2 className="text-2xl font-bold mb-3">Buat password baru</h2>
    <p className="mb-4">Masukkan password baru untuk akun Satset kamu.</p>
    <div className="space-y-4 mb-4">
      <PasswordField
        id="reset-password"
        label="Password baru"
        value={form.password}
        error={form.errors.password}
        onChange={form.setPassword}
      />
      <PasswordField
        id="reset-password-confirm"
        label="Ulangi password baru"
        value={form.confirm}
        error={form.errors.confirm}
        onChange={form.setConfirm}
      />
    </div>
    <Button type="submit" disabled={form.status === "saving"} className="w-full">
      Simpan password
    </Button>
  </form>
);

const ResultView = ({ heading, text }: { heading: string; text: string }) => {
  const navigate = useNavigate();
  return (
    <>
      <h2 className="text-2xl font-bold mb-3">{heading}</h2>
      <p className="mb-6">{text}</p>
      <Button
        onClick={() => {
          void navigate("/auth", { replace: true });
        }}
        className="w-full"
      >
        Ke halaman login
      </Button>
    </>
  );
};

const ResetBody = ({ form }: { form: ResetState }) => {
  switch (form.status) {
    case "done":
      return <ResultView heading="Password berhasil diganti" text="Silakan login dengan password baru kamu." />;
    case "failed":
      return <ResultView heading="Reset password gagal" text={INVALID_LINK} />;
    case "idle":
    case "saving":
      return <ResetForm form={form} />;
  }
};

const AuthReset = () => {
  const location = useLocation();
  const token = new URLSearchParams(location.search).get("token") ?? "";
  const form = useResetPassword(token);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
      <Helmet>
        <title>Reset Password | Satset Notes</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div className="p-8 bg-white dark:bg-black shadow-sm rounded-xl text-center max-w-sm w-full">
        <ResetBody form={form} />
      </div>
    </div>
  );
};

export default AuthReset;
