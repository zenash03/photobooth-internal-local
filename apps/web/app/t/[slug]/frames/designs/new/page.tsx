import type { Metadata } from "next";
import { DesignEditorPage } from "@/features/designs/pages";

export const metadata: Metadata = { title: "New design" };
export const instant = false;

export default async function NewTenantDesignPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ format?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return <DesignEditorPage slug={slug} id={null} format={typeof sp.format === "string" ? sp.format : undefined} />;
}
