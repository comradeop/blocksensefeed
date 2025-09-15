import { ethers } from "ethers";
const RPC = process.env.VITE_AURORA_RPC || "https://testnet.aurora.dev";
const FEEDS = [
  { symbol: "FOXY", address: "0x9fAb38E38d526c6ba82879c6bDe1c4Fd73378f17" },
  { symbol: "PERP", address: "0xdE518fA4Bd7BD8dBa93c5bE9a238277139C14F76" },
  { symbol: "MEME", address: "0x5A46d8Ed6Aa3123F2dAa317333FDaDca27E0038f" },
  { symbol: "SOL", address: "0xA09466a337b56A364Da934cC20d59987E9c4e035" },
  { symbol: "NEAR", address: "0x845De9E2a1852Dd2A423B037DF3F21E780981484" }
];
const ABI = [
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)"
];
async function checkOne(provider, symbol, addr) {
  try {
    const c = new ethers.Contract(addr, ABI, provider);
    const decimals = await c.decimals().catch(()=>null);
    const desc = await c.description().catch(()=>symbol);
    const r = await c.latestRoundData();
    const round = r?.[0] != null ? r[0].toString() : null;
    const answer = r?.[1] != null ? r[1].toString() : null;
    const updatedAt = (r?.[3] || r?.[4]) ? (r[3] || r[4]).toString() : null;
    return { symbol, addr, description: desc, decimals: decimals ? decimals.toString() : null, round, answer, updatedAt };
  } catch (e) {
    return { symbol, addr, error: e && e.message ? e.message : String(e) };
  }
}
async function main() {
  console.log("Using RPC:", RPC);
  const provider = new ethers.JsonRpcProvider(RPC);
  const results = [];
  for (const f of FEEDS) {
    process.stdout.write(`Checking ${f.symbol}... `);
    const r = await checkOne(provider, f.symbol, f.address);
    results.push(r);
    if (r.error) {
      console.log("ERR");
      console.log("  ->", r.error);
    } else {
      const live = (r.answer && r.answer !== "0");
      console.log(live ? "LIVE" : "NO DATA");
      console.log(`  -> round=${r.round} answer=${r.answer} decimals=${r.decimals} updatedAt=${r.updatedAt}`);
    }
    await new Promise(res => setTimeout(res, 150));
  }
  console.log("\nSummary: feeds with non-zero answers (live):");
  let any = false;
  for (const r of results) {
    if (!r.error && r.answer && r.answer !== "0") {
      any = true;
      const price = Number(r.answer) / Math.pow(10, Number(r.decimals || 8));
      console.log(` - ${r.symbol} ${r.addr} -> price=${price} (round ${r.round})`);
    }
  }
  if (!any) console.log("  (none of the scanned feeds are publishing right now)");
}
main().catch(e => { console.error("Fatal:", e); process.exit(1); });
