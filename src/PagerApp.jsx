import React, { useState } from "react";
import { AuthProvider } from "./contexts/AuthContext";
import { WebSocketProvider } from "./contexts/WebSocketContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./hooks/useAuth";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DispatchPage } from "./pages/DispatchPage";
import { StatusPage } from "./pages/StatusPage";

function PagerAppContent() {
  const { auth } = useAuth();
  const [view, setView] = useState("home"); // home, docs, about, login, register

  if (!auth) {
    if (view === "login") {
      return <LoginPage setView={setView} />;
    }
    if (view === "register") {
      return <RegisterPage setView={setView} />;
    }
    return <HomePage view={view} setView={setView} />;
  }

  return <DispatchPage setView={setView} />;
}

export default function PagerApp() {
  const isStatusRoute = window.location.pathname === "/status";
  
  if (isStatusRoute) {
    return <StatusPage />;
  }

  return (
    <AuthProvider>
      <WebSocketProvider>
        <ThemeProvider>
          <PagerAppContent />
        </ThemeProvider>
      </WebSocketProvider>
    </AuthProvider>
  );
}
