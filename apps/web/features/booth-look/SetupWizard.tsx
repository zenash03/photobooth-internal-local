"use client";

import { applyPreset, contrastProblems, type BoothThemeDoc } from "@memori-abadi/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { cx } from "@/components/ui";
import { createLook } from "./actions";
import { BoothFontFaces, type PreviewScreen } from "./BoothPreview";
import { assetUrlMap, ColorControls, FontControls, PictureControl, PresetGrid, PreviewPanel, WordsControls, type LookAsset } from "./LookEditor";

const STEPS = ["Choose a look", "Your logo & colours", "Your words"] as const;

/**
 * First-time setup for a business that has no booth look yet: three short steps, then the
 * look becomes the default for every photobox. Everything can be changed later in Booth look.
 */
export function SetupWizard({ slug, initial, assets: initialAssets }: { slug: string; initial: BoothThemeDoc; assets: LookAsset[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [doc, setDoc] = useState(initial);
  const [assets, setAssets] = useState(initialAssets);
  const [screen, setScreen] = useState<PreviewScreen>("start");
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const urls = useMemo(() => assetUrlMap(doc), [doc]);
  const blocking = contrastProblems(doc.colors).some((p) => p.blocking);

  const finish = async () => {
    setState({ busy: true, error: null });
    const r = await createLook(slug, { name: "Main look", document: doc, makeDefault: true });
    if (!r.ok) return setState({ busy: false, error: r.error });
    router.push(`/t/${slug}/booth-look?created=1`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(340px,440px)_1fr]">
      <BoothFontFaces />
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
        <ol className="mb-5 flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <span className={cx("block h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-line")} />
              <span className={cx("mt-1.5 block text-[11px] font-medium", i === step ? "text-ink" : "text-muted")}>
                {i + 1}. {s}
              </span>
            </li>
          ))}
        </ol>

        {step === 0 ? (
          <>
            <h2 className="text-lg font-semibold">How should your booth look?</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Pick a starting point. You can change every colour and font after.</p>
            <PresetGrid doc={doc} onPick={(p) => setDoc(applyPreset(doc, p))} />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <h2 className="text-lg font-semibold">Make it yours</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Add your logo and brand colours.</p>
            <h3 className="mb-2 text-sm font-semibold">Logo</h3>
            <PictureControl slug={slug} label="logo" value={doc.logo} assets={assets} onAssets={setAssets} onChange={(logo) => setDoc({ ...doc, logo, logoWithName: !logo })} testId="upload-logo" />
            <h3 className="mb-2 mt-5 text-sm font-semibold">Colours</h3>
            <ColorControls doc={doc} onChange={(colors) => setDoc({ ...doc, colors })} />
            <h3 className="mb-2 mt-5 text-sm font-semibold">Fonts</h3>
            <FontControls doc={doc} onChange={(fonts) => setDoc({ ...doc, fonts })} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h2 className="text-lg font-semibold">What guests read</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Leave a box empty to keep the booth&apos;s own text. More words can be changed later.</p>
            <WordsControls doc={doc} onChange={(copy) => setDoc({ ...doc, copy })} keys={["brandName", "attractTitle", "attractSubtitle", "thankYou", "thankYouSubtitle"]} />
          </>
        ) : null}

        {state.error ? <p className="mt-4 text-sm text-bad">{state.error}</p> : null}
        <div className="mt-6 flex items-center gap-2">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-line hover:bg-cream">
              Back
            </button>
          ) : (
            <Link href={`/t/${slug}`} className="rounded-xl px-3.5 py-2 text-sm font-medium text-muted hover:bg-cream" data-testid="setup-skip">
              Skip for now
            </Link>
          )}
          <span className="flex-1" />
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={() => setStep(step + 1)} disabled={step === 1 && blocking} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50" data-testid="setup-next">
              Next
            </button>
          ) : (
            <button type="button" onClick={finish} disabled={state.busy || blocking} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50" data-testid="setup-finish">
              {state.busy ? "Saving…" : "Use this look on my booths"}
            </button>
          )}
        </div>
      </div>
      <div>
        <PreviewPanel doc={doc} assetUrls={urls} screen={screen} onScreen={setScreen} />
      </div>
    </div>
  );
}
