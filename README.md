# TailCheck Agent

**Paste a ticker or Solana mint. Get a grounded due-diligence memo in chat.**

Long Tail hackathon entry — **AI Agents track** (Superteam Earn × CoinGecko). Deadline 15 Dec 2026 23:59 UTC.

TailCheck Agent is a token due-diligence agent for Solana long-tail tokens. Ask `check BONK`, `watch SKR`, or paste any mint address: the agent fetches live CoinGecko onchain data, runs the transparent TailCheck scoring engine (reused from [tailcheck-seeker](https://github.com/corruptors/tailcheck-seeker), the Seeker app), and writes a short memo where every number is traceable to its source — no invented figures.

## What it does
- **Chat due diligence** — ticker or mint in, 0–100 safety score + plain-language red flags out
- **CoinGecko at the core** — token info (mint/freeze authority, holder distribution, logo), deepest-pool liquidity, 24h volume, price, pool age; attributed in every memo ("Data by CoinGecko")
- **Watchlist monitoring** — `watch SKR` saves a token; re-check flags liquidity drops >30%, authority changes, and score moves ≥10
- **Verify links** — every memo links to GeckoTerminal (CoinGecko) and Solscan
- **Labelled fallbacks** — if CoinGecko is unreachable from the client, DexScreener/Jupiter refresh price/liquidity and the memo says so; never mock data labelled live

## Run it
```bash
npm start          # http://localhost:8787
npm test           # unit tests
npm run live       # live endpoint test: SOL, BONK, SKR memos
```
No build step, no dependencies. `index.html` + `src/agent.mjs` run as-is on any static host.

## API key safety
No CoinGecko key ships in the frontend or repo. Live data uses CoinGecko's public GeckoTerminal onchain API. For Analyst-plan capacity, `server.mjs` proxies `/api/coingecko/*` and injects `COINGECKO_API_KEY` server-side only (see `.env.example`).

## CoinGecko endpoints used
- `GET /networks/solana/tokens/{address}/info` — security, holders, identity
- `GET /networks/solana/tokens/{address}/pools` — deepest pool liquidity/volume/age
- `GET /networks/solana/tokens/{address}` — identity fallback

## Architecture
`src/agent.mjs` (resolve → fetch → memo → watch-diff) · `src/verdict.mjs` (scoring engine shared with TailCheck Seeker) · `index.html` (chat UI) · `server.mjs` (static + optional key proxy).

Built by Damai Darmawan. Not financial advice.
