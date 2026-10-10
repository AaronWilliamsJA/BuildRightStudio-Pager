import React from "react";
import { useNavigate } from "react-router-dom";
import { MessageSquare, Siren, Volume2 } from "lucide-react";
import { useStore } from "../contexts/AppStore";
import { Avatar, Button, Modal } from "../components/ui/primitives";
import { cn } from "../lib/utils";
import { displayName, relativeTime, ROLE_STYLES, STATUS_META } from "../lib/format";
import { useUI } from "./UIContext";
import { UserPicker } from "./UserPicker";

export function ProfileModal() {
  const { profile, closeProfile, openPageComposer, openSettings } = useUI();
  const { state } = useStore();
  const navigate = useNavigate();
  const user = profile ? state.users[profile] : null;
  const isMe = user && user.id === state.me?.id;
  const voice = user ? state.voice[user.id] : null;
  const voiceChannel = voice ? state.channels.find((c) => c.id === voice.channel_id) : null;
  const status = user ? (user.online ? STATUS_META[user.status || "available"] : STATUS_META.offline) : null;

  return (
    <Modal open={Boolean(user)} onClose={closeProfile} size="sm">
      {user && (
        <div className="-mx-5 -mt-12">
          <div className="h-24 bg-gradient-to-br from-cyan-500/50 via-indigo-500/40 to-fuchsia-500/30" />
          <div className="px-5">
            <Avatar user={user} size={84} className="-mt-11 rounded-full ring-[6px] ring-[#121216]" />
            <h2 className="mt-3 text-xl font-bold text-white">{displayName(user)}</h2>
            <div className="text-sm text-zinc-400">@{user.username}</div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", ROLE_STYLES[user.role])}>{user.role}</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                <span className={cn("h-2 w-2 rounded-full", status.dot)} /> {status.label}
                {!user.online && user.last_seen_at && <span className="text-zinc-500">· seen {relativeTime(user.last_seen_at)}</span>}
              </span>
            </div>
            {voiceChannel && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2 py-1 text-xs text-emerald-200">
                <Volume2 className="h-3.5 w-3.5" /> In {voiceChannel.name}
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2 pb-1">
              {isMe ? (
                <Button className="col-span-2" variant="subtle" onClick={() => { closeProfile(); openSettings("account"); }}>Edit profile</Button>
              ) : (
                <>
                  <Button variant="subtle" icon={MessageSquare} onClick={() => { closeProfile(); navigate(`/app/dm/${user.id}`); }}>Message</Button>
                  <Button variant="danger" icon={Siren} onClick={() => { closeProfile(); openPageComposer({ targetIds: [user.id] }); }}>Page</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function NewDmModal() {
  const { newDm, closeNewDm } = useUI();
  const navigate = useNavigate();
  return (
    <Modal open={newDm} onClose={closeNewDm} title="New message" description="Pick someone to start a direct conversation." size="sm">
      <UserPicker multiple={false} selected={[]} onChange={([id]) => { closeNewDm(); navigate(`/app/dm/${id}`); }} />
    </Modal>
  );
}
