import { create } from "zustand";
import { persist } from "zustand/middleware";
import { MESSAGES, detectLocale, isLocale, type Locale } from "@/i18n";

type SettingsStore = {
  /** null until the player's choice is loaded or detected in the browser. */
  locale: Locale | null;
  setLocale: (locale: Locale) => void;
  isMuted: boolean;
  /** The name for online games. */
  name: string;
  setName: (name: string) => void;
  setMuted: (isMuted: boolean) => void;
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      locale: null,
      setLocale: (locale) => set({ locale }),
      isMuted: false,
      name: "",
      setName: (name) => set({ name }),
      setMuted: (isMuted) => set({ isMuted }),
    }),
    {
      name: "empire-group-settings",
      version: 1,
      skipHydration: true,
      merge: (saved, current) => {
        const { locale, isMuted, name } = (saved ?? {}) as Partial<SettingsStore>;
        return {
          ...current,
          locale: isLocale(locale) ? locale : detectLocale(navigator.languages),
          isMuted: isMuted === true,
          name: typeof name === "string" ? name : "",
        };
      },
    },
  ),
);

export function useMessages() {
  return MESSAGES[useSettingsStore((store) => store.locale) ?? "en"];
}
