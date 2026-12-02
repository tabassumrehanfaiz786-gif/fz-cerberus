import { createFileRoute } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { Download, Play, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { CarryStat } from "@/components/cerberus/CarryShared";
import { price, usd } from "@/components/cerberus/CarryShared";
import { analyse, simulate, TACTICS, type LabRun, type Tactic } from "@/lib/cerberus/abuseLab";
import {
  DEFENSE_MODES,
  defenseReport,
  simulateDefense,
  type DefenseMode,
  type DefenseRun,
} from "@/lib/cerberus/defense";

export const Route = createFileRoute("/defense")({
  head: () => ({
    meta: [
      { title: "Cerberus — Synthetic Market Defense Engine" },
      {
        name: "description",
        content:
          "Compare synthetic liquidity backstops, volatility auctions and hybrid defenses against four market-abuse scenarios.",
      },
      { property: "og:title", content: "Cerberus — Tier 4 Market Defense Engine" },
      {
        property: "og:description",
        content:
          "A reproducible policy laboratory for residual distortion, counterparty harm and intervention costs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Defense,
});

const tactics = Object.keys(TACTICS) as Tactic[];
const modes = Object.keys(DEFENSE_MODES) as DefenseMode[];

function Defense() {
  const [tactic, setTactic] = useState<Tactic>("twap-painting");
  const [mode, setMode] = useState<DefenseMode>("hybrid");
  const [intensity, setIntensity] = useState(70);
  const [budget, setBudget] = useState(500_000);
  const [latency, setLatency] = useState(2);
  const [seed, setSeed] = useState(42);
  const [hash, setHash] = useState("");
  const run = useMemo(
    () =>
      simulate({
        tactic,
        intensity: intensity / 100,
        basePrice: 100_000,
        seed,
        position: 2_000_000,
      }),
    [tactic, intensity, seed],
  );
  const baseline = useMemo(() => analyse(run), [run]);
  const defense = useMemo(
    () => simulateDefense(run, { mode, budget, latencySteps: latency }),
    [run, mode, budget, latency],
  );
  const m = defense.metrics;
  const resetHash = () => setHash("");
  const exportReport = async () => {
    const report = await defenseReport(run, defense, Date.now());
    setHash(report.hash);
    const url = URL.createObjectURL(new Blob([report.text], { type: "text/plain" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `cerberus-defense-${mode}-${report.hash.slice(0, 8)}.txt`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="font-mono">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-5 sm:px-6">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] uppercase text-defense">
            <ShieldCheck size={14} />
            Tier 4 · synthetic policy laboratory
          </div>
          <h1 className="text-2xl font-semibold">Market Defense Engine</h1>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Test a liquidity backstop, volatility auction, or hybrid response against the same
            seeded attack. Compare protection with its assumed cost.
          </p>
        </div>
        <span className="border border-defense/50 bg-defense/10 px-3 py-2 text-[10px] text-defense">
          SIMULATION ONLY · NO VENUE CONTROLS
        </span>
      </header>

      <section
        className="grid grid-cols-2 gap-px border-b border-border bg-border lg:grid-cols-4"
        aria-label="Attack scenario"
      >
        {tactics.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tactic === key}
            onClick={() => {
              setTactic(key);
              resetHash();
            }}
            className={`bg-card p-4 text-left transition-colors ${tactic === key ? "outline-2 -outline-offset-2 outline-defense" : "hover:bg-muted"}`}
          >
            <div className="text-xs font-semibold">{TACTICS[key].name}</div>
            <div className="mt-2 text-[10px] text-muted-foreground">
              {TACTICS[key].clause.split(" — ")[0]}
            </div>
          </button>
        ))}
      </section>

      <section className="grid gap-5 border-b border-border px-4 py-5 xl:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="mb-3 text-[10px] uppercase text-muted-foreground">Response policy</h2>
          <div className="grid grid-cols-2 gap-2">
            {modes.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => {
                  setMode(key);
                  resetHash();
                }}
                className={`border px-3 py-3 text-left text-xs ${mode === key ? "border-defense bg-defense/10 text-defense" : "border-border bg-card text-foreground hover:bg-muted"}`}
              >
                {DEFENSE_MODES[key].name}
              </button>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
            {DEFENSE_MODES[mode].description}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-[10px] text-muted-foreground">
            Attack intensity · {intensity}%
            <Slider
              aria-label="Attack intensity"
              className="mt-3"
              min={0}
              max={100}
              step={5}
              value={[intensity]}
              onValueChange={(value) => {
                setIntensity(value[0] ?? 0);
                resetHash();
              }}
            />
          </label>
          <label className="text-[10px] text-muted-foreground">
            Backstop budget · ${usd(budget)}
            <Slider
              aria-label="Backstop budget"
              className="mt-3"
              min={0}
              max={1_000_000}
              step={50_000}
              value={[budget]}
              onValueChange={(value) => {
                setBudget(value[0] ?? 0);
                resetHash();
              }}
            />
          </label>
          <label className="text-[10px] text-muted-foreground">
            Reaction delay · {latency} steps
            <Slider
              aria-label="Reaction delay"
              className="mt-3"
              min={0}
              max={10}
              step={1}
              value={[latency]}
              onValueChange={(value) => {
                setLatency(value[0] ?? 0);
                resetHash();
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button
              size="sm"
              onClick={() => {
                setSeed((value) => value + 1);
                resetHash();
              }}
            >
              <Play />
              Run new drill
            </Button>
            <Button size="sm" variant="outline" onClick={exportReport}>
              <Download />
              Export defense report
            </Button>
          </div>
        </div>
      </section>

      <DefenseChart run={run} defense={defense} />

      <section className="grid grid-cols-2 border-b border-border lg:grid-cols-4">
        <CarryStat
          label="Baseline peak distortion"
          value={`${baseline.maxDistortionBps.toFixed(1)} bps`}
          note={`${baseline.verdict} · undefended synthetic attack`}
          tone="text-mm"
        />
        <CarryStat
          label="Residual peak distortion"
          value={`${m.residualMaxBps.toFixed(1)} bps`}
          note={`${(m.containment * 100).toFixed(1)}% peak containment`}
          tone="text-defense"
        />
        <CarryStat
          label="Estimated harm avoided"
          value={`$${usd(m.harmAvoided)}`}
          note={`Residual harm $${usd(m.defendedHarm)}`}
          tone="text-bid"
        />
        <CarryStat
          label="Assumed intervention cost"
          value={`$${usd(m.interventionCost)}`}
          note={`Backstop $${usd(m.backstopDeployed)}`}
          tone="text-warn"
        />
        <CarryStat
          label="Net benefit after cost"
          value={`$${usd(m.netBenefit)}`}
          note="Can be negative; not a profit forecast"
          tone={m.netBenefit >= 0 ? "text-bid" : "text-mm"}
        />
        <CarryStat
          label="Residual at settlement"
          value={`${m.residualSettlementBps.toFixed(2)} bps`}
          note={`Baseline ${baseline.settleDistortionBps.toFixed(2)} bps`}
        />
        <CarryStat
          label="Detection / activation"
          value={
            defense.detectionStep < 0
              ? "Not triggered"
              : `${defense.detectionStep} / ${defense.activationStep}`
          }
          note="2 bps threshold plus reaction delay"
        />
        <CarryStat
          label="Policy state"
          value={DEFENSE_MODES[mode].name}
          note={
            defense.auctionEnd >= 0
              ? `Auction release at step ${defense.auctionEnd}`
              : "No auction in this drill"
          }
          tone="text-defense"
        />
      </section>

      <section className="border-b border-border">
        <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase">
          Intervention timeline
        </div>
        <div className="divide-y divide-border">
          {defense.events.map((event, index) => (
            <div
              key={`${event.step}-${event.action}`}
              className="grid gap-2 px-4 py-3 text-[11px] sm:grid-cols-[70px_220px_1fr]"
            >
              <span className="text-defense">STEP {event.step}</span>
              <span>{event.action}</span>
              <span className="text-muted-foreground">{event.detail}</span>
            </div>
          ))}
        </div>
      </section>
      {hash && (
        <p className="break-all border-b border-border px-4 py-3 text-[10px] text-bid">
          Defense report exported · SHA-256 {hash}
        </p>
      )}
      <footer className="px-4 py-4 text-[10px] leading-relaxed text-muted-foreground">
        Educational mechanism design only. Detection, price impact, capacity and costs are assumed
        parameters; the model is not calibrated to a real venue. No orders, collateral freezes,
        penalties or enforcement powers are connected. Containment is not proof of manipulation
        prevention, causation, legal compliance, or real-world effectiveness.
      </footer>
    </main>
  );
}

function DefenseChart({ run, defense }: { run: LabRun; defense: DefenseRun }) {
  const id = useId();
  const all = [...run.clean, ...run.observed, ...defense.defended];
  const lo = Math.min(...all),
    hi = Math.max(...all),
    span = hi - lo || 1;
  const x = (i: number) => 60 + (i / (run.clean.length - 1)) * 900;
  const y = (value: number) => 220 - ((value - lo) / span) * 190;
  const path = (values: number[]) =>
    values.map((value, i) => `${i ? "L" : "M"}${x(i)},${y(value)}`).join(" ");
  return (
    <section className="border-b border-border px-4 py-4">
      <div className="mb-3 flex flex-wrap gap-4 text-[10px]">
        <span className="text-mm">━ Undefended observed</span>
        <span className="text-defense">━ Defended policy path</span>
        <span className="text-bid">━ Clean counterfactual</span>
        <span className="text-warn">▒ Attack window</span>
      </div>
      <svg viewBox="0 0 1000 250" className="h-64 w-full" role="img" aria-labelledby={id}>
        <title id={id}>Undefended, defended and clean synthetic price paths</title>
        <rect
          x={x(run.window[0])}
          width={x(run.window[1]) - x(run.window[0])}
          y="20"
          height="205"
          fill="var(--warn)"
          opacity="0.08"
        />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <line x1="60" x2="960" y1={30 + i * 63} y2={30 + i * 63} stroke="var(--border)" />
            <text x="0" y={34 + i * 63} fill="var(--muted-foreground)" fontSize="10">
              {price(hi - (i / 3) * span)}
            </text>
          </g>
        ))}
        {defense.activationStep >= 0 && (
          <line
            x1={x(defense.activationStep)}
            x2={x(defense.activationStep)}
            y1="20"
            y2="225"
            stroke="var(--defense)"
            strokeDasharray="4 4"
          />
        )}
        <path d={path(run.clean)} stroke="var(--bid)" fill="none" strokeWidth="1.5" />
        <path d={path(run.observed)} stroke="var(--mm)" fill="none" strokeWidth="1.5" />
        <path d={path(defense.defended)} stroke="var(--defense)" fill="none" strokeWidth="2.5" />
        <text x="60" y="245" fill="var(--muted-foreground)" fontSize="11">
          t0
        </text>
        <text x="900" y="245" fill="var(--muted-foreground)" fontSize="11">
          t{run.clean.length - 1}
        </text>
      </svg>
    </section>
  );
}
