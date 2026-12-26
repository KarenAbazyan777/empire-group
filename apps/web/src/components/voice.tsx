"use client";

import { useEffect } from "react";
import { getErrorText } from "@/i18n";
import { useOnlineStore } from "@/store/online-store";
import { useMessages } from "@/store/settings-store";
import { useVoiceStore } from "@/store/voice-store";

const BUTTON =
  "flex shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-lg border-2 px-2 font-extrabold disabled:opacity-50 phone-flat:px-1.5";
/** Milliseconds that an error stays on the screen. */
const ERROR_TIME = 6000;

/** Joins the voice chat, then turns the own microphone off and on. Private rooms only. */
export function VoiceControls({ className = "" }: { className?: string }) {
  const t = useMessages();
  const room = useOnlineStore((store) => store.room);
  const { status, isMicOn, join, leave, setMicOn } = useVoiceStore();
  if (!room) return null;
  // When the host opens the room to strangers, the voice chat ends with a message.
  if (room.isPublic) return <VoiceError />;

  const isOn = status === "on";
  const count = room.players.filter(({ voiceId }) => voiceId !== null).length;
  const label = isOn ? (isMicOn ? t.online.micOff : t.online.micOn) : t.online.joinVoice;

  return (
    <div className={`flex shrink-0 gap-1 ${className}`}>
      <button
        type="button"
        title={label}
        aria-label={label}
        disabled={status === "joining"}
        onClick={() => (isOn ? setMicOn(!isMicOn) : void join())}
        className={`${BUTTON} ${isOn && isMicOn ? "border-group-green bg-group-green text-white" : "border-line bg-panel text-text"} ${status === "joining" ? "animate-pulse" : ""}`}
      >
        <MicIcon isOff={isOn && !isMicOn} />
        {!isOn && count > 0 && count}
      </button>
      {isOn && (
        <button
          type="button"
          title={t.online.leaveVoice}
          aria-label={t.online.leaveVoice}
          onClick={leave}
          className={`${BUTTON} border-group-red bg-group-red text-white`}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 fill-current">
            <path d="M12 8c-4 0-8 1.2-10 3.5v3.5l5 1 1-3.5q4-1.3 8 0l1 3.5 5-1v-3.5C20 9.200 16 8 12 8z" />
          </svg>
        </button>
      )}
      <VoiceError />
    </div>
  );
}

function VoiceError() {
  const t = useMessages();
  const { error, clearError } = useVoiceStore();

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, ERROR_TIME);
    return () => clearTimeout(timer);
  }, [error, clearError]);

  if (!error) return null;
  return (
    <p
      role="alert"
      className="fixed inset-x-2 top-2 z-50 mx-auto w-fit rounded-xl border-2 border-ink bg-card-treasury px-4 py-1 text-center text-sm font-bold text-ink shadow-lg"
    >
      {error === "noMicrophone" || error === "voiceBlocked" ? t.online[error] : getErrorText(t, error)}
    </p>
  );
}

/** Beside the name of a player who is in the voice chat. A click mutes the others. */
export function VoiceMark({ seat }: { seat: number }) {
  const t = useMessages();
  const { room, muted, toggleMuted } = useOnlineStore();
  const player = room?.players[seat];
  const isSpeaking = useVoiceStore(({ speaking }) => speaking.includes(player?.voiceId ?? -1));
  if (!room || !player || player.voiceId === null) return null;

  const isMuted = muted.includes(player.name);
  const color = isSpeaking ? "bg-group-green text-white" : "bg-stone-200 text-stone-700";
  const icon = <MicIcon isOff={isMuted} className="h-[1.1em]" />;
  const style = `ml-1 inline-flex shrink-0 items-center rounded-full p-0.5 align-middle ${color}`;
  if (seat === room.seat) return <span className={style}>{icon}</span>;
  const label = `${isMuted ? t.online.unmute : t.online.mute}: ${player.name}`;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => toggleMuted(player.name)}
      className={`${style} cursor-pointer`}
    >
      {icon}
    </button>
  );
}

function MicIcon({ isOff, className = "h-3.5" }: { isOff: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`${className} fill-none stroke-current stroke-[2.5]`}
      strokeLinecap="round"
    >
      <rect x="9" y="2.5" width="6" height="11" rx="3" className="fill-current" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5" />
      {isOff && <path d="M3 3l18 18" />}
    </svg>
  );
}
