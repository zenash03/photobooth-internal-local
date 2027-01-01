"use client";

import { BOOTH_FONTS, BOOTH_RADIUS, copyText, nearestWeight } from "@memori-abadi/contracts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui";
import { DesignPreview } from "@/features/designs/DesignPreview";
import { FRAMES, GUEST_PHOTOS, useBooth } from "./BoothContext";
import { cropPhoto, photoFromFile, saveStrip } from "./strip";

type Step = "idle" | "asking" | "shooting" | "printing" | "done";
const NO_ASSETS: Record<string, string> = {};
/** Offered on the booth's screen after the print; the rack further down has all of them. */
const QUICK = ["classic", "film", "kids", "floral", "polaroid", "dark"];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The booth in the hero. It really works: camera, countdown, three photos, a printed strip to keep. */
export function Booth() {
  const b = useBooth();
  const t = b.T.play;
  const [step, setStep] = useState<Step>("idle");
  const [count, setCount] = useState<number | null>(null);
  const [shot, setShot] = useState(1);
  const [flash, setFlash] = useState(0);
  const [live, setLive] = useState(false);
  const [still, setStill] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printed, setPrinted] = useState(0);
  const [saving, setSaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const run = useRef(0);
  const mine = useRef<string[]>([]);
  const strip = useRef<HTMLDivElement>(null);
  const chute = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  const stopCamera = () => {
    stream.current?.getTracks().forEach((x) => x.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(
    () => () => {
      run.current = -1;
      stream.current?.getTracks().forEach((x) => x.stop());
      mine.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  // On a phone the slot is below the screen: bring the coming strip into view.
  useEffect(() => {
    if (step === "printing") chute.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [step]);

  const begin = (next: Step) => {
    setError(null);
    setStill(null);
    setStep(next);
    screen.current?.focus({ preventScroll: true });
    return ++run.current;
  };
  const stop = (message: string | null = null) => {
    run.current++;
    stopCamera();
    setCount(null);
    setStill(null);
    setError(message);
    setStep("idle");
  };

  const keep = (photos: readonly string[], own: boolean) => {
    const old = mine.current;
    mine.current = own ? [...photos] : [];
    b.setPhotos(photos, own);
    setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 1000);
  };

  const print = async (id: number) => {
    setStill(null);
    setStep("printing");
    setPrinted((n) => n + 1);
    b.record("paid");
    await wait(2600);
    if (run.current !== id) return;
    b.record("print");
    setStep("done");
  };

  /** Three countdowns; `take` returns the photo for shot 1, 2 and 3. */
  const shoot = async (id: number, own: boolean, take: (i: number) => Promise<string>) => {
    b.record("start");
    setStep("shooting");
    const photos: string[] = [];
    const drop = () => own && photos.forEach((u) => URL.revokeObjectURL(u));
    for (let i = 0; i < 3; i++) {
      setShot(i + 1);
      setStill(null);
      for (const c of [3, 2, 1]) {
        setCount(c);
        await wait(750);
        if (run.current !== id) return drop();
      }
      setCount(null);
      setFlash((n) => n + 1);
      const photo = await take(i);
      photos.push(photo);
      if (run.current !== id) return drop();
      b.record("photo", { n: i + 1 });
      setStill(photo);
      await wait(850);
      if (run.current !== id) return drop();
    }
    stopCamera();
    keep(photos, own);
    await print(id);
  };

  const withCamera = async () => {
    const id = begin("asking");
    let s: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("none", "NotFoundError");
      s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    } catch (e) {
      if (run.current === id) stop(e instanceof DOMException && e.name === "NotAllowedError" ? t.blocked : t.noCamera);
      return;
    }
    if (run.current !== id) return s.getTracks().forEach((x) => x.stop());
    stream.current = s;
    const v = video.current;
    try {
      if (!v) throw new Error("no video");
      v.srcObject = s;
      await v.play();
      setLive(true);
      await shoot(id, true, () => cropPhoto(v, v.videoWidth, v.videoHeight, true));
    } catch {
      if (run.current === id) stop(t.noCamera);
    }
  };

  const withFiles = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 3);
    if (!list.length) return;
    const id = begin("printing");
    const made: string[] = [];
    try {
      for (const f of list) made.push(await photoFromFile(f));
    } catch {
      made.forEach((u) => URL.revokeObjectURL(u));
      if (run.current === id) stop(t.badPhoto);
      return;
    }
    if (run.current !== id) return made.forEach((u) => URL.revokeObjectURL(u));
    b.record("start");
    made.forEach((_, i) => b.record("photo", { n: i + 1 }));
    keep(made, true);
    await print(id);
  };

  const withGuests = () => {
    const id = begin("shooting");
    void shoot(id, false, async (i) => GUEST_PHOTOS[i]!);
  };

  const save = async () => {
    const svg = strip.current?.querySelector("svg");
    if (!svg) return;
    setSaving(true);
    setError(null);
    try {
      await saveStrip(svg, `photo-strip-${b.frame.id}.png`);
      b.record("saved");
    } catch {
      setError(t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const c = b.theme.colors;
  const display = BOOTH_FONTS[b.theme.fonts.display];
  const body = BOOTH_FONTS[b.theme.fonts.body];
  const vars = {
    "--bg": c.background,
    "--text": c.text,
    "--muted": c.textMuted,
    "--primary": c.primary,
    "--on-primary": c.onPrimary,
    "--line": c.border,
    "--surface": c.surface,
    "--r": BOOTH_RADIUS[b.theme.corners].pill === "999px" ? "999px" : "5px",
    "--fd": `'${display.family}', ${display.fallback}`,
    "--fw": display.display,
    fontFamily: `'${body.family}', ${body.fallback}`,
    fontWeight: nearestWeight(b.theme.fonts.body, 400),
  } as CSSProperties;
  const title = "m-0 [font-family:var(--fd)] [font-weight:var(--fw)] leading-[1.05]";
  const main = "min-h-12 rounded-[var(--r)] bg-[var(--primary)] px-6 text-base font-semibold text-[var(--on-primary)] transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline-[var(--text)] disabled:opacity-60 motion-reduce:transition-none";
  const quiet = "min-h-11 px-2 text-sm font-semibold text-[var(--text)] underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-[var(--text)]";
  const off = !b.on && (step === "idle" || step === "done");
  const live_ = step === "asking" || step === "shooting";
  const status = off
    ? t.offTitle
    : step === "asking"
      ? t.asking
      : step === "shooting"
        ? t.photoOf.replace("{n}", String(shot))
        : step === "printing"
          ? t.printing
          : step === "done"
            ? t.done
            : "";

  return (
    <div id="booth" className="booth-cabinet relative scroll-mt-6 rounded-[14px] p-3 pt-0 sm:p-5 sm:pt-0" data-testid="booth" data-step={off ? "off" : step}>
      <div className="flex h-16 items-center justify-between gap-4 px-1 sm:h-20">
        <p className={cx("booth-sign truncate px-3 py-1.5 font-display text-lg sm:text-2xl", off && "booth-sign-off")}>{b.name.trim() || b.T.brandFallback}</p>
        <div aria-hidden className="flex shrink-0 items-center gap-3">
          <span key={flash} className={cx("booth-lamp h-6 w-20 rounded-sm sm:h-8 sm:w-32", flash > 0 && "booth-lamp-fire")} />
          <span className="booth-lens grid size-9 place-items-center rounded-full sm:size-11" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_clamp(132px,24%,176px)]">
        <div className="rounded-lg bg-[#171a18] p-2.5 sm:p-3.5">
          <div ref={screen} tabIndex={-1} style={vars} className="relative aspect-[4/5] overflow-hidden bg-[var(--bg)] text-[var(--text)] outline-none sm:aspect-auto sm:h-full">
            <video ref={video} muted playsInline aria-hidden className={cx("absolute inset-0 size-full -scale-x-100 object-cover", !(live && live_) && "invisible")} />

            {off ? (
              <Center className="bg-[#171a18] text-paper">
                <p className="font-display text-3xl">{t.offTitle}</p>
                <p className="text-sm">{t.offBody}</p>
                <button type="button" onClick={() => b.setOn(true)} className="mt-2 min-h-11 rounded-md bg-paper px-5 text-sm font-semibold text-ink focus-visible:outline-paper" data-testid="booth-switch-on">
                  {t.switchOn}
                </button>
              </Center>
            ) : step === "idle" ? (
              <Center>
                <p className={cx(title, "max-w-[12ch] text-[clamp(2.25rem,5vw,3.75rem)]")}>{copyText(b.theme, "attractTitle")}</p>
                <button type="button" onClick={() => void withCamera()} className={cx(main, "mt-2")} data-testid="booth-camera">
                  {t.camera}
                </button>
                <div className="flex flex-wrap items-center justify-center gap-x-4">
                  <button type="button" onClick={() => file.current?.click()} className={quiet}>
                    {t.pick}
                  </button>
                  <button type="button" onClick={withGuests} className={quiet} data-testid="booth-models">
                    {t.models}
                  </button>
                </div>
                <p role={error ? "alert" : undefined} className={cx("max-w-[36ch] text-sm", error ? "font-semibold" : "text-[var(--muted)]")} data-testid="booth-note">
                  {error ?? t.privacy}
                </p>
              </Center>
            ) : step === "asking" ? (
              <Center>
                <p className={cx(title, "max-w-[16ch] text-3xl sm:text-4xl")}>{t.asking}</p>
                <button type="button" onClick={() => stop()} className={quiet}>
                  {t.cancel}
                </button>
              </Center>
            ) : step === "shooting" ? (
              <>
                {!live && !still ? <Photo src={GUEST_PHOTOS[shot - 1]!} /> : null}
                {still ? <Photo src={still} /> : null}
                {count ? (
                  <span key={`${shot}-${count}`} aria-hidden className="booth-count absolute inset-0 grid place-items-center [font-family:var(--fd)] text-[clamp(9rem,24vw,17rem)] leading-none text-white [font-weight:var(--fw)]">
                    {count}
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/65 px-4 py-1 text-sm font-semibold text-white">
                  <span>{t.photoOf.replace("{n}", String(shot))}</span>
                  <button type="button" onClick={() => stop()} className="min-h-11 px-2 underline underline-offset-4 focus-visible:outline-white" data-testid="booth-stop">
                    {t.cancel}
                  </button>
                </div>
              </>
            ) : step === "printing" ? (
              <Center>
                <p className={cx(title, "max-w-[13ch] text-[clamp(2rem,4.4vw,3.25rem)]")}>{t.printing}</p>
              </Center>
            ) : (
              <Center>
                <p className={cx(title, "max-w-[13ch] text-[clamp(1.75rem,3.6vw,2.75rem)]")}>{t.done}</p>
                <div className="w-full">
                  <p className="mb-2 text-sm text-[var(--muted)]">{t.changeFrame}</p>
                  <div className="flex justify-center gap-2 sm:gap-3">
                    {QUICK.flatMap((id) => FRAMES.filter((f) => f.id === id)).slice(0, 6).map((f, i) => (
                      <button
                        key={f.id}
                        type="button"
                        aria-label={f.label}
                        aria-pressed={f.id === b.frame.id}
                        onClick={() => b.setFrameId(f.id)}
                        className={cx("w-10 outline-offset-2 transition-transform hover:-translate-y-1 focus-visible:outline-[var(--text)] sm:w-12 motion-reduce:transition-none", i > 4 && "max-sm:hidden", f.id === b.frame.id && "ring-3 ring-[var(--primary)]")}
                        data-testid={`booth-frame-${f.id}`}
                      >
                        <DesignPreview doc={f.doc} assetUrls={NO_ASSETS} photos={b.photos} className="block h-auto w-full" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                  <button type="button" onClick={() => void save()} disabled={saving} className={main} data-testid="booth-save">
                    {saving ? t.saving : t.save}
                  </button>
                  <button type="button" onClick={() => setStep("idle")} className={quiet} data-testid="booth-again">
                    {t.again}
                  </button>
                </div>
                {error ? <p role="alert" className="text-sm font-semibold">{error}</p> : null}
              </Center>
            )}
            {flash > 0 ? <span key={flash} aria-hidden className="booth-flash pointer-events-none absolute inset-0 bg-white" /> : null}
          </div>
        </div>

        <div ref={chute} className={cx("booth-chute relative mx-auto w-[150px] overflow-hidden rounded-sm sm:mx-0 sm:aspect-[1/3] sm:h-auto sm:w-full", step === "printing" || step === "done" ? "aspect-[1/3]" : "h-16")} data-testid="booth-chute">
          {step === "printing" || (step === "done" && !off) ? (
            <div key={printed} ref={strip} className="booth-print absolute inset-2" role="img" aria-label={t.stripAlt.replace("{frame}", b.frame.label)}>
              <DesignPreview doc={b.frame.doc} assetUrls={NO_ASSETS} photos={b.photos} className="block h-full w-full" />
            </div>
          ) : (
            <p className="absolute inset-x-3 bottom-3 text-center sm:bottom-5 text-xs leading-snug text-paper/80">{t.chute}</p>
          )}
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void withFiles(e.target.files); e.target.value = ""; }} data-testid="booth-file" />
      <p role="status" className="sr-only">{status}</p>
    </div>
  );
}

function Center({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-hidden p-5 text-center", className)}>{children}</div>;
}

function Photo({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a picture that only exists in this tab
  return <img src={src} alt="" className="absolute inset-0 size-full object-cover" />;
}
