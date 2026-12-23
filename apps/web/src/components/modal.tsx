"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMessages } from "@/store/settings-store";

type ModalProps = { title: string; isWide?: boolean; onClose: () => void; children: ReactNode };

/** The browser's own dialog: it traps the focus and closes with Escape. */
export function Modal({ title, isWide = false, onClose, children }: ModalProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-1rem)] overflow-auto rounded-2xl border-2 border-t-8 border-ink phone-flat:border-t-4 border-t-action bg-paper text-stone-900 shadow-2xl backdrop:bg-ink/60 ${isWide ? "w-[min(48rem,calc(100vw-1rem))]" : "w-[min(26rem,calc(100vw-1rem))] phone-flat:w-[min(40rem,calc(100vw-1rem))]"}`}
    >
      <div className="p-4 phone:p-3 phone-flat:px-3 phone-flat:py-1">
        <div className="mb-3 flex items-center justify-between gap-2 phone:mb-1.5 phone-flat:mb-1">
          <h2 className="font-display text-xl font-black phone-flat:text-base">{title}</h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="rounded px-2 py-1 font-bold text-ink hover:bg-paper-dark"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
