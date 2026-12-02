import { describe, expect, it } from "vitest";
import {
  canonicalFirewall,
  compareFirewall,
  firewallReport,
  NETWORK_EDGES,
  NETWORK_NODES,
  simulateContagion,
} from "@/lib/cerberus/contagion";

describe("synthetic systemic contagion firewall", () => {
  it("zero initiating shock creates no losses or affected nodes", () => {
    const run = simulateContagion({ source: "cb-btc", severity: 0, firewall: false });
    expect(run.totalLoss).toBe(0);
    expect(run.affected).toBe(0);
    expect(run.cascadeDepth).toBe(0);
  });

  it("the fixed network remains acyclic", () => {
    const seen = new Set<string>();
    const visit = (id: string) => {
      if (seen.has(id)) throw new Error("cycle");
      seen.add(id);
      for (const edge of NETWORK_EDGES.filter((item) => item.from === id)) visit(edge.to);
      seen.delete(id);
    };
    expect(() => NETWORK_NODES.forEach((node) => visit(node.id))).not.toThrow();
  });

  it("firewall assumptions reduce downstream loss without erasing the initiating loss", () => {
    const comparison = compareFirewall("cb-btc", 1);
    const source = comparison.source;
    expect(comparison.firewall.totalLoss).toBeLessThan(comparison.baseline.totalLoss);
    expect(comparison.lossAvoided).toBeCloseTo(
      comparison.baseline.totalLoss - comparison.firewall.totalLoss,
    );
    expect(comparison.firewall.final.find((node) => node.id === source)?.loss).toBe(
      comparison.baseline.final.find((node) => node.id === source)?.loss,
    );
  });

  it("every simulated loss and transmission shock stays finite and bounded", () => {
    for (const run of [
      simulateContagion({ source: "carry-desk", severity: 1, firewall: false }),
      simulateContagion({ source: "carry-desk", severity: 1, firewall: true }),
    ]) {
      expect(Number.isFinite(run.totalLoss)).toBe(true);
      expect(run.snapshots.length).toBeLessThanOrEqual(NETWORK_NODES.length + 1);
      run.final.forEach((node) => expect(node.shock).toBeGreaterThanOrEqual(0));
      run.final.forEach((node) => expect(node.shock).toBeLessThanOrEqual(1));
    }
  });

  it("rejects an unknown source instead of silently simulating another node", () => {
    expect(() => simulateContagion({ source: "unknown", severity: 1, firewall: true })).toThrow(
      "Unknown synthetic source node",
    );
  });

  it("identical comparisons produce identical canonical records and hashes", async () => {
    const comparison = compareFirewall("carry-desk", 0.8);
    expect(canonicalFirewall(comparison, 1)).toBe(
      canonicalFirewall(compareFirewall("carry-desk", 0.8), 1),
    );
    expect((await firewallReport(comparison, 1)).hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
