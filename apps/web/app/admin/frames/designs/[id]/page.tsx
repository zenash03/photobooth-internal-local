import type { Metadata } from "next";
import { DesignEditorPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "Design" };
export const instant = false;

export default async function PlatformDesignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DesignEditorPage slug={null} id={id} />;
}
