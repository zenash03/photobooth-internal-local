"use client";

import dynamic from "next/dynamic";
import type { DesignerProps } from "./Designer";

/** Konva needs the browser (it reads `window` when imported), so the editor skips the server render. */
const Designer = dynamic(() => import("./Designer"), {
  ssr: false,
  loading: () => <div className="grid min-h-[60vh] place-items-center text-sm text-muted">Loading the designer…</div>,
});

export function DesignerLoader(props: DesignerProps) {
  return <Designer {...props} />;
}
