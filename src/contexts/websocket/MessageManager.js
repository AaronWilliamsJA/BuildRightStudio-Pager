import { useState, useCallback, useRef } from "react";
import { formatMessage } from "../../services/websocketService";
import { playSound } from "../../utils/helpers";

export const useMessageManager = (username, addToast, wsRef) => {
  const [messages, setMessages] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const lastSentTimesRef = useRef([]);

  const handleSendMessage = useCallback((inputVal) => {
    if (!inputVal.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    const now = Date.now();
    lastSentTimesRef.current = lastSentTimesRef.current.filter((t) => now - t < 3000);
    if (lastSentTimesRef.current.length >= 4) {
      addToast("warning", "Rate Limit Exceeded", "You are sending messages too fast. Please slow down.", "RiAlertFill");
      return;
    }
    lastSentTimesRef.current.push(now);

    const type = selectedUser ? "dm" : "channel_msg";
    wsRef.current.send(
      formatMessage(type, inputVal, { target: selectedUser })
    );
  }, [selectedUser, addToast, wsRef]);

  const handleMessageRecv = useCallback((msg, currentUsername) => {
    setMessages((prev) => {
      const isDuplicate = msg.id 
        ? prev.some((m) => m.id === msg.id) 
        : prev.some((m) => m.timestamp === msg.timestamp && m.sender === msg.sender && m.content === msg.content);
        
      if (isDuplicate) return prev;
      return [...prev, msg];
    });

    if (msg.type === "dm") {
      playSound();
      if (msg.sender !== currentUsername) {
        addToast("info", `💬 DM from ${msg.sender}`, msg.content, "RiMessage3Line");
      }
    } else if (msg.type === "channel_msg") {
      if (msg.sender !== currentUsername) {
        addToast("primary", `Message from ${msg.sender}`, msg.content, "RiMessage3Line");
      }
    }
  }, [addToast]);

  const resetMessages = useCallback(() => {
    setMessages([]);
    setSelectedUser(null);
  }, []);

  return {
    messages,
    setMessages,
    selectedUser,
    setSelectedUser,
    handleSendMessage,
    handleMessageRecv,
    resetMessages,
  };
};
