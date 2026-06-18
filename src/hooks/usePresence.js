import { useWebSocket } from "./useWebSocket";

export const usePresence = () => {
  const {
    activeUsers,
    typingUsers,
    sendTypingNotification,
    myStatus,
    handleStatusChange
  } = useWebSocket();

  return {
    activeUsers,
    typingUsers,
    sendTypingNotification,
    myStatus,
    handleStatusChange
  };
};
