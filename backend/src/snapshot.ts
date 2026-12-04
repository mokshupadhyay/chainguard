// Writes a static snapshot of the indexed on-chain history, so a frontend hosted without the API
// can still show real past loops. Same indexer and decoding as the API; nothing here is hand-written data.
// Usage: GUARD_FACTORY=… MOCK_ERC20=… CHAINGUARD_REACTIVE=… BASE_START_BLOCK=… LASNA_START_BLOCK=… npm run snapshot [out.json]
import { writeFileSync } from "node:fs";
import { createPublicClient, defineChain, http } from "viem";
import { baseSepolia } from "viem/chains";
import { loadConfig, LASNA } from "./config.js";
import { syncAll } from "./indexer.js";
import { MemoryStore } from "./store.js";

const cfg = loadConfig();
const out = process.argv[2] ?? "../frontend/public/history.json";
const lasna = defineChain({
  id: LASNA, name: "Reactive Lasna", nativeCurrency: { name: "Lasna REACT", symbol: "lREACT", decimals: 18 },
  rpcUrls: { default: { http: [cfg.LASNA_RPC] } },
});
const store = new MemoryStore();
const { inserted } = await syncAll(store, cfg, {
  base: createPublicClient({ chain: baseSepolia, transport: http(cfg.BASE_SEPOLIA_RPC) }),
  lasna: createPublicClient({ chain: lasna, transport: http(cfg.LASNA_RPC) }),
});
const events = await store.events({ limit: 200 });
writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), events }, null, 1) + "\n");
console.log(`indexed ${inserted} events, wrote ${events.length} to ${out}`);
