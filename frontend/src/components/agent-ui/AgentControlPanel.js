'use client';

import { Pause, Play } from 'lucide-react';

export default function AgentControlPanel({
  intent,
  setIntent,
  isRunning,
  onStart,
  onStop,
}) {
  return (
    <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
      <h3 className="text-lg font-semibold">Control Panel</h3>
      <p className="mb-3 text-sm text-emerald-700">Start, monitor, and interrupt the agent.</p>

      <label htmlFor="intent-input" className="mb-1 block text-sm font-medium text-emerald-800">
        Intent
      </label>
      <textarea
        id="intent-input"
        value={intent}
        onChange={(e) => setIntent(e.target.value)}
        rows={4}
        className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm outline-none ring-emerald-200 transition focus:ring"
      />

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onStart}
          disabled={isRunning}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <Play size={16} />
          Start Agent
        </button>
        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700"
        >
          <Pause size={16} />
          Interrupt
        </button>
      </div>
    </article>
  );
}
