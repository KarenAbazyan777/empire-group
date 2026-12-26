# Empire Group

A property trading board game for 2–8 players in the browser: buy cities, build houses and hotels, trade, and be the last one who is not bankrupt. It follows the classic rules of the genre, with its own name, cities and artwork.

[![Checks](https://github.com/KarenAbazyan777/empire-group/actions/workflows/checks.yml/badge.svg)](https://github.com/KarenAbazyan777/empire-group/actions/workflows/checks.yml)

**[Play it here](https://play-empiregroup.vercel.app/)**

> **Status:** the full game works on **one device** and **online**. The online server runs on a free plan and sleeps when nobody plays, so the first connection can take about a minute.

![The game on a laptop](docs/laptop.png)

<img src="docs/phone.png" alt="The game on a phone" width="280">

## Features

- **Complete rules:** buying, auctions, rent, houses and hotels with a limited supply, mortgages, trades with an offer and an answer, jail, 32 cards, debts and bankruptcy.
- **Computer players** for a game alone or with friends, on one device or in an online room. They buy, bid, build and trade, and know only what is on the table.
- **Online rooms** for 2–8 players: private ones by link or code, public ones in a searchable list, and a quick game that finds a free seat with one click.
- **Text chat** in every online room, before and during the game. Anybody can mute a player for themselves.
- **Voice chat** for up to 6 players in private rooms, straight from browser to browser with WebRTC.
- **Accounts are optional:** sign in with Google to keep the results of your online games and to appear among the best players, or play as a guest. An account can be deleted with one button.
- **Nobody waits forever online:** a turn has a time limit, a reload or a lost connection brings you back to your seat, and a player who stays away is taken out of the game.
- **An update of the server does not end the games:** the rooms wait in the database for the few seconds, and everybody comes back to the same seat.
- **Can be installed** on a phone or a computer, with its own icon and window.
- **3D dice and pieces** made with CSS transforms and SVG, without a 3D library. Reduced motion is respected.
- **Sound effects** made in code with the Web Audio API, without audio files, and a button to mute them.
- **Three languages:** English, Russian and Armenian, including the cards, the game log and the rules.
- **Fits any screen without page scrolling,** from a 320 px phone to a desktop, upright or on its side.
- **The game is saved** in the browser, so a reload does not lose it.

## Tech stack

TypeScript · Next.js 16 · React 19 · Tailwind CSS 4 · Zustand · Node.js · Socket.IO · WebRTC · PostgreSQL · Drizzle · Better Auth · Zod · Vitest · pnpm workspaces

## How it is built

```
packages/game       the rules, plain TypeScript without React or the browser
packages/protocol   the messages between the browser and the server, checked with Zod
packages/db         the accounts and the finished games, PostgreSQL and Drizzle
apps/server         the online rooms, Node.js and Socket.IO
apps/web            the interface, Next.js
```

- The rules are one pure function, `applyAction(state, action)`, which returns the next state or throws an error with a code. The dice are part of the action, so every game can be repeated exactly, and the online server runs the same code as the browser.
- Online, the server decides everything: it throws the dice, checks whose turn it is and sends each player the new state, without the order of the cards. The browser only asks for a move.
- Rooms live in the memory of the server. When it has to stop, it saves them in the database, and the next server takes a room from there when its first player comes back. Without a database, or after a crash, the online games end.
- The site signs players in and gives the browser a token for 15 minutes. The game server checks its signature and saves the result when a game ends, so a browser cannot report a win.
- Nicknames are public, the name and email from Google never are.
- The rules package contains no text for the player, only events and codes. The web app translates them.
- The computer player is a pure function too, `getBotAction(state)`: it adds up what every player owns, and takes a trade only when it gains enough from it.
- The state also lists the moves of the last action, and the interface plays them as an animation.

## Tests

`pnpm test` runs unit tests for the board, the rules, the rooms, the server with real connections, the database (PostgreSQL inside the test), and the translations. It also plays 60 random games and 14 games between computer players from fixed seeds, and checks after the moves that the state is still valid. GitHub Actions runs all of it, with the linter, the types and a build, after every push.

## Run it

You need Node.js and pnpm.

```bash
pnpm install
pnpm dev        # the site on http://localhost:3000, the server on port 4000
```

Without further settings everybody plays as a guest. For accounts, put the variables marked with * below into `apps/web/.env.local`; `pnpm dev` gives them to the server too.

```bash
pnpm test
pnpm lint
pnpm build
pnpm typecheck  # after a build, which generates the route types
```

## Deploy

The site is on Vercel (root directory `apps/web`), the server on Render ([render.yaml](render.yaml)).

| Variable | Where | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SERVER_URL` | site | the address of the server; without it the online game is hidden |
| `DATABASE_URL` * | site and server | optional and secret: a PostgreSQL database, the same for both; the server creates the tables when it starts |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` * | site | the Google OAuth client, with the redirect address `<site>/api/auth/callback/google` |
| `BETTER_AUTH_URL` * | site | the address of the site itself |
| `BETTER_AUTH_SECRET` * | site | secret: a long random text that signs the cookies |
| `WEB_ORIGINS` | server | the addresses of the site, separated by commas |
| `TURN_URL` | server | optional and secret: an address that returns a list of TURN servers (Metered Open Relay), which carry the voice through networks that block direct connections |

## Differences from the classic rules

- When the bank runs short of houses, they go to whoever builds first. There is no auction for them.
- The "nearest utility" card uses the roll that brought you to the card, not a new one.
- The first player is chosen at random.
- The card effects follow the classic decks from memory, so single amounts may differ.

## Use of AI

I used AI (Claude Code) as a tool while building this project, including for writing the code.

## Roadmap

- [x] Board, rules and tests
- [x] Local game, three languages, 3D dice
- [x] Online rooms
- [x] Text chat
- [x] Voice chat
- [x] Accounts, results and best players
- [x] Computer players
- [x] Rooms that survive an update of the server
- [x] Installs like an app

---

An independent portfolio project, not affiliated with or endorsed by Hasbro.
