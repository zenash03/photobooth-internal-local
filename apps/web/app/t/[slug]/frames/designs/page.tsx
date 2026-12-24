import type { Metadata } from "next";
import { DesignsListPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "Frame designer" };
export const instant = false;

export default async function TenantDesignsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <DesignsListPage slug={slug} />;
}
