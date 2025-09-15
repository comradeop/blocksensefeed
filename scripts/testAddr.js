import { ethers } from "ethers";
const RPC = process.env.VITE_AURORA_RPC || "https://testnet.aurora.dev";
const ABI = [
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)"
];
async function main(){
  const addr = process.argv[2];
  if(!addr){ console.error("Usage: node scripts/testAddr.js <address>"); process.exit(1); }
  const provider = new ethers.JsonRpcProvider(RPC);
  const c = new ethers.Contract(addr, ABI, provider);
  try{
    const desc = await c.description().catch(()=>null);
    const dec = await c.decimals().catch(()=>null);
    const ld = await c.latestRoundData();
    const round = ld?.[0] != null ? ld[0].toString() : null;
    const answer = ld?.[1] != null ? ld[1].toString() : null;
    const updatedAt = (ld?.[3] || ld?.[4]) ? (ld[3] || ld[4]).toString() : null;
    console.log("Address:", addr);
    console.log("Description:", desc || "—");
    console.log("Decimals:", dec ? dec.toString() : "—");
    console.log("round:", round, "answer:", answer, "updatedAt:", updatedAt);
  }catch(e){
    console.error("Error calling contract:", e && e.message ? e.message : e);
  }
}
main();
