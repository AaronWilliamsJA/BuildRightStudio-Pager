import React from "react";
import { HashRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { WebSocketProvider } from "./contexts/WebSocketContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./hooks/useAuth";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DispatchPage } from "./pages/DispatchPage";
import { StatusPage } from "./pages/StatusPage";
import { useWebSocket } from "./hooks/useWebSocket";
import { RefreshCw } from "lucide-react";

// Route guard for authenticated users
function ProtectedRoute({ children }) {
  const { auth } = useAuth();
  if (!auth) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

// Redirect authenticated users away from auth pages
function GuestRoute({ children }) {
  const { auth } = useAuth();
  if (auth) {
    return <Navigate to="/dispatch" replace />;
  }
  return children;
}

// App content wrapper to check for initial websocket connect and render loading screen
function PagerAppContent() {
  const { auth } = useAuth();
  const { connState } = useWebSocket();

  // Show a global loading screen during initial websocket connect
  const isConnecting = auth && (connState === "CONNECTING" || connState === "AUTHENTICATING");

  if (isConnecting) {
    return (
      <div 
        className="min-h-screen flex flex-col items-center justify-center font-light text-white relative w-full"
        style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <RefreshCw className="h-10 w-10 text-cyan-400 animate-spin" />
          <h2 className="text-xl font-bold tracking-tight text-white mt-2">Connecting to Secure Coordinate Gateways...</h2>
          <p className="text-slate-400 text-xs max-w-xs leading-relaxed">
            Establishing cryptographically verified WebSocket tunnels...
          </p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<GuestRoute><HomePage /></GuestRoute>} />
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/status" element={<StatusPage />} />
      <Route path="/dispatch" element={<ProtectedRoute><DispatchPage /></ProtectedRoute>} />
      <Route path="/dispatch/admin" element={<ProtectedRoute><DispatchPage /></ProtectedRoute>} />
      <Route path="/dispatch/settings" element={<ProtectedRoute><DispatchPage /></ProtectedRoute>} />
      {/* Fallback to home */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function PagerApp() {
  const isLegacyStatusRoute = window.location.pathname === "/status";
  if (isLegacyStatusRoute) {
    return <StatusPage />;
  }

  return (
    <Router>
      <AuthProvider>
        <ThemeProvider>
          <WebSocketProvider>
            <PagerAppContent />
          </WebSocketProvider>
        </ThemeProvider>
      </AuthProvider>
    </Router>
  );
}
