import { getApiBaseUrl } from '@/lib/backend';

const base = getApiBaseUrl();

export function createAgentEventSource() {
  return new EventSource(`${base}/agent/stream`);
}

export async function startAgent(intent) {
  const response = await fetch(`${base}/agent/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ intent }),
  });
  if (!response.ok) {
    throw new Error(`Start failed: ${response.status}`);
  }
  return response.json();
}

export async function stopAgent() {
  const response = await fetch(`${base}/agent/stop`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`Stop failed: ${response.status}`);
  }
  return response.json();
}
