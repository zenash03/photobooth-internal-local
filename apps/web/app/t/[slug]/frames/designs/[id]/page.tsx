import type { Metadata } from "next";
import { DesignEditorPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "Design" };
export const instant = false;

export default async function TenantDesignPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return <DesignEditorPage slug={slug} id={id} />;
}
