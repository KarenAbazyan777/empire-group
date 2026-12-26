"use client";

import { useEffect } from "react";
import { Button } from "@/components/button";
import { useMessages } from "@/store/settings-store";

/** Instead of an empty page, for example when a part of the game could not be loaded. */
export default function ErrorPage({ error }: { error: Error }) {
  const t = useMessages();

  useEffect(() => console.error(error), [error]);

  return (
    <main className="table-surface flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="font-display text-4xl font-black text-accent">Empire Group</h1>
      <p className="font-semibold">{t.crashed}</p>
      <Button onClick={() => window.location.reload()}>{t.openAgain}</Button>
    </main>
  );
}
