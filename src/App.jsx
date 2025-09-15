// src/App.jsx
import React, { useEffect, useRef, useState, useMemo } from "react";
import { ethers } from "ethers";
import "./App.css";

/*
  Blocksense dashboard — restored full app
  Uses only Blocksense aggregators on Aurora Testnet.
  Charts are memoized to prevent blinking.
*/

const FEEDS = [
  { symbol: "SOL", name: "Solana", aggregator: "0x8Bf647D737c5e00814252E3cB67b90def047AA56", supplyEstimate: 58900000 },
  { symbol: "NEAR", name: "NEAR", aggregator: "0x7869623D03871674351e6f8bd6a5B2aD0a82dc46", supplyEstimate: 108000000 },
  { symbol: "BNB", name: "BNB", aggregator: "0x4842B1b7210a089b451ff41D229bD324Fc6CB305", supplyEstimate: 153000000 }
];

const DEFAULT_RPC = import.meta.env.VITE_AURORA_RPC || "https://testnet.aurora.dev";

const AGG_ABI = [
  "function latestRoundData() view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
  "function getRoundData(uint80) view returns (uint80 roundId,int256 answer,uint256 startedAt,uint256 updatedAt,uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)"
];

const LOGO_MAP = { SOL: "/logos/sol.svg", NEAR: "/logos/near.svg", BNB: "/logos/bnb.svg" };

function formatPrice(p) {
  if (p == null || Number.isNaN(p)) return "—";
  if (p >= 1) return Number(p).toLocaleString(undefined, { maximumFractionDigits: 4 });
  return Number(p).toPrecision(6);
}
function formatCompact(n) {
  if (n == null || Number.isNaN(n)) return "—";
  const abs = Math.abs(Number(n));
  if (abs >= 1e12) return (n/1e12).toFixed(2) + "T";
  if (abs >= 1e9) return (n/1e9).toFixed(2) + "B";
  if (abs >= 1e6) return (n/1e6).toFixed(2) + "M";
  if (abs >= 1e3) return (n/1e3).toFixed(2) + "K";
  return Number(n).toLocaleString();
}
function percentChange(prev, cur) {
  if (prev == null || cur == null) return "—";
  if (prev === 0) return "0.00%";
  const pct = (((cur - prev) / prev) * 100);
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
}
function catmullRom2bezier(pts) {
  if (!pts || pts.length < 2) return "";
  if (pts.length === 2) {
    const [a,b] = pts;
    return `M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`;
  }
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i=0;i<pts.length-1;i++){
    const p0 = pts[i-1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i+1];
    const p3 = pts[i+2] || p2;
    const bp1x = p1[0] + (p2[0]-p0[0])/6;
    const bp1y = p1[1] + (p2[1]-p0[1])/6;
    const bp2x = p2[0] - (p3[0]-p1[0])/6;
    const bp2y = p2[1] - (p3[1]-p1[1])/6;
    d += ` C ${bp1x} ${bp1y}, ${bp2x} ${bp2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}
function seededRandom(seed) {
  let s = seed >>> 0;
  return function() {
    s ^= s << 13; s = s >>> 0;
    s ^= s >>> 17; s = s >>> 0;
    s ^= s << 5;  s = s >>> 0;
    return (s % 1000) / 1000;
  };
}
function makeSyntheticSeries(latestPrice, count = 28, baseTime = Date.now(), jitterFactor = 0.0015) {
  if (latestPrice == null) return [];
  const out = [];
  let p = latestPrice;
  const seed = Math.floor((latestPrice * 1000) % 2147483647) ^ 0x9e3779b9;
  const rand = seededRandom(seed);
  for (let i = count - 1; i >= 0; i--) {
    const t = baseTime - i * 1000;
    const noise = (rand() - 0.5) * (latestPrice * jitterFactor);
    p = Math.max(0, p + noise);
    out.push({ t, p });
  }
  return out;
}
function Sparkline({ values = [], w = 240, h = 52, color = "var(--primary)" }) {
  const computed = useMemo(() => {
    if (!values || values.length === 0) return { empty: true };
    let points = [];
    if (typeof values[0] === "number") {
      points = values.map(p => ({ p }));
    } else {
      points = values.map(pt => ({ p: Number(pt.p || 0) }));
    }
    const pvals = points.map(x => x.p);
    const sum = pvals.reduce((s,v)=>s + Math.round(v*1000), 12345);
    const gid = `sg-${Math.abs(sum)%1000000}`;
    const max = Math.max(...pvals), min = Math.min(...pvals);
    const range = max === min ? 1 : max - min;
    const step = w / Math.max(1, pvals.length - 1);
    const coords = pvals.map((v,i)=>{ const x = Math.round(i*step); const y = Math.round(h - ((v-min)/range)*(h-10) - 5); return [x,y]; });
    const d = catmullRom2bezier(coords);
    return { empty: false, gid, d, coords, color };
  }, [values, w, h, color]);
  if (computed.empty) return <svg width={w} height={h}><path d={`M0 ${h/2} L ${w} ${h/2}`} stroke="#eef2f7" strokeWidth="2" fill="none" /></svg>;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <defs>
        <linearGradient id={computed.gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={computed.color} stopOpacity="0.12"/>
          <stop offset="100%" stopColor={computed.color} stopOpacity="0.00"/>
        </linearGradient>
      </defs>
      <path d={computed.d} stroke={computed.color} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={`${computed.d} L ${w} ${h} L 0 ${h} Z`} fill={`url(#${computed.gid})`} />
    </svg>
  );
}
const MemoSparkline = React.memo(Sparkline);
function AreaChart({ points = [], width = 520, height = 160, color = "var(--primary)" }) {
  const computed = useMemo(() => {
    if (!Array.isArray(points) || points.length === 0) return { empty: true, width, height };
    const normalized = points.every(pt => typeof pt === "number") ? points.map((p,i)=>({ t: Date.now() - (points.length-1-i)*1000, p })) : points.map(pt=>({ t: Number(pt.t)||Date.now(), p: Number(pt.p)||0 }));
    const pts = normalized.length === 1 ? [{ t: normalized[0].t-1000, p: normalized[0].p }, normalized[0]] : normalized;
    const xs = pts.map(p=>p.t), ys = pts.map(p=>p.p);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const xrange = (maxX===minX)?1:(maxX-minX), yrange = (maxY===minY)?1:(maxY-minY);
    const padX = 12, padY = 12;
    const innerW = Math.max(20, width - padX*2), innerH = Math.max(20, height - padY*2);
    const toX = t => padX + ((t - minX)/xrange)*innerW;
    const toY = v => padY + (1 - ((v-minY)/yrange))*innerH;
    const coords = pts.map(pt=>[toX(pt.t), toY(pt.p)]);
    const line = catmullRom2bezier(coords);
    const baselineY = padY + innerH;
    const area = `${line} L ${padX + innerW} ${baselineY} L ${padX} ${baselineY} Z`;
    const checksum = Math.abs(pts.reduce((s,p)=>s + Math.round(p.p*1000), 0)) % 1000000;
    const id = `ag-${checksum}`;
    const grad = `g-${id}`, glow = `h-${id}`, shadow = `s-${id}`;
    const topPrice = maxY != null ? (Math.round(maxY*10000)/10000).toLocaleString() : "";
    return { empty: false, coords, line, area, padX, padY, grad, glow, shadow, topPrice, color };
  }, [points, width, height, color]);
  if (computed.empty) return <div style={{ width, height }} />;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="area-chart">
      <defs>
        <linearGradient id={computed.grad} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={computed.color} stopOpacity="0.16" />
          <stop offset="60%" stopColor={computed.color} stopOpacity="0.04" />
          <stop offset="100%" stopColor={computed.color} stopOpacity="0.00" />
        </linearGradient>
        <linearGradient id={computed.glow} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={computed.color} stopOpacity="0.14" />
          <stop offset="100%" stopColor={computed.color} stopOpacity="0.04" />
        </linearGradient>
        <filter id={computed.shadow} x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="6" stdDeviation="10" floodColor={computed.color} floodOpacity="0.06" /></filter>
      </defs>
      <rect x="0" y="0" width={width} height={height} rx="8" fill="transparent" />
      <path d={computed.area} fill={`url(#${computed.grad})`} stroke="none" />
      <path d={computed.area} fill={`url(#${computed.glow})`} opacity="0.06" />
      <path d={computed.line} stroke={computed.color} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={computed.line} stroke={computed.color} strokeWidth="10" fill="none" opacity="0.06" filter={`url(#${computed.shadow})`} strokeLinecap="round" />
      <text x={computed.padX + 8} y={computed.padY + 14} fontSize="12" fill={computed.color} fontWeight="700">{computed.topPrice}</text>
      {computed.coords.length>0 && (()=>{ const last = computed.coords[computed.coords.length-1]; return <circle cx={last[0]} cy={last[1]} r="3.6" fill={computed.color} stroke="#fff" strokeWidth="1" />; })()}
    </svg>
  );
}
const MemoAreaChart = React.memo(AreaChart);
function TokenLogo({ symbol, size = 56 }) {
  const src = LOGO_MAP[symbol];
  if (!src) return <div className="token-badge-fallback" style={{ width: size, height: size, borderRadius: 10 }}>{symbol?.slice(0,3)}</div>;
  return <img src={src} alt={`${symbol} logo`} className="token-logo" width={size} height={size} onError={(e)=>{ e.currentTarget.style.display="none"; }} />;
}
export default function App() {
  const providerRef = useRef(null);
  const mounted = useRef(true);
  const polling = useRef(false);
  const [intervalMs] = useState(1000);
  const [state, setState] = useState({});
  const [status, setStatus] = useState("idle");
  useEffect(()=>{
    mounted.current = true;
    providerRef.current = new ethers.JsonRpcProvider(DEFAULT_RPC);
    const init = {};
    for (const f of FEEDS) {
      let hist = [];
      try { const raw = localStorage.getItem(`bs_history_${f.symbol}`); if (raw) hist = JSON.parse(raw); } catch(e) {}
      const spark = Array.isArray(hist) ? hist.slice(-30) : [];
      init[f.symbol] = { price: null, prev: null, decimals: null, raw: null, updatedAt: null, spark, history: hist, lastSeen: null };
    }
    setState(init);
    startLoop();
    return ()=>{ mounted.current = false; stopLoop(); };
  }, []);
  useEffect(()=>{ stopLoop(); startLoop(); }, [intervalMs]);
  function startLoop(){ if (polling.current) return; polling.current = true; (async function loop(){ while(polling.current){ try{ setStatus('fetching'); await fetchAll(); }catch(e){ console.error(e); } finally{ if (!polling.current) break; await new Promise(r=>setTimeout(r, intervalMs)); } } setStatus('idle'); })(); }
  function stopLoop(){ polling.current = false; }
  async function fetchAll(){
    if (!providerRef.current) return;
    const next = {...state};
    for (const f of FEEDS) {
      try {
        const res = await fetchOne(f);
        const existing = next[f.symbol] || { spark: [], history: [] };
        const prev = existing.price != null ? existing.price : null;
        const spark = Array.isArray(existing.spark) ? [...existing.spark] : [];
        if (res.price != null) {
          const t = res.updatedAt ? res.updatedAt * 1000 : Date.now();
          spark.push({ t, p: res.price });
          if (spark.length > 80) spark.shift();
        } else {
          if (spark.length > 0) {
            const last = spark[spark.length-1];
            spark.push({ t: last.t, p: last.p });
            if (spark.length > 80) spark.shift();
          }
        }
        let history = Array.isArray(existing.history) ? [...existing.history] : [];
        if (res.raw && res.raw !== "0") {
          const t = res.updatedAt ? res.updatedAt*1000 : Date.now();
          history.push({ t, p: res.price, round: res.round || null });
          if (history.length > 2500) history = history.slice(-2500);
          try { localStorage.setItem(`bs_history_${f.symbol}`, JSON.stringify(history)); } catch(e){}
        }
        next[f.symbol] = { ...existing, ...res, prev, spark, history, lastSeen: Date.now() };
      } catch (e) {
        console.error("fetchAll error", f.symbol, e);
      }
      await new Promise(r => setTimeout(r, 90));
    }
    if (mounted.current) setState(next);
  }
  async function fetchOne(feed){
    try {
      const zero = "0x0000000000000000000000000000000000000000";
      if (!feed.aggregator || feed.aggregator === zero) return { price: null, raw: null, decimals: null, updatedAt: null };
      const c = new ethers.Contract(feed.aggregator, AGG_ABI, providerRef.current);
      const ld = await c.latestRoundData();
      const round = ld && ld[0] != null ? ld[0].toString() : null;
      const ans = ld && ld[1] != null ? ld[1].toString() : null;
      const updatedAtRaw = (ld && ld[3]) ? ld[3].toString() : (ld && ld[4]) ? ld[4].toString() : null;
      let decimals = 8;
      try { const d = await c.decimals(); decimals = Number(d.toString()); } catch (e) {}
      const price = ans && ans !== "0" ? Number(ans) / Math.pow(10, decimals) : null;
      const updatedAt = updatedAtRaw ? Number(updatedAtRaw) : null;
      return { round, price, raw: ans, decimals, updatedAt };
    } catch (e) {
      console.error("fetchOne error", e && e.message ? e.message : e);
      return { price: null, raw: null, decimals: null, updatedAt: null };
    }
  }
  const totals = FEEDS.reduce((acc,f)=>{
    const s = state[f.symbol];
    const price = s && s.price ? s.price : null;
    const supplyUsed = f.supplyEstimate || 0;
    const marketCap = (price != null) ? price * supplyUsed : 0;
    acc.marketCap += marketCap;
    acc.count += 1;
    return acc;
  }, {marketCap:0, count:0});
  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="brand">
          <img src="/logos/logos.svg" alt="Blocksense" className="app-logo" />
          <div>
            <div className="title">Blocksense Oracle</div>
            <div className="subtitle">Aurora Testnet — Blocksense aggregators (on-chain only)</div>
          </div>
        </div>
        <div className="right-controls">
          <div className={`live-pill ${status === "fetching" ? "on" : ""}`}>{status === "fetching" ? "Live" : "Idle"}</div>
        </div>
      </header>
      <section className="summary-row">
        <div className="stat-card">
          <div className="stat-title">Market Cap (est.)</div>
          <div className="stat-value">${formatCompact(totals.marketCap)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-title">Feeds shown</div>
          <div className="stat-value">{totals.count}</div>
        </div>
      </section>
      <main className="cards-grid">
        {FEEDS.map(feed=>{
          const d = state[feed.symbol] || { spark: [], history: [] };
          let chartPoints = [];
          if (Array.isArray(d.history) && d.history.length >= 2) {
            chartPoints = d.history;
          } else if (Array.isArray(d.spark) && d.spark.length > 1) {
            chartPoints = d.spark;
          } else if (d.price != null) {
            const baseTime = (d.updatedAt ? d.updatedAt*1000 : (d.lastSeen || Date.now()));
            chartPoints = makeSyntheticSeries(d.price, 28, baseTime, 0.0015);
          } else {
            chartPoints = [];
          }
          const change = (d.spark && d.spark.length > 1) ? percentChange(d.spark[0].p, d.spark[d.spark.length-1].p) : "—";
          const supplyEst = feed.supplyEstimate ? feed.supplyEstimate : null;
          const marketCapEst = (d.price != null && supplyEst) ? d.price * supplyEst : null;
          const sparkForSparkline = Array.isArray(d.spark) && d.spark.length > 0 ? d.spark : [];
          return (
            <article className="token-card" key={feed.symbol} style={{ borderTopColor: "var(--primary)" }}>
              <div className="card-head">
                <div className="left">
                  <div className="logo-wrap"><TokenLogo symbol={feed.symbol} size={56} /></div>
                  <div>
                    <div className="token-name">{feed.name}</div>
                    <div className="token-symbol">{feed.symbol}</div>
                  </div>
                </div>
                <div className="right">
                  <div className="price">{ d.price != null ? `$${formatPrice(d.price)}` : "—" }</div>
                  <div className={`pct ${change.startsWith("-") ? "neg" : "pos"}`}>{ change }</div>
                  <div className="last-updated">
                    { d.updatedAt ? `Updated ${new Date(d.updatedAt*1000).toLocaleTimeString()}` : d.lastSeen ? `Seen ${new Date(d.lastSeen).toLocaleTimeString()}` : "" }
                  </div>
                </div>
              </div>
              <div className="card-spark">
                <MemoSparkline values={sparkForSparkline} w={360} h={64} />
              </div>
              <div className="card-chart">
                <MemoAreaChart points={chartPoints} width={660} height={170} />
              </div>
              <div className="card-stats">
                <div className="stat">
                  <div className="slabel">Market Cap</div>
                  <div className="sval">{ marketCapEst ? `$${formatCompact(marketCapEst)} (est.)` : "—" }</div>
                </div>
                <div className="stat">
                  <div className="slabel">Supply</div>
                  <div className="sval">{ supplyEst ? `${formatCompact(supplyEst)} (est.)` : "—" }</div>
                </div>
              </div>
            </article>
          );
        })}
      </main>
      <footer className="page-footer">Tip: prices are read exclusively from Blocksense aggregators on Aurora Testnet. Supply/market-cap are estimates from configured values.</footer>
    </div>
  );
}
