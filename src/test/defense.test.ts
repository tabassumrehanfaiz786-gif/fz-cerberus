import { describe, expect, it } from "vitest";
import { simulate, type LabInput } from "@/lib/cerberus/abuseLab";
import { canonicalDefense, defenseReport, simulateDefense } from "@/lib/cerberus/defense";

const attack: LabInput = {
  tactic: "twap-painting",
  intensity: 1,
  basePrice: 100_000,
  seed: 7,
  position: 2_000_000,
};

describe("synthetic market defense", () => {
  it("monitor-only mode preserves the baseline path and charges no intervention cost", () => {
    const run = simulate(attack);
    const defense = simulateDefense(run, { mode: "monitor", budget: 500_000, latencySteps: 2 });
    expect(defense.defended).toEqual(run.observed);
    expect(defense.metrics.interventionCost).toBe(0);
    expect(defense.metrics.harmAvoided).toBe(0);
  });

  it("a clean scenario triggers no intervention even when every defense is enabled", () => {
    const run = simulate({ ...attack, intensity: 0 });
    const defense = simulateDefense(run, { mode: "hybrid", budget: 500_000, latencySteps: 0 });
    expect(defense.detectionStep).toBe(-1);
    expect(defense.metrics.interventionCost).toBe(0);
    expect(defense.defended).toEqual(run.clean);
  });

  it("hybrid defense reduces residual distortion and records its assumed cost", () => {
    const run = simulate(attack);
    const baseline = simulateDefense(run, { mode: "monitor", budget: 0, latencySteps: 2 });
    const hybrid = simulateDefense(run, { mode: "hybrid", budget: 500_000, latencySteps: 2 });
    expect(hybrid.metrics.residualMaxBps).toBeLessThan(baseline.metrics.residualMaxBps);
    expect(hybrid.metrics.harmAvoided).toBeGreaterThan(0);
    expect(hybrid.metrics.interventionCost).toBeGreaterThan(0);
    expect(hybrid.metrics.netBenefit).toBeCloseTo(
      hybrid.metrics.harmAvoided - hybrid.metrics.interventionCost,
    );
  });

  it("zero backstop budget cannot deploy capital", () => {
    const defense = simulateDefense(simulate(attack), {
      mode: "liquidity",
      budget: 0,
      latencySteps: 2,
    });
    expect(defense.metrics.backstopDeployed).toBe(0);
    expect(defense.metrics.harmAvoided).toBe(0);
  });

  it("identical drills produce identical canonical records and hashes", async () => {
    const run = simulate(attack);
    const defense = simulateDefense(run, { mode: "hybrid", budget: 500_000, latencySteps: 2 });
    expect(canonicalDefense(run, defense, 1)).toBe(
      canonicalDefense(simulate(attack), simulateDefense(run, defense.input), 1),
    );
    expect((await defenseReport(run, defense, 1)).hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
