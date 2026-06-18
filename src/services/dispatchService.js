// Dispatch management services stub
import { formatCallAlert, formatBroadcast } from "./websocketService";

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
