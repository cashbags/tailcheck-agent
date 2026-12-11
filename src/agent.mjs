// Longtail Guard core — grounded due-diligence memos from CoinGecko
// onchain data (GeckoTerminal public API; optional server proxy injects an
// Analyst key server-side, never in the frontend). DexScreener/Jupiter are
// labelled fallbacks for price/liquidity only when CoinGecko is unreachable
// from the visitor's browser (mobile IP rate limits / Cloudflare).
import { scoreToken, breakdownToken, isSolanaAddress } from './verdict.mjs';

export const TICKERS = {
  SOL: 'So11111111111111111111111111111111111111112',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  POPCAT: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
  SKR: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  PYTH: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
  RAY: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  JTO: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
};
export const NAMES = { SOL:'Solana', USDC:'USD Coin', BONK:'Bonk', WIF:'dogwifhat', POPCAT:'Popcat', SKR:'Seeker', JUP:'Jupiter', PYTH:'Pyth Network', RAY:'Raydium', JTO:'Jito' };
const BASE = (typeof process !== 'undefined' && process.env?.COINGECKO_PROXY_URL) || 'https://api.geckoterminal.com/api/v2';
const num = v => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const yes = v => v === true || v === 'yes';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Browser-safe fetch: explicit CORS mode, no credentials, no referrer, no
// custom headers that would trigger a preflight the public APIs reject.
async function getJson(url, label, diag) {
  for (let a = 0; a < 3; a++) {
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000);
      const r = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: c.signal, mode: 'cors', credentials: 'omit',
        cache: 'no-store', referrerPolicy: 'no-referrer',
      });
      clearTimeout(t);
      if (r.ok) return await r.json();
      diag?.push(`${label} HTTP ${r.status}`);
      if (r.status !== 429 && r.status < 500) return null;
    } catch (e) { diag?.push(`${label} ${e?.name === 'AbortError' ? 'timeout' : 'network'}`); }
    if (a < 2) await sleep(700 * (a + 1));
  }
  return null;
}
export function resolveInput(text) {
  const mint = (text || '').match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)?.[0];
  if (mint && isSolanaAddress(mint)) return mint;
  const tick = (text || '').toUpperCase().match(/\b[A-Z]{2,10}\b/g)?.find(w => TICKERS[w]);
  return tick ? TICKERS[tick] : null;
}
const dexPairs = j => Array.isArray(j) ? j : (j?.pairs ?? []);
export async function fetchReport(address) {
  const diag = [];
  let [infoJ, poolsJ, dexJ, jupJ] = await Promise.all([
    getJson(`${BASE}/networks/solana/tokens/${address}/info`, 'GT', diag),
    getJson(`${BASE}/networks/solana/tokens/${address}/pools`, 'GT', diag),
    getJson(`https://api.dexscreener.com/tokens/v1/solana/${address}`, 'DEX', diag),
    getJson(`https://lite-api.jup.ag/price/v3?ids=${address}`, 'JUP', diag),
  ]);
  // Sequential fallbacks: a parallel burst from a mobile browser can get
  // every source rate-limited at once; retry one-by-one through alternate
  // endpoints before giving up. This is the SKR "no live source" fix.
  if (!dexPairs(dexJ).length)
    dexJ = await getJson(`https://api.dexscreener.com/latest/dex/tokens/${address}`, 'DEX', diag);
  if (!jupJ?.[address])
    jupJ = await getJson(`https://lite-api.jup.ag/price/v3?ids=${address}`, 'JUP', diag);
  let info = infoJ?.data?.attributes;
  if (!info?.name)
    info = (await getJson(`${BASE}/networks/solana/tokens/${address}`, 'GT', diag))?.data?.attributes ?? {};
  if (!(poolsJ?.data?.length) && !dexPairs(dexJ).length && !jupJ?.[address])
    poolsJ = await getJson(`${BASE}/networks/solana/tokens/${address}/pools?page=1`, 'GT', diag);

  const pools = poolsJ?.data ?? [];
  const top = [...pools].sort((a, b) => Number(b?.attributes?.reserve_in_usd ?? 0) - Number(a?.attributes?.reserve_in_usd ?? 0))[0]?.attributes ?? {};
  const pair = [...dexPairs(dexJ)].sort((a, b) => Number(b?.liquidity?.usd ?? 0) - Number(a?.liquidity?.usd ?? 0))[0];
  const jp = jupJ?.[address];
  const created = top.pool_created_at ? Date.parse(top.pool_created_at) : pair?.pairCreatedAt;
  const liveSource = info.name || pools.length ? 'CoinGecko' : pair ? 'DexScreener' : jp ? 'Jupiter' : null;
  if (!liveSource) {
    const why = [...new Set(diag)].join(' · ');
    throw new Error(`No live source answered for that mint${why ? ` (${why})` : ''} — check the address and retry.`);
  }
  const known = Object.keys(TICKERS).find(k => TICKERS[k] === address);
  const report = {
    address,
    name: known ? NAMES[known] : (info.name ?? pair?.baseToken?.name ?? 'Unknown token'),
    symbol: known ?? (info.symbol ?? pair?.baseToken?.symbol ?? '???').toUpperCase(),
    priceUsd: num(top.token_price_usd) ?? num(top.base_token_price_usd) ?? num(pair?.priceUsd) ?? num(jp?.usdPrice),
    liquidityUsd: num(top.reserve_in_usd) ?? num(pair?.liquidity?.usd) ?? num(jp?.liquidity),
    volume24hUsd: num(top.volume_usd?.h24) ?? num(pair?.volume?.h24),
    mintAuthority: info.mint_authority==null?null:yes(info.mint_authority), freezeAuthority: info.freeze_authority==null?null:yes(info.freeze_authority),
    top10HolderPct: num(info.holders?.distribution_percentage?.top_10),
    poolAgeHours: created ? Math.max((Date.now() - created) / 3.6e6, 0) : null,
    honeypot: yes(info.is_honeypot),
    imageUrl: info.image_url || pair?.info?.imageUrl || null,
    liveSource, checkedAt: new Date().toISOString(),
  };
  const scored = scoreToken(report);
  if (liveSource !== 'CoinGecko') {
    // Fallback sources carry no security fields: unknown authority must
    // never read as "revoked / no red flags". Cap below Looks OK.
    scored.flags = ['CoinGecko security data unreachable — mint/freeze/holder checks unavailable, treat with caution', ...scored.flags];
    scored.score = Math.min(scored.score, 74);
    scored.verdict = scored.score >= 45 ? 'Caution' : 'High risk';
  }
  return { ...report, ...scored, breakdown: breakdownToken(report) };
}
export const fmtUsd = v => v == null ? 'n/a' : v >= 1e9 ? `$${(v/1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v/1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v/1e3).toFixed(1)}k` : `$${v.toFixed(2)}`;
export function memo(r) {
  const lines = [
    `${r.name} (${r.symbol}) — ${r.score}/100 · ${r.verdict}`,
    `Price ${r.priceUsd == null ? 'n/a' : '$' + r.priceUsd.toPrecision(4)} · Liquidity ${fmtUsd(r.liquidityUsd)} · 24h volume ${fmtUsd(r.volume24hUsd)}`,
    `Mint authority ${r.mintAuthority==null?'n/a':r.mintAuthority?'ACTIVE':'revoked'} · Freeze ${r.freezeAuthority==null?'n/a':r.freezeAuthority?'ACTIVE':'revoked'} · Top-10 holders ${r.top10HolderPct == null ? 'n/a' : r.top10HolderPct.toFixed(1) + '%'} · Pool age ${r.poolAgeHours == null ? 'n/a' : r.poolAgeHours < 48 ? r.poolAgeHours.toFixed(1) + 'h' : Math.round(r.poolAgeHours/24) + 'd'}`,
    ...(r.flags.length ? r.flags.map(f => `⚠ ${f}`) : ['✓ No red flags from CoinGecko security, liquidity, holder or pool-age checks.']),
    `Source: ${r.liveSource} onchain data · Data by CoinGecko · Solana mainnet · Not financial advice.`,
  ];
  return lines.join('\n');
}
export function diffWatch(prev, next) {
  const alerts = [];
  if (prev.liquidityUsd && next.liquidityUsd && next.liquidityUsd < prev.liquidityUsd * 0.7)
    alerts.push(`Liquidity dropped ${fmtUsd(prev.liquidityUsd)} → ${fmtUsd(next.liquidityUsd)}`);
  if (!prev.mintAuthority && next.mintAuthority) alerts.push('Mint authority became active');
  if (!prev.freezeAuthority && next.freezeAuthority) alerts.push('Freeze authority became active');
  if (Math.abs(next.score - prev.score) >= 10) alerts.push(`Score moved ${prev.score} → ${next.score}`);
  return alerts;
}
