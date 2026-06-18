import { useWebSocket } from "./useWebSocket";

export const useDispatch = () => {
  const {
    handleSendMessage,
    handleCallAlert,
    handleBroadcast,
    callCooldown,
    broadcastCooldown,
    selectedUser,
    setSelectedUser
  } = useWebSocket();

  return {
    handleSendMessage,
    handleCallAlert,
    handleBroadcast,
    callCooldown,
    broadcastCooldown,
    selectedUser,
    setSelectedUser
  };
};
