'use client';

export default function AgentStatePanel({ state, connectionStatus }) {
  return (
    <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
      <h3 className="text-lg font-semibold">Realtime State</h3>
      <p className="mb-3 text-sm text-emerald-700">Synced via stream events, not polling.</p>

      <div className="space-y-2 text-sm">
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="font-semibold text-emerald-800">Connection:</span> {connectionStatus}
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="font-semibold text-emerald-800">Agent Running:</span> {String(state.agent_running)}
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="font-semibold text-emerald-800">Irrigation Status:</span> {state.irrigation_status}
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="font-semibold text-emerald-800">Current Action:</span> {state.current_action}
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="font-semibold text-emerald-800">Soil Moisture Signal:</span> {String(state.soil_moisture)}
        </div>
      </div>
    </article>
  );
}
