import type { Metadata } from "next";
import { DesignEditorPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "New design" };
export const instant = false;

export default async function NewPlatformDesignPage({ searchParams }: { searchParams: Promise<{ format?: string }> }) {
  const sp = await searchParams;
  return <DesignEditorPage slug={null} id={null} format={typeof sp.format === "string" ? sp.format : undefined} />;
}
