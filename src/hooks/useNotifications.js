import { useAuth } from "./useAuth";

export const useNotifications = () => {
  const { toasts, addToast } = useAuth();
  return { toasts, addToast };
};
