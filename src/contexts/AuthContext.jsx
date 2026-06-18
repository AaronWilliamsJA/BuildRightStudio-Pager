import React, { createContext, useState, useEffect, useCallback } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { login, register, loginWithGoogleToken } from "../services/authService";
import { fetchUsers } from "../services/userService";

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [auth, setAuth] = useState(() => {
    const saved = localStorage.getItem("brs_auth");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return null;
      }
    }
    return null;
  });
  const [toasts, setToasts] = useState([]);
  const [users, setUsers] = useState([]);

  // Persist session
  useEffect(() => {
    if (auth) {
      localStorage.setItem("brs_auth", JSON.stringify(auth));
    } else {
      localStorage.removeItem("brs_auth");
    }
  }, [auth]);

  const addToast = useCallback((type, title, description, iconName = "RiAlertFill", duration = 5000) => {
    const id = Date.now() + Math.random().toString();
    setToasts((prev) => [...prev, { id, type, title, description, iconName }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);
  const [loginData, setLoginData] = useState({
    username: "",
    password: "",
    confirmPassword: "",
    email: "",
    role: "Field Responder",
    admin_code: "",
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [registrationPending, setRegistrationPending] = useState(false);
  const [registrationUsername, setRegistrationUsername] = useState(null);

  // Load initial users list
  useEffect(() => {
    fetchUsers()
      .then((data) => setUsers(data))
      .catch((e) => console.error("Failed to fetch registered users list:", e));
  }, []);

  const loginWithGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        const data = await loginWithGoogleToken(tokenResponse.access_token);
        setAuth(data);
        addToast("success", "Google Login Succeeded", `Welcome back, ${data.username}`);
      } catch (e) {
        addToast("error", "Google Login Failed", e.message || "Authentication error");
      }
    },
  });

  const handleLocalSubmit = async (e) => {
    if (e) e.preventDefault();
    const isReg = isRegistering;

    if (isReg) {
      if (!loginData.email) {
        addToast("error", "Validation Error", "Email is required for registration.");
        return;
      }
      if (loginData.password !== loginData.confirmPassword) {
        addToast("error", "Validation Error", "Passwords do not match.");
        return;
      }
    }

    try {
      if (isReg) {
        const data = await register(
          loginData.username,
          loginData.email,
          loginData.password,
          loginData.role,
          loginData.admin_code
        );
        setRegistrationUsername(data.username || loginData.username);
        setRegistrationPending(true);
        addToast("success", "Registration Succeeded", "Please verify your email address.");
      } else {
        const data = await login(loginData.username, loginData.password);
        setAuth(data);
        addToast("success", "Login Succeeded", `Welcome back, ${data.username}`);
      }
    } catch (e) {
      addToast("error", "Request failed", e.message);
    }
  };

  const handleLogout = (wsRef, setMessages, setSelectedUser, setView, setMyStatus, setTypingUsers, setIsTypingSent, typingTimeoutRef) => {
    if (wsRef && wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }
    setAuth(null);
    if (setMessages) setMessages([]);
    if (setSelectedUser) setSelectedUser(null);
    if (setView) setView("home");
    if (setMyStatus) setMyStatus("available");
    if (setTypingUsers) setTypingUsers({});
    if (setIsTypingSent) setIsTypingSent(false);
    if (typingTimeoutRef && typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        auth,
        setAuth,
        users,
        setUsers,
        loginData,
        setLoginData,
        isRegistering,
        setIsRegistering,
        showPassword,
        setShowPassword,
        registrationPending,
        setRegistrationPending,
        registrationUsername,
        setRegistrationUsername,
        loginWithGoogle,
        handleLocalSubmit,
        handleLogout,
        toasts,
        addToast,
        setToasts,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
