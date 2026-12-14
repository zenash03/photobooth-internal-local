import Link from "next/link";
import type { ActivityStats } from "@/lib/server/stats";
import { Card } from "@/components/ui";

const num = new Intl.NumberFormat("en-US");

function failureNote(failed: number, ok: number): { text: string; bad: boolean } {
  const total = failed + ok;
  if (failed === 0) return { text: total ? "No failures" : "None yet", bad: false };
  return { text: `${num.format(failed)} failed (${((failed / total) * 100).toFixed(1)}%)`, bad: true };
}

/** Stat tiles for today's activity. Failures carry an icon + words, not color alone. */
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
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href}>
          <Card className="transition-shadow hover:shadow-md">
            <p className="text-sm text-zinc-500">{t.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">{num.format(t.value)}</p>
            {t.note ? (
              <p className={t.note.bad ? "mt-1 text-xs font-medium text-red-700" : "mt-1 text-xs text-zinc-500"}>
                {t.note.bad ? "▲ " : ""}
                {t.note.text}
              </p>
            ) : (
              <p className="mt-1 text-xs text-zinc-500">today</p>
            )}
          </Card>
        </Link>
      ))}
    </div>
  );
}
