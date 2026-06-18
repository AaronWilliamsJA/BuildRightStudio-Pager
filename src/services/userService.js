import { BACKEND_URL } from "../utils/constants";

export const fetchUsers = async () => {
  const res = await fetch(`${BACKEND_URL}/users`);
  if (!res.ok) {
    throw new Error(`Failed to fetch users: ${res.statusText}`);
  }
  const data = await res.json();
  return data.users || [];
};
