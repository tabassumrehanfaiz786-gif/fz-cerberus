import { sha256 } from "./quant";

// Seeded network mechanics on a fixed synthetic DAG. Venue names describe
// simulated nodes only; no live balances, positions, defaults, or firm identities.
export type NodeStatus = "RESILIENT" | "STRESSED" | "DISRUPTED";
export type NetworkNode = {
  id: string;
  label: string;
  short: string;
  group: string;
  equity: number;
  liquidAssets: number;
  x: number;
  y: number;
};
export type NetworkEdge = { from: string; to: string; weight: number; channel: string };
export type CascadeInput = { source: string; severity: number; firewall: boolean };
export type NodeState = { id: string; shock: number; loss: number; status: NodeStatus };
export type CascadeSnapshot = { round: number; nodes: NodeState[] };
export type CascadeRun = {
  input: CascadeInput;
  snapshots: CascadeSnapshot[];
  final: NodeState[];
  totalLoss: number;
  affected: number;
  cascadeDepth: number;
  activeLinks: number;
};
export type FirewallComparison = {
  source: string;
  severity: number;
  baseline: CascadeRun;
  firewall: CascadeRun;
  lossAvoided: number;
  nodesProtected: number;
  linksContained: number;
};

export const NETWORK_NODES: NetworkNode[] = [
  {
    id: "cb-btc",
    label: "Coinbase BTC spot",
    short: "CB BTC",
    group: "Spot venue",
    equity: 12_000_000,
    liquidAssets: 5_000_000,
    x: 110,
    y: 110,
  },
  {
    id: "bybit-btc",
    label: "Bybit BTC perpetual",
    short: "BB BTC-P",
    group: "Perpetual venue",
    equity: 10_000_000,
    liquidAssets: 3_500_000,
    x: 380,
    y: 80,
  },
  {
    id: "cb-eth",
    label: "Coinbase ETH spot",
    short: "CB ETH",
    group: "Spot venue",
    equity: 8_000_000,
    liquidAssets: 3_000_000,
    x: 110,
    y: 360,
  },
  {
    id: "okx-eth",
    label: "OKX ETH perpetual",
    short: "OKX ETH-P",
    group: "Perpetual venue",
    equity: 9_000_000,
    liquidAssets: 2_500_000,
    x: 380,
    y: 390,
  },
  {
    id: "carry-desk",
    label: "Delta-neutral carry desk",
    short: "CARRY",
    group: "Synthetic desk",
    equity: 6_000_000,
    liquidAssets: 1_200_000,
    x: 640,
    y: 225,
  },
  {
    id: "vol-desk",
    label: "Volatility hedge desk",
    short: "VOL",
    group: "Synthetic desk",
    equity: 5_000_000,
    liquidAssets: 1_500_000,
    x: 380,
    y: 235,
  },
  {
    id: "lending-pool",
    label: "Crypto lending pool",
    short: "LEND",
    group: "Credit node",
    equity: 7_000_000,
    liquidAssets: 1_000_000,
    x: 850,
    y: 110,
  },
  {
    id: "stable-reserve",
    label: "Stablecoin reserve pool",
    short: "RESERVE",
    group: "Settlement node",
    equity: 15_000_000,
    liquidAssets: 8_000_000,
    x: 850,
    y: 360,
  },
];

export const NETWORK_EDGES: NetworkEdge[] = [
  { from: "cb-btc", to: "bybit-btc", weight: 0.65, channel: "Basis arbitrage" },
  { from: "cb-btc", to: "vol-desk", weight: 0.3, channel: "Volatility hedging" },
  { from: "cb-eth", to: "okx-eth", weight: 0.6, channel: "Basis arbitrage" },
  { from: "bybit-btc", to: "carry-desk", weight: 0.55, channel: "Margin exposure" },
  { from: "okx-eth", to: "carry-desk", weight: 0.45, channel: "Margin exposure" },
  { from: "vol-desk", to: "okx-eth", weight: 0.4, channel: "Hedge unwinding" },
  { from: "vol-desk", to: "carry-desk", weight: 0.25, channel: "Shared collateral" },
  { from: "carry-desk", to: "lending-pool", weight: 0.7, channel: "Borrowing demand" },
  { from: "lending-pool", to: "stable-reserve", weight: 0.4, channel: "Reserve withdrawal" },
];

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const zeroShocks = () =>
  Object.fromEntries(NETWORK_NODES.map((node) => [node.id, 0])) as Record<string, number>;

function statusFor(shock: number): NodeStatus {
  return shock >= 0.4 ? "DISRUPTED" : shock >= 0.15 ? "STRESSED" : "RESILIENT";
}

function snapshot(round: number, shocks: Record<string, number>): CascadeSnapshot {
  return {
    round,
    nodes: NETWORK_NODES.map((node) => {
      const shock = clamp(shocks[node.id] ?? 0, 0, 1);
      return { id: node.id, shock, loss: node.equity * shock * 0.35, status: statusFor(shock) };
    }),
  };
}

export function simulateContagion(input: CascadeInput): CascadeRun {
  if (!NETWORK_NODES.some((node) => node.id === input.source))
    throw new Error(`Unknown synthetic source node: ${input.source}`);
  const severity = clamp(input.severity, 0, 1);
  const shocks = zeroShocks();
  shocks[input.source] = severity;
  const snapshots = [snapshot(0, shocks)];
  let frontier: Record<string, number> = { [input.source]: severity };

  for (let round = 1; round <= NETWORK_NODES.length; round++) {
    const next: Record<string, number> = {};
    for (const [id, shock] of Object.entries(frontier)) {
      if (shock < 0.004) continue;
      const node = NETWORK_NODES.find((item) => item.id === id);
      if (!node) continue;
      const loss = node.equity * shock * 0.35;
      const liquidityShortfall = Math.max(0, loss - node.liquidAssets) / node.equity;
      // Buffers reduce transmission distress, not the initiating economic loss.
      const distress = clamp(shock + liquidityShortfall * 2 - (input.firewall ? 0.12 : 0), 0, 1);
      for (const edge of NETWORK_EDGES.filter((item) => item.from === id)) {
        const transmitted = Math.max(0, distress - 0.1) * edge.weight * (input.firewall ? 0.35 : 1);
        if (transmitted >= 0.004) next[edge.to] = Math.max(next[edge.to] ?? 0, transmitted);
      }
    }
    for (const [id, shock] of Object.entries(next)) shocks[id] = Math.max(shocks[id] ?? 0, shock);
    snapshots.push(snapshot(round, shocks));
    frontier = next;
    if (!Object.keys(frontier).length) break;
  }

  const final = snapshots.at(-1)?.nodes ?? [];
  const totalLoss = final.reduce((sum, node) => sum + node.loss, 0);
  const affected = final.filter((node) => node.shock >= 0.05).length;
  const cascadeDepth = snapshots.reduce(
    (depth, state) =>
      state.nodes.some((node) => node.id !== input.source && node.shock >= 0.05)
        ? Math.max(depth, state.round)
        : depth,
    0,
  );
  const activeLinks = NETWORK_EDGES.filter(
    (edge) => (shocks[edge.from] ?? 0) >= 0.05 && (shocks[edge.to] ?? 0) >= 0.05,
  ).length;
  return {
    input: { ...input, severity },
    snapshots,
    final,
    totalLoss,
    affected,
    cascadeDepth,
    activeLinks,
  };
}

export function compareFirewall(source: string, severity: number): FirewallComparison {
  const baseline = simulateContagion({ source, severity, firewall: false });
  const firewall = simulateContagion({ source, severity, firewall: true });
  const baselineMap = new Map(baseline.final.map((node) => [node.id, node.shock]));
  const nodesProtected = firewall.final.filter(
    (node) => (baselineMap.get(node.id) ?? 0) - node.shock >= 0.05,
  ).length;
  const linksContained = NETWORK_EDGES.filter((edge) => {
    const before = baseline.final.find((node) => node.id === edge.to)?.shock ?? 0;
    const after = firewall.final.find((node) => node.id === edge.to)?.shock ?? 0;
    return before - after >= 0.05;
  }).length;
  return {
    source,
    severity: clamp(severity, 0, 1),
    baseline,
    firewall,
    lossAvoided: Math.max(0, baseline.totalLoss - firewall.totalLoss),
    nodesProtected,
    linksContained,
  };
}

export function canonicalFirewall(comparison: FirewallComparison, ts: number) {
  const compact = (run: CascadeRun) => ({
    loss: Number(run.totalLoss.toFixed(6)),
    affected: run.affected,
    depth: run.cascadeDepth,
    links: run.activeLinks,
    nodes: run.final.map((node) => [
      node.id,
      Number(node.shock.toFixed(6)),
      Number(node.loss.toFixed(6)),
      node.status,
    ]),
  });
  return JSON.stringify({
    v: 1,
    ts,
    source: comparison.source,
    severity: comparison.severity,
    baseline: compact(comparison.baseline),
    firewall: compact(comparison.firewall),
    lossAvoided: Number(comparison.lossAvoided.toFixed(6)),
  });
}

export async function firewallReport(comparison: FirewallComparison, ts: number) {
  const body = canonicalFirewall(comparison, ts);
  const hash = await sha256(body);
  const source =
    NETWORK_NODES.find((node) => node.id === comparison.source)?.label ?? comparison.source;
  const f = (value: number) => value.toFixed(2);
  const text = [
    "CERBERUS TIER 5 — SYNTHETIC SYSTEMIC CONTAGION REPORT",
    "Educational network simulation only. Venue names are synthetic nodes, not observations or allegations about real firms.",
    "",
    `Generated: ${new Date(ts).toISOString()}`,
    `Initiating node: ${source}`,
    `Initiating shock: ${f(comparison.severity * 100)}%`,
    "",
    "WITHOUT FIREWALL",
    `Economic loss: ${f(comparison.baseline.totalLoss)} USD · Affected nodes: ${comparison.baseline.affected} · Cascade depth: ${comparison.baseline.cascadeDepth} · Active links: ${comparison.baseline.activeLinks}`,
    "WITH EXPOSURE CAPS AND LIQUIDITY BUFFERS",
    `Economic loss: ${f(comparison.firewall.totalLoss)} USD · Affected nodes: ${comparison.firewall.affected} · Cascade depth: ${comparison.firewall.cascadeDepth} · Active links: ${comparison.firewall.activeLinks}`,
    `Estimated loss avoided: ${f(comparison.lossAvoided)} USD · Nodes materially protected: ${comparison.nodesProtected} · Links contained: ${comparison.linksContained}`,
    "",
    "NODE OUTCOMES WITHOUT → WITH FIREWALL",
    ...comparison.firewall.final.map((node) => {
      const before = comparison.baseline.final.find((item) => item.id === node.id);
      return `${NETWORK_NODES.find((item) => item.id === node.id)?.label ?? node.id}: ${f((before?.shock ?? 0) * 100)}% → ${f(node.shock * 100)}% shock; ${before?.status ?? "RESILIENT"} → ${node.status}`;
    }),
    "",
    "LIMITS",
    "This fixed directed acyclic graph uses illustrative capital, liquidity, edge weights, loss coefficients and policy haircuts. It is not calibrated to venue data. Liquidity buffers reduce simulated transmission but never erase the initiating loss. Results do not predict or prevent a real crisis.",
    "",
    `SHA-256 of canonical record: ${hash}`,
    `Canonical record: ${body}`,
  ].join("\n");
  return { hash, body, text };
}
