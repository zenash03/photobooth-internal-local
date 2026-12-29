import type { ReactNode } from "react";
import { Art } from "@/components/Art";
import { Wordmark } from "@/components/brand/Logo";

/** Sign-in, onboarding and invitations: the form on the left, the collage on a slate wall beside it. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-cream lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-1 flex-col px-5 sm:px-10 lg:px-14">
        <div className="flex h-[88px] items-center">
          <Wordmark />
        </div>
        <div className="flex flex-1 items-start py-8 sm:py-12 lg:items-center lg:pt-0 lg:pb-[88px]">
          <div className="w-full max-w-[26rem]">
            <h1 className="text-[2.5rem] leading-[1.05] tracking-[-0.02em] text-ink sm:text-[3.25rem]">{title}</h1>
            {subtitle ? <p className="mt-4 leading-relaxed text-muted">{subtitle}</p> : null}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-cream-200 lg:block" aria-hidden>
        <div className="sticky top-0 flex h-screen items-end justify-center overflow-hidden">
          <div className="relative w-[min(92%,78vh)] shrink-0">
            <Art name="back" className="block h-auto w-full" priority />
            <Art name="figure" className="collage-in absolute inset-0 h-full w-full" priority />
          </div>
        </div>
      </aside>
    </div>
  );
}
