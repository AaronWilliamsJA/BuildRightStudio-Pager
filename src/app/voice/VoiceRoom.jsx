import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Headphones, Mic, MicOff, PhoneCall, PhoneOff, SlidersHorizontal, Volume2, Signal } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useVoice } from "../../contexts/VoiceContext";
import { Avatar, Button, EmptyState, IconButton } from "../../components/ui/primitives";
import { HeadphoneOff } from "../../components/icons";
import { cn } from "../../lib/utils";
import { displayName } from "../../lib/format";
import { AppHeader } from "../AppHeader";

function QualityBars({ quality }) {
  const level = { excellent: 3, good: 2, poor: 1, lost: 0 }[quality] ?? null;
  if (level === null) return null;
  return (
    <span className="flex items-end gap-[2px]" title={`Connection: ${quality}`}>
      {[1, 2, 3].map((b) => (
        <span key={b} className={cn("w-[3px] rounded-sm", b <= level ? (level === 1 ? "bg-rose-400" : "bg-emerald-400") : "bg-white/15")} style={{ height: 4 + b * 3 }} />
      ))}
    </span>
  );
}

function ParticipantTile({ user, state, isMe, speaking, quality, volume, onVolume, canAdjust }) {
  const [showVolume, setShowVolume] = useState(false);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92 }}
      className={cn(
        "relative flex aspect-[4/3] flex-col items-center justify-center rounded-3xl border bg-gradient-to-b from-white/[0.06] to-white/[0.015] p-4 transition-all duration-150",
        speaking ? "border-emerald-400/70 shadow-[0_0_0_2px_rgba(52,211,153,0.35),0_0_40px_-6px_rgba(52,211,153,0.5)]" : "border-white/[0.07]"
      )}
    >
      <Avatar user={user} size={76} speaking={speaking} showStatus={false} />
      <div className="mt-3 flex max-w-full items-center gap-1.5">
        <span className="truncate text-sm font-semibold text-white">{displayName(user)}{isMe && " (you)"}</span>
        {state.deafened ? (
          <HeadphoneOff className="h-4 w-4 shrink-0 text-rose-400" aria-label="Deafened" />
        ) : state.muted ? (
          <MicOff className="h-4 w-4 shrink-0 text-rose-400" aria-label="Muted" />
        ) : null}
      </div>
      <div className="absolute left-3 top-3"><QualityBars quality={quality} /></div>
      {canAdjust && (
        <div className="absolute right-2 top-2">
          <IconButton label={`Volume for ${displayName(user)}`} size="sm" onClick={() => setShowVolume((v) => !v)} active={showVolume}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      )}
      {showVolume && canAdjust && (
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-2 backdrop-blur">
          <Volume2 className="h-4 w-4 text-zinc-300" />
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={volume}
            aria-label={`Volume for ${displayName(user)}`}
            onChange={(e) => onVolume(Number(e.target.value))}
            className="flex-1 accent-cyan-400"
          />
          <span className="w-9 text-right text-[11px] tabular-nums text-zinc-300">{Math.round(volume * 100)}%</span>
        </div>
      )}
    </motion.div>
  );
}

export function VoiceRoom({ channel }) {
  const { state } = useStore();
  const voice = useVoice();
  const connectedHere = voice.channelId === channel.id;
  const members = useMemo(
    () => Object.values(state.voice).filter((v) => v.channel_id === channel.id).sort((a, b) => (a.joined_at || "").localeCompare(b.joined_at || "")),
    [state.voice, channel.id]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.06),transparent_60%)]">
      <AppHeader>
        <Volume2 className="h-5 w-5 shrink-0 text-zinc-500" />
        <span className="truncate text-[15px] font-semibold text-white">{channel.name}</span>
        {connectedHere && voice.connection === "connected" && (
          <span className="hidden items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 sm:inline-flex">
            <Signal className="h-3 w-3" /> Connected
          </span>
        )}
      </AppHeader>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
        {members.length === 0 ? (
          <EmptyState icon={Headphones} title="Nobody's here yet" action={
            <Button icon={PhoneCall} onClick={() => voice.join(channel)} loading={voice.channelId === channel.id && voice.connection === "connecting"}>
              Join voice
            </Button>
          }>
            Hop in and others will see you in the channel list, just like Discord.
          </EmptyState>
        ) : (
          <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            <AnimatePresence>
              {members.map((vs) => (
                <ParticipantTile
                  key={vs.user_id}
                  user={state.users[vs.user_id]}
                  state={vs}
                  isMe={vs.user_id === state.me?.id}
                  speaking={connectedHere && Boolean(voice.speaking[vs.user_id])}
                  quality={connectedHere ? voice.quality[vs.user_id] : null}
                  canAdjust={connectedHere && vs.user_id !== state.me?.id}
                  volume={voice.prefs.volumes[vs.user_id] ?? 1}
                  onVolume={(v) => voice.setUserVolume(vs.user_id, v)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-center gap-3 border-t border-white/5 bg-black/20 px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]">
        {connectedHere ? (
          <>
            <button
              type="button"
              onClick={voice.toggleMute}
              aria-label={voice.muted ? "Unmute microphone" : "Mute microphone"}
              className={cn("flex h-12 w-12 items-center justify-center rounded-full transition", voice.muted ? "bg-rose-500/20 text-rose-300" : "bg-white/[0.08] text-white hover:bg-white/[0.14]")}
            >
              {voice.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={voice.toggleDeafen}
              aria-label={voice.deafened ? "Undeafen" : "Deafen"}
              className={cn("flex h-12 w-12 items-center justify-center rounded-full transition", voice.deafened ? "bg-rose-500/20 text-rose-300" : "bg-white/[0.08] text-white hover:bg-white/[0.14]")}
            >
              {voice.deafened ? <HeadphoneOff className="h-5 w-5" /> : <Headphones className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => voice.leave()}
              aria-label="Leave voice"
              className="flex h-12 items-center gap-2 rounded-full bg-rose-500 px-5 font-semibold text-white transition hover:bg-rose-400"
            >
              <PhoneOff className="h-5 w-5" /> Leave
            </button>
          </>
        ) : (
          <Button icon={PhoneCall} size="lg" onClick={() => voice.join(channel)} loading={voice.channelId === channel.id && voice.connection === "connecting"}>
            Join {channel.name}
          </Button>
        )}
      </div>
      {voice.prefs.pushToTalk && connectedHere && (
        <p className="pb-2 text-center text-[11px] text-zinc-500">Push-to-talk is on. Hold the key you picked in Settings to speak.</p>
      )}
    </div>
  );
}
