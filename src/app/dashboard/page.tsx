import type { Metadata } from "next"
import { DashboardTabs } from "./dashboard-tabs"

export const metadata: Metadata = { title: "Dashboard · Wayfinder" }

export default function DashboardPage() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">How your workspace is doing this month.</p>
      <DashboardTabs />
    </div>
  )
}
