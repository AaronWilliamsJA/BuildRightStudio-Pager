import React from "react";
import { List } from "react-window";
import { MessageItem } from "./MessageItem";

export const MessageList = React.memo(({
  listRef,
  height,
  width,
  messages,
  username,
  setSelectedUser,
  ws,
  getRowHeight,
  acknowledgedAlerts,
  handleAcknowledgeAlert
}) => {
  return (
    <List
      listRef={listRef}
      style={{ height: height - 48, width }}
      rowCount={messages.length}
      rowHeight={getRowHeight}
      rowComponent={MessageItem}
      rowProps={{
        messages,
        username,
        setSelectedUser,
        ws,
        acknowledgedAlerts,
        handleAcknowledgeAlert
      }}
      className="custom-scrollbar"
    />
  );
});

MessageList.displayName = "MessageList";
