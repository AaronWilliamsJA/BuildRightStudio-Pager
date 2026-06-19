import { apiClient } from "./apiClient";
import { formatCallAlert, formatBroadcast } from "./websocketService";

export const fetchMessages = async () => {
  const res = await apiClient.get("/messages");
  if (!res.ok) {
    throw new Error(`Failed to fetch messages: ${res.statusText}`);
  }
  return res.json();
};

export const sendCallAlert = (ws, targets, selectedUser) => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(formatCallAlert(targets, selectedUser));
    return true;
  }
  return false;
};

export const sendBroadcast = (ws, username) => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(formatBroadcast(username));
    return true;
  }
  return false;
};
