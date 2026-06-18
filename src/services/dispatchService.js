// Dispatch management services stub
import { formatCallAlert, formatBroadcast } from "./websocketService";
import { BACKEND_URL } from "../utils/constants";

export const fetchMessages = async () => {
  const res = await fetch(`${BACKEND_URL}/messages`);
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
