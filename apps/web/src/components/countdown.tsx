"use client";

import { useEffect, useState } from "react";
import { useOnlineStore } from "@/store/online-store";

/** Only the last seconds are shown, so that nobody feels hurried before. */
const SHOWN_SECONDS = 30;

/** How long the player who has to act may still think in an online game. */
export function Countdown() {
  const deadline = useOnlineStore((store) => store.deadline);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [deadline]);

  if (deadline === null || now === 0) return null;
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (seconds > SHOWN_SECONDS) return null;
  return <span className="font-sans text-[0.75em] font-bold tabular-nums">0:{String(seconds).padStart(2, "0")}</span>;
}
