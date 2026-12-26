import { useEffect } from "react";
import { getSounds, playSounds, unlockSound } from "@/sounds";
import { useGameStore } from "@/store/game-store";
import { useOnlineStore } from "@/store/online-store";
import { useSettingsStore } from "@/store/settings-store";

/** Turns the changes of the game into sounds. */
export function useSounds() {
  const isMuted = useSettingsStore((store) => store.isMuted);

  useEffect(() => {
    if (isMuted) return;
    window.addEventListener("click", unlockSound, true);
    const unsubscribeChat = useOnlineStore.subscribe((now, before) => {
      const last = now.chat.at(-1);
      // Before the room is known, these are the old messages of the others.
      if (!last || now.chat === before.chat || !now.room || now.muted.includes(last.name)) return;
      if (last.name !== now.room.players[now.room.seat]?.name) playSounds("message");
    });
    const unsubscribe = useGameStore.subscribe((now, before) => {
      if (now.roll && !before.roll) playSounds("dice");
      else if (now.error && now.error !== before.error) playSounds("error");
      else if (now.game && before.game && now.game !== before.game) {
        const sounds = getSounds(before.game, now.game);
        // A card that moved the piece was already heard during the movement.
        const wasCardHeard = before.roll !== null && before.roll.next.moves.length > 1;
        playSounds(...sounds.filter((sound) => sound !== "card" || !wasCardHeard));
      }
    });
    return () => {
      window.removeEventListener("click", unlockSound, true);
      unsubscribeChat();
      unsubscribe();
    };
  }, [isMuted]);
}
