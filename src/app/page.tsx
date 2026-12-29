import React from "react";
import { getDashboardSummary } from "@/lib/db";
import { OverviewClient } from "@/components/dashboard/OverviewClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialSummary = await getDashboardSummary();
  return <OverviewClient initialSummary={initialSummary} />;
}
