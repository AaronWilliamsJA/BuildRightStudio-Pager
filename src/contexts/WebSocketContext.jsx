import React, { createContext, useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../hooks/useAuth";
import { WS_URL } from "../utils/constants";
import { playSound } from "../utils/helpers";
import { 
  formatCallAlert, 
  formatBroadcast, 
  formatMessage, 
  formatStatusUpdate, 
  formatTyping 
} from "../services/websocketService";
import { fetchMessages } from "../services/dispatchService";

export const WebSocketContext = createContext(null);

export const WebSocketProvider = ({ children }) => {
  const { auth, addToast } = useAuth();
  const [ws, setWs] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState({});
  const [selectedUser, setSelectedUser] = useState(null);
  const [myStatus, setMyStatus] = useState("available");
  
  // Connection states: CONNECTING, CONNECTED, AUTHENTICATING, AUTHENTICATED, RECONNECTING, DISCONNECTED
  const [connState, setConnState] = useState("DISCONNECTED");
  const transitionTo = useCallback((newState) => {
    setConnState(newState);
    console.log(`[WebSocket] State transition: -> ${newState}`);
  }, []);

  // Cooldown & Rate Limiting states
  const [callCooldown, setCallCooldown] = useState(0);
  const [broadcastCooldown, setBroadcastCooldown] = useState(0);
  const [acknowledgedAlerts, setAcknowledgedAlerts] = useState({});
  const lastSentTimesRef = useRef([]);

  const wsRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);
  const heartbeatIntervalRef = useRef(null);
  const hasShownConnectionErrorRef = useRef(false);

  // Keep references to auth token/username for connection retries
  const tokenRef = useRef(null);
  const usernameRef = useRef(null);

  useEffect(() => {
    if (auth) {
      tokenRef.current = auth.access_token;
      usernameRef.current = auth.username;
    } else {
      tokenRef.current = null;
      usernameRef.current = null;
      // Clean up connection on logout
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWs(null);
      setMessages([]);
      setSelectedUser(null);
      setMyStatus("available");
      setTypingUsers({});
      setAcknowledgedAlerts({});
      transitionTo("DISCONNECTED");
      hasShownConnectionErrorRef.current = false;
      
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      reconnectAttemptsRef.current = 0;
    }
  }, [auth, transitionTo]);

  // Tick down button cooldowns
  useEffect(() => {
    const timer = setInterval(() => {
      setCallCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setBroadcastCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const connectWebSocket = useCallback((token, currentUsername) => {
    // Clear any pending reconnect timers
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);

    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.CONNECTING || wsRef.current.readyState === WebSocket.OPEN) {
        return;
      }
      try {
        wsRef.current.close();
      } catch (e) {}
    }

    // Resolve Priority 1: Session Tracking
    let deviceId = localStorage.getItem("brs_device_id");
    if (!deviceId) {
      deviceId = 'did_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      localStorage.setItem("brs_device_id", deviceId);
    }

    let sessionId = sessionStorage.getItem("brs_session_id");
    if (!sessionId) {
      sessionId = 'sid_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      sessionStorage.setItem("brs_session_id", sessionId);
    }

    const connectionId = 'cid_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    const wsUrl = WS_URL;
    transitionTo("CONNECTING");
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;
    setWs(socket);

    socket.onopen = () => {
      transitionTo("CONNECTED");
      transitionTo("AUTHENTICATING");
      // Send token and session parameters in pre-auth payload
      socket.send(JSON.stringify({ token, sessionId, deviceId, connectionId }));

      // Setup Heartbeat system (Ping every 30s)
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "ping" }));
        }
      }, 30000);
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        
        // Handle heartbeats silently
        if (msg.type === "pong") return;

        if (msg.type === "authenticated") {
          transitionTo("AUTHENTICATED");
          reconnectAttemptsRef.current = 0;
          hasShownConnectionErrorRef.current = false;
          
          // Fetch historical messages from decoupled service layer
          fetchMessages()
            .then((data) => {
              if (data && data.messages) {
                setMessages(data.messages);
              }
            })
            .catch((err) => console.error("Error fetching message history:", err));
        } else if (msg.type === "active_users") {
          setActiveUsers(msg.users);
        } else if (msg.type === "user_join" || msg.type === "user_left") {
          setMessages((prev) => [...prev, msg]);
          const currentUsernameVal = usernameRef.current;
          
          if (msg.type === "user_join") {
            if (msg.username !== currentUsernameVal) {
              addToast("success", "User Joined", `${msg.username} has joined dispatch`, "RiUserAddLine");
            }
            setActiveUsers((prev) => {
              const username = msg.username;
              const exists = prev.some((u) => (typeof u === "string" ? u : u.username) === username);
              if (exists) {
                return prev.map((u) => {
                  const uName = typeof u === "string" ? u : u.username;
                  if (uName === username) {
                    return { username, role: msg.role || "Field Responder", status: msg.status || "available" };
                  }
                  return u;
                });
              }
              return [...prev, { username, role: msg.role || "Field Responder", status: msg.status || "available" }];
            });
          } else {
            if (msg.username !== currentUsernameVal) {
              addToast("destructive", "User Left", `${msg.username} has left dispatch`, "RiUserSharedLine");
            }
            setActiveUsers((prev) => prev.filter((u) => (typeof u === "string" ? u : u.username) !== msg.username));
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[msg.username];
              return next;
            });
          }
        } else if (msg.type === "status_update") {
          setActiveUsers((prev) => {
            return prev.map((u) => {
              const username = typeof u === "string" ? u : u.username;
              if (username === msg.username) {
                return typeof u === "string"
                  ? { username, role: "Field Responder", status: msg.status }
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
        } else if (msg.type === "call_alert" || msg.type === "call_initiated") {
          playSound();
          setMessages((prev) => [...prev, msg]);
          const caller = msg.caller || msg.sender;
          if (caller !== usernameRef.current) {
            addToast("destructive", "🚨 Emergency Call", `Emergency voice alert triggered by ${caller}`, "RiVolumeUpLine");
          }
        } else if (msg.type === "broadcast") {
          playSound();
          setMessages((prev) => [...prev, msg]);
          if (msg.sender !== usernameRef.current) {
            addToast("warning", "📢 Broadcast Alert", msg.content, "RiAlertFill");
          }
        } else if (msg.type === "dm") {
          playSound();
          setMessages((prev) => [...prev, msg]);
          if (msg.sender !== usernameRef.current) {
            addToast("info", `💬 DM from ${msg.sender}`, msg.content, "RiMessage3Line");
          }
        } else if (msg.type === "error") {
          addToast("error", "Server Error", msg.message || "An unexpected error occurred");
        } else {
          setMessages((prev) => [...prev, msg]);
          if (msg.type === "channel_msg" && msg.sender !== usernameRef.current) {
            addToast("primary", `Message from ${msg.sender}`, msg.content, "RiMessage3Line");
          }
        }
      } catch (e) {
        console.error("Error parsing socket frame:", e);
      }
    };

    socket.onclose = (event) => {
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      
      // If manually closed or token is gone, don't auto-reconnect
      if (event.wasClean || !tokenRef.current) {
        transitionTo("DISCONNECTED");
        return;
      }

      // Reconnection with backoff retry
      const attempt = reconnectAttemptsRef.current;
      if (attempt >= 10) {
        transitionTo("DISCONNECTED");
        if (!hasShownConnectionErrorRef.current) {
          addToast("error", "Connection Failed", "Unable to connect to server. Please try again later.", "RiAlertFill");
          hasShownConnectionErrorRef.current = true;
        }
        return;
      }

      // Calculate exponential backoff up to 30 seconds
      const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
      reconnectAttemptsRef.current += 1;
      
      transitionTo("RECONNECTING");
      console.log(`[WebSocket] Reconnect attempt ${attempt + 1} scheduled in ${delay}ms`);

      reconnectTimeoutRef.current = setTimeout(() => {
        connectWebSocket(tokenRef.current, usernameRef.current);
      }, delay);
    };

    socket.onerror = () => {
      if (!hasShownConnectionErrorRef.current) {
        addToast("error", "Connection Error", "WebSocket connection error occurred", "RiAlertFill");
        hasShownConnectionErrorRef.current = true;
      }
    };
  }, [addToast, transitionTo]);

  // Handle actions
  const handleSendMessage = useCallback((inputVal) => {
    if (!inputVal.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    // Rate Limiting check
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
  }, [selectedUser, addToast]);

  const handleCallAlert = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (callCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${callCooldown}s before triggering another voice call alert.`, "RiAlertFill");
      return;
    }
    setCallCooldown(5);

    const targets = selectedUser ? [selectedUser] : [];
    wsRef.current.send(formatCallAlert(targets, selectedUser));
  }, [selectedUser, callCooldown, addToast]);

  const handleBroadcast = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (broadcastCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${broadcastCooldown}s before triggering another broadcast alert.`, "RiAlertFill");
      return;
    }
    setBroadcastCooldown(5);

    wsRef.current.send(formatBroadcast(usernameRef.current));
  }, [broadcastCooldown, addToast]);

  const handleStatusChange = useCallback((newStatus) => {
    setMyStatus(newStatus);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(formatStatusUpdate(newStatus));
    }
  }, []);

  const sendTypingNotification = useCallback((isTyping) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(formatTyping(isTyping));
    }
  }, []);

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
  }, []);

  // Automatic connection trigger on auth status change
  useEffect(() => {
    if (auth) {
      connectWebSocket(auth.access_token, auth.username);
    }
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [auth, connectWebSocket]);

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
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
};
