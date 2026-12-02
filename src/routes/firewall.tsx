import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useState } from "react";
import { Download, Network, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { CarryStat } from "@/components/cerberus/CarryShared";
import { usd } from "@/components/cerberus/CarryShared";
import {
  compareFirewall,
  firewallReport,
  NETWORK_EDGES,
  NETWORK_NODES,
  type CascadeRun,
  type CascadeSnapshot,
  type NodeStatus,
} from "@/lib/cerberus/contagion";

export const Route = createFileRoute("/firewall")({
  head: () => ({
    meta: [
      { title: "Cerberus — Synthetic Systemic Contagion Firewall" },
      {
        name: "description",
        content:
          "Propagate a synthetic liquidity shock through a cross-venue network and compare exposure caps and liquidity buffers.",
      },
      { property: "og:title", content: "Cerberus — Tier 5 Systemic Contagion Firewall" },
      {
        property: "og:description",
        content:
          "An interactive directed network for cascade depth, economic loss and containment research.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Firewall,
});

type View = "baseline" | "firewall";
const statusColor: Record<NodeStatus, string> = {
  RESILIENT: "var(--bid)",
  STRESSED: "var(--warn)",
  DISRUPTED: "var(--mm)",
};

function Firewall() {
  const [source, setSource] = useState("cb-btc");
  const [severity, setSeverity] = useState(75);
  const [view, setView] = useState<View>("firewall");
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [hash, setHash] = useState("");
  const comparison = useMemo(() => compareFirewall(source, severity / 100), [source, severity]);
  const run = comparison[view];
  const maxStep = run.snapshots.length - 1;
  const shown = run.snapshots[Math.min(step, maxStep)] ?? run.snapshots[0]!;
  const shownLoss = shown.nodes.reduce((sum, node) => sum + node.loss, 0);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setStep((current) => {
        const next = Math.min(maxStep, current + 1);
        if (next === maxStep) setRunning(false);
        return next;
      });
    }, 450);
    return () => clearInterval(timer);
  }, [running, maxStep]);

  const selectSource = (id: string) => {
    setSource(id);
    setStep(0);
    setRunning(false);
    setHash("");
  };
  const play = () => {
    setStep(0);
    setRunning(true);
    setHash("");
  };
  const exportReport = async () => {
    const report = await firewallReport(comparison, Date.now());
    setHash(report.hash);
    const url = URL.createObjectURL(new Blob([report.text], { type: "text/plain" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `cerberus-firewall-${source}-${report.hash.slice(0, 8)}.txt`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="font-mono">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-5 sm:px-6">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] uppercase text-firewall">
            <Network size={14} />
            Tier 5 · synthetic systemic laboratory
          </div>
          <h1 className="text-2xl font-semibold">Systemic Contagion Firewall</h1>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Choose a shock origin, propagate it through a fixed cross-venue network, and compare
            uncontrolled contagion with exposure caps and liquidity buffers.
          </p>
        </div>
        <span className="border border-firewall/50 bg-firewall/10 px-3 py-2 text-[10px] text-firewall">
          FIXED DAG · NO LIVE BALANCES
        </span>
      </header>

      <section className="grid gap-5 border-b border-border px-4 py-5 lg:grid-cols-[minmax(240px,0.7fr)_minmax(300px,1.3fr)_auto] lg:items-end">
        <label className="grid gap-2 text-[10px] uppercase text-muted-foreground">
          Initiating synthetic node
          <select
            aria-label="Initiating synthetic node"
            className="h-9 border border-input bg-card px-3 text-xs text-foreground"
            value={source}
            onChange={(event) => selectSource(event.target.value)}
          >
            {NETWORK_NODES.map((node) => (
              <option key={node.id} value={node.id}>
                {node.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[10px] uppercase text-muted-foreground">
          Initiating liquidity shock · {severity}%
          <Slider
            aria-label="Initiating liquidity shock"
            className="mt-3"
            min={0}
            max={100}
            step={5}
            value={[severity]}
            onValueChange={(value) => {
              setSeverity(value[0] ?? 0);
              setStep(0);
              setRunning(false);
              setHash("");
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="bg-firewall text-background hover:bg-firewall/90"
            onClick={play}
            disabled={running}
          >
            <Play />
            {running ? "Propagating…" : "Run cascade"}
          </Button>
          <Button size="sm" variant="outline" onClick={exportReport}>
            <Download />
            Export report
          </Button>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex gap-2" aria-label="Network policy comparison">
          <button
            type="button"
            aria-pressed={view === "baseline"}
            onClick={() => {
              setView("baseline");
              setStep(0);
              setRunning(false);
            }}
            className={`border px-3 py-2 text-xs ${view === "baseline" ? "border-mm bg-mm/10 text-mm" : "border-border text-muted-foreground"}`}
          >
            Without firewall
          </button>
          <button
            type="button"
            aria-pressed={view === "firewall"}
            onClick={() => {
              setView("firewall");
              setStep(0);
              setRunning(false);
            }}
            className={`border px-3 py-2 text-xs ${view === "firewall" ? "border-firewall bg-firewall/10 text-firewall" : "border-border text-muted-foreground"}`}
          >
            Caps + buffers
          </button>
        </div>
        <div className="text-[10px] text-muted-foreground">
          ROUND {shown.round} · {running ? "CASCADE RUNNING" : "CLICK A NODE TO CHANGE ORIGIN"}
        </div>
      </section>

      <NetworkGraph run={run} snapshot={shown} source={source} onSource={selectSource} />

      <section className="grid grid-cols-2 border-b border-border lg:grid-cols-4">
        <CarryStat
          label="Loss at shown round"
          value={`$${usd(shownLoss)}`}
          note={`${view === "firewall" ? "With" : "Without"} firewall · round ${shown.round}`}
          tone="text-firewall"
        />
        <CarryStat
          label="Final loss · no firewall"
          value={`$${usd(comparison.baseline.totalLoss)}`}
          note={`${comparison.baseline.affected} affected · depth ${comparison.baseline.cascadeDepth}`}
          tone="text-mm"
        />
        <CarryStat
          label="Final loss · firewall"
          value={`$${usd(comparison.firewall.totalLoss)}`}
          note={`${comparison.firewall.affected} affected · depth ${comparison.firewall.cascadeDepth}`}
          tone="text-bid"
        />
        <CarryStat
          label="Estimated loss avoided"
          value={`$${usd(comparison.lossAvoided)}`}
          note={`${comparison.nodesProtected} nodes materially protected`}
          tone="text-firewall"
        />
        <CarryStat
          label="Links contained"
          value={`${comparison.linksContained} / ${NETWORK_EDGES.length}`}
          note="At least 5 percentage-point shock reduction"
        />
        <CarryStat
          label="Active links · baseline"
          value={`${comparison.baseline.activeLinks}`}
          note="Both endpoints above 5% shock"
          tone="text-mm"
        />
        <CarryStat
          label="Active links · firewall"
          value={`${comparison.firewall.activeLinks}`}
          note="Transmission haircut 65%"
          tone="text-bid"
        />
        <CarryStat
          label="Initial source loss"
          value={`$${usd(run.final.find((node) => node.id === source)?.loss ?? 0)}`}
          note="Buffers do not erase the initial loss"
          tone="text-warn"
        />
      </section>

      <section className="grid border-b border-border xl:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 border-b border-border xl:border-b-0 xl:border-r">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase">
            Round-by-round node state
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[10px]">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-3 font-normal">NODE</th>
                  <th className="px-4 py-3 font-normal">GROUP</th>
                  <th className="px-4 py-3 font-normal">SHOCK</th>
                  <th className="px-4 py-3 font-normal">ASSUMED LOSS</th>
                  <th className="px-4 py-3 font-normal">STATE</th>
                </tr>
              </thead>
              <tbody>
                {NETWORK_NODES.map((node) => {
                  const state = shown.nodes.find((item) => item.id === node.id)!;
                  return (
                    <tr key={node.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        {node.label}
                        {node.id === source && <span className="ml-2 text-firewall">ORIGIN</span>}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{node.group}</td>
                      <td className="px-4 py-3 tabular-nums">{(state.shock * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 tabular-nums">${usd(state.loss)}</td>
                      <td className="px-4 py-3" style={{ color: statusColor[state.status] }}>
                        {state.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase">
            Directed transmission channels
          </div>
          <div className="divide-y divide-border">
            {NETWORK_EDGES.map((edge) => (
              <div key={`${edge.from}-${edge.to}`} className="px-4 py-3 text-[10px]">
                <div>
                  {NETWORK_NODES.find((node) => node.id === edge.from)?.short} →{" "}
                  {NETWORK_NODES.find((node) => node.id === edge.to)?.short}
                  <span className="float-right text-firewall">
                    {Math.round(edge.weight * 100)}% weight
                  </span>
                </div>
                <div className="mt-1 text-muted-foreground">{edge.channel}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      {hash && (
        <p className="break-all border-b border-border px-4 py-3 text-[10px] text-bid">
          Contagion report exported · SHA-256 {hash}
        </p>
      )}
      <footer className="px-4 py-4 text-[10px] leading-relaxed text-muted-foreground">
        Educational network simulation only. Capital, liquidity, links, weights and policy haircuts
        are fixed assumptions, not venue observations. Venue names do not describe real balances or
        conduct. Buffers reduce modeled transmission, never the initiating loss. This cannot
        predict, eliminate or prevent a real financial crisis.
      </footer>
    </main>
  );
}

function NetworkGraph({
  run,
  snapshot,
  source,
  onSource,
}: {
  run: CascadeRun;
  snapshot: CascadeSnapshot;
  source: string;
  onSource: (id: string) => void;
}) {
  const id = useId();
  return (
    <section className="border-b border-border px-4 py-4">
      <svg
        viewBox="0 0 1000 500"
        className="h-[430px] w-full"
        role="img"
        aria-labelledby={`${id}-title`}
      >
        <title id={`${id}-title`}>
          Synthetic directed contagion network at round {snapshot.round}
        </title>
        <defs>
          <marker
            id={`${id}-arrow`}
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L0,6 L7,3 z" fill="var(--muted-foreground)" />
          </marker>
        </defs>
        {NETWORK_EDGES.map((edge) => {
          const from = NETWORK_NODES.find((node) => node.id === edge.from)!;
          const to = NETWORK_NODES.find((node) => node.id === edge.to)!;
          const active =
            (snapshot.nodes.find((node) => node.id === edge.from)?.shock ?? 0) >= 0.05 &&
            (snapshot.nodes.find((node) => node.id === edge.to)?.shock ?? 0) >= 0.05;
          return (
            <line
              key={`${edge.from}-${edge.to}`}
              x1={from.x + 55}
              y1={from.y}
              x2={to.x - 65}
              y2={to.y}
              stroke={active ? "var(--firewall)" : "var(--muted-foreground)"}
              strokeWidth={active ? 1 + edge.weight * 4 : 1}
              strokeOpacity={active ? 0.9 : 0.35}
              markerEnd={`url(#${id}-arrow)`}
            />
          );
        })}
        {NETWORK_NODES.map((node) => {
          const state = snapshot.nodes.find((item) => item.id === node.id)!;
          const color = statusColor[state.status];
          return (
            <g
              key={node.id}
              role="button"
              tabIndex={0}
              aria-label={`Set shock origin to ${node.label}`}
              onClick={() => onSource(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") onSource(node.id);
              }}
              className="cursor-pointer outline-none"
            >
              <rect
                x={node.x - 65}
                y={node.y - 35}
                width="150"
                height="70"
                fill="var(--card)"
                stroke={node.id === source ? "var(--firewall)" : color}
                strokeWidth={node.id === source ? 3 : 1.5}
              />
              <circle cx={node.x - 48} cy={node.y - 18} r="5" fill={color} />
              <text
                x={node.x + 10}
                y={node.y - 5}
                textAnchor="middle"
                fill="var(--foreground)"
                fontSize="12"
                fontFamily="monospace"
              >
                {node.short}
              </text>
              <text
                x={node.x + 10}
                y={node.y + 17}
                textAnchor="middle"
                fill={color}
                fontSize="10"
                fontFamily="monospace"
              >
                {(state.shock * 100).toFixed(1)}% · {state.status}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="sr-only">
        Simulation mode: {run.input.firewall ? "firewall active" : "without firewall"}
      </div>
    </section>
  );
}
