import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useSession } from "../contexts/SessionContext";
import { AnimatedInput, BoxReveal } from "../components/AnimatedLogin";
import { AuthLayout, FormError, GoogleButton, PrimaryButton } from "./AuthLayout";
import { api } from "../lib/api";

export const LoginPage = () => {
  const { login, signOutReason } = useSession();
  const [form, setForm] = useState({ username: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState(signOutReason || "");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const verified = window.location.hash.includes("verified=1");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setCode("");
    setLoading(true);
    try {
      await login(form.username.trim(), form.password);
    } catch (err) {
      setError(err.message);
      setCode(err.code);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (!form.username.includes("@")) {
      setError("Enter your email address above, then tap resend.");
      return;
    }
    await api.post("/auth/resend-verification", { email: form.username.trim() }, { auth: false }).catch(() => {});
    setResent(true);
  };

  return (
    <AuthLayout eyebrow="Dispatch login" title="Welcome back" subtitle="Sign in with your username or email.">
      {verified && <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">Email verified. You can sign in now.</p>}
      <BoxReveal boxColor="#1e293b" duration={0.3} overflow="visible" width="100%">
        <GoogleButton onError={setError} />
      </BoxReveal>
      <form onSubmit={submit} className="flex flex-col gap-1" noValidate>
        <label htmlFor="login-user" className="text-sm font-medium leading-none text-slate-200">Username or email</label>
        <div className="mb-2 mt-1.5">
          <AnimatedInput id="login-user" type="text" autoComplete="username" placeholder="you or you@example.com" required
            value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </div>
        <div className="flex items-center justify-between">
          <label htmlFor="login-pass" className="text-sm font-medium leading-none text-slate-200">Password</label>
          <Link to="/forgot-password" className="text-xs text-slate-400 hover:text-cyan-300">Forgot password?</Link>
        </div>
        <div className="relative mb-2 mt-1.5">
          <AnimatedInput id="login-pass" type={show ? "text" : "password"} autoComplete="current-password" placeholder="Your password" required
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:text-white">
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
        <FormError message={error} />
        {code === "email_not_verified" && (
          <button type="button" onClick={resend} className="text-left text-xs text-cyan-300 hover:text-cyan-200">
            {resent ? "If that account needs verifying, a new link is on its way." : "Resend the verification email"}
          </button>
        )}
        <PrimaryButton loading={loading}>Sign in →</PrimaryButton>
      </form>
      <p className="mt-2 text-sm text-slate-400">
        New here? <Link to="/register" className="font-medium text-cyan-300 hover:text-cyan-200">Create an account</Link>
      </p>
    </AuthLayout>
  );
};
