/**
 * @file Authentication page for the Satset Notetaking application.
 *
 * @route /auth
 * @access Public — redirects authenticated users to the app.
 * @exports Auth — Default page component handling sign-in, sign-up, magic link, and password reset flows.
 * @see src/hooks/useAuth.ts for the underlying auth state and actions.
 * @see AuthConfirm.tsx for the post-confirmation redirect handler.
 */
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api/client";
import { Helmet } from "react-helmet-async";
import { toast } from "sonner";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";

import {
  loginSchema,
  signUpSchema,
  emailSchema,
  passwordSchema,
  displayNameSchema,
  phoneNumberSchema,
  validateField
} from "@/lib/validation";
import { PasswordStrengthIndicator } from "@/components/ui/password-strength-indicator";
import { FormFieldError } from "@/components/ui/form-field-error";
import { CharacterCount } from "@/components/ui/character-count";

/**
 * Authentication page component.
 *
 * Manages sign-in, sign-up, magic-link, and password-reset tabs. Validates
 * all form inputs with Zod schemas and integrates Cloudflare Turnstile for
 * bot protection. Redirects authenticated users to `/app`.
 *
 * @route /auth
 * @returns The Auth page UI.
 */
const Auth = () => {
  const { user, isLoading, signIn, signUp, resetPassword, sendMagicLink } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/auth`;
  const title = "Login / Sign Up - Satset Note-taking";
  const description = "Masuk atau daftar akun Satset Note-taking untuk mulai mencatat dengan cepat, dengan judul dan isi catatan terenkripsi di perangkat.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isMagicLink, setIsMagicLink] = useState(false);

  const [form, setForm] = useState({
    email: "",
    password: "",
    displayName: "",
    phoneNumber: ""
  });
  const [resetEmail, setResetEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || "0x4AAAAAAEBDHm_F3WkNRSpN";
  const turnstileRef = useRef<TurnstileInstance | undefined>(undefined);
  // Set after signup, or when the user asks for the link from the login form.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  // False when the user opened the check-your-email screen from the login form, where no link
  // has been sent yet.
  const [pendingLinkSent, setPendingLinkSent] = useState(false);
  const [loginFailed, setLoginFailed] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // Turnstile tokens are single-use and the server verifies them, so every
  // attempt that sent one must fetch a fresh token before the next submit.
  const consumeCaptchaToken = () => {
    setCaptchaToken(null);
    turnstileRef.current?.reset();
  };

  // Handle redirect reasons
  useEffect(() => {
    const reason = searchParams.get('reason');
    if (reason === 'idle') {
      toast.info('Sesi Anda telah berakhir karena tidak aktif terlalu lama. Silakan login kembali.');
    } else if (reason === 'manual') {
      toast.success('Berhasil logout.');
    }
  }, [searchParams]);

  // Redirect if already logged in
  if (user && !isLoading) {
    navigate("/app", { replace: true });
    return null;
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    // Trim whitespace for email and displayName
    const trimmedValue = ['email', 'displayName'].includes(name) ? value.trimStart() : value;

    setForm((prev) => ({
      ...prev,
      [name]: trimmedValue,
    }));

    // Clear field error when user starts typing
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));

    // Validate on blur
    let fieldError: string | null = null;

    switch (name) {
      case 'email':
        fieldError = validateField(emailSchema, value.trim());
        break;
      case 'password':
        if (isSignUp) {
          fieldError = validateField(passwordSchema, value);
        }
        break;
      case 'displayName':
        if (isSignUp && value) {
          fieldError = validateField(displayNameSchema, value.trim());
        }
        break;
      case 'phoneNumber':
        if (isSignUp && value) {
          fieldError = validateField(phoneNumberSchema, value.trim());
        }
        break;
    }

    if (fieldError) {
      setFieldErrors(prev => ({ ...prev, [name]: fieldError }));
    }
  };

  const validateForm = (): boolean => {
    const schema = isSignUp ? signUpSchema : loginSchema;
    const dataToValidate = isSignUp
      ? {
        email: form.email.trim(),
        password: form.password,
        displayName: form.displayName.trim(),
        phoneNumber: form.phoneNumber.trim()
      }
      : { email: form.email.trim(), password: form.password };

    const result = schema.safeParse(dataToValidate);

    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((err) => {
        const path = err.path[0] as string;
        if (!errors[path]) {
          errors[path] = err.message;
        }
      });
      setFieldErrors(errors);

      // Show first error as toast
      const firstError = result.error.issues[0];
      if (firstError) {
        toast.error(firstError.message);
      }

      return false;
    }

    setFieldErrors({});
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoginFailed(false);

    // Mark all fields as touched
    setTouched({
      email: true,
      password: true,
      displayName: true,
      phoneNumber: true
    });

    // Validate form before submission
    if (!validateForm()) {
      return;
    }

    if (isSignUp) {
      let error: { message: string } | null;
      try {
        ({ error } = await signUp(form.email.trim(), form.password, {
          display_name: form.displayName.trim(),
          phone_number: form.phoneNumber.trim()
        }, captchaToken || undefined));
      } finally {
        consumeCaptchaToken();
      }

      if (error) {
        setError(error.message);
        toast.error(error.message);
      } else {
        setPendingLinkSent(true);
        setPendingEmail(form.email.trim().toLowerCase());
      }
    } else {
      let error: { message: string; code?: string } | null;
      try {
        ({ error } = await signIn(form.email.trim(), form.password, captchaToken || undefined));
      } finally {
        consumeCaptchaToken();
      }

      if (error) {
        setError(error.message);
        setLoginFailed(true);
        toast.error(error.message);
      } else {
        toast.success("Login successful!");
        navigate("/app", { replace: true });
      }
    }
  };

  const handleResendVerification = async () => {
    if (!pendingEmail) return;
    setIsResending(true);
    let result: { error: { message: string; code?: string } | null };
    try {
      result = await api.auth.resendVerification(pendingEmail, captchaToken || undefined);
    } finally {
      consumeCaptchaToken();
      setIsResending(false);
    }
    if (!result.error) {
      setPendingLinkSent(true);
      toast.success("Kalau email ini menunggu verifikasi, link baru sudah dikirim. Cek inbox dan folder spam.");
    } else {
      toast.error("Gagal mengirim ulang link verifikasi. Coba lagi nanti.");
    }
  };

  const openVerification = () => {
    setPendingLinkSent(false);
    setPendingEmail(form.email.trim().toLowerCase());
    setError(null);
    setLoginFailed(false);
  };

  const leaveVerification = () => {
    setPendingEmail(null);
    setIsSignUp(false);
    setError(null);
    consumeCaptchaToken();
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setLoginFailed(false);

    try {
      const { error } = await api.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/app`
        }
      });

      if (error) {
        setError(error.message);
        toast.error(error.message);
      }
    } catch {
      const message = 'Failed to authenticate with Google';
      setError(message);
      toast.error(message);
    }
  };

  const switchMode = () => {
    setIsSignUp(!isSignUp);
    setIsForgotPassword(false);
    setIsMagicLink(false);
    setFieldErrors({});
    setTouched({});
    setError(null);
    consumeCaptchaToken();
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate email
    const trimmedEmail = resetEmail.trim();
    const emailError = validateField(emailSchema, trimmedEmail);

    if (emailError) {
      setError(emailError);
      toast.error(emailError);
      return;
    }

    const { error } = await resetPassword(trimmedEmail);

    if (error) {
      setError(error.message);
      toast.error(error.message);
    } else {
      toast.success('Email reset password telah dikirim. Silakan cek inbox Anda.');
      setError(null);
      setResetEmail("");
      // Return to login after successful reset email sent
      setTimeout(() => {
        setIsForgotPassword(false);
      }, 2000);
    }
  };

  const goToForgotPassword = () => {
    setIsForgotPassword(true);
    setIsSignUp(false);
    setError(null);
    setResetEmail(form.email); // Pre-fill with login email if available
  };

  const backToLogin = () => {
    setIsForgotPassword(false);
    setIsMagicLink(false);
    setError(null);
    setResetEmail("");
  };

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = resetEmail.trim();
    const emailError = validateField(emailSchema, trimmedEmail);

    if (emailError) {
      setError(emailError);
      toast.error(emailError);
      return;
    }

    const { error } = await sendMagicLink(trimmedEmail, captchaToken || undefined);

    if (error) {
      setError(error.message);
      toast.error(error.message);
    } else {
      toast.success('Magic link telah dikirim ke email Anda. Silakan cek inbox.');
      setError(null);
      setResetEmail("");
      setCaptchaToken(null);
    }
  };

  const goToMagicLink = () => {
    setIsMagicLink(true);
    setIsForgotPassword(false);
    setIsSignUp(false);
    setError(null);
    setResetEmail(form.email);
  };



  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="noindex, nofollow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />
      </Helmet>
      <div className="flex min-h-screen min-h-dvh items-start sm:items-center justify-center bg-gray-100 dark:bg-gray-900 overflow-y-auto py-8 px-4">
        {pendingEmail ? (
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-black p-6 sm:p-8 shadow-lg flex flex-col gap-4 text-center">
            <h2 className="text-2xl font-bold">Cek email kamu</h2>
            {pendingLinkSent ? (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Kami mengirim link verifikasi ke <strong>{pendingEmail}</strong>. Buka link itu untuk mengaktifkan akun, lalu login.
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Tidak ada email? Cek folder spam, atau kirim ulang.</p>
              </>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Kirim link verifikasi baru ke <strong>{pendingEmail}</strong>, lalu buka link itu untuk mengaktifkan akun.
              </p>
            )}
            <div className="flex justify-center my-2">
              <Turnstile
                ref={turnstileRef}
                siteKey={turnstileSiteKey}
                onSuccess={(token) => setCaptchaToken(token)}
                onExpire={() => setCaptchaToken(null)}
                onError={() => setCaptchaToken(null)}
              />
            </div>
            <Button type="button" className="w-full" disabled={isResending || !captchaToken} onClick={handleResendVerification}>
              Kirim ulang link verifikasi
            </Button>
            <button
              type="button"
              className="underline hover:text-blue-600 py-2 px-1 min-h-[44px] text-sm"
              onClick={leaveVerification}
            >
              Kembali ke Login
            </button>
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-xl bg-white dark:bg-black p-6 sm:p-8 shadow-lg flex flex-col gap-4"
        >
          {(
            <>
              <h2 className="text-2xl font-bold mb-2 text-center">
                {isForgotPassword ? "Lupa Password" : isMagicLink ? "Magic Link" : isSignUp ? "Sign Up" : "Login"}
              </h2>

              {isForgotPassword || isMagicLink ? (
                // Forgot Password / Magic Link Form
                <>
                  <p className="text-sm text-gray-600 dark:text-gray-400 text-center -mt-2 mb-2">
                    {isMagicLink
                      ? "Masukkan email Anda dan kami akan mengirimkan link login tanpa password"
                      : "Masukkan email Anda dan kami akan mengirimkan link untuk reset password"}
                  </p>

                  <div className="space-y-1">
                    <label htmlFor="reset-email" className="text-sm font-medium">
                      Email
                    </label>
                    <Input
                      id="reset-email"
                      name="reset-email"
                      type="email"
                      placeholder="your@email.com"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value.trimStart())}
                      required
                    />
                  </div>

                  {error && (
                    <div className="text-sm text-center text-destructive">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoading}
                    onClick={isMagicLink ? handleMagicLinkSubmit : handleForgotPasswordSubmit}
                  >
                    {isLoading ? "Mengirim..." : isMagicLink ? "Kirim Magic Link" : "Kirim Link Reset"}
                  </Button>

                  <div className="text-center text-sm">
                    <button
                      type="button"
                      className="underline hover:text-blue-600 py-2 px-1 -mx-1 min-h-[44px] inline-flex items-center"
                      onClick={backToLogin}
                    >
                      Kembali ke Login
                    </button>
                  </div>
                </>
              ) : (
                // Login/Signup Form
                <>
                  {/* Google Authentication Button */}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGoogleAuth}
                    className="w-full flex items-center justify-center gap-2"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Continue with Google
                  </Button>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-white dark:bg-black px-2 text-muted-foreground">
                        Or continue with
                      </span>
                    </div>
                  </div>

                  {isSignUp && (
                    <>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label htmlFor="displayName" className="text-sm font-medium">
                            Display Name
                          </label>
                          <CharacterCount current={form.displayName.length} max={50} />
                        </div>
                        <Input
                          id="displayName"
                          name="displayName"
                          type="text"
                          placeholder="Your display name"
                          value={form.displayName}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          className={fieldErrors.displayName && touched.displayName ? 'border-destructive' : ''}
                          required
                        />
                        {touched.displayName && <FormFieldError error={fieldErrors.displayName} />}
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="phoneNumber" className="text-sm font-medium">
                          Phone Number
                        </label>
                        <Input
                          id="phoneNumber"
                          name="phoneNumber"
                          type="tel"
                          placeholder="+62 or 08xxxxxxxxxx"
                          value={form.phoneNumber}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          className={fieldErrors.phoneNumber && touched.phoneNumber ? 'border-destructive' : ''}
                          required
                        />
                        {touched.phoneNumber && <FormFieldError error={fieldErrors.phoneNumber} />}
                      </div>
                    </>
                  )}

                  <div className="space-y-1">
                    <label htmlFor="email" className="text-sm font-medium">
                      Email
                    </label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="your@email.com"
                      value={form.email}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      className={fieldErrors.email && touched.email ? 'border-destructive' : ''}
                      required
                    />
                    {touched.email && <FormFieldError error={fieldErrors.email} />}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="password" className="text-sm font-medium">
                      Password
                    </label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      placeholder={isSignUp ? "Min 8 chars, uppercase, lowercase, number" : "Your password"}
                      value={form.password}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      className={fieldErrors.password && touched.password ? 'border-destructive' : ''}
                      required
                    />
                    {touched.password && <FormFieldError error={fieldErrors.password} />}
                    {isSignUp && form.password && (
                      <PasswordStrengthIndicator password={form.password} />
                    )}
                    {!isSignUp && (
                      <div className="text-left">
                        <button
                          type="button"
                          className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 underline py-2 px-1 -mx-1 min-h-[44px] inline-flex items-center"
                          onClick={goToForgotPassword}
                        >
                          Lupa Password?
                        </button>
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className={`text-sm text-center ${error.includes('check your email') ? 'text-green-600' : 'text-destructive'}`}>
                      {error}
                    </div>
                  )}
                  {error && loginFailed && !isSignUp && (
                    <button
                      type="button"
                      className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 underline py-2 px-1 min-h-[44px]"
                      onClick={openVerification}
                    >
                      Belum verifikasi email? Kirim ulang link
                    </button>
                  )}

                  <div className="flex justify-center my-2">
                    <Turnstile
                      ref={turnstileRef}
                      siteKey={turnstileSiteKey}
                      onSuccess={(token) => setCaptchaToken(token)}
                      onExpire={() => setCaptchaToken(null)}
                      onError={() => setCaptchaToken(null)}
                    />
                  </div>

                  <Button type="submit" className="w-full" disabled={isLoading || !captchaToken}>
                    {isLoading ? (isSignUp ? "Signing up..." : "Logging in...") : isSignUp ? "Sign Up" : "Login"}
                  </Button>

                  {!isSignUp && (
                    <div className="relative">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-white dark:bg-black px-2 text-muted-foreground">
                          atau
                        </span>
                      </div>
                    </div>
                  )}

                  {!isSignUp && (
                    <button
                      type="button"
                      className="w-full text-sm py-2 px-4 rounded-md border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors flex items-center justify-center gap-2 min-h-[44px]"
                      onClick={goToMagicLink}
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      Login dengan Magic Link
                    </button>
                  )}

                  <div className="text-center text-sm">
                    {isSignUp ? (
                      <>
                        Already have an account?{" "}
                        <button
                          type="button"
                          className="underline hover:text-blue-600 py-2 px-1 -mx-1 min-h-[44px] inline-flex items-center"
                          onClick={switchMode}
                        >
                          Log In
                        </button>
                      </>
                    ) : (
                      <>
                        Don't have an account?{" "}
                        <button
                          type="button"
                          className="underline hover:text-blue-600 py-2 px-1 -mx-1 min-h-[44px] inline-flex items-center"
                          onClick={switchMode}
                        >
                          Sign Up
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </form>
        )}
      </div>
    </>
  );
};

export default Auth;
