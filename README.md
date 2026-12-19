# learn-japanese

A self-hosted flashcard app for studying the JLPT N4 curriculum with FSRS spaced repetition.

**Status:** in use. One instance runs in Docker on a Mac mini, behind a Cloudflare Tunnel.

## Why

Studying for JLPT N4 needs a fixed curriculum and a scheduler that decides what to review each day. This app ships both: 11 chapters of kana, kanji, vocabulary and grammar, scheduled by FSRS. Several people can share one instance, each with separate progress.

It is not a general flashcard tool. The curriculum is part of the code, and there is no sign-up page: the operator creates every account.

## Requirements

- Node 22.6 or later
- Docker with Compose, for deployment
- Chrome or Chromium, for the browser checks

## Install

```sh
npm ci
npm run build
```

`npm run build` writes the client to `build/client`. The server serves that folder.

## Usage

```sh
npm start
```

The app answers on port 3001. On first start it creates `data/app.db` and loads the curriculum. Sign-in needs an account: see [Create a user](docs/how-to/create-a-user.md).

## Configuration

Settings are environment variables. Copy `.env.example` to `.env` for Docker. Every variable is listed in [Configuration](docs/reference/configuration.md).

## Development

```sh
npm run gates
npm test
node tools/verify/drive.mjs all
npm run docs
```

- `npm run gates` runs every code check CI runs: strict types, Biome, no comments, knip, jscpd and the tests.
- `npm test` runs only the tests.
- `node tools/verify/drive.mjs all` builds the app, starts it on a throwaway database and drives it in headless Chrome.
- `npm run docs` checks this documentation against `scripts/docs-standard.json`.

Agents build this app through [Achentic](https://github.com/Chenophobia/Achentic). Their rules are in `CLAUDE.md`.

## Documentation

- [Index of every page](docs/README.md)
- [Architecture](docs/architecture.md)
- [Runbook](docs/runbook.md)
- [Configuration](docs/reference/configuration.md)

## License

No license file. All rights reserved.
