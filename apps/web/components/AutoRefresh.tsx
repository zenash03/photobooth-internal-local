"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Re-fetches the server data of the current page every `seconds` while the tab is visible. */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const inFlight = useRef(false);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== "visible" || inFlight.current) return;
      inFlight.current = true;
      router.refresh();
      // router.refresh() has no completion callback; block overlaps until the next tick window.
      window.setTimeout(() => {
        inFlight.current = false;
      }, Math.min(seconds * 1000, 10_000));
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
