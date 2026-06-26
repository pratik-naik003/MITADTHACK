'use client';

import Link from 'next/link';
import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#eef9ef,_#dff0de_42%,_#cde2cc)] px-5 py-12 text-emerald-950">
      <div className="mx-auto flex max-w-md flex-col items-center rounded-3xl border border-emerald-200/80 bg-white/92 p-7 text-center shadow-sm">
        <span className="rounded-2xl bg-emerald-100 p-4 text-emerald-800">
          <WifiOff size={28} />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">No internet connection</h1>
        <p className="mt-2 text-sm text-emerald-700">
          You can still access cached pages. Reconnect to sync live sensor and AI data.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          <RefreshCw size={15} />
          Try again
        </button>

        <Link
          href="/dashboard"
          className="mt-3 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
        >
          Open dashboard
        </Link>
      </div>
    </main>
  );
}
