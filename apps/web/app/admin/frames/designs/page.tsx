import type { Metadata } from "next";
import { DesignsListPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "Frame designer" };
/** Auth + uncached Prisma; cannot be an instant segment. */
export const instant = false;

export default function PlatformDesignsPage() {
  return <DesignsListPage slug={null} />;
}
