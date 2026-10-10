import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { GoogleOAuthProvider, useGoogleLogin } from "@react-oauth/google";
import { BottomGradient, BoxReveal, DispatchOrbitDisplay, LoginRipple } from "../components/AnimatedLogin";
import { GOOGLE_CLIENT_ID } from "../lib/config";
import { useSession } from "../contexts/SessionContext";

export function AuthLayout({ eyebrow, title, subtitle, children }) {
  const navigate = useNavigate();
  return (
    <div
      className="relative flex min-h-[100dvh] w-full font-light"
      style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
    >
      <div className="absolute left-4 top-5 z-50 sm:left-6 md:left-12">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="group flex select-none items-center gap-2 rounded-full border border-white/10 bg-slate-950/40 px-4 py-2 text-xs font-semibold text-slate-300 shadow-lg backdrop-blur-lg transition-all hover:border-cyan-400/30 hover:text-cyan-300 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          <span>Home</span>
        </button>
      </div>
      <section className="flex min-h-[100dvh] w-full max-lg:justify-center">
        <div className="relative flex w-1/2 flex-col justify-center overflow-hidden max-lg:hidden" aria-hidden="true">
          <LoginRipple mainCircleSize={100} />
          <DispatchOrbitDisplay />
        </div>
        <div className="flex min-h-[100dvh] w-1/2 flex-col items-center justify-center px-8 pb-12 pt-24 max-lg:w-full max-lg:px-[7%]">
          <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-400/80">{eyebrow}</p>
            </BoxReveal>
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <h1 className="text-3xl font-bold text-white">{title}</h1>
            </BoxReveal>
            {subtitle && (
              <BoxReveal boxColor="#1e293b" duration={0.3} className="pb-2">
                <p className="max-w-sm text-sm text-slate-400">{subtitle}</p>
              </BoxReveal>
            )}
            {children}
          </div>
        </div>
      </section>
    </div>
  );
}

export function PrimaryButton({ children, loading, ...props }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="group/btn relative mt-1 block h-10 w-full rounded-md bg-gradient-to-br from-zinc-900 to-zinc-900 font-medium text-white shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:opacity-60"
      {...props}
    >
      {loading ? "Please wait…" : children}
      <BottomGradient />
    </button>
  );
}

export function FormError({ message }) {
  if (!message) return null;
  return <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{message}</p>;
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.6 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GoogleButtonInner({ onError }) {
  const { googleLogin } = useSession();
  const login = useGoogleLogin({
    onSuccess: async (response) => {
      try {
        await googleLogin(response.access_token);
      } catch (err) {
        onError(err.message);
      }
    },
    onError: () => onError("Google sign-in was cancelled or failed."),
  });
  return (
    <button
      type="button"
      onClick={() => login()}
      className="group/btn relative h-10 w-full rounded-md border border-white/20 bg-transparent text-sm font-medium text-white outline-none hover:bg-white/[0.03] focus-visible:ring-2 focus-visible:ring-cyan-400/60"
    >
      <span className="flex h-full w-full items-center justify-center gap-3">
        <GoogleIcon /> Continue with Google
      </span>
      <BottomGradient />
    </button>
  );
}

export function GoogleButton({ onError }) {
  const { config } = useSession();
  const clientId = config?.google_client_id || GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  return (
    <>
      <GoogleOAuthProvider clientId={clientId}>
        <GoogleButtonInner onError={onError} />
      </GoogleOAuthProvider>
      <div className="my-1 flex items-center gap-4">
        <div className="flex-1 border-t border-dashed border-slate-700" />
        <p className="text-xs font-medium text-slate-500">or</p>
        <div className="flex-1 border-t border-dashed border-slate-700" />
      </div>
    </>
  );
}
