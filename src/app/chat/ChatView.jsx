import React, { useEffect, useMemo } from "react";
import { Hash, Siren } from "lucide-react";
import { channelKey, dmKey, useStore } from "../../contexts/AppStore";
import { Avatar, Button } from "../../components/ui/primitives";
import { displayName, isAdmin, STATUS_META } from "../../lib/format";
import { AppHeader } from "../AppHeader";
import { useUI } from "../UIContext";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";

export function ChatView({ target, membersOpen, onToggleMembers }) {
  const { state, sendMessage, retryMessage, setTyping, setView, loadOlder } = useStore();
  const { openPageComposer, openProfile } = useUI();
  const key = target.type === "dm" ? dmKey(target.id) : channelKey(target.id);
  const bucket = state.messages[key];
  const channel = target.type === "channel" ? state.channels.find((c) => c.id === target.id) : null;
  const peer = target.type === "dm" ? state.users[target.id] : null;

  useEffect(() => {
    setView(key);
    const onVisible = () => document.visibilityState === "visible" && setView(key);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      setView(null);
    };
  }, [key, setView]);

  const typingUsers = useMemo(() => {
    const bucketTyping = state.typing[key] || {};
    return Object.keys(bucketTyping)
      .filter((id) => id !== state.me?.id && bucketTyping[id] > Date.now())
      .map((id) => state.users[id])
      .filter(Boolean);
  }, [state.typing, key, state.me, state.users]);

  const title = target.type === "dm" ? displayName(peer) : channel?.name || "channel";
  const intro = (
    <div className="px-5 pb-4 pt-10">
      {target.type === "dm" ? (
        <>
          <Avatar user={peer} size={72} />
          <h2 className="mt-3 text-2xl font-bold text-white">{displayName(peer)}</h2>
          <p className="mt-1 text-sm text-zinc-400">This is the beginning of your direct messages with <strong className="text-zinc-200">@{peer?.username}</strong>.</p>
        </>
      ) : (
        <>
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.06]">
            <Hash className="h-8 w-8 text-zinc-300" />
          </div>
          <h2 className="mt-3 text-2xl font-bold text-white">Welcome to #{channel?.name}</h2>
          <p className="mt-1 text-sm text-zinc-400">{channel?.topic || "This is the start of the channel."}</p>
        </>
      )}
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppHeader
        showMembersToggle={target.type === "channel"}
        membersOpen={membersOpen}
        onToggleMembers={onToggleMembers}
        actions={target.type === "dm" && peer ? (
          <Button size="sm" variant="danger" icon={Siren} onClick={() => openPageComposer({ targetIds: [peer.id], kind: "emergency" })}>
            <span className="hidden sm:inline">Page {displayName(peer)}</span>
            <span className="sm:hidden">Page</span>
          </Button>
        ) : null}
      >
        {target.type === "dm" ? (
          <button type="button" onClick={() => peer && openProfile(peer.id)} className="flex min-w-0 items-center gap-2.5">
            <Avatar user={peer} size={28} />
            <span className="truncate text-[15px] font-semibold text-white">{title}</span>
            <span className="hidden truncate text-xs text-zinc-500 sm:inline">
              {peer?.online ? STATUS_META[peer.status || "available"].label : "Offline"}
            </span>
          </button>
        ) : (
          <>
            <Hash className="h-5 w-5 shrink-0 text-zinc-500" />
            <span className="truncate text-[15px] font-semibold text-white">{title}</span>
            {channel?.topic && <span className="hidden truncate border-l border-white/10 pl-3 text-xs text-zinc-500 md:inline">{channel.topic}</span>}
          </>
        )}
      </AppHeader>

      <MessageList
        bucket={bucket}
        users={state.users}
        meId={state.me?.id}
        canModerate={isAdmin(state.me)}
        onLoadOlder={() => loadOlder(key)}
        onRetry={(msg) => retryMessage(target, msg)}
        onOpenProfile={openProfile}
        intro={intro}
      />

      <Composer
        placeholder={target.type === "dm" ? `Message @${peer?.username || "user"}` : `Message #${channel?.name || "channel"}`}
        onSend={(text) => sendMessage(target, text)}
        onTyping={(typing) => setTyping(target, typing)}
        typingUsers={typingUsers}
        connected={state.status === "ready"}
      />
    </div>
  );
}
