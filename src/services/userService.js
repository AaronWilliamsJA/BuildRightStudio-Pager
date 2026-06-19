import { apiClient } from "./apiClient";

export const fetchUsers = async () => {
  const res = await apiClient.get("/users");
  if (!res.ok) {
    throw new Error(`Failed to fetch users: ${res.statusText}`);
  }
  const data = await res.json();
  return data.users || [];
};
