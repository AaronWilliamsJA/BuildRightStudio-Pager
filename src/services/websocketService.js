export const formatMessage = (type, content, extra = {}) => {
  return JSON.stringify({
    type,
    content,
    ...extra
  });
};

export const formatDM = (target, content) => {
  return JSON.stringify({
    type: "dm",
    target,
    content
  });
};

export const formatCallAlert = (targets, selectedUser) => {
  return JSON.stringify({
    type: "call_alert",
    targets,
    content: selectedUser ? `Calling ${selectedUser}` : "General call alert"
  });
};

export const formatBroadcast = (username) => {
  return JSON.stringify({
    type: "broadcast",
    content: "ALERT: Broadcast message from " + username
  });
};

export const formatTyping = (isTyping) => {
  return JSON.stringify({
    type: "typing",
    typing: isTyping
  });
};

export const formatStatusUpdate = (status) => {
  return JSON.stringify({
    type: "status_update",
    status
  });
};
