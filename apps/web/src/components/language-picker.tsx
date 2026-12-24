"use client";

import { LOCALES, MESSAGES, isLocale } from "@/i18n";
import { useMessages, useSettingsStore } from "@/store/settings-store";

export function LanguagePicker() {
  const t = useMessages();
  const locale = useSettingsStore((store) => store.locale) ?? "en";
  const setLocale = useSettingsStore((store) => store.setLocale);

  return (
    <select
      aria-label={t.language}
      value={locale}
      onChange={(event) => {
        if (isLocale(event.target.value)) setLocale(event.target.value);
      }}
      className="min-w-0 cursor-pointer rounded-lg border-2 border-line bg-panel px-2 py-1.5 text-xs phone:px-1 phone-flat:py-1 phone-flat:text-[0.65rem] font-extrabold text-text hover:border-brass"
    >
      {LOCALES.map((option) => (
        <option key={option} value={option}>
          {MESSAGES[option].languageName}
        </option>
      ))}
    </select>
  );
}
