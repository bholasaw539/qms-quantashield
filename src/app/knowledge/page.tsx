"use client";

import React, { useState } from "react";
import { BookOpen, ExternalLink, Search } from "lucide-react";
import { KNOWLEDGE_ARTICLES, type KnowledgeArticle } from "@/lib/knowledge/articles";
import { InlineFormattedText } from "@/components/ui/InlineFormattedText";

const CATEGORIES = ["All", "QMS Architecture", "PQC Standards", "Migration"] as const;

export default function KnowledgePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [selectedId, setSelectedId] = useState<string>(KNOWLEDGE_ARTICLES[0].id);

  const filtered = KNOWLEDGE_ARTICLES.filter((a) => {
    const matchCat = category === "All" || a.category === category;
    const q = query.trim().toLowerCase();
    const matchQuery = !q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  const active: KnowledgeArticle | undefined =
    filtered.find((a) => a.id === selectedId) ?? filtered[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <BookOpen className="w-6 h-6 text-blue-400" />
          Security Knowledge Center
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Verified educational guides on NIST post-quantum standards and QMS architecture—every claim cites official documentation and verification date.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: "var(--qs-text-muted)" }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ML-DSA, Ed25519, PREVRANDAO..."
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                category === c ? "border-violet-500 bg-violet-500/15 text-violet-300" : "hover:bg-white/5"
              }`}
              style={category !== c ? { color: "var(--qs-text-secondary)" } : undefined}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="space-y-2.5">
          {filtered.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelectedId(a.id)}
              className={`w-full text-left p-4 rounded-xl border transition space-y-1.5 ${
                active?.id === a.id ? "border-violet-500/50 bg-violet-500/10" : "qs-card hover:border-slate-500/40"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold">
                  {a.category}
                </span>
                <span style={{ color: "var(--qs-text-muted)" }}>{a.statusTag}</span>
              </div>
              <div className="text-sm font-semibold leading-snug">{a.title}</div>
              <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                Last verified: {a.lastVerified}
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="qs-card p-6 text-xs text-center" style={{ color: "var(--qs-text-muted)" }}>
              No articles match your search.
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          {active ? (
            <article className="qs-card p-6 space-y-5">
              <div className="space-y-2 border-b pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 font-medium">
                    {active.statusTag}
                  </span>
                  <span style={{ color: "var(--qs-text-muted)" }}>
                    Last verified against official docs: <strong>{active.lastVerified}</strong>
                  </span>
                </div>
                <h2 className="text-xl font-semibold">{active.title}</h2>
                <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
                  {active.summary}
                </p>
              </div>

              {active.sections.map((sec) => (
                <div key={sec.heading} className="space-y-2">
                  <h3 className="text-base font-semibold">{sec.heading}</h3>
                  {sec.body.map((para, i) => (
                    <p key={i} className="text-sm leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
                      <InlineFormattedText text={para} />
                    </p>
                  ))}
                </div>
              ))}

              <div className="border-t pt-4 space-y-1.5 text-xs">
                <div className="font-semibold">Official References</div>
                <div className="flex flex-wrap gap-3">
                  {active.references.map((r) => (
                    <a
                      key={r.url}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      {r.label} <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            </article>
          ) : null}
        </div>
      </div>
    </div>
  );
}
