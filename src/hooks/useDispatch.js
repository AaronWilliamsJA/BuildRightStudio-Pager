import { useWebSocket } from "./useWebSocket";

export const useDispatch = () => {
  const {
    handleSendMessage,
    handleCallAlert,
    handleBroadcast,
    callCooldown,
    broadcastCooldown,
    selectedUser,
    setSelectedUser,
    messages,
    wsRef,
    acknowledgedAlerts,
    handleAcknowledgeAlert
  } = useWebSocket();

  return {
    handleSendMessage,
    handleCallAlert,
    handleBroadcast,
    callCooldown,
    broadcastCooldown,
    selectedUser,
    setSelectedUser,
    messages,
    wsRef,
    acknowledgedAlerts,
    handleAcknowledgeAlert
  };
};
