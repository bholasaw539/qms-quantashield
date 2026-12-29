import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import { SIMULATION_SCENARIOS } from "@/lib/simulator";
import { RULE_TO_SIMULATOR_LAB } from "@/lib/simulator/mapping";

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...actual,
    getReportBySlug: vi.fn(),
  };
});

import { getReportBySlug } from "@/lib/db";
import { GET as getBadge } from "@/app/api/badge/[slug]/route";

describe("Simulator Mapping & Dynamic SVG Badge API", () => {
  it("maps only real catalog rule IDs to real Attack Simulator scenario IDs", () => {
    const validRules = new Set(RULE_CATALOG.map((r) => r.ruleId));
    const validScenarios = new Set(SIMULATION_SCENARIOS.map((s) => s.id));
    const entries = Object.entries(RULE_TO_SIMULATOR_LAB);

    expect(entries.length).toBeGreaterThanOrEqual(8);
    for (const [ruleId, target] of entries) {
      expect(validRules.has(ruleId), `Unknown ruleId ${ruleId}`).toBe(true);
      expect(validScenarios.has(target.scenarioId), `Unknown scenarioId ${target.scenarioId}`).toBe(true);
    }
  });

  it("returns 404 for unknown passport slugs", async () => {
    vi.mocked(getReportBySlug).mockResolvedValueOnce(null);
    const res = await getBadge(new NextRequest("http://localhost/api/badge/missing"), {
      params: Promise.resolve({ slug: "missing" }),
    });
    expect(res.status).toBe(404);
  });

  it("refuses private passports with HTTP 403", async () => {
    vi.mocked(getReportBySlug).mockResolvedValueOnce({
      id: "r1",
      scanId: "s1",
      shareSlug: "priv-slug",
      visibility: "private",
      hasAccessToken: true,
      accessTokenHash: "hash",
      integrityHash: "abc",
      payloadJson: "{}",
      createdAt: new Date().toISOString(),
    });
    const res = await getBadge(new NextRequest("http://localhost/api/badge/priv-slug"), {
      params: Promise.resolve({ slug: "priv-slug" }),
    });
    expect(res.status).toBe(403);
  });

  it("renders a valid SVG badge for public passports without implying an audit", async () => {
    vi.mocked(getReportBySlug).mockResolvedValueOnce({
      id: "r2",
      scanId: "s2",
      shareSlug: "pub-slug",
      visibility: "public",
      hasAccessToken: false,
      accessTokenHash: null,
      integrityHash: "abc",
      payloadJson: JSON.stringify({
        scan: { rulesVersion: "1.1.0" },
        readiness: { overallScore: 88 },
      }),
      createdAt: new Date().toISOString(),
    });
    const res = await getBadge(new NextRequest("http://localhost/api/badge/pub-slug"), {
      params: Promise.resolve({ slug: "pub-slug" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    const svg = await res.text();
    expect(svg).toContain("<svg");
    expect(svg).toContain("88/100");
    expect(svg).toContain("rules v1.1.0");
    expect(svg.toLowerCase()).toContain("not an audit");
  });

  it("renders N/A on unverified public passports", async () => {
    vi.mocked(getReportBySlug).mockResolvedValueOnce({
      id: "r3",
      scanId: "s3",
      shareSlug: "na-slug",
      visibility: "public",
      hasAccessToken: false,
      accessTokenHash: null,
      integrityHash: "abc",
      payloadJson: JSON.stringify({
        scan: { rulesVersion: "1.1.0" },
        readiness: { overallScore: null },
      }),
      createdAt: new Date().toISOString(),
    });
    const res = await getBadge(new NextRequest("http://localhost/api/badge/na-slug"), {
      params: Promise.resolve({ slug: "na-slug" }),
    });
    expect(res.status).toBe(200);
    const svg = await res.text();
    expect(svg).toContain("N/A");
    expect(svg).toContain("#64748b");
  });
});
