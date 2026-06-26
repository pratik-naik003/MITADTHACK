'use client';

import { Bell } from 'lucide-react';

export default function FarmTopHeader({ title, subtitle, weatherSummary, rainChance, location }) {
  const summary = weatherSummary || '27 C, Light Breeze';
  const rainText = rainChance ?? 64;
  const city = location || 'Unknown';
  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <header className="rounded-3xl border border-emerald-200/60 bg-white/85 p-4 shadow-sm backdrop-blur md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-emerald-700">{dateLabel}</p>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-emerald-700">{subtitle}</p> : null}
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-emerald-100 px-4 py-2 text-sm text-emerald-900">
            <p className="font-medium">Location: {city}, {summary}</p>
            <p className="text-xs text-emerald-700">Rain chance {rainText}% this evening</p>
          </div>
          <button
            className="relative rounded-xl border border-emerald-200 bg-white p-3 text-emerald-800 hover:bg-emerald-50"
            type="button"
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </button>
        </div>
      </div>
    </header>
  );
}
