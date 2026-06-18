import { useState, useEffect, useCallback } from "react";
import { playSound } from "../../utils/helpers";
import { formatCallAlert, formatBroadcast } from "../../services/websocketService";

export const useAlertManager = (username, addToast, wsRef, selectedUser) => {
  const [callCooldown, setCallCooldown] = useState(0);
  const [broadcastCooldown, setBroadcastCooldown] = useState(0);
  const [acknowledgedAlerts, setAcknowledgedAlerts] = useState({});

  useEffect(() => {
    const timer = setInterval(() => {
      setCallCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setBroadcastCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCallAlert = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (callCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${callCooldown}s before triggering another voice call alert.`, "RiAlertFill");
      return;
    }
    setCallCooldown(5);

    const targets = selectedUser ? [selectedUser] : [];
    wsRef.current.send(formatCallAlert(targets, selectedUser));
  }, [selectedUser, callCooldown, addToast, wsRef]);

  const handleBroadcast = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (broadcastCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${broadcastCooldown}s before triggering another broadcast alert.`, "RiAlertFill");
      return;
    }
    setBroadcastCooldown(5);

    wsRef.current.send(formatBroadcast(username));
  }, [username, broadcastCooldown, addToast, wsRef]);

  const handleAcknowledgeAlert = useCallback((message) => {
    if (!message || !message.timestamp) return;
    
    setAcknowledgedAlerts((prev) => ({
      ...prev,
      [message.timestamp]: true,
    }));

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const isCall = message.type !== "broadcast";
      const senderVal = message.caller || message.sender;
      
      if (isCall) {
        wsRef.current.send(JSON.stringify({
          type: "dm",
          target: senderVal,
          content: `👍 Acknowledged call alert from ${senderVal}`
        }));
      } else {
        wsRef.current.send(JSON.stringify({
          type: "channel_msg",
          content: `📢 Acknowledged broadcast alert: "${message.content}"`
        }));
      }
    }
  }, [wsRef]);

  const handleAlertMessage = useCallback((msg, currentUsername) => {
    if (msg.type === "call_alert" || msg.type === "call_initiated") {
      playSound();
      const caller = msg.caller || msg.sender;
      if (caller !== currentUsername) {
        addToast("destructive", "🚨 Emergency Call", `Emergency voice alert triggered by ${caller}`, "RiVolumeUpLine");
      }
    } else if (msg.type === "broadcast") {
      playSound();
      if (msg.sender !== currentUsername) {
        addToast("warning", "📢 Broadcast Alert", msg.content, "RiAlertFill");
      }
    }
  }, [addToast]);

  const resetAlerts = useCallback(() => {
    setAcknowledgedAlerts({});
    setCallCooldown(0);
    setBroadcastCooldown(0);
  }, []);

  return {
    callCooldown,
    broadcastCooldown,
    acknowledgedAlerts,
    setAcknowledgedAlerts,
    handleCallAlert,
    handleBroadcast,
    handleAcknowledgeAlert,
    handleAlertMessage,
    resetAlerts,
  };
};
