"use client";

import { useMessages } from "@/store/settings-store";
import { Modal } from "./modal";

export function RulesModal({ onClose }: { onClose: () => void }) {
  const { rules } = useMessages();

  return (
    <Modal title={rules.title} onClose={onClose} isWide>
      <p className="mb-4 text-stone-700">{rules.goal}</p>
      <div className="gap-6 sm:columns-2">
        {rules.sections.map(({ title, items }) => (
          <section key={title} className="mb-4 break-inside-avoid">
            <h3 className="mb-1 font-display text-base font-bold text-group-red">{title}</h3>
            <ul className="list-disc space-y-1 pl-4 text-sm marker:text-brass">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
