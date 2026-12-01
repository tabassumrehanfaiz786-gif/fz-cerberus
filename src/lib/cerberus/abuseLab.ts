import { sha256 } from './quant';

// Synthetic, seeded market-abuse laboratory. Every path is simulated for teaching;
// outputs are illustrative estimates, never findings about a real participant.
export type Tactic = 'twap-painting' | 'basis-squeeze' | 'banging-close' | 'spoofing';
export type LabInput = { tactic: Tactic; intensity: number; basePrice: number; seed: number; position: number };
export type LabRun = { input: LabInput; clean: number[]; observed: number[]; window: [number, number]; settle: number; placed: number; cancelled: number; executed: number; passiveVolume: number; attackCost: number };
export type Verdict = 'NORMAL' | 'ELEVATED' | 'BREACH';
export type LabMetrics = { maxDistortionBps: number; settleDistortionBps: number; zScore: number; otr: number; grossGain: number; disgorgement: number; counterpartyHarm: number; score: number; verdict: Verdict };

export const STEPS = 120;
export const TACTICS: Record<Tactic, { name: string; clause: string; story: string; window: [number, number] }> = {
  'twap-painting': { name: 'Funding TWAP painting', clause: 'UK MAR Art. 12(1)(a)(ii) — securing a price at an abnormal or artificial level', story: 'Aggressive perp buys in the final minutes lift the mark used to compute funding, so a pre-held position collects inflated payments.', window: [90, 110] },
  'basis-squeeze': { name: 'Predatory basis squeeze', clause: 'UK MAR Art. 12(2)(a) — securing a dominant position over supply or demand', story: 'Spot float is cornered while shorts are crowded, forcing the basis wide and squeezing hedgers into costly exits.', window: [40, 100] },
  'banging-close': { name: 'Banging the settlement', clause: 'UK MAR Art. 12(2)(b) — trading at the close to mislead on the closing price', story: 'A burst of trades at the settlement print moves the reference price that a larger derivative position settles against.', window: [104, 110] },
  spoofing: { name: 'Spoofing / layering', clause: 'UK MAR Art. 12(2)(c) — orders with no intention to execute that give false signals', story: 'Large visible bids are layered and pulled before execution, drawing other traders in while the actor sells into the move.', window: [50, 80] },
};

export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// Impact in bps added on top of the counterfactual path at step i.
export function impactBps(tactic: Tactic, i: number, intensity: number) {
  const [a, b] = TACTICS[tactic].window, k = clamp(intensity, 0, 1);
  if (i < a) return 0;
  const p = Math.min(1, (i - a) / Math.max(1, b - a));
  if (tactic === 'spoofing') return i <= b ? 60 * k * Math.sin(Math.PI * p) : 0; // pulled walls let price revert
  if (tactic === 'banging-close') return i <= b ? 45 * k * p : 45 * k * Math.exp(-(i - b) / 2);
  if (tactic === 'basis-squeeze') return i <= b ? 120 * k * p * p : 120 * k * Math.exp(-(i - b) / 6);
  return i <= b ? 35 * k * p : 35 * k * Math.exp(-(i - b) / 4);
}

export function simulate(input: LabInput): LabRun {
  const r = rng(input.seed), clean: number[] = [], observed: number[] = [];
  let px = input.basePrice;
  for (let i = 0; i < STEPS; i++) {
    if (i) px *= 1 + (r() - 0.5) * 0.0008; // ~2.3 bps step volatility, counterfactual twin
    clean.push(px);
    observed.push(px * (1 + impactBps(input.tactic, i, input.intensity) / 10_000));
  }
  const k = clamp(input.intensity, 0, 1), window = TACTICS[input.tactic].window;
  const executed = Math.round(20 + 80 * k), cancelled = Math.round(input.tactic === 'spoofing' ? 3000 * k : 150 * k);
  const placed = executed + cancelled, passiveVolume = input.position * (0.4 + 0.6 * k);
  const attackCost = passiveVolume * 2 * 5 / 10_000; // assumed 5 bps per side on the push volume
  return { input, clean, observed, window, settle: window[1], placed, cancelled, executed, passiveVolume, attackCost };
}

export function analyse(run: LabRun): LabMetrics {
  const d = run.observed.map((o, i) => (o / (run.clean[i] ?? o) - 1) * 10_000);
  const maxDistortionBps = Math.max(...d.map(Math.abs)), settleDistortionBps = d[run.settle] ?? 0;
  const rets = (xs: number[]) => xs.slice(1).map((x, i) => Math.log(x / (xs[i] ?? x)));
  const base = rets(run.clean.slice(0, run.window[0])), m = base.reduce((s, x) => s + x, 0) / Math.max(1, base.length);
  const sd = Math.sqrt(base.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, base.length - 1)) || 1e-9;
  const obs = rets(run.observed.slice(run.window[0], run.window[1] + 1));
  const zScore = obs.length ? Math.max(...obs.map(x => Math.abs(x - m) / sd)) : 0;
  const otr = run.executed ? run.placed / run.executed : 0;
  const win = d.slice(run.window[0], run.window[1] + 1), meanWin = win.reduce((s, x) => s + Math.abs(x), 0) / Math.max(1, win.length);
  // Spoofers profit by selling into the move they fake; the others profit from a distorted settlement reference.
  const grossGain = run.input.position * (run.input.tactic === 'spoofing' ? meanWin : Math.abs(settleDistortionBps)) / 10_000;
  const disgorgement = Math.max(0, grossGain - run.attackCost);
  const counterpartyHarm = run.passiveVolume * meanWin / 10_000;
  const score = clamp(Math.round(Math.min(maxDistortionBps, 25) / 25 * 50 + Math.min(zScore, 6) / 6 * 25 + Math.min(otr, 20) / 20 * 25), 0, 100);
  return { maxDistortionBps, settleDistortionBps, zScore, otr, grossGain, disgorgement, counterpartyHarm, score, verdict: score >= 60 ? 'BREACH' : score >= 30 ? 'ELEVATED' : 'NORMAL' };
}

export const canonicalDossier = (run: LabRun, m: LabMetrics, ts: number) => JSON.stringify({ v: 1, ts, input: run.input, window: run.window, orders: [run.placed, run.cancelled, run.executed], metrics: [m.maxDistortionBps, m.settleDistortionBps, m.zScore, m.otr, m.grossGain, m.disgorgement, m.counterpartyHarm, m.score, m.verdict].map(x => typeof x === 'number' ? Number(x.toFixed(6)) : x) });

export async function dossier(run: LabRun, m: LabMetrics, ts: number) {
  const body = canonicalDossier(run, m, ts), hash = await sha256(body), t = TACTICS[run.input.tactic];
  const f = (n: number) => n.toFixed(2);
  const text = [
    'CERBERUS ABUSE LAB — SYNTHETIC INVESTIGATION DOSSIER', '(Educational simulation. Not a finding about any real person, firm or market. Not legal advice.)', '',
    `Generated: ${new Date(ts).toISOString()}`, `Scenario: ${t.name}`, `Statutory reference: ${t.clause}`, `Mechanism: ${t.story}`, '',
    'PARAMETERS', `Intensity: ${f(run.input.intensity * 100)}% · Seed: ${run.input.seed} · Base price: ${f(run.input.basePrice)} · Exposed position: ${f(run.input.position)} USD`, `Attack window: steps ${run.window[0]}–${run.window[1]} of ${STEPS} · Settlement step: ${run.settle}`, '',
    'COUNTERFACTUAL EVIDENCE (observed minus clean twin)', `Peak distortion: ${f(m.maxDistortionBps)} bps`, `Distortion at settlement: ${f(m.settleDistortionBps)} bps`, `Peak return z-score vs pre-window baseline: ${f(m.zScore)}`, `Order-to-trade ratio: ${f(m.otr)} (${run.placed} placed / ${run.cancelled} cancelled / ${run.executed} executed)`, '',
    'ECONOMIC QUANTUM (illustrative)', `Gross gain from distorted reference: ${f(m.grossGain)} USD`, `Assumed cost of the push: ${f(run.attackCost)} USD`, `Estimated disgorgement: ${f(m.disgorgement)} USD`, `Estimated counterparty harm: ${f(m.counterpartyHarm)} USD`, '',
    `COMPOSITE SCORE: ${m.score}/100 — ${m.verdict}`, '', 'LIMITS', 'The clean twin is a seeded random walk, not a calibrated market model. Real cases need venue L3 data, account identities and evidence of intent; scores here are teaching heuristics.', '',
    `SHA-256 of canonical record: ${hash}`, `Canonical record: ${body}`,
  ].join('\n');
  return { hash, body, text };
}
