// TailCheck Agent core — grounded due-diligence memos from CoinGecko
// onchain data (GeckoTerminal public API; optional server proxy injects an
// Analyst key server-side, never in the frontend). DexScreener/Jupiter are
// labelled fallbacks for price/liquidity only when CoinGecko is unreachable.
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
const BASE = (typeof process !== 'undefined' && process.env?.COINGECKO_PROXY_URL) || 'https://api.geckoterminal.com/api/v2';
const num = v => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const yes = v => v === true || v === 'yes';
async function getJson(url) {
  for (let a = 0; a < 3; a++) {
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000);
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: c.signal });
      clearTimeout(t);
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) return null;
    } catch {}
    if (a < 2) await new Promise(r => setTimeout(r, 700 * (a + 1)));
  }
  return null;
}
export function resolveInput(text) {
  const mint = (text || '').match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)?.[0];
  if (mint && isSolanaAddress(mint)) return mint;
  const tick = (text || '').toUpperCase().match(/\b[A-Z]{2,10}\b/g)?.find(w => TICKERS[w]);
  return tick ? TICKERS[tick] : null;
}
export async function fetchReport(address) {
  const [infoJ, poolsJ, dexJ, jupJ] = await Promise.all([
    getJson(`${BASE}/networks/solana/tokens/${address}/info`),
    getJson(`${BASE}/networks/solana/tokens/${address}/pools`),
    getJson(`https://api.dexscreener.com/tokens/v1/solana/${address}`),
    getJson(`https://lite-api.jup.ag/price/v3?ids=${address}`),
  ]);
  let info = infoJ?.data?.attributes;
  if (!info?.name) info = (await getJson(`${BASE}/networks/solana/tokens/${address}`))?.data?.attributes ?? {};
  const pools = poolsJ?.data ?? [];
  const top = [...pools].sort((a, b) => Number(b?.attributes?.reserve_in_usd ?? 0) - Number(a?.attributes?.reserve_in_usd ?? 0))[0]?.attributes ?? {};
  const pair = (Array.isArray(dexJ) ? dexJ : []).sort((a, b) => Number(b?.liquidity?.usd ?? 0) - Number(a?.liquidity?.usd ?? 0))[0];
  const jp = jupJ?.[address];
  const created = top.pool_created_at ? Date.parse(top.pool_created_at) : pair?.pairCreatedAt;
  const liveSource = info.name || pools.length ? 'CoinGecko' : pair ? 'DexScreener' : jp ? 'Jupiter' : null;
  if (!liveSource) throw new Error('No live source answered for that mint — check the address and retry.');
  const report = {
    address,
    name: address === TICKERS.SOL ? 'Solana' : (info.name ?? pair?.baseToken?.name ?? 'Unknown token'),
    symbol: info.symbol ?? pair?.baseToken?.symbol ?? '???',
    priceUsd: num(top.token_price_usd) ?? num(pair?.priceUsd) ?? num(jp?.usdPrice),
    liquidityUsd: num(top.reserve_in_usd) ?? num(pair?.liquidity?.usd) ?? num(jp?.liquidity),
    volume24hUsd: num(top.volume_usd?.h24) ?? num(pair?.volume?.h24),
    mintAuthority: yes(info.mint_authority), freezeAuthority: yes(info.freeze_authority),
    top10HolderPct: num(info.holders?.distribution_percentage?.top_10),
    poolAgeHours: created ? Math.max((Date.now() - created) / 3.6e6, 0) : null,
    honeypot: yes(info.is_honeypot),
    imageUrl: info.image_url || pair?.info?.imageUrl || null,
    liveSource, checkedAt: new Date().toISOString(),
  };
  return { ...report, ...scoreToken(report), breakdown: breakdownToken(report) };
}
export const fmtUsd = v => v == null ? 'n/a' : v >= 1e9 ? `$${(v/1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v/1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v/1e3).toFixed(1)}k` : `$${v.toFixed(2)}`;
export function memo(r) {
  const lines = [
    `${r.name} (${r.symbol}) — ${r.score}/100 · ${r.verdict}`,
    `Price ${r.priceUsd == null ? 'n/a' : '$' + r.priceUsd.toPrecision(4)} · Liquidity ${fmtUsd(r.liquidityUsd)} · 24h volume ${fmtUsd(r.volume24hUsd)}`,
    `Mint authority ${r.mintAuthority ? 'ACTIVE' : 'revoked'} · Freeze ${r.freezeAuthority ? 'ACTIVE' : 'revoked'} · Top-10 holders ${r.top10HolderPct == null ? 'n/a' : r.top10HolderPct.toFixed(1) + '%'} · Pool age ${r.poolAgeHours == null ? 'n/a' : r.poolAgeHours < 48 ? r.poolAgeHours.toFixed(1) + 'h' : Math.round(r.poolAgeHours/24) + 'd'}`,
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
