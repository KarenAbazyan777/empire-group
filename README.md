# Empire Group

A property trading board game for 2–8 players in the browser: buy cities, build houses and hotels, trade, and be the last one who is not bankrupt. It follows the classic rules of the genre, with its own name, cities and artwork.

**[Play it here](https://play-empiregroup.vercel.app/)**

> **Status:** the full game works for several players on **one device**. Online rooms are the next step, see [Roadmap](#roadmap).

![The game on a laptop](docs/laptop.png)

<img src="docs/phone.png" alt="The game on a phone" width="280">

## Features

- **Complete rules:** buying, auctions, rent, houses and hotels with a limited supply, mortgages, trades with an offer and an answer, jail, 32 cards, debts and bankruptcy.
- **3D dice and pieces** made with CSS transforms and SVG, without a 3D library. Reduced motion is respected.
- **Sound effects** made in code with the Web Audio API, without audio files, and a button to mute them.
- **Three languages:** English, Russian and Armenian, including the cards, the game log and the rules.
- **Fits any screen without page scrolling,** from a 320 px phone to a desktop, upright or on its side.
- **The game is saved** in the browser, so a reload does not lose it.

## Tech stack

TypeScript · Next.js 16 · React 19 · Tailwind CSS 4 · Zustand · Vitest · pnpm workspaces

## How it is built

```
packages/game   the rules, plain TypeScript without React or the browser
apps/web        the interface, Next.js
```

- The rules are one pure function, `applyAction(state, action)`, which returns the next state or throws an error with a code. The dice are part of the action, so every game can be repeated exactly, and an online server will be able to run the same code.
- The rules package contains no text for the player, only events and codes. The web app translates them.
- The state also lists the moves of the last action, and the interface plays them as an animation.

## Tests

`pnpm test` runs unit tests for the board, the rules and the translations. It also plays 60 random games from fixed seeds and checks after the moves that the state is still valid.

## Run it

You need Node.js and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

```bash
pnpm test
pnpm lint
pnpm build
pnpm typecheck  # after a build, which generates the route types
```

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
- [ ] Online rooms
- [ ] Text chat
- [ ] Voice chat
- [ ] Accounts

---

An independent portfolio project, not affiliated with or endorsed by Hasbro.
