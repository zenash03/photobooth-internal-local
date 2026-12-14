import { DashboardScreen } from "@/app/dashboard/dashboard-screen";
import { Suspense } from "react";

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoadingFallback />}>
      <DashboardScreen />
    </Suspense>
  );
}

function DashboardLoadingFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <p className="text-sm text-zinc-500">Loading dashboard…</p>
    </div>
  );
}
