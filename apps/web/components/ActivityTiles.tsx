import Link from "next/link";
import type { ActivityStats } from "@/lib/server/stats";

const num = new Intl.NumberFormat("en-US");

function failureNote(failed: number, ok: number): { text: string; bad: boolean } {
  const total = failed + ok;
  if (failed === 0) return { text: total ? "No failures" : "None yet", bad: false };
  return { text: `${num.format(failed)} failed (${((failed / total) * 100).toFixed(1)}%)`, bad: true };
}

/** Stat tiles for today's activity. Failures are written out in words, not shown by colour alone. */
export function ActivityTiles({ stats, logsHref }: { stats: ActivityStats; logsHref: string }) {
  const captures = failureNote(stats.capturesFailed, stats.capturesOk);
  const prints = failureNote(stats.printsFailed, stats.printsOk);
  const tiles = [
    { label: "Sessions", value: stats.sessions, note: null, href: `${logsHref}&event=session.started` },
    { label: "Photos taken", value: stats.capturesOk, note: captures, href: `${logsHref}&event=capture.failed` },
    { label: "Prints", value: stats.printsOk, note: prints, href: `${logsHref}&event=print.failed` },
    {
      label: "Errors logged",
      value: stats.errors,
      note: { text: stats.errors ? "error or fatal" : "All clear", bad: stats.errors > 0 },
      href: `${logsHref}&level=error`,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className="group block bg-paper px-4 py-3.5 transition-colors hover:bg-cream">
          <p className="label">{t.label}</p>
          <p className="num mt-1.5 text-2xl leading-none text-ink">{num.format(t.value)}</p>
          {t.note ? (
            <p className={t.note.bad ? "mt-1.5 text-xs font-semibold text-bad" : "mt-1.5 text-xs text-muted"}>{t.note.text}</p>
          ) : (
            <p className="mt-1.5 text-xs text-muted">today</p>
          )}
        </Link>
      ))}
    </div>
  );
}
