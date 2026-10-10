import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { useSession } from "../contexts/SessionContext";
import { AnimatedInput } from "../components/AnimatedLogin";
import { getPasswordStrength, isValidEmail } from "../utils/validators";
import { AuthLayout, FormError, GoogleButton, PrimaryButton } from "./AuthLayout";

const ROLES = ["Field Responder", "Radio Operator", "Supervisor", "Command Staff"];

export const RegisterPage = () => {
  const { register, config } = useSession();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "", role: "Field Responder", admin_code: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const strength = getPasswordStrength(form.password);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(form.username.trim())) return setError("Usernames are 3-32 characters: letters, numbers, dots, dashes and underscores.");
    if (!isValidEmail(form.email.trim())) return setError("Enter a valid email address.");
    if (strength.score < 4) return setError("Use 8+ characters with an uppercase letter, a number and a symbol.");
    if (form.password !== form.confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      const result = await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        admin_code: form.role === "Field Responder" ? undefined : form.admin_code,
      });
      if (result.status === "verification_required") setSentTo(result.email);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  if (sentTo) {
    return (
      <AuthLayout eyebrow="Almost there" title="Check your email" subtitle={`We sent a verification link to ${sentTo}.`}>
        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-md">
          <MailCheck className="mx-auto h-10 w-10 text-cyan-300" />
          <p className="text-sm text-slate-300">Open the link on this device and you'll be signed in automatically. It expires in 48 hours.</p>
          <Link to="/login" className="inline-block text-sm font-medium text-cyan-300 hover:text-cyan-200">Back to sign in</Link>
        </div>
      </AuthLayout>
    );
  }

  const roles = config?.admin_registration ? ROLES : ["Field Responder"];
  return (
    <AuthLayout eyebrow="Join dispatch" title="Create account" subtitle="Set up your pager profile.">
      <GoogleButton onError={setError} />
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div>
          <label htmlFor="reg-user" className="text-sm font-medium text-slate-200">Username</label>
          <div className="mt-1.5"><AnimatedInput id="reg-user" autoComplete="username" placeholder="e.g. aaron" value={form.username} onChange={set("username")} /></div>
        </div>
        <div>
          <label htmlFor="reg-email" className="text-sm font-medium text-slate-200">Email</label>
          <div className="mt-1.5"><AnimatedInput id="reg-email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={set("email")} /></div>
        </div>
        {roles.length > 1 && (
          <div>
            <label htmlFor="reg-role" className="text-sm font-medium text-slate-200">Role</label>
            <select id="reg-role" value={form.role} onChange={set("role")}
              className="mt-1.5 h-10 w-full rounded-md border-none bg-zinc-800 px-3 text-sm text-white shadow-[0px_0px_1px_1px_#404040] outline-none focus-visible:ring-2 focus-visible:ring-neutral-600">
              {roles.map((r) => <option key={r} value={r}>{r}{r !== "Field Responder" ? " (needs admin code)" : ""}</option>)}
            </select>
          </div>
        )}
        {form.role !== "Field Responder" && (
          <div>
            <label htmlFor="reg-code" className="text-sm font-medium text-slate-200">Admin passcode</label>
            <div className="mt-1.5"><AnimatedInput id="reg-code" type="password" autoComplete="off" value={form.admin_code} onChange={set("admin_code")} /></div>
          </div>
        )}
        <div>
          <label htmlFor="reg-pass" className="text-sm font-medium text-slate-200">Password</label>
          <div className="relative mt-1.5">
            <AnimatedInput id="reg-pass" type={show ? "text" : "password"} autoComplete="new-password" value={form.password} onChange={set("password")} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-white">
              {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {form.password && (
            <div className="mt-2">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className={`h-full transition-all ${strength.color}`} style={{ width: `${strength.percentage}%` }} /></div>
              <p className="mt-1 text-xs text-slate-400">{strength.label} · 8+ chars, uppercase, number, symbol</p>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="reg-confirm" className="text-sm font-medium text-slate-200">Confirm password</label>
          <div className="mt-1.5"><AnimatedInput id="reg-confirm" type={show ? "text" : "password"} autoComplete="new-password" value={form.confirm} onChange={set("confirm")} /></div>
        </div>
        <FormError message={error} />
        <PrimaryButton loading={loading}>Create account →</PrimaryButton>
      </form>
      <p className="mt-1 text-sm text-slate-400">
        Already have an account? <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">Sign in</Link>
      </p>
    </AuthLayout>
  );
};
