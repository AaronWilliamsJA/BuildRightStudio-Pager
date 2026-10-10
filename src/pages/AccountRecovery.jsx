import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, MailCheck, XCircle } from "lucide-react";
import { useSession } from "../contexts/SessionContext";
import { AnimatedInput } from "../components/AnimatedLogin";
import { api } from "../lib/api";
import { getPasswordStrength } from "../utils/validators";
import { AuthLayout, FormError, PrimaryButton } from "./AuthLayout";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() }, { auth: false });
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout eyebrow="Account recovery" title="Reset your password" subtitle="We'll email you a link to choose a new one.">
      {sent ? (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-cyan-300" />
          <p className="text-sm text-slate-300">If an account uses <strong className="text-white">{email}</strong>, a reset link is on its way. It works once and expires in 1 hour.</p>
          <Link to="/login" className="inline-block text-sm text-cyan-300 hover:text-cyan-200">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <label htmlFor="forgot-email" className="text-sm font-medium text-slate-200">Email</label>
          <AnimatedInput id="forgot-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <FormError message={error} />
          <PrimaryButton loading={loading}>Send reset link →</PrimaryButton>
          <Link to="/login" className="text-sm text-slate-400 hover:text-cyan-300">Back to sign in</Link>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [error, setError] = useState(token ? "" : "This reset link is missing its token. Request a new one.");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const strength = getPasswordStrength(form.password);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (strength.score < 4) return setError("Use 8+ characters with an uppercase letter, a number and a symbol.");
    if (form.password !== form.confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: form.password }, { auth: false });
      setDone(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  return (
    <AuthLayout eyebrow="Account recovery" title="Choose a new password">
      {done ? (
        <div className="space-y-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />
          <p className="text-sm text-emerald-100">Password updated. Every device was signed out for safety. Taking you to sign in…</p>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <label htmlFor="reset-pass" className="text-sm font-medium text-slate-200">New password</label>
          <AnimatedInput id="reset-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          {form.password && <p className="text-xs text-slate-400">{strength.label} · 8+ chars, uppercase, number, symbol</p>}
          <label htmlFor="reset-confirm" className="text-sm font-medium text-slate-200">Confirm password</label>
          <AnimatedInput id="reset-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          <FormError message={error} />
          <PrimaryButton loading={loading} disabled={!token}>Update password →</PrimaryButton>
          <Link to="/forgot-password" className="text-sm text-slate-400 hover:text-cyan-300">Need a new link?</Link>
        </form>
      )}
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { verifyEmail } = useSession();
  const token = params.get("token") || "";
  const [state, setState] = useState(token ? "working" : "error");
  const [error, setError] = useState(token ? "" : "This verification link is incomplete.");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyEmail(token)
      .then(() => {
        setState("done");
        setTimeout(() => navigate("/app", { replace: true }), 1200);
      })
      .catch((err) => {
        setState("error");
        setError(err.message);
      });
  }, [token, verifyEmail, navigate]);

  return (
    <AuthLayout eyebrow="Email verification" title={state === "done" ? "You're verified" : state === "error" ? "Link didn't work" : "Verifying…"}>
      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
        {state === "working" && <Loader2 className="mx-auto h-10 w-10 animate-spin text-cyan-300" />}
        {state === "done" && <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />}
        {state === "error" && <XCircle className="mx-auto h-10 w-10 text-rose-300" />}
        <p className="text-sm text-slate-300">
          {state === "working" ? "Confirming your email address…" : state === "done" ? "Signing you in…" : error}
        </p>
        {state === "error" && <Link to="/login" className="inline-block text-sm text-cyan-300 hover:text-cyan-200">Go to sign in</Link>}
      </div>
    </AuthLayout>
  );
}
