'use client';

import { useMemo, useState } from 'react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import AgentControlPanel from '@/components/agent-ui/AgentControlPanel';
import AgentFeedPanel from '@/components/agent-ui/AgentFeedPanel';
import AgentStatePanel from '@/components/agent-ui/AgentStatePanel';
import { useAgentStream } from '@/hooks/useAgentStream';

export default function IrrigationAgentPage() {
  const [intent, setIntent] = useState('Optimize irrigation for both zones in demo mode');
  const [localError, setLocalError] = useState('');
  const {
    thoughtActionObservation,
    state,
    connectionStatus,
    error,
    runAgent,
    interruptAgent,
  } = useAgentStream();

  const finalSummaries = useMemo(
    () => thoughtActionObservation.filter((item) => item.type === 'FINAL_MESSAGE'),
    [thoughtActionObservation]
  );

  const handleStart = async () => {
    setLocalError('');
    try {
      await runAgent(intent);
    } catch (e) {
      setLocalError('Failed to start agent.');
      console.error(e);
    }
  };

  const handleStop = async () => {
    setLocalError('');
    try {
      await interruptAgent();
    } catch (e) {
      setLocalError('Failed to stop agent.');
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Irrigation Agent Lab"
            subtitle="Event-driven AG-UI stream with interruptible agent execution."
          />

          {error || localError ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {error || localError}
            </p>
          ) : null}

          <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
            <AgentFeedPanel events={thoughtActionObservation} />

            <div className="space-y-5">
              <AgentControlPanel
                intent={intent}
                setIntent={setIntent}
                isRunning={Boolean(state.agent_running)}
                onStart={handleStart}
                onStop={handleStop}
              />
              <AgentStatePanel state={state} connectionStatus={connectionStatus} />

              <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
                <h3 className="text-lg font-semibold">AI Summary</h3>
                <p className="mb-3 text-sm text-emerald-700">Final summaries from the latest agent run.</p>
                <div className="space-y-2">
                  {finalSummaries.length ? (
                    finalSummaries.slice(-4).map((item, idx) => (
                      <div key={`${item.timestamp}-${idx}`} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        {item.payload?.text || JSON.stringify(item.payload)}
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                      Summary will appear when the agent completes zones.
                    </p>
                  )}
                </div>
              </article>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
