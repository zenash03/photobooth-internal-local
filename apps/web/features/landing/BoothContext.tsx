"use client";

import { BOOTH_PRESETS, builtInTemplates, presetTheme, type BoothThemeDoc } from "@memori-abadi/contracts";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadDesignerFonts } from "@/features/designs/fonts";
import type { BoothEvent, LandingText } from "./content";

/**
 * One pretend booth shared by the whole home page: the guest uses it at the top, the owner's side lists
 * what happened and changes it, and the frame rack shows the same photos. It lives in this tab only;
 * nothing is sent to the server.
 */

/** Stand-in guests, shown until the visitor takes photos. Replace the files with real booth photos. */
export const GUEST_PHOTOS: readonly string[] = ["/booth/guest-1.webp", "/booth/guest-2.webp", "/booth/guest-3.webp"];
export const PRICE = 35_000;
export const LOOKS = ["candy", "midnight", "lunar", "ocean", "emerald", "blush", "mono", "spooky"] as const;
export const lookLabel = (id: string) => BOOTH_PRESETS.find((p) => p.id === id)?.label ?? id;
export const FRAMES = builtInTemplates("strip").filter((t) => t.id !== "blank");
export type Frame = (typeof FRAMES)[number];

export type LogEntry = { id: number; at: Date; event: BoothEvent; n?: number; look?: string };

type Booth = {
  T: LandingText;
  photos: readonly string[];
  /** The visitor's own pictures, not the stand-ins. */
  own: boolean;
  setPhotos: (photos: readonly string[], own: boolean) => void;
  frame: Frame;
  setFrameId: (id: string) => void;
  look: string;
  setLook: (id: string) => void;
  name: string;
  setName: (name: string) => void;
  theme: BoothThemeDoc;
  on: boolean;
  setOn: (on: boolean) => void;
  log: LogEntry[];
  sessions: number;
  record: (event: BoothEvent, extra?: { n?: number; look?: string }) => void;
};

const Ctx = createContext<Booth | null>(null);
export function useBooth(): Booth {
  const b = useContext(Ctx);
  if (!b) throw new Error("useBooth outside BoothProvider");
  return b;
}

export function BoothProvider({ T, children }: { T: LandingText; children: ReactNode }) {
  const [shot, setShot] = useState<{ photos: readonly string[]; own: boolean }>({ photos: GUEST_PHOTOS, own: false });
  const [frameId, setFrameId] = useState("classic");
  const [look, setLookId] = useState<string>("midnight");
  const [name, setName] = useState(T.owner.defaultName);
  const [on, setOnState] = useState(true);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [, setFonts] = useState(false);
  const nextId = useRef(1);

  useEffect(() => {
    let alive = true;
    // Draw the frames again once their own fonts are in.
    void loadDesignerFonts().then(() => alive && setFonts(true));
    return () => {
      alive = false;
    };
  }, []);

  const record = useCallback<Booth["record"]>((event, extra) => {
    const entry = { id: nextId.current++, at: new Date(), event, ...extra };
    setLog((l) => [entry, ...l]);
  }, []);
  const setPhotos = useCallback<Booth["setPhotos"]>((photos, own) => setShot({ photos, own }), []);
  const setLook = useCallback(
    (id: string) => {
      setLookId(id);
      record("look", { look: id });
    },
    [record],
  );
  const setOn = useCallback(
    (v: boolean) => {
      setOnState(v);
      record(v ? "on" : "off");
    },
    [record],
  );
  const theme = useMemo(() => {
    const brandName = name.trim() || T.brandFallback;
    const d = presetTheme(look, brandName);
    return { ...d, copy: { ...d.copy, ...T.booth, brandName } };
  }, [look, name, T]);
  const frame = FRAMES.find((f) => f.id === frameId) ?? FRAMES[0]!;
  const sessions = log.filter((l) => l.event === "print").length;

  return (
    <Ctx value={{ T, ...shot, setPhotos, frame, setFrameId, look, setLook, name, setName, theme, on, setOn, log, sessions, record }}>
      {children}
    </Ctx>
  );
}
