"use client";

import { useEffect } from "react";

/** The root layout says lang="en"; the Indonesian home page corrects it for screen readers and the browser's translate offer. */
export function SetPageLang({ lang }: { lang: string }) {
  useEffect(() => {
    const before = document.documentElement.lang;
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = before;
    };
  }, [lang]);
  return null;
}
