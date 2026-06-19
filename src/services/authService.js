import { apiClient } from "./apiClient";

export const login = async (username, password) => {
  const res = await apiClient.post("/login", { username, password });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || `Login failed: ${res.statusText}`);
  }
  return res.json();
};

export const register = async (username, email, password, role, adminCode) => {
  const res = await apiClient.post("/register", {
    username,
    email,
    password,
    role,
    admin_code: adminCode,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || `Registration failed: ${res.statusText}`);
  }
  return res.json();
};

export const loginWithGoogleToken = async (accessToken) => {
  const res = await apiClient.post("/auth/google", { token: accessToken });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || `Google login failed: ${res.statusText}`);
  }
  return res.json();
};
