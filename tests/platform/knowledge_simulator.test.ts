import { describe, expect, it } from "vitest";
import { KNOWLEDGE_ARTICLES } from "@/lib/knowledge/articles";
import { SIMULATION_SCENARIOS } from "@/lib/simulator";

describe("Phase 4 Knowledge Center & Phase 5 Attack Simulator", () => {
  it("ensures every knowledge article includes verified date and official reference URLs", () => {
    expect(KNOWLEDGE_ARTICLES.length).toBeGreaterThanOrEqual(8);
    for (const a of KNOWLEDGE_ARTICLES) {
      expect(a.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.references.length).toBeGreaterThan(0);
      for (const r of a.references) {
        expect(r.url.startsWith("https://")).toBe(true);
      }
    }
    const qmsDistinction = KNOWLEDGE_ARTICLES.find((a) => a.id === "qms-finality-vs-evm");
    expect(qmsDistinction?.statusTag).toBe("Mixed: Live + Roadmap");
  });

  it("ensures every simulator scenario has vulnerable exploit steps and blocked safe steps", () => {
    expect(SIMULATION_SCENARIOS.length).toBe(7);
    for (const s of SIMULATION_SCENARIOS) {
      expect(s.vulnerableSteps.some((st) => st.outcome === "exploit")).toBe(true);
      expect(s.safeSteps.some((st) => st.outcome === "blocked")).toBe(true);
      expect(s.vulnerableCode.length).toBeGreaterThan(20);
      expect(s.safeCode.length).toBeGreaterThan(20);
    }
  });
});
