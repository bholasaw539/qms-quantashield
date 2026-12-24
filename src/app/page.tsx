import React from "react";
import { getDashboardSummary } from "@/lib/db";
import { OverviewClient } from "@/components/dashboard/OverviewClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialSummary = getDashboardSummary();
  return <OverviewClient initialSummary={initialSummary} />;
}
