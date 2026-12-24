"use client";

import { CODE_LENGTH, MAX_NAME_LENGTH, MAX_PLAYERS } from "@empire/protocol/limits";
import { useEffect, useState } from "react";
import { getErrorText } from "@/i18n";
import { useOnlineStore } from "@/store/online-store";
import { useMessages, useSettingsStore } from "@/store/settings-store";
import { Button } from "./button";

/** With fewer open games than this there is nothing to search. */
const MANY_GAMES = 8;

const FIELD =
  "w-full min-w-0 rounded-lg border-2 border-stone-500 bg-white px-2 py-1.5 text-sm outline-none focus:border-action phone-flat:py-0.5";

/** Opens a room, joins one with a code or a link, or finds a game with strangers. */
export function OnlineForm() {
  const t = useMessages();
  const { status, invite, error, quickPlay, create, join, forgetInvite } = useOnlineStore();
  const name = useSettingsStore((store) => store.name);
  const setName = useSettingsStore((store) => store.setName);
  const [code, setCode] = useState("");
  const [isPublic, setPublic] = useState(false);
  const isJoining = status === "joining";
  const hasName = name.trim() !== "";
  const roomCode = invite ?? code;

  const nameField = (
    <input
      aria-label={t.online.yourName}
      placeholder={t.online.yourName}
      value={name}
      maxLength={MAX_NAME_LENGTH}
      onChange={(event) => setName(event.target.value)}
      className={FIELD}
    />
  );
  const message = (isJoining || error) && (
    <p role="status" className="text-xs text-stone-600">
      {isJoining ? (
        t.online.connecting
      ) : (
        <span className="font-semibold text-group-red">{error && getErrorText(t, error)}</span>
      )}
    </p>
  );

  if (invite)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void join(invite, name);
        }}
        className="space-y-3 phone-flat:space-y-2"
      >
        <p className="text-sm font-semibold">
          {t.online.invited} <b className="tracking-widest">{invite}</b>
        </p>
        {nameField}
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={!hasName || isJoining}>
            {t.online.join}
          </Button>
          <Button variant="secondary" onClick={forgetInvite}>
            {t.close}
          </Button>
        </div>
        {message}
      </form>
    );

  return (
    <div className="space-y-3 phone-short:space-y-1.5 phone-flat:space-y-1.5">
      <div className="grid gap-3 phone-short:gap-1.5 phone-flat:grid-cols-2 phone-flat:gap-1.5">
        {nameField}
        <Button
          className="phone-flat:px-1 phone-flat:py-1"
          disabled={!hasName || isJoining}
          onClick={() => void quickPlay(name)}
        >
          {t.online.quickPlay}
        </Button>
        <label className="order-1 flex items-center gap-2 text-sm font-semibold phone-flat:gap-1 phone-flat:text-[0.65rem]">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(event) => setPublic(event.target.checked)}
            className="size-4 accent-action"
          />
          {t.online.isPublic}
        </label>
        <Button
          variant="secondary"
          className="phone-flat:px-1 phone-flat:py-1"
          disabled={!hasName || isJoining}
          onClick={() => void create(name, isPublic)}
        >
          {t.online.create}
        </Button>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void join(roomCode, name);
          }}
          className="order-2 flex gap-2 phone-flat:col-span-2 phone-flat:gap-1"
        >
          <input
            aria-label={t.online.code}
            placeholder={t.online.code}
            value={code}
            maxLength={CODE_LENGTH}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            className={`${FIELD} font-bold tracking-widest placeholder:font-normal placeholder:tracking-normal`}
          />
          <Button
            type="submit"
            variant="secondary"
            className="shrink-0 phone-flat:px-2 phone-flat:py-1"
            disabled={!hasName || code.length !== CODE_LENGTH || isJoining}
          >
            {t.online.join}
          </Button>
        </form>
      </div>
      {message}
      <OpenRooms hasName={hasName} canJoin={hasName && !isJoining} onJoin={(open) => void join(open, name)} />
    </div>
  );
}

type OpenRoomsProps = { hasName: boolean; canJoin: boolean; onJoin: (code: string) => void };

/** The public rooms that wait for players. */
function OpenRooms({ hasName, canJoin, onJoin }: OpenRoomsProps) {
  const t = useMessages();
  const list = useOnlineStore((store) => store.openRooms);
  const watchRooms = useOnlineStore((store) => store.watchRooms);
  const [search, setSearch] = useState("");
  const total = list?.total ?? 0;

  useEffect(() => watchRooms(search), [watchRooms, search]);

  return (
    <section className="border-t-2 border-paper-dark pt-2 phone-flat:pt-1">
      <div className="mb-1 flex items-center gap-2 phone-flat:mb-0.5">
        <h2 className="shrink-0 text-sm font-extrabold phone-flat:text-xs">
          {t.online.openGames}
          {total > 0 && ` (${total})`}
        </h2>
        {(total > MANY_GAMES || search !== "") && (
          <input
            type="search"
            aria-label={t.online.search}
            placeholder={t.online.search}
            value={search}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full min-w-0 rounded-lg border-2 border-stone-400 bg-white px-2 py-0.5 text-xs outline-none focus:border-action phone-flat:py-0"
          />
        )}
      </div>
      {!hasName && total > 0 && (
        <p className="mb-1 text-xs font-semibold text-accent phone-flat:hidden">{t.online.nameFirst}</p>
      )}
      {/* A fixed height, so that the page does not jump when rooms come and go. */}
      <ul className="h-28 space-y-1 overflow-y-auto phone-flat:h-10 phone-short:h-12">
        {list?.rooms.map((room) => (
          <li key={room.code}>
            <button
              type="button"
              disabled={!canJoin}
              onClick={() => onJoin(room.code)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg border-2 border-stone-500 bg-white px-2 py-1 text-left text-sm font-semibold enabled:hover:border-action disabled:cursor-not-allowed disabled:opacity-60 phone-flat:py-0.5 phone-flat:text-xs"
            >
              <span className="min-w-0 flex-1 truncate">{room.host}</span>
              <span className="tabular-nums text-stone-600">
                {room.players}/{MAX_PLAYERS}
              </span>
              <span className="font-extrabold text-accent">{t.online.join}</span>
            </button>
          </li>
        ))}
        {!list?.rooms.length && (
          <li className="text-xs text-stone-600">
            {!list ? t.online.searching : total > 0 ? t.online.notFound : t.online.noGames}
          </li>
        )}
      </ul>
    </section>
  );
}
