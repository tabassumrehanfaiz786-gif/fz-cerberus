import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState, useId } from 'react';
import { Crosshair, Download, RotateCcw, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useCarry } from '@/components/cerberus/CarryProvider';
import { usd, price } from '@/components/cerberus/CarryShared';
import { TACTICS, STEPS, simulate, analyse, dossier, type Tactic } from '@/lib/cerberus/abuseLab';

export const Route = createFileRoute('/lab')({ head: () => ({ meta: [
  { title: 'Cerberus — Market Abuse Lab & Counterfactual Twin' }, { name: 'description', content: 'Inject four simulated manipulation tactics, compare against a clean counterfactual twin, estimate disgorgement and export a hashed dossier.' },
  { property: 'og:title', content: 'Cerberus — Market Abuse Lab' }, { property: 'og:description', content: 'Simulated UK MAR Art. 12 tactics with counterfactual pricing, disgorgement estimates and SHA-256 dossiers.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
] }), component: Lab });

const TONE = { NORMAL: 'text-bid border-bid', ELEVATED: 'text-warn border-warn', BREACH: 'text-mm border-mm' } as const;

function Lab() {
  const b = useCarry();
  const live = b?.feed.markets.find(m => m.asset === 'BTC')?.mark;
  const [tactic, setTactic] = useState<Tactic>('twap-painting');
  const [intensity, setIntensity] = useState(70), [seed, setSeed] = useState(42), [step, setStep] = useState(STEPS - 1), [hash, setHash] = useState('');
  const basePrice = live ?? 95_000;
  const run = useMemo(() => simulate({ tactic, intensity: intensity / 100, basePrice, seed, position: 2_000_000 }), [tactic, intensity, seed, Math.round(basePrice)]);
  const m = useMemo(() => analyse(run), [run]);
  const playing = step < STEPS - 1, shown = playing ? analyse({ ...run, observed: run.observed.map((o, i) => i <= step ? o : run.clean[i] ?? o) }) : m;
  useEffect(() => { if (!playing) return; const t = setInterval(() => setStep(s => Math.min(STEPS - 1, s + 2)), 40); return () => clearInterval(t); }, [playing]);
  const inject = () => { setHash(''); setSeed(s => s + 1); setStep(0); };
  const exportDossier = async () => { const d = await dossier(run, m, Date.now()); setHash(d.hash); const url = URL.createObjectURL(new Blob([d.text], { type: 'text/plain' })); const a = document.createElement('a'); a.href = url; a.download = `cerberus-dossier-${tactic}-${d.hash.slice(0, 8)}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const t = TACTICS[tactic];
  return <main className="font-mono">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-5 sm:px-6"><div><div className="mb-2 flex items-center gap-2 text-[10px] uppercase text-warn"><Scale size={13} />Forensic lab · synthetic simulation</div><h1 className="text-2xl font-semibold">Market Abuse Lab & Counterfactual Twin</h1><p className="mt-2 text-xs text-muted-foreground">Inject a tactic, watch the observed market split from its clean twin, and quantify the illustrative disgorgement.</p></div><span className={live ? 'text-xs text-bid' : 'text-xs text-warn'}>● {live ? `ANCHORED TO LIVE BTC ${price(live)}` : 'BTC ANCHOR 95,000 (feed connecting)'}</span></header>
    <section className="grid grid-cols-2 gap-px border-b border-border bg-border lg:grid-cols-4">{(Object.keys(TACTICS) as Tactic[]).map(k => <button key={k} type="button" aria-pressed={k === tactic} onClick={() => { setTactic(k); setHash(''); setStep(STEPS - 1); }} className={`bg-card p-4 text-left transition-colors ${k === tactic ? 'outline-2 -outline-offset-2 outline-warn' : 'hover:bg-muted'}`}><div className="text-xs font-semibold">{TACTICS[k].name}</div><div className="mt-2 text-[10px] text-muted-foreground">{TACTICS[k].clause.split(' — ')[0]}</div></button>)}</section>
    <section className="grid gap-4 border-b border-border px-4 py-4 lg:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><p className="text-xs">{t.story}</p><p className="mt-2 text-[10px] text-warn">{t.clause}</p></div><div className="flex flex-wrap items-center gap-3"><label className="w-48 text-[10px] text-muted-foreground">Attack intensity · {intensity}%<Slider aria-label="Attack intensity" className="mt-2" min={0} max={100} step={5} value={[intensity]} onValueChange={v => { setIntensity(v[0] ?? 0); setHash(''); }} /></label><Button size="sm" variant="destructive" disabled={playing} onClick={inject}><Crosshair />{playing ? 'Injecting…' : 'Inject attack'}</Button><Button size="sm" variant="outline" onClick={() => { setStep(STEPS - 1); setIntensity(0); setHash(''); }}><RotateCcw />Clean market</Button><Button size="sm" disabled={playing} onClick={exportDossier}><Download />Export dossier</Button></div></section>
    <TwinChart clean={run.clean} observed={run.observed} step={step} window={run.window} />
    <section className="grid grid-cols-2 border-b border-border lg:grid-cols-4">
      <Stat label="Verdict" value={`${shown.verdict} · ${shown.score}/100`} tone={TONE[shown.verdict]} big />
      <Stat label="Peak distortion vs twin" value={`${shown.maxDistortionBps.toFixed(1)} bps`} note={`At settlement ${shown.settleDistortionBps.toFixed(1)} bps`} />
      <Stat label="Return z-score" value={shown.zScore.toFixed(1)} note="Peak in window vs pre-attack baseline" />
      <Stat label="Order-to-trade ratio" value={shown.otr.toFixed(1)} note={`${run.placed} placed · ${run.cancelled} cancelled`} />
      <Stat label="Gross gain · exposed $2M" value={`$${usd(shown.grossGain)}`} />
      <Stat label="Assumed cost of push" value={`$${usd(run.attackCost)}`} note="5 bps per side, assumed" />
      <Stat label="Estimated disgorgement" value={`$${usd(shown.disgorgement)}`} tone="text-mm" />
      <Stat label="Estimated counterparty harm" value={`$${usd(shown.counterpartyHarm)}`} tone="text-warn" />
    </section>
    {hash && <p className="break-all border-b border-border px-4 py-3 text-[10px] text-bid">Dossier exported · SHA-256 {hash}</p>}
    <footer className="px-4 py-4 text-[10px] leading-relaxed text-muted-foreground">Educational simulation only. The clean twin is a seeded random walk anchored to the live BTC mark, not a calibrated market model, and every attack is synthetic. Figures are illustrative heuristics, not findings about any real person or firm and not legal advice. Real enforcement needs venue-level order data, account identities and evidence of intent.</footer>
  </main>;
}

function Stat({ label, value, note, tone = '', big }: { label: string; value: string; note?: string; tone?: string; big?: boolean }) {
  return <div className="min-w-0 border-b border-r border-border px-4 py-4"><div className="text-[10px] uppercase text-muted-foreground">{label}</div><div className={`mt-2 break-words tabular-nums ${big ? `inline-block border px-2 py-1 text-base font-semibold ${tone}` : `text-xl ${tone}`}`}>{value}</div>{note && <div className="mt-1 text-[10px] text-muted-foreground">{note}</div>}</div>;
}

function TwinChart({ clean, observed, step, window }: { clean: number[]; observed: number[]; step: number; window: [number, number] }) {
  const id = useId();
  const obs = observed.map((o, i) => i <= step ? o : clean[i] ?? o);
  const all = [...clean, ...obs], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const x = (i: number) => 60 + i / (STEPS - 1) * 900, y = (v: number) => 220 - (v - lo) / span * 190;
  const path = (xs: number[]) => xs.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
  const gap = obs.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ') + clean.slice().reverse().map((v, j) => `L${x(clean.length - 1 - j)},${y(v)}`).join(' ') + 'Z';
  return <section className="border-b border-border px-4 py-4"><div className="mb-3 flex flex-wrap gap-4 text-[10px]"><span className="text-mm">━ Observed (manipulated) market</span><span className="text-bid">━ Counterfactual clean twin</span><span className="text-warn">▒ Attack window · settlement at right edge</span></div>
    <svg viewBox="0 0 1000 250" className="h-64 w-full" role="img" aria-labelledby={id}><title id={id}>Observed price compared with its counterfactual clean twin</title>
      <rect x={x(window[0])} width={x(window[1]) - x(window[0])} y="20" height="205" fill="var(--warn)" opacity="0.08" /><line x1={x(window[1])} x2={x(window[1])} y1="20" y2="225" stroke="var(--warn)" strokeDasharray="4 4" />
      {[0, 1, 2, 3].map(i => <g key={i}><line x1="60" x2="960" y1={30 + i * 63} y2={30 + i * 63} stroke="var(--border)" /><text x="0" y={34 + i * 63} fill="var(--muted-foreground)" fontSize="10">{price(hi - i / 3 * span)}</text></g>)}
      <path d={gap} fill="var(--mm)" opacity="0.18" /><path d={path(clean)} stroke="var(--bid)" fill="none" strokeWidth="1.5" /><path d={path(obs)} stroke="var(--mm)" fill="none" strokeWidth="2" />
      <text x="60" y="245" fill="var(--muted-foreground)" fontSize="11">t0</text><text x="900" y="245" fill="var(--muted-foreground)" fontSize="11">t{STEPS - 1}</text></svg></section>;
}
