import React, { createContext, useEffect, useCallback } from "react";
import { useAuth } from "../hooks/useAuth";
import { useConnectionManager } from "./websocket/ConnectionManager";
import { usePresenceManager } from "./websocket/PresenceManager";
import { useAlertManager } from "./websocket/AlertManager";
import { useMessageManager } from "./websocket/MessageManager";
import { fetchMessages } from "../services/dispatchService";

export const WebSocketContext = createContext(null);

export const WebSocketProvider = ({ children }) => {
  const { auth, addToast, handleLogout } = useAuth();
  const [lastSessionUpdate, setLastSessionUpdate] = React.useState(null);

  const connection = useConnectionManager(addToast);
  const { ws, connState, connectWebSocket, disconnect, wsRef, tokenRef, usernameRef } = connection;

  const messageManager = useMessageManager(auth?.username, addToast, wsRef);
  const { messages, setMessages, selectedUser, setSelectedUser, handleSendMessage, handleMessageRecv, resetMessages } = messageManager;

  const presenceManager = usePresenceManager(auth?.username, addToast, wsRef);
  const { activeUsers, typingUsers, setTypingUsers, myStatus, setMyStatus, handleStatusChange, sendTypingNotification, handlePresenceMessage, resetPresence } = presenceManager;

  const alertManager = useAlertManager(auth?.username, addToast, wsRef, selectedUser);
  const { callCooldown, broadcastCooldown, acknowledgedAlerts, handleCallAlert, handleBroadcast, handleAcknowledgeAlert, handleAlertMessage, resetAlerts } = alertManager;

  const handleMessage = useCallback((msg) => {
    const currentUsername = usernameRef.current;

    if (msg.type === "authenticated") {
      fetchMessages()
        .then((data) => {
          if (data && data.messages) {
            setMessages(data.messages);
          }
        })
        .catch((err) => console.error("Error fetching message history:", err));
    } else if (
      msg.type === "active_users" || 
      msg.type === "user_join" || 
      msg.type === "user_left" || 
      msg.type === "status_update" || 
      msg.type === "typing"
    ) {
      handlePresenceMessage(msg, currentUsername);
      
      if (msg.type === "user_join" || msg.type === "user_left") {
        setMessages((prev) => {
          const isDuplicate = prev.some((m) => m.timestamp === msg.timestamp && m.username === msg.username && m.type === msg.type);
          if (isDuplicate) return prev;
          return [...prev, msg];
        });
      }
    } else if (
      msg.type === "call_alert" || 
      msg.type === "call_initiated" || 
      msg.type === "broadcast"
    ) {
      handleAlertMessage(msg, currentUsername);
      setMessages((prev) => [...prev, msg]);
    } else if (msg.type === "dm") {
      handleMessageRecv(msg, currentUsername);
    } else if (msg.type === "error") {
      addToast("error", "Server Error", msg.message || "An unexpected error occurred");
      if (msg.message === "Invalid token" || msg.message === "Session replaced by new connection") {
        handleLogout(wsRef, setMessages, setSelectedUser, null, setMyStatus, setTypingUsers, null, null);
      }
    } else if (msg.type === "session_update") {
      console.log(`[WebSocket] Session update: ${msg.username} ${msg.action}`);
      setLastSessionUpdate(msg);
    } else {
      setMessages((prev) => [...prev, msg]);
      if (msg.type === "channel_msg" && msg.sender !== currentUsername) {
        addToast("primary", `Message from ${msg.sender}`, msg.content, "RiMessage3Line");
      }
    }
  }, [
    usernameRef,
    setMessages,
    handlePresenceMessage,
    handleAlertMessage,
    handleMessageRecv,
    addToast,
    handleLogout,
    wsRef,
    setSelectedUser,
    setMyStatus,
    setTypingUsers
  ]);

  useEffect(() => {
    if (auth) {
      tokenRef.current = auth.access_token;
      usernameRef.current = auth.username;
      connectWebSocket(auth.access_token, auth.username, handleMessage);
    } else {
      disconnect();
      resetMessages();
      resetPresence();
      resetAlerts();
    }
  }, [auth, connectWebSocket, disconnect, handleMessage, resetMessages, resetPresence, resetAlerts, tokenRef, usernameRef]);

  return (
    <WebSocketContext.Provider
      value={{
        ws,
        activeUsers,
        messages,
        setMessages,
        typingUsers,
        setTypingUsers,
        selectedUser,
        setSelectedUser,
        myStatus,
        setMyStatus,
        callCooldown,
        broadcastCooldown,
        connectWebSocket,
        handleSendMessage,
        handleCallAlert,
        handleBroadcast,
        handleStatusChange,
        sendTypingNotification,
        wsRef,
        acknowledgedAlerts,
        handleAcknowledgeAlert,
        connState,
        lastSessionUpdate,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
};
