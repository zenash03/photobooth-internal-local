import { publicEnv } from "@/lib/env";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-2xl flex-col gap-6 rounded-2xl bg-white p-10 shadow-sm dark:bg-zinc-950">
        <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
          Snap2Snap Cloud
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Photobooth operations platform
        </h1>
        <p className="text-base leading-7 text-zinc-600 dark:text-zinc-400">
          Multi-tenant control plane for remotely managing photobooth machines.
          Frontend, API, device gateway, and workers are separated in this
          monorepo.
        </p>
        <p className="font-mono text-sm text-zinc-500">{publicEnv.appUrl}</p>
        <nav className="flex gap-4 text-sm font-medium">
          <a className="underline" href="/login">
            Sign in
          </a>
          <a className="underline" href="/register">
            Create account
          </a>
          <a className="underline" href="/dashboard">
            Dashboard
          </a>
        </nav>
      </main>
    </div>
  );
}
