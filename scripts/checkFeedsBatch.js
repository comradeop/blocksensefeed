import { ethers } from "ethers";
const RPC = process.env.VITE_AURORA_RPC || "https://testnet.aurora.dev";
const AGG_ADDRESSES = {
  "SOL/USD": "0x8Bf647D737c5e00814252E3cB67b90def047AA56",
  "SOL/USDT": "0x76BD8fB563bD196a7008095ed0dc960753283e1",
  "SOL/USDC": "0x2F41b1a0298E0005b68FFe1Caca84CBB0E31a239"
};
const ABI = [
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)"
];
async function checkOne(symbol, addr) {
  try {
    const provider = new ethers.JsonRpcProvider(RPC);
    const c = new ethers.Contract(addr, ABI, provider);
    const desc = await c.description().catch(() => symbol);
    const decimals = await c.decimals().catch(() => 8);
    const data = await c.latestRoundData();
    const round = data?.[0]?.toString() || null;
    const answer = data?.[1]?.toString() || null;
    const updatedAt = (data?.[3] || data?.[4])?.toString() || null;
    console.log(`\n---- ${symbol} (${desc}) ----`);
    console.log("Address:", addr);
    console.log("Decimals:", decimals.toString());
    if (!answer || answer === "0") {
      console.log("⚠️ Feed not published yet (answer is zero)");
    } else {
      const price = Number(answer) / Math.pow(10, Number(decimals));
      console.log("Round:", round);
      console.log("Answer (raw):", answer);
      console.log("UpdatedAt:", updatedAt ? new Date(Number(updatedAt) * 1000).toISOString() : "—");
      console.log("✅ Price:", price);
    }
    console.log(`Explorer: https://explorer.testnet.aurora.dev/address/${addr}`);
  } catch (e) {
    console.error(`❌ Error for ${symbol}:`, e.message);
  }
}
async function main() {
  console.log("Using RPC:", RPC);
  for (const [sym, addr] of Object.entries(AGG_ADDRESSES)) {
    await checkOne(sym, addr);
    await new Promise((r) => setTimeout(r, 200));
  }
}
main();
