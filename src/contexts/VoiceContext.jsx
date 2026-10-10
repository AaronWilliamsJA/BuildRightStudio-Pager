import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { sounds } from "../lib/sounds";
import { useStore } from "./AppStore";
import { useSession } from "./SessionContext";
import { useToast } from "./ToastContext";

const VoiceContext = createContext(null);
const PREFS_KEY = "brs_voice_prefs";

function loadPrefs() {
  try {
    return {
      inputId: "default",
      outputId: "default",
      noiseSuppression: true,
      pushToTalk: false,
      pttKey: "Backquote",
      volumes: {},
      ...(JSON.parse(localStorage.getItem(PREFS_KEY)) || {}),
    };
  } catch {
    return { inputId: "default", outputId: "default", noiseSuppression: true, pushToTalk: false, pttKey: "Backquote", volumes: {} };
  }
}

/**
 * Discord-style voice channels on LiveKit. The LiveKit SDK is loaded lazily the
 * first time someone joins, so it never weighs down the initial page load.
 */
export function VoiceProvider({ children }) {
  const { state, send } = useStore();
  const { isAuthenticated } = useSession();
  const { toast } = useToast();
  const [channelId, setChannelId] = useState(null);
  const [connection, setConnection] = useState("idle");
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [speaking, setSpeaking] = useState({});
  const [quality, setQuality] = useState({});
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [prefs, setPrefsState] = useState(loadPrefs);
  const [devices, setDevices] = useState({ audioinput: [], audiooutput: [] });
  const roomRef = useRef(null);
  const lkRef = useRef(null);
  const audioHostRef = useRef(null);
  const stateRef = useRef({ muted, deafened, channelId, prefs });
  stateRef.current = { muted, deafened, channelId, prefs };

  const savePrefs = useCallback((patch) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const audioHost = () => {
    if (!audioHostRef.current) {
      const el = document.createElement("div");
      el.id = "brs-voice-audio";
      el.style.display = "none";
      document.body.appendChild(el);
      audioHostRef.current = el;
    }
    return audioHostRef.current;
  };

  const announce = useCallback((overrides = {}) => {
    const s = { ...stateRef.current, ...overrides };
    send("voice_state", { channel_id: s.channelId, muted: s.muted || s.deafened, deafened: s.deafened });
  }, [send]);

  const cleanup = useCallback(() => {
    const host = audioHostRef.current;
    if (host) host.innerHTML = "";
    roomRef.current = null;
    setChannelId(null);
    setConnection("idle");
    setSpeaking({});
    setQuality({});
    setNeedsAudioUnlock(false);
  }, []);

  const leave = useCallback(async ({ silent = false } = {}) => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      try {
        await room.disconnect();
      } catch {
        /* ignore */
      }
    }
    if (stateRef.current.channelId) {
      send("voice_state", { channel_id: null });
      if (!silent) sounds.leave();
    }
    cleanup();
  }, [cleanup, send]);

  const applyVolume = useCallback((participant) => {
    const volume = stateRef.current.prefs.volumes[participant.identity];
    if (typeof volume === "number" && participant.setVolume) participant.setVolume(volume);
  }, []);

  const join = useCallback(async (channel) => {
    if (!state.features.voice) {
      toast({ type: "warning", title: "Voice isn't set up yet", description: "Ask an admin to add the LiveKit keys on the server." });
      return;
    }
    if (stateRef.current.channelId === channel.id && roomRef.current) return;
    if (roomRef.current) await leave({ silent: true });
    setChannelId(channel.id);
    setConnection("connecting");
    setMicBlocked(false);
    try {
      const lk = lkRef.current || (lkRef.current = await import("livekit-client"));
      const { url, token } = await api.post(`/voice/${channel.id}/token`);
      const { Room, RoomEvent, Track } = lk;
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: stateRef.current.prefs.noiseSuppression,
          autoGainControl: true,
          deviceId: stateRef.current.prefs.inputId !== "default" ? stateRef.current.prefs.inputId : undefined,
        },
        audioOutput: stateRef.current.prefs.outputId !== "default" ? { deviceId: stateRef.current.prefs.outputId } : undefined,
        publishDefaults: { dtx: true, red: true },
      });
      roomRef.current = room;

      room
        .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          const map = {};
          speakers.forEach((p) => {
            map[p.identity] = true;
          });
          setSpeaking(map);
        })
        .on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
          if (track.kind !== Track.Kind.Audio) return;
          const el = track.attach();
          el.dataset.identity = participant.identity;
          el.muted = stateRef.current.deafened;
          audioHost().appendChild(el);
          applyVolume(participant);
        })
        .on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((el) => el.remove());
        })
        .on(RoomEvent.ParticipantConnected, (participant) => applyVolume(participant))
        .on(RoomEvent.ConnectionQualityChanged, (q, participant) => {
          setQuality((prev) => ({ ...prev, [participant.identity]: q }));
        })
        .on(RoomEvent.AudioPlaybackStatusChanged, () => setNeedsAudioUnlock(!room.canPlaybackAudio))
        .on(RoomEvent.Reconnecting, () => setConnection("reconnecting"))
        .on(RoomEvent.Reconnected, () => {
          setConnection("connected");
          announce();
        })
        .on(RoomEvent.Disconnected, () => {
          if (roomRef.current === room) {
            send("voice_state", { channel_id: null });
            cleanup();
            toast({ type: "warning", title: "Voice disconnected", description: "You left the voice channel." });
          }
        });

      await room.connect(url, token);
      const wantMic = !stateRef.current.muted && !stateRef.current.deafened && !stateRef.current.prefs.pushToTalk;
      try {
        await room.localParticipant.setMicrophoneEnabled(wantMic);
        if (stateRef.current.prefs.pushToTalk) await room.localParticipant.setMicrophoneEnabled(false);
      } catch (err) {
        setMicBlocked(true);
        setMuted(true);
        toast({ type: "warning", title: "Microphone unavailable", description: "You joined listen-only. Allow microphone access to talk." });
      }
      try {
        await room.startAudio();
      } catch {
        setNeedsAudioUnlock(true);
      }
      setConnection("connected");
      announce({ channelId: channel.id });
      sounds.join();
      lk.Room.getLocalDevices("audioinput").then((list) => setDevices((d) => ({ ...d, audioinput: list }))).catch(() => {});
      lk.Room.getLocalDevices("audiooutput").then((list) => setDevices((d) => ({ ...d, audiooutput: list }))).catch(() => {});
    } catch (err) {
      roomRef.current?.disconnect().catch?.(() => {});
      cleanup();
      send("voice_state", { channel_id: null });
      toast({ type: "destructive", title: "Couldn't join voice", description: err.message || "Connection failed." });
    }
  }, [announce, applyVolume, cleanup, leave, send, state.features.voice, toast]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    const next = !(stateRef.current.muted || stateRef.current.deafened);
    if (!next && micBlocked) {
      toast({ type: "warning", title: "Microphone blocked", description: "Allow microphone access in your browser, then rejoin." });
      return;
    }
    setMuted(next);
    if (!next && stateRef.current.deafened) {
      setDeafened(false);
      audioHostRef.current?.querySelectorAll("audio").forEach((el) => {
        el.muted = false;
      });
    }
    if (room && !stateRef.current.prefs.pushToTalk) {
      try {
        await room.localParticipant.setMicrophoneEnabled(!next);
      } catch {
        setMicBlocked(true);
      }
    }
    next ? sounds.mute() : sounds.unmute();
    if (room) announce({ muted: next, deafened: next ? stateRef.current.deafened : false });
  }, [announce, micBlocked, toast]);

  const toggleDeafen = useCallback(async () => {
    const room = roomRef.current;
    const next = !stateRef.current.deafened;
    setDeafened(next);
    audioHostRef.current?.querySelectorAll("audio").forEach((el) => {
      el.muted = next;
    });
    if (room && !stateRef.current.muted && !stateRef.current.prefs.pushToTalk) {
      try {
        await room.localParticipant.setMicrophoneEnabled(!next);
      } catch {
        /* ignore */
      }
    }
    next ? sounds.mute() : sounds.unmute();
    if (room) announce({ deafened: next });
  }, [announce]);

  const setUserVolume = useCallback((userId, volume) => {
    savePrefs({ volumes: { ...stateRef.current.prefs.volumes, [userId]: volume } });
    const participant = roomRef.current?.remoteParticipants?.get(userId);
    participant?.setVolume?.(volume);
  }, [savePrefs]);

  const setDevice = useCallback(async (kind, deviceId) => {
    savePrefs(kind === "audioinput" ? { inputId: deviceId } : { outputId: deviceId });
    try {
      await roomRef.current?.switchActiveDevice(kind, deviceId);
    } catch (err) {
      toast({ type: "warning", title: "Couldn't switch device", description: err.message });
    }
  }, [savePrefs, toast]);

  const refreshDevices = useCallback(async () => {
    try {
      const lk = lkRef.current || (lkRef.current = await import("livekit-client"));
      const [audioinput, audiooutput] = await Promise.all([
        lk.Room.getLocalDevices("audioinput", true),
        lk.Room.getLocalDevices("audiooutput", false),
      ]);
      setDevices({ audioinput, audiooutput });
    } catch (err) {
      toast({ type: "warning", title: "Couldn't list devices", description: err.message });
    }
  }, [toast]);

  const unlockAudio = useCallback(async () => {
    try {
      await roomRef.current?.startAudio();
      setNeedsAudioUnlock(false);
    } catch {
      /* still blocked */
    }
  }, []);

  // Push-to-talk: hold the chosen key to transmit.
  useEffect(() => {
    if (!prefs.pushToTalk || !channelId) return undefined;
    const isTyping = (e) => ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName) || e.target?.isContentEditable;
    const down = (e) => {
      if (e.code !== prefs.pttKey || e.repeat || isTyping(e)) return;
      if (stateRef.current.muted || stateRef.current.deafened) return;
      roomRef.current?.localParticipant.setMicrophoneEnabled(true).catch(() => {});
    };
    const up = (e) => {
      if (e.code !== prefs.pttKey) return;
      roomRef.current?.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [prefs.pushToTalk, prefs.pttKey, channelId]);

  // The gateway forgets voice state when the socket drops; re-announce after reconnect.
  useEffect(() => {
    if (state.status === "ready" && stateRef.current.channelId && roomRef.current) announce();
  }, [state.status, announce]);

  // Leave voice when signing out or if the channel is deleted.
  useEffect(() => {
    if (!isAuthenticated && roomRef.current) leave({ silent: true });
  }, [isAuthenticated, leave]);
  useEffect(() => {
    if (channelId && state.channels.length && !state.channels.some((c) => c.id === channelId)) leave();
  }, [channelId, state.channels, leave]);
  useEffect(() => () => {
    roomRef.current?.disconnect();
  }, []);

  const value = useMemo(() => ({
    channelId,
    connection,
    muted: muted || deafened,
    deafened,
    speaking,
    quality,
    needsAudioUnlock,
    micBlocked,
    prefs,
    devices,
    join,
    leave,
    toggleMute,
    toggleDeafen,
    setUserVolume,
    setDevice,
    refreshDevices,
    unlockAudio,
    savePrefs,
  }), [channelId, connection, muted, deafened, speaking, quality, needsAudioUnlock, micBlocked, prefs, devices, join, leave,
    toggleMute, toggleDeafen, setUserVolume, setDevice, refreshDevices, unlockAudio, savePrefs]);

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function useVoice() {
  const ctx = useContext(VoiceContext);
  if (!ctx) throw new Error("useVoice must be used inside VoiceProvider");
  return ctx;
}
