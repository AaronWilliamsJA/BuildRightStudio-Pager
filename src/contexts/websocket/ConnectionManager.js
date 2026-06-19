import { useState, useRef, useCallback, useEffect } from "react";
import { WS_URL } from "../../utils/constants";

export const useConnectionManager = (addToast) => {
  const [ws, setWs] = useState(null);
  const [connState, setConnState] = useState("DISCONNECTED");
  const wsRef = useRef(null);
  
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);
  const heartbeatIntervalRef = useRef(null);
  const hasShownConnectionErrorRef = useRef(false);
  const lastPongRef = useRef(Date.now());
  
  const tokenRef = useRef(null);
  const usernameRef = useRef(null);

  const transitionTo = useCallback((newState) => {
    setConnState(newState);
    console.log(`[WebSocket] State transition: -> ${newState}`);
  }, []);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }
    setWs(null);
    transitionTo("DISCONNECTED");
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
    reconnectAttemptsRef.current = 0;
  }, [transitionTo]);

  const connectWebSocket = useCallback((token, currentUsername, onMessageRecv) => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);

    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.CONNECTING || wsRef.current.readyState === WebSocket.OPEN) {
        return;
      }
      try {
        wsRef.current.close();
      } catch (e) {}
    }

    tokenRef.current = token;
    usernameRef.current = currentUsername;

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

    transitionTo("CONNECTING");
    const socket = new WebSocket(WS_URL);
    wsRef.current = socket;
    setWs(socket);

    socket.onopen = () => {
      transitionTo("CONNECTED");
      transitionTo("AUTHENTICATING");
      socket.send(JSON.stringify({ token, sessionId, deviceId, connectionId }));

      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      lastPongRef.current = Date.now();
      heartbeatIntervalRef.current = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          if (Date.now() - lastPongRef.current > 60000) {
            console.warn("[WebSocket] Missed heartbeat pong. Closing connection.");
            socket.close();
            return;
          }
          socket.send(JSON.stringify({ type: "ping" }));
        }
      }, 30000);
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "pong") {
          lastPongRef.current = Date.now();
          return;
        }

        if (msg.type === "authenticated") {
          transitionTo("AUTHENTICATED");
          reconnectAttemptsRef.current = 0;
          hasShownConnectionErrorRef.current = false;
        }
        
        if (onMessageRecv) {
          onMessageRecv(msg);
        }
      } catch (e) {
        console.error("Error parsing socket frame:", e);
      }
    };

    socket.onclose = (event) => {
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);

      if (event.wasClean || !tokenRef.current) {
        transitionTo("DISCONNECTED");
        return;
      }

      const attempt = reconnectAttemptsRef.current;
      if (attempt >= 10) {
        transitionTo("DISCONNECTED");
        if (!hasShownConnectionErrorRef.current) {
          addToast("error", "Connection Failed", "Unable to connect to server. Please try again later.", "RiAlertFill");
          hasShownConnectionErrorRef.current = true;
        }
        return;
      }

      const delay = Math.min(1000 * Math.pow(2, attempt), 30000);
      reconnectAttemptsRef.current += 1;
      
      transitionTo("RECONNECTING");
      console.log(`[WebSocket] Reconnect attempt ${attempt + 1} scheduled in ${delay}ms`);

      reconnectTimeoutRef.current = setTimeout(() => {
        connectWebSocket(tokenRef.current, usernameRef.current, onMessageRecv);
      }, delay);
    };

    socket.onerror = () => {
      if (!hasShownConnectionErrorRef.current) {
        addToast("error", "Connection Error", "WebSocket connection error occurred", "RiAlertFill");
        hasShownConnectionErrorRef.current = true;
      }
    };
  }, [addToast, transitionTo]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch (e) {}
      }
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
    };
  }, []);

  return {
    ws,
    connState,
    connectWebSocket,
    disconnect,
    wsRef,
    tokenRef,
    usernameRef,
  };
};
