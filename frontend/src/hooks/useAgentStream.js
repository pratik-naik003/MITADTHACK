'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createAgentEventSource, startAgent, stopAgent } from '@/services/agentUiService';

export function useAgentStream() {
  const sourceRef = useRef(null);
  const [events, setEvents] = useState([]);
  const [state, setState] = useState({
    soil_moisture: null,
    irrigation_status: 'OFF',
    current_action: 'idle',
    agent_running: false,
  });
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [error, setError] = useState('');

  useEffect(() => {
    const es = createAgentEventSource();
    sourceRef.current = es;

    es.onopen = () => {
      setConnectionStatus('connected');
      setError('');
    };

    es.onmessage = (message) => {
      try {
        const parsed = JSON.parse(message.data);
        setEvents((prev) => [...prev, parsed]);
        if (parsed.type === 'STATE_UPDATE' && parsed.payload) {
          setState((prev) => ({ ...prev, ...parsed.payload }));
        }
      } catch {
        // Ignore malformed events while keeping stream alive.
      }
    };

    es.onerror = () => {
      setConnectionStatus('disconnected');
      setError('Stream disconnected from backend.');
    };

    return () => {
      es.close();
      sourceRef.current = null;
    };
  }, []);

  const runAgent = useCallback(async (intent) => {
    await startAgent(intent);
  }, []);

  const interruptAgent = useCallback(async () => {
    await stopAgent();
  }, []);

  const thoughtActionObservation = useMemo(
    () =>
      events.filter((item) =>
        [
          'AGENT_THOUGHT',
          'TOOL_CALL_START',
          'TOOL_CALL_END',
          'TOOL_RESULT',
          'RUN_STARTED',
          'RUN_FINISHED',
          'RUN_ERROR',
          'STATE_UPDATE',
          'FINAL_MESSAGE',
          'STREAM_DELTA',
          'STREAM_END',
        ].includes(item.type)
      ),
    [events]
  );

  return {
    events,
    state,
    connectionStatus,
    error,
    runAgent,
    interruptAgent,
    thoughtActionObservation,
  };
}
