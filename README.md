# 🛡️ ChainGuard

Track: **Set It and Forget It** (Reactive Omni Buildathon).

A reactive on-chain watchdog for token approvals. Your **Guard** (a vault you own on Base Sepolia) holds your tokens. A **reactive contract on Reactive Lasna** watches approvals, evaluates your policy inside `react()` (unlimited approvals, an allowance cap, and an optional trusted-spender allowlist), and — when a dangerous (e.g. unlimited) approval appears — triggers a callback that makes the Guard revoke it. No keeper bot.

> **Honest scope:** ChainGuard cannot revoke approvals for a plain EOA. Tokens live in your Guard, which is the approver.

## Status
| Item | State |
|---|---|
| Contracts + Foundry tests (51) | ✅ passing locally |
| Backend API (10 tests) / Frontend build | ✅ passing locally |
| Testnet deployment & live loop | ✅ deployed and run on 3 Dec 2026 (addresses and hashes below) |
| Contract addresses / tx hashes | ✅ recorded below, all from the real deployment |
| Public URL | ✅ https://chainguard-ivory.vercel.app (frontend and API on Vercel, deployed 4 Dec 2026) |

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Flow: factory `GuardCreated` registers the Guard on Lasna (runtime, Guard-scoped subscriptions) → `approve` → Reactive event detection → `react()` policy decision → callback via Base Sepolia proxy → `Guard.revoke` → `approve(spender, 0)`.

## Stack
Solidity + Foundry · Vite/React/TS/Tailwind/wagmi/viem · Express/TS/Zod · Postgres (Neon) · Vercel.

What is hosted today (4 Dec 2026): the frontend at https://chainguard-ivory.vercel.app and the API at https://chainguard-api.vercel.app, both on Vercel, with a Neon Postgres index. The dashboard reads policy, allowances and loop events straight from the two chains, so the live loop works with the API down. The API only indexes logs: it feeds the "Recent on-chain activity" list on the landing page, where every row links to its transaction on the explorer. The hosted API has no background timer, so a page visit asks it to index new blocks (`POST /api/sync`). If the API is unreachable the list falls back to `frontend/public/history.json`, a snapshot written by the same indexer (`cd backend && npm run snapshot`).

## Local setup
```bash
cp .env.example .env            # fill in later; never commit
./scripts/install-deps.sh       # pinned reactive-lib-omni (not vendored; see docs/DEPLOYMENT.md §D)
cd contracts && forge test      # 51 tests (see note below if `forge` is not Foundry)
cd ../backend && npm i && npm test && npm run dev     # in-memory store if DATABASE_URL unset
cd ../frontend && cp .env.example .env && npm i && npm run dev   # http://localhost:5173
```
Tests/checks: `forge test` (if `forge test` says "'test' is not a Forge command", another tool named `forge` — e.g. Atlassian Forge CLI — shadows Foundry; run `$(./scripts/find-forge.sh) test`); backend `npm run typecheck && npm run lint && npm test && npm run build`; frontend `npm run build && npm run lint`.

## Try it live
1. Open https://chainguard-ivory.vercel.app. Without a wallet you can already see past loops under "Recent on-chain activity", each linked to the explorer.
2. To run a loop yourself: connect a wallet on Base Sepolia with a little test ETH for gas, click **Deploy Guard**, then **Mint 1,000 demo tokens**.
3. Wait for **Policy active on Reactive Lasna**, then click **Approve UNLIMITED** and watch the loop: approval on Base Sepolia, `react()` on Lasna, revoke callback, allowance back to 0.

Full walkthrough: [docs/DEMO.md](docs/DEMO.md).

## Deploy / demo
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/DEMO.md](docs/DEMO.md)

**Demo video (2:28):** https://youtu.be/_3EXbQRuswI

The video is a live recording on the two testnets. Its loop is a separate run from the ones listed below:
[approval on Base Sepolia](https://sepolia.basescan.org/tx/0x87468366f0e5dba4c3118f9119c1832f23271eb823f81b1dab8da2f5f09d65dd) →
[`react()` on Reactive Lasna](https://lasna.reactscan.net/tx/0x473174a7985505950e34e2681e7e34f47d2e424d32592ecb1aafbf429730607b) →
[revoke callback on Base Sepolia](https://sepolia.basescan.org/tx/0x137653ab7457f5b763e70580ba34553ec9ed5cea0e6740f5d1be24333cb9e45b).

## Contract addresses & explorers
Deployed 3 Dec 2026. Explorers: [Basescan Sepolia](https://sepolia.basescan.org) · [Reactscan Lasna](https://lasna.reactscan.net)

| Contract | Chain | Address |
|---|---|---|
| `ChainGuardReactive` | Reactive Lasna (5318007) | [`0x4afc2f4df017cE3E61692cd9c436AA05808b3782`](https://lasna.reactscan.net/address/0x4afc2f4df017ce3e61692cd9c436aa05808b3782) |
| `GuardFactory` | Base Sepolia (84532) | [`0x098FA66C4A93C2215B3216175470fe2e94E1C99e`](https://sepolia.basescan.org/address/0x098FA66C4A93C2215B3216175470fe2e94E1C99e) |
| `MockERC20` (demo token) | Base Sepolia (84532) | [`0x4afc2f4df017cE3E61692cd9c436AA05808b3782`](https://sepolia.basescan.org/address/0x4afc2f4df017cE3E61692cd9c436AA05808b3782) |
| Demo Guard (`GuardModule`) | Base Sepolia (84532) | [`0x0B3b4334BDaa822bDD7810B4fa09D884ABe79b16`](https://sepolia.basescan.org/address/0x0B3b4334BDaa822bDD7810B4fa09D884ABe79b16) |

The reactive contract and the demo token have the same address. They are different contracts on different chains: the deployer happened to be at the same nonce on both.

## Full loop on-chain (origin event → `react()` → callback)

**Loop 1, unlimited approval revoked.** Block timestamps put the whole loop inside about one second.

| Step | Chain | Transaction | Block time (UTC seconds) |
|---|---|---|---|
| Guard approves an UNLIMITED allowance (origin event `Approval`) | Base Sepolia | [`0xd01b2921…1304fd`](https://sepolia.basescan.org/tx/0xd01b2921caa9fb5fadbc99538080948e3e0228adf3f0226952fc2471fc1304fd) | 1796274166 |
| `react()` decides and emits `RevokeRequested` | Reactive Lasna | [`0x74ce07cb…589666`](https://lasna.reactscan.net/tx/0x74ce07cb27efc19671a92e2fc60f98b95ba9668cbbac997c5a0022629e589666) | 1796274165 |
| Callback: the Guard revokes (`Revoked`, allowance back to 0) | Base Sepolia | [`0xf0fbcc11…24f45f`](https://sepolia.basescan.org/tx/0xf0fbcc110058c731d7fd0bd241fcc251b0363727835d116a5674d6c58c24f45f) | 1796274167 |
| `react()` sees the resulting `Approval(…, 0)` and ignores it (`ApprovalIgnored`, so no loop) | Reactive Lasna | [`0x0f079d49…4326f2`](https://lasna.reactscan.net/tx/0x0f079d49e5682657b57fefac0b3ea3a8330f1298d31c29b4180e23a7a04326f2) | 1796274166 |

The two chains' clocks are not synchronised, which is why the Lasna timestamp is one second before the origin transaction.

**Loop 2, Guard registration handshake.**

| Step | Chain | Transaction | Block time (UTC seconds) |
|---|---|---|---|
| `createGuard` (origin event `GuardCreated`) | Base Sepolia | [`0x6318d3af…c69ee5`](https://sepolia.basescan.org/tx/0x6318d3af51c05b9937b4604b7253c73267b3245e51eb697e331c8d2510c69ee5) | 1796273921 |
| `react()` registers the Guard and subscribes to it (`GuardRegistered`) | Reactive Lasna | [`0x7b87b0a4…dee8b2`](https://lasna.reactscan.net/tx/0x7b87b0a4efc8e4a2ed02fb71552b29e318de2789391b0f0cb76886686edee8b2) | 1796273921 |
| Callback: `confirmRegistered` reaches the Guard (`ProtectionConfirmed`) | Base Sepolia | [`0xaf2003fa…5c66bf`](https://sepolia.basescan.org/tx/0xaf2003facdf1c149729e73e681099df14ea6226c9f8a3b6d48a36db7645c66bf) | 1796273922 |

Deployment transactions: token [`0x08cd7b13…85e71a`](https://sepolia.basescan.org/tx/0x08cd7b135cfed38db72f9bfa88aa181453cfc18accfcbeda9731acfeed85e71a) · reactive [`0x80d160bb…e75b59`](https://lasna.reactscan.net/tx/0x80d160bb375e48e457aff661b21e625f6e065da6b3a5e5ebe6fe1e30bce75b59) · factory [`0x0e16c1cc…3e8b79`](https://sepolia.basescan.org/tx/0x0e16c1cc1ec5327a95b8b5f6350a1cc1b16ea2a623f8b284bcb54b2e403e8b79) · `setFactory` [`0xc3eae9a2…be5513`](https://lasna.reactscan.net/tx/0xc3eae9a2832fff0358b777e3ebd108ffd004ba225ee1448af1b53f27c4be5513).

Reproduce: `./scripts/verify-deployment.sh` (read-only), then `./scripts/live-loop.sh`.

License: MIT for this repository's own code. `reactive-lib-omni` (Reactive Network) is a separate dependency with no published license; it is not redistributed here.
