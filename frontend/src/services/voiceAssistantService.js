import { getApiBaseUrl } from '@/lib/backend';

export async function createVoiceSession(participantName) {
  const response = await fetch(`${getApiBaseUrl()}/voice/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ participant_name: participantName }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || 'Unable to create voice session.');
  }

  return response.json();
}
