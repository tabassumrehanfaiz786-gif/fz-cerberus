import { analyse, TACTICS, type LabRun } from "./abuseLab";
import { sha256 } from "./quant";

// Synthetic policy laboratory. These are assumed market mechanisms, not controls
// connected to a venue, and not evidence that an intervention would prevent abuse.
export type DefenseMode = "monitor" | "liquidity" | "auction" | "hybrid";
export type DefenseInput = { mode: DefenseMode; budget: number; latencySteps: number };
export type DefenseEvent = { step: number; action: string; detail: string };
export type DefenseMetrics = {
  residualMaxBps: number;
  residualSettlementBps: number;
  defendedHarm: number;
  harmAvoided: number;
  backstopDeployed: number;
  interventionCost: number;
  netBenefit: number;
  containment: number;
};
export type DefenseRun = {
  input: DefenseInput;
  defended: number[];
  distortionBps: number[];
  detectionStep: number;
  activationStep: number;
  auctionEnd: number;
  events: DefenseEvent[];
  metrics: DefenseMetrics;
};

export const DEFENSE_MODES: Record<DefenseMode, { name: string; description: string }> = {
  monitor: {
    name: "Monitor only",
    description: "No intervention. This is the baseline path from the synthetic Abuse Lab.",
  },
  liquidity: {
    name: "Liquidity backstop",
    description:
      "A capped passive backstop absorbs part of the assumed price pressure after detection.",
  },
  auction: {
    name: "Volatility auction",
    description:
      "A simulated call auction pauses continuous price discovery, then releases it over four steps.",
  },
  hybrid: {
    name: "Hybrid defense",
    description: "A shorter auction is followed by the capped liquidity backstop.",
  },
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function simulateDefense(run: LabRun, input: DefenseInput): DefenseRun {
  const baseline = analyse(run);
  const raw = run.observed.map((price, i) => (price / (run.clean[i] ?? price) - 1) * 10_000);
  const detectionStep = raw.findIndex(
    (value, i) => i >= run.window[0] && i <= run.window[1] && Math.abs(value) >= 2,
  );
  const latency = clamp(Math.round(input.latencySteps), 0, 20);
  const activationStep = detectionStep < 0 ? -1 : detectionStep + latency;
  const canAct = activationStep >= 0 && activationStep < run.observed.length;
  const usesLiquidity = input.mode === "liquidity" || input.mode === "hybrid";
  const usesAuction = input.mode === "auction" || input.mode === "hybrid";
  const targetDeployment = run.passiveVolume * 0.25;
  const backstopDeployed =
    canAct && usesLiquidity ? Math.min(Math.max(0, input.budget), targetDeployment) : 0;
  const coverage = targetDeployment > 0 ? clamp(backstopDeployed / targetDeployment, 0, 1) : 0;
  const requestedAuctionSteps = input.mode === "auction" ? 8 : input.mode === "hybrid" ? 5 : 0;
  const auctionEnd =
    canAct && usesAuction && activationStep <= run.window[1]
      ? Math.min(run.window[1], activationStep + requestedAuctionSteps - 1)
      : -1;
  const heldImpact = activationStep > 0 ? (raw[activationStep - 1] ?? 0) : 0;
  const distortionBps = raw.slice();

  for (let i = 0; i < distortionBps.length; i++) {
    if (!canAct || i < activationStep) continue;
    let adjusted = raw[i] ?? 0;
    if (usesLiquidity) {
      const ramp = clamp((i - activationStep + 1) / 4, 0, 1);
      adjusted *= 1 - 0.75 * coverage * ramp;
    }
    if (auctionEnd >= activationStep && i >= activationStep && i <= auctionEnd) {
      adjusted = heldImpact;
    } else if (auctionEnd >= activationStep && i > auctionEnd && i <= auctionEnd + 4) {
      const release = (i - auctionEnd) / 5;
      adjusted = heldImpact + (adjusted - heldImpact) * release;
    }
    distortionBps[i] = adjusted;
  }

  const defended = run.clean.map((price, i) => price * (1 + (distortionBps[i] ?? 0) / 10_000));
  const windowDistortion = distortionBps.slice(run.window[0], run.window[1] + 1);
  const meanWindowDistortion =
    windowDistortion.reduce((sum, value) => sum + Math.abs(value), 0) /
    Math.max(1, windowDistortion.length);
  const defendedHarm = (run.passiveVolume * meanWindowDistortion) / 10_000;
  const harmAvoided = Math.max(0, baseline.counterpartyHarm - defendedHarm);
  const actualAuctionSteps =
    canAct && activationStep >= 0 && auctionEnd >= activationStep
      ? auctionEnd - activationStep + 1
      : 0;
  // Assumed 8 bps on deployed backstop plus 0.25 bps per auction step on exposed flow.
  const interventionCost =
    (backstopDeployed * 8) / 10_000 + (run.passiveVolume * actualAuctionSteps * 0.25) / 10_000;
  const residualMaxBps = Math.max(...distortionBps.map(Math.abs));
  const residualSettlementBps = distortionBps[run.settle] ?? 0;
  const containment =
    baseline.maxDistortionBps > 0 ? clamp(1 - residualMaxBps / baseline.maxDistortionBps, 0, 1) : 0;
  const events: DefenseEvent[] = [];

  if (detectionStep >= 0) {
    events.push({
      step: detectionStep,
      action: "Anomaly threshold crossed",
      detail: "Synthetic distortion exceeded the 2 bps detection threshold.",
    });
  }
  if (canAct && backstopDeployed > 0) {
    events.push({
      step: activationStep,
      action: "Backstop deployed",
      detail: `$${Math.round(backstopDeployed).toLocaleString("en-US")} simulated passive capacity; 75% maximum pressure offset.`,
    });
  }
  if (canAct && activationStep >= 0 && auctionEnd >= activationStep) {
    events.push({
      step: activationStep,
      action: "Volatility auction opened",
      detail: "Continuous trading is paused only inside this synthetic scenario.",
    });
    events.push({
      step: auctionEnd,
      action: "Auction release started",
      detail: "Price discovery resumes through a four-step transition.",
    });
  }
  events.push({
    step: run.settle,
    action: "Settlement observed",
    detail: `${residualSettlementBps.toFixed(2)} bps residual distortion against the clean twin.`,
  });

  return {
    input: { ...input, budget: Math.max(0, input.budget), latencySteps: latency },
    defended,
    distortionBps,
    detectionStep,
    activationStep,
    auctionEnd,
    events: events.sort((a, b) => a.step - b.step),
    metrics: {
      residualMaxBps,
      residualSettlementBps,
      defendedHarm,
      harmAvoided,
      backstopDeployed,
      interventionCost,
      netBenefit: harmAvoided - interventionCost,
      containment,
    },
  };
}

export function canonicalDefense(run: LabRun, defense: DefenseRun, ts: number) {
  const m = defense.metrics;
  return JSON.stringify({
    v: 1,
    ts,
    scenario: run.input,
    policy: defense.input,
    steps: [defense.detectionStep, defense.activationStep, defense.auctionEnd],
    metrics: [
      m.residualMaxBps,
      m.residualSettlementBps,
      m.defendedHarm,
      m.harmAvoided,
      m.backstopDeployed,
      m.interventionCost,
      m.netBenefit,
      m.containment,
    ].map((value) => Number(value.toFixed(6))),
  });
}

export async function defenseReport(run: LabRun, defense: DefenseRun, ts: number) {
  const body = canonicalDefense(run, defense, ts);
  const hash = await sha256(body);
  const m = defense.metrics;
  const f = (value: number) => value.toFixed(2);
  const text = [
    "CERBERUS TIER 4 — SYNTHETIC MARKET DEFENSE REPORT",
    "Educational policy simulation only. No venue connection, real order, asset freeze, fine, or enforcement action.",
    "",
    `Generated: ${new Date(ts).toISOString()}`,
    `Attack scenario: ${TACTICS[run.input.tactic].name}`,
    `Defense policy: ${DEFENSE_MODES[defense.input.mode].name}`,
    `Detection step: ${defense.detectionStep} · Activation step: ${defense.activationStep} · Auction end: ${defense.auctionEnd}`,
    "",
    "ILLUSTRATIVE RESULTS",
    `Baseline peak distortion: ${f(analyse(run).maxDistortionBps)} bps`,
    `Residual peak distortion: ${f(m.residualMaxBps)} bps`,
    `Residual settlement distortion: ${f(m.residualSettlementBps)} bps`,
    `Defended counterparty harm: ${f(m.defendedHarm)} USD`,
    `Estimated harm avoided: ${f(m.harmAvoided)} USD`,
    `Backstop deployed: ${f(m.backstopDeployed)} USD`,
    `Assumed intervention cost: ${f(m.interventionCost)} USD`,
    `Net benefit after assumed cost: ${f(m.netBenefit)} USD`,
    `Containment ratio: ${f(m.containment * 100)}%`,
    "",
    "LIMITS",
    "The model knows the seeded scenario and uses assumed detection, impact, capacity and cost parameters. It is not calibrated to a real venue. A negative net benefit is possible. No result proves manipulation, intent, causation, legal compliance, or real-world effectiveness.",
    "",
    `SHA-256 of canonical record: ${hash}`,
    `Canonical record: ${body}`,
  ].join("\n");
  return { hash, body, text };
}
