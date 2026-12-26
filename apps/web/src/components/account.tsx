"use client";

import { useEffect, useState } from "react";
import { HAS_ACCOUNTS, loadPlayersPage, useAccountStore, type PlayersPage } from "@/store/account-store";
import { useMessages, useSettingsStore } from "@/store/settings-store";
import { Button } from "./button";
import { Modal } from "./modal";

/** Opens the own page of a player, or the way to get one. */
export function AccountButton() {
  const t = useMessages();
  const { user, load } = useAccountStore();
  const [isOpen, setOpen] = useState(false);

  useEffect(() => void load(), [load]);

  if (!HAS_ACCOUNTS) return null;
  const label = user ? t.account.title : t.account.signIn;
  return (
    <>
      <Button
        variant="ghost"
        title={label}
        aria-label={label}
        className={`shrink-0 ${user ? "border-group-green" : ""}`}
        onClick={() => setOpen(true)}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="mx-auto h-4 fill-current phone-flat:h-3.5">
          <circle cx="12" cy="7.5" r="5" />
          <path d="M2.5 22a9.5 8 0 0 1 19 0z" />
        </svg>
      </Button>
      {isOpen && <AccountModal onClose={() => setOpen(false)} />}
    </>
  );
}

function AccountModal({ onClose }: { onClose: () => void }) {
  const t = useMessages();
  const { user, signIn, signOut, deleteAccount } = useAccountStore();
  const [page, setPage] = useState<PlayersPage | null>(null);
  const [showsLeaders, setShowsLeaders] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [hasFailed, setFailed] = useState(false);

  useEffect(() => {
    let isOpen = true;
    void loadPlayersPage().then((answer) => {
      if (!isOpen) return;
      setPage(answer);
      setFailed(answer === null);
    });
    return () => {
      isOpen = false;
    };
  }, []);

  // Safari shows the same page again when the player comes back from Google with the Back button.
  useEffect(() => {
    const wake = (event: PageTransitionEvent) => event.persisted && setBusy(false);
    window.addEventListener("pageshow", wake);
    return () => window.removeEventListener("pageshow", wake);
  }, []);

  async function run(work: () => Promise<boolean>) {
    setBusy(true);
    setFailed(false);
    if (await work()) return;
    setBusy(false);
    setFailed(true);
  }

  return (
    <Modal title={t.account.title} onClose={onClose}>
      <div role="tablist" className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-paper-dark p-1 low:mb-1.5">
        {[false, true].map((leaders) => (
          <button
            key={String(leaders)}
            type="button"
            role="tab"
            aria-selected={showsLeaders === leaders}
            onClick={() => setShowsLeaders(leaders)}
            className="cursor-pointer rounded-md px-2 py-1 text-sm font-extrabold text-stone-600 aria-selected:bg-white aria-selected:text-accent aria-selected:shadow low:text-xs"
          >
            {leaders ? t.account.leaders : t.account.mine}
          </button>
        ))}
      </div>
      {/* The same height for both sides, so that the window does not jump. */}
      <div className="flex h-72 flex-col gap-2 text-sm low:h-[calc(100dvh-7.5rem)] low:max-h-72 low:text-xs">
        {hasFailed && (
          <p role="alert" className="font-semibold text-accent">
            {t.online.errors.noConnection}
          </p>
        )}
        {showsLeaders ? (
          <Leaders page={page} />
        ) : user ? (
          <>
            <p className="truncate font-extrabold" title={user.email}>
              {user.name} <span className="font-medium text-stone-600">{user.email}</span>
            </p>
            <OwnGames page={page} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="secondary" disabled={isBusy} onClick={() => void run(signOut)}>
                {t.account.signOut}
              </Button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (window.confirm(t.account.confirmDelete)) void run(deleteAccount);
                }}
                className="cursor-pointer text-xs font-semibold text-stone-600 underline"
              >
                {t.account.delete}
              </button>
            </div>
          </>
        ) : (
          <div className="m-auto flex max-w-xs flex-col items-center gap-3 text-center low:gap-2">
            <p>{t.account.why}</p>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void run(signIn)}
              className="flex cursor-pointer items-center gap-3 rounded-full border border-[#747775] bg-white px-4 py-2 text-sm font-semibold text-[#1f1f1f] hover:bg-stone-50 disabled:opacity-50"
            >
              <GoogleLogo />
              {t.account.withGoogle}
            </button>
            <a href="/privacy" target="_blank" className="text-xs text-stone-600 underline">
              {t.account.privacy}
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}

const LIST = "min-h-0 flex-1 space-y-1 overflow-y-auto rounded-lg border-2 border-stone-300 bg-white p-2";

function OwnGames({ page }: { page: PlayersPage | null }) {
  const t = useMessages();
  const locale = useSettingsStore((store) => store.locale) ?? "en";
  const profile = page?.profile;
  const percent = profile?.games ? Math.round((profile.wins / profile.games) * 100) : 0;

  return (
    <>
      <dl className="grid shrink-0 grid-cols-3 gap-1 text-center">
        {[
          [t.account.games, profile?.games],
          [t.account.wins, profile?.wins],
          [t.account.share, profile && `${percent}%`],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse rounded-lg bg-paper-dark px-1 py-1 low:flex-row-reverse low:items-baseline low:justify-center low:gap-1 low:py-0">
            <dt className="truncate text-xs text-stone-600">{label}</dt>
            <dd className="text-lg font-black text-accent low:text-sm">{value ?? "…"}</dd>
          </div>
        ))}
      </dl>
      <ul className={LIST}>
        {profile?.recent.length === 0 && <li className="text-stone-600">{t.account.noGames}</li>}
        {profile?.recent.map((game) => (
          <li key={game.id} className="flex items-baseline gap-2">
            <b className={game.place === 1 ? "text-group-green" : "text-stone-600"}>
              {game.place}/{game.players.length}
            </b>
            <span className="min-w-0 flex-1 truncate">
              {game.players.map((name) => name || t.account.deleted).join(", ")}
            </span>
            <time dateTime={game.endedAt} className="shrink-0 text-xs text-stone-600">
              {new Date(game.endedAt).toLocaleDateString(locale, { day: "2-digit", month: "2-digit" })}
            </time>
          </li>
        ))}
      </ul>
    </>
  );
}

function Leaders({ page }: { page: PlayersPage | null }) {
  const t = useMessages();
  return (
    <>
      <p className="shrink-0 text-xs text-stone-600">{t.account.leadersRule}</p>
      <ol className={LIST}>
        {page?.leaders.length === 0 && <li className="text-stone-600">{t.account.noLeaders}</li>}
        {page?.leaders.map(({ name, wins, games, isMe }, i) => (
          <li key={i} className={`flex gap-2 rounded px-1 ${isMe ? "bg-card-treasury font-extrabold" : ""}`}>
            <span className="w-6 shrink-0 text-right text-stone-600 tabular-nums">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate text-left">{name}</span>
            <span className="shrink-0 tabular-nums">{t.account.winsOf(wins, games)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Google asks for exactly this picture on the button. */
function GoogleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
