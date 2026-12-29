"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  FileCheck2,
  FlaskConical,
  GitCompareArrows,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  PackageSearch,
  Route,
  Scale,
  ScanSearch,
  Settings,
  ShieldAlert,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { QuantaShieldLogo } from "@/components/brand/QuantaShieldLogo";
import { useTheme } from "@/components/layout/ThemeProvider";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  planned?: string;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Core Security",
    items: [
      { label: "Overview", href: "/", icon: LayoutDashboard },
      { label: "Contract Scanner", href: "/scanner", icon: ScanSearch },
      { label: "PQ Readiness Analyzer", href: "/readiness", icon: ShieldAlert },
      { label: "Rules & Benchmarks", href: "/rules", icon: Scale },
      { label: "Scan History", href: "/history", icon: History },
      { label: "Scan Comparison", href: "/compare", icon: GitCompareArrows },
    ],
  },
  {
    title: "Developer Tools",
    items: [
      { label: "PQ Migration Assistant", href: "/migration", icon: Route },
      { label: "Crypto Library Analyzer", href: "/libraries", icon: PackageSearch },
      { label: "Security Passport", href: "/passport", icon: FileCheck2 },
      { label: "Knowledge Center", href: "/knowledge", icon: BookOpen },
      { label: "Attack Simulator", href: "/simulator", icon: FlaskConical },
    ],
  },
  {
    title: "Infrastructure",
    items: [
      { label: "Continuous Monitoring", href: "/monitoring", icon: Activity },
      { label: "Developer API & CLI", href: "/developers", icon: Terminal },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNav = (onNavigate?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b flex items-center justify-between">
        <Link href="/" onClick={onNavigate} className="focus:outline-none">
          <QuantaShieldLogo size={32} showWordmark />
        </Link>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="p-1.5 rounded-lg lg:hidden"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <div
              className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--qs-text-muted)" }}
            >
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-[13px] font-medium transition ${
                    active ? "border border-blue-500/35" : "hover:bg-slate-500/10 border border-transparent"
                  }`}
                  style={
                    active
                      ? { background: "var(--qs-active-bg)", color: "var(--qs-active-text)" }
                      : { color: "var(--qs-text-secondary)" }
                  }
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.planned && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0"
                      style={{
                        backgroundColor: "var(--qs-purple-soft)",
                        color: "var(--qs-text-secondary)",
                      }}
                    >
                      {item.planned}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t space-y-2">
        <div
          className="rounded-lg px-2.5 py-2 text-[11px] leading-snug"
          style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text-muted)" }}
        >
          Independent builder project. Not officially affiliated with or endorsed by QMS Network.
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex qs-subtle-grid">
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex w-64 shrink-0 flex-col border-r sticky top-0 h-screen print:hidden"
        style={{ backgroundColor: "var(--qs-surface)" }}
      >
        {renderNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside
            className="relative z-10 w-68 max-w-[85vw] flex flex-col border-r h-full"
            style={{ backgroundColor: "var(--qs-surface)" }}
          >
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className="sticky top-0 z-30 h-16 border-b px-4 lg:px-8 flex items-center justify-between gap-4 backdrop-blur-md print:hidden"
          style={{ backgroundColor: "color-mix(in srgb, var(--qs-bg) 82%, transparent)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <span className="text-xs font-mono hidden sm:inline" style={{ color: "var(--qs-text-muted)" }}>
                Static Solidity AST Analyzer · No Code Execution
              </span>
              <span className="text-xs font-semibold sm:hidden">QuantaShield</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border"
              style={{
                backgroundColor: "var(--qs-pill-bg)",
                borderColor: "var(--qs-pill-border)",
                color: "var(--qs-accent-text)",
              }}
            >
              QMS Testnet · 19480
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border hover:opacity-80 transition"
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 lg:px-10 py-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
