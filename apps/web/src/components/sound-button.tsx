"use client";

import { playSounds, unlockSound } from "@/sounds";
import { useMessages, useSettingsStore } from "@/store/settings-store";
import { Button } from "./button";

export function SoundButton({ className = "" }: { className?: string }) {
  const t = useMessages();
  const isMuted = useSettingsStore((store) => store.isMuted);
  const setMuted = useSettingsStore((store) => store.setMuted);

  return (
    <Button
      variant="ghost"
      aria-label={t.sound}
      aria-pressed={!isMuted}
      title={t.sound}
      className={`shrink-0 ${className}`}
      onClick={() => {
        setMuted(!isMuted);
        if (isMuted) {
          unlockSound();
          playSounds("income");
        }
      }}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="mx-auto h-4 fill-none stroke-current phone-flat:h-3.5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9v6h4l6 5V4L7 9Z" className="fill-current" />
        <path d={isMuted ? "m17 9 5 6M22 9l-5 6" : "M17 9q2 3 0 6M20 6q4 6 0 12"} />
      </svg>
    </Button>
  );
}
