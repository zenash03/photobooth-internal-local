import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BoothArt } from "@/components/Art";
import { Badge, buttonClass, Card, CardTitle, EmptyState, formatDate, PageHeader, Table, Td } from "@/components/ui";
import { downloadHref, formatFileSize, listReleases, type DesktopRelease } from "@/features/download/releases";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Download app" };
export const instant = false;

export default function DownloadPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<p className="label">Loading…</p>}>
      <DownloadBody params={params} />
    </Suspense>
  );
}

const releaseDay = (r: DesktopRelease) => (r.releasedOn ? formatDate(new Date(`${r.releasedOn}T00:00:00+07:00`)) : null);

/** Every role may open this page: booth crew installs the app too. */
async function DownloadBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireTenant(slug);
  const [latest, ...older] = await listReleases();
  const link = "font-medium text-brand-600 underline underline-offset-4";

  return (
    <>
      <PageHeader title="Download app" description="The Photobox app runs on the computer inside each booth. Install it once per booth, then type in that booth’s license key." />

      {latest ? <LatestCard release={latest} /> : <Card><EmptyState title="No installer yet">The MemoriAbadi team has not added one.</EmptyState></Card>}

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section>
          <h2 className="text-[1.625rem] text-ink">Install it on a booth</h2>
          <ol className="mt-3 divide-y divide-line border-t border-line">
            <Step n={1} title="Run the installer">
              Open the downloaded file on the booth computer. If Windows warns that it doesn’t recognise the app, check that the file came from this
              page, then choose More info and Run anyway.
            </Step>
            <Step n={2} title="Open the staff panel">Hold the top-left corner of the booth screen for 3 seconds and enter the admin PIN.</Step>
            <Step n={3} title="Enter the license key">
              Go to Settings, type the key the MemoriAbadi team sent you and press Activate. Each booth needs its own key; the{" "}
              <Link href={`/t/${slug}/licenses`} className={link}>Licenses page</Link> shows which ones are already in use.
            </Step>
            <Step n={4} title="Connect the camera and printer">Plug both in, turn them on, and check them on the Hardware tab of the staff panel.</Step>
            <Step n={5} title="See it here">
              The booth appears under <Link href={`/t/${slug}/photoboxes`} className={link}>Photoboxes</Link> after its first check-in.
            </Step>
          </ol>
        </section>

        {latest ? (
          <section>
            <h2 className="text-[1.625rem] text-ink">What’s new in {latest.version}</h2>
            <ul className="mt-3 list-disc space-y-2.5 border-t border-line pt-4 pl-5 text-sm leading-relaxed text-ink marker:text-brand">
              {latest.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {older.length ? (
        <Card className="mt-12">
          <CardTitle>Older versions</CardTitle>
          <p className="-mt-2 mb-3 text-sm text-muted">Only if the newest version gives you trouble.</p>
          <Table head={["Version", "Released", "Changes", { label: "Download", align: "right" }]}>
            {older.map((r) => (
              <tr key={r.version}>
                <Td className="whitespace-nowrap">
                  <span className="num mr-2 font-medium text-ink">{r.version}</span>
                  {r.example ? <Badge>Example</Badge> : null}
                </Td>
                <Td className="whitespace-nowrap text-muted">{releaseDay(r) ?? "—"}</Td>
                <Td className="min-w-52 text-muted">{r.notes.join(" ")}</Td>
                <Td className="text-right whitespace-nowrap">
                  {downloadHref(r) ? (
                    <a href={downloadHref(r)!} download={r.fileName} className={link} aria-label={`Download version ${r.version}`}>Download</a>
                  ) : (
                    <span className="text-muted">Not available</span>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
      ) : null}
    </>
  );
}

function LatestCard({ release }: { release: DesktopRelease }) {
  const href = downloadHref(release);
  const day = releaseDay(release);
  return (
    <section aria-labelledby="latest" className="grid items-center gap-x-10 gap-y-4 rounded-card border border-line bg-paper p-6 sm:grid-cols-[minmax(0,1fr)_200px] sm:p-8" data-testid="latest-release">
      <div className="min-w-0">
        <h2 id="latest" className="text-[1.75rem] leading-tight text-ink sm:text-[2.125rem]">Photobox for Windows</h2>
        <p className="mt-2 text-sm text-muted">
          Version <span className="num font-medium text-ink">{release.version}</span>
          {day ? `, released ${day}` : null}
          {release.sizeBytes ? `, ${formatFileSize(release.sizeBytes)}` : null}. For Windows 10 or 11, 64-bit.
        </p>
        <div className="mt-6">
          {href ? (
            <a href={href} download={release.fileName} className={buttonClass("primary", "min-h-12 px-6")}>Download for Windows</a>
          ) : (
            <>
              <button type="button" disabled aria-describedby="not-yet" className={buttonClass("primary", "min-h-12 px-6")}>Download for Windows</button>
              <p id="not-yet" className="mt-2.5 text-sm font-medium text-warn-700">The installer isn’t on this page yet. Ask the MemoriAbadi team for the file.</p>
            </>
          )}
        </div>
        <p className="mt-4 text-xs break-all text-muted">{release.fileName}</p>
      </div>
      <BoothArt mood="on" className="mx-auto w-36 sm:w-full" />
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] py-4">
      <span aria-hidden className="font-display text-xl leading-snug text-brand-600">{n}</span>
      <div>
        <h3 className="text-lg leading-snug text-ink">{title}</h3>
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">{children}</p>
      </div>
    </li>
  );
}
