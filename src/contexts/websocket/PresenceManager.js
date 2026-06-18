import { useState, useCallback } from "react";
import { formatTyping, formatStatusUpdate } from "../../services/websocketService";

export const usePresenceManager = (username, addToast, wsRef) => {
  const [activeUsers, setActiveUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [myStatus, setMyStatus] = useState("available");

  const handleStatusChange = useCallback((newStatus) => {
    setMyStatus(newStatus);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(formatStatusUpdate(newStatus));
    }
  }, [wsRef]);

  const sendTypingNotification = useCallback((isTyping) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(formatTyping(isTyping));
    }
  }, [wsRef]);

  const handlePresenceMessage = useCallback((msg, currentUsername) => {
    if (msg.type === "active_users") {
      setActiveUsers(msg.users);
    } else if (msg.type === "user_join") {
      if (msg.username !== currentUsername) {
        addToast("success", "User Joined", `${msg.username} has joined dispatch`, "RiUserAddLine");
      }
      setActiveUsers((prev) => {
        const exists = prev.some((u) => (typeof u === "string" ? u : u.username) === msg.username);
        if (exists) {
          return prev.map((u) => {
            const uName = typeof u === "string" ? u : u.username;
            if (uName === msg.username) {
              return { username: msg.username, role: msg.role || "Field Responder", status: msg.status || "available" };
            }
            return u;
          });
        }
        return [...prev, { username: msg.username, role: msg.role || "Field Responder", status: msg.status || "available" }];
      });
    } else if (msg.type === "user_left") {
      if (msg.username !== currentUsername) {
        addToast("destructive", "User Left", `${msg.username} has left dispatch`, "RiUserSharedLine");
      }
      setActiveUsers((prev) => prev.filter((u) => (typeof u === "string" ? u : u.username) !== msg.username));
      setTypingUsers((prev) => {
        const next = { ...prev };
        delete next[msg.username];
        return next;
      });
    } else if (msg.type === "status_update") {
      setActiveUsers((prev) => {
        return prev.map((u) => {
          const uName = typeof u === "string" ? u : u.username;
          if (uName === msg.username) {
            return typeof u === "string"
              ? { username: msg.username, role: "Field Responder", status: msg.status }
              : { ...u, status: msg.status };
          }
          return u;
        });
      });
    } else if (msg.type === "typing") {
      setTypingUsers((prev) => ({
        ...prev,
        [msg.username]: msg.typing,
      }));
    }
  }, [addToast]);

  const resetPresence = useCallback(() => {
    setActiveUsers([]);
    setTypingUsers({});
    setMyStatus("available");
  }, []);

  return {
    activeUsers,
    setActiveUsers,
    typingUsers,
    setTypingUsers,
    myStatus,
    setMyStatus,
    handleStatusChange,
    sendTypingNotification,
    handlePresenceMessage,
    resetPresence,
  };
};
