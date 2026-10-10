import React, { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { StoreProvider } from "./contexts/AppStore";
import { SessionProvider, useSession } from "./contexts/SessionContext";
import { ToastProvider } from "./contexts/ToastContext";
import { VoiceProvider } from "./contexts/VoiceContext";
import { Spinner } from "./components/ui/primitives";

const named = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const HomePage = named(() => import("./pages/HomePage"), "HomePage");
const LoginPage = named(() => import("./pages/LoginPage"), "LoginPage");
const RegisterPage = named(() => import("./pages/RegisterPage"), "RegisterPage");
const ForgotPasswordPage = named(() => import("./pages/AccountRecovery"), "ForgotPasswordPage");
const ResetPasswordPage = named(() => import("./pages/AccountRecovery"), "ResetPasswordPage");
const VerifyEmailPage = named(() => import("./pages/AccountRecovery"), "VerifyEmailPage");
const AppShell = lazy(() => import("./app/AppShell").then((m) => ({ default: m.AppShell })));
const StatusPage = lazy(() => import("./pages/StatusPage").then((m) => ({ default: m.StatusPage })));

function Fallback() {
  return (
    <div className="flex h-[100dvh] items-center justify-center bg-[#0b0b0e]">
      <Spinner className="h-7 w-7" />
    </div>
  );
}

function RequireAuth({ children }) {
  const { isAuthenticated } = useSession();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function GuestOnly({ children }) {
  const { isAuthenticated } = useSession();
  return isAuthenticated ? <Navigate to="/app" replace /> : children;
}

function AppRoutes() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route path="/" element={<GuestOnly><HomePage /></GuestOnly>} />
        <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/app/*" element={<RequireAuth><AppShell /></RequireAuth>} />
        <Route path="/dispatch/*" element={<Navigate to="/app" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  // Old links pointed at /status without the hash router.
  if (window.location.pathname === "/status" && !window.location.hash) {
    window.location.replace("/#/status");
    return null;
  }
  return (
    <HashRouter>
      <ToastProvider>
        <SessionProvider>
          <StoreProvider>
            <VoiceProvider>
              <AppRoutes />
            </VoiceProvider>
          </StoreProvider>
        </SessionProvider>
      </ToastProvider>
    </HashRouter>
  );
}
