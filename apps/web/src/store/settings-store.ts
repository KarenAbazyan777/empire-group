import { create } from "zustand";
import { persist } from "zustand/middleware";
import { MESSAGES, detectLocale, isLocale, type Locale } from "@/i18n";

type SettingsStore = {
  /** null until the player's choice is loaded or detected in the browser. */
  locale: Locale | null;
  setLocale: (locale: Locale) => void;
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      locale: null,
      setLocale: (locale) => set({ locale }),
    }),
    {
      name: "empire-group-settings",
      version: 1,
      skipHydration: true,
      merge: (saved, current) => {
        const { locale } = (saved ?? {}) as Partial<SettingsStore>;
        return {
          ...current,
          locale: isLocale(locale) ? locale : detectLocale(navigator.languages),
        };
      },
    },
  ),
);

export function useMessages() {
  return MESSAGES[useSettingsStore((store) => store.locale) ?? "en"];
}
