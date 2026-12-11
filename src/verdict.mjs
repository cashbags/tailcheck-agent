// Pure scoring logic — shared by the app and node tests.
export function scoreToken(t) {
  let score = 100;
  const flags = [];
  if (t.mintAuthority) { score -= 25; flags.push('Mint authority still active — supply can be inflated'); }
  if (t.freezeAuthority) { score -= 20; flags.push('Freeze authority active — your tokens can be frozen'); }
  if ((t.liquidityUsd ?? 0) < 10000) { score -= 25; flags.push('Liquidity under $10k — exit may be impossible'); }
  else if ((t.liquidityUsd ?? 0) < 50000) { score -= 10; flags.push('Thin liquidity under $50k — expect heavy slippage'); }
  if ((t.top10HolderPct ?? 0) > 50) { score -= 20; flags.push('Top 10 holders own over 50% — dump risk'); }
  else if ((t.top10HolderPct ?? 0) > 30) { score -= 10; flags.push('Top 10 holders own over 30%'); }
  if ((t.poolAgeHours ?? 999) < 1) { score -= 15; flags.push('Pool is under 1 hour old'); }
  else if ((t.poolAgeHours ?? 999) < 24) { score -= 5; flags.push('Pool is under 24 hours old'); }
  if (t.honeypot) { score = 0; flags.push('Honeypot signals detected — do not buy'); }
  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 75 ? 'Looks OK' : score >= 45 ? 'Caution' : 'High risk';
  return { score, verdict, flags };
}

// Per-factor score breakdown, mirroring scoreToken's deductions exactly.
// status: 'ok' | 'warn' | 'risk'. points = points deducted for that factor.
export function breakdownToken(t) {
  const liq = t.liquidityUsd ?? 0;
  const top10 = t.top10HolderPct ?? 0;
  const age = t.poolAgeHours ?? 999;
  // 0-100 factor bars for the breakdown UI (display only; deductions above
  // remain the scoring source of truth).
  const clamp = (n) => Math.max(4, Math.min(98, Math.round(n)));
  const mintScore = t.mintAuthority || t.freezeAuthority ? 18 : 86;
  const liqScore = clamp(18 + Math.log10(Math.max(liq, 1)) * 9.9);
  const holderScore = clamp(100 - top10 * 1.96);
  const ageScore = clamp(22 + Math.log10(Math.max(age, 1)) * 17.2);
  return [
    {
      key: 'mint', factorScore: mintScore, label: 'Mint control',
      points: (t.mintAuthority ? 25 : 0) + (t.freezeAuthority ? 20 : 0),
      status: t.mintAuthority || t.freezeAuthority ? 'risk' : 'ok',
      detail: t.mintAuthority && t.freezeAuthority
        ? 'Mint + freeze authority active'
        : t.mintAuthority ? 'Mint authority active'
        : t.freezeAuthority ? 'Freeze authority active'
        : 'Mint + freeze revoked',
    },
    {
      key: 'liquidity', factorScore: liqScore, label: 'Liquidity',
      points: liq < 10000 ? 25 : liq < 50000 ? 10 : 0,
      status: liq < 10000 ? 'risk' : liq < 50000 ? 'warn' : 'ok',
      detail: liq < 10000 ? 'Under $10k in pool' : liq < 50000 ? 'Under $50k in pool' : 'Deep enough to exit',
    },
    {
      key: 'holders', factorScore: holderScore, label: 'Holder spread',
      points: top10 > 50 ? 20 : top10 > 30 ? 10 : 0,
      status: top10 > 50 ? 'risk' : top10 > 30 ? 'warn' : 'ok',
      detail: `Top 10 hold ${top10}%`,
    },
    {
      key: 'poolAge', factorScore: ageScore, label: 'Pool age',
      points: age < 1 ? 15 : age < 24 ? 5 : 0,
      status: age < 1 ? 'risk' : age < 24 ? 'warn' : 'ok',
      detail: age < 1 ? 'Under 1 hour old' : age < 24 ? 'Under 24 hours old' : 'Established pool',
    },
  ];
}

export function isSolanaAddress(s) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test((s || '').trim());
}
