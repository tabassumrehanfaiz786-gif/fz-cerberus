import { describe, it, expect } from 'vitest';
import { simulate, analyse, canonicalDossier, dossier, impactBps, type LabInput } from '@/lib/cerberus/abuseLab';

const base: LabInput = { tactic: 'twap-painting', intensity: 1, basePrice: 100_000, seed: 7, position: 1_000_000 };
describe('abuse lab', () => {
  it('zero intensity leaves the observed path equal to the counterfactual twin', () => {
    const r = simulate({ ...base, intensity: 0 });
    expect(r.observed).toEqual(r.clean);
    expect(analyse(r).verdict).toBe('NORMAL');
  });
  it('full-intensity painting is flagged as a breach', () => expect(analyse(simulate(base)).verdict).toBe('BREACH'));
  it('disgorgement is gross gain at settlement minus attack cost, never negative', () => {
    const r = simulate(base), m = analyse(r);
    expect(m.grossGain).toBeCloseTo(1_000_000 * Math.abs(m.settleDistortionBps) / 10_000);
    expect(m.disgorgement).toBeCloseTo(Math.max(0, m.grossGain - r.attackCost));
    expect(analyse(simulate({ ...base, intensity: 0 })).disgorgement).toBe(0);
  });
  it('spoofing produces a high order-to-trade ratio and reverts after the window', () => {
    const m = analyse(simulate({ ...base, tactic: 'spoofing' }));
    expect(m.otr).toBeGreaterThan(20);
    expect(impactBps('spoofing', 100, 1)).toBe(0);
    expect(m.grossGain).toBeGreaterThan(0);
  });
  it('same seed reproduces the same dossier hash', async () => {
    const r = simulate(base), m = analyse(r);
    expect(canonicalDossier(r, m, 1)).toBe(canonicalDossier(simulate(base), analyse(simulate(base)), 1));
    expect((await dossier(r, m, 1)).hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
