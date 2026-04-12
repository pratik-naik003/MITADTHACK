'use client';

import { useMemo, useState } from 'react';
import { Bot, Loader2, Send, Sprout, User } from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';

const fallbackContext = {
  sensors: {
    soilMoisture: 38,
    temperature: 29,
    humidity: 68,
    ph: 6.5,
  },
  weather: {
    condition: 'Partly Cloudy',
    rainChance: 22,
    temperature: 29,
  },
  crop: {
    name: 'Tomato',
    growthStage: 'Vegetative',
  },
};

const starterQuestions = [
  'Why are my leaves turning yellow?',
  'Do I need irrigation today?',
  'How much fertilizer should I apply?',
];

function buildContextAwareReply(question, context) {
  const query = question.toLowerCase();
  const moisture = context?.sensors?.soilMoisture ?? 38;
  const ph = context?.sensors?.ph ?? 6.5;
  const rainChance = context?.weather?.rainChance ?? 20;
  const cropName = context?.crop?.name ?? 'your crop';
  const stage = context?.crop?.growthStage ?? 'current stage';

  if (query.includes('yellow') || query.includes('leaves')) {
    return `Yellow leaves in ${cropName} can be linked to nitrogen deficiency, overwatering, or stress. Your current pH is ${ph}, so check for nutrient lockout and inspect lower leaves first. Use a light nitrogen feed and monitor for 3-4 days.`;
  }

  if (query.includes('irrigation') || query.includes('water')) {
    if (moisture >= 45 || rainChance >= 60) {
      return `Your soil moisture is currently ${moisture}%. Irrigation is not required today. Rain probability is ${rainChance}%, so you can reassess moisture tomorrow morning before watering.`;
    }

    return `Your soil moisture is currently ${moisture}%. Light irrigation is recommended today, especially for ${cropName} in the ${stage} stage. Apply a short cycle and recheck moisture after 45 minutes.`;
  }

  if (query.includes('fertilizer') || query.includes('apply')) {
    return `For ${cropName} in ${stage} stage, start with a balanced split dose: Nitrogen 45-55 kg/acre, Phosphorus 25-35 kg/acre, Potassium 18-24 kg/acre. Fine-tune based on the next sensor pH and moisture update.`;
  }

  return `Based on your live farm context (moisture ${moisture}%, rain chance ${rainChance}%, crop ${cropName}), I recommend taking a conservative action and rechecking sensor trends in 6-8 hours before major field changes.`;
}

export default function AIChatbotPage() {
  const [messages, setMessages] = useState([
    {
      id: 'assistant-welcome',
      role: 'assistant',
      text: 'Hello farmer. Ask me anything about crop health, irrigation, or fertilizer planning.',
      timestamp: 'Now',
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isContextLoading, setIsContextLoading] = useState(false);
  const [context, setContext] = useState(fallbackContext);
  const [contextNote, setContextNote] = useState('Using latest available farm context.');

  const contextSummary = useMemo(() => {
    return [
      `Soil moisture: ${context.sensors.soilMoisture}%`,
      `Temperature: ${context.sensors.temperature}°C`,
      `Humidity: ${context.sensors.humidity}%`,
      `pH: ${context.sensors.ph}`,
      `Weather: ${context.weather.condition} (${context.weather.rainChance}% rain chance)`,
      `Crop: ${context.crop.name} (${context.crop.growthStage})`,
    ];
  }, [context]);

  const loadFarmContext = async () => {
    setIsContextLoading(true);
    try {
      const [sensorRes, weatherRes, cropRes] = await Promise.all([
        fetch('/api/sensors/latest'),
        fetch('/api/weather/current'),
        fetch('/api/crops/current'),
      ]);

      if (!sensorRes.ok || !weatherRes.ok || !cropRes.ok) {
        throw new Error('One or more context endpoints failed.');
      }

      const [sensorsPayload, weatherPayload, cropPayload] = await Promise.all([
        sensorRes.json(),
        weatherRes.json(),
        cropRes.json(),
      ]);

      const resolvedContext = {
        sensors: {
          soilMoisture: sensorsPayload?.soilMoisture ?? fallbackContext.sensors.soilMoisture,
          temperature: sensorsPayload?.temperature ?? fallbackContext.sensors.temperature,
          humidity: sensorsPayload?.humidity ?? fallbackContext.sensors.humidity,
          ph: sensorsPayload?.ph ?? fallbackContext.sensors.ph,
        },
        weather: {
          condition: weatherPayload?.condition ?? fallbackContext.weather.condition,
          rainChance: weatherPayload?.rainChance ?? fallbackContext.weather.rainChance,
          temperature: weatherPayload?.temperature ?? fallbackContext.weather.temperature,
        },
        crop: {
          name: cropPayload?.name ?? fallbackContext.crop.name,
          growthStage: cropPayload?.growthStage ?? fallbackContext.crop.growthStage,
        },
      };

      setContext(resolvedContext);
      setContextNote('Live farm context synced successfully.');
      return resolvedContext;
    } catch {
      setContext(fallbackContext);
      setContextNote('Live APIs unavailable, using fallback farm context for chat assistance.');
      return fallbackContext;
    } finally {
      setIsContextLoading(false);
    }
  };

  const sendMessage = async (presetQuestion) => {
    const text = (presetQuestion ?? input).trim();
    if (!text || isSending) {
      return;
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: 'Now',
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsSending(true);

    const latestContext = await loadFarmContext();
    const reply = buildContextAwareReply(text, latestContext);
    const assistantMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      text: reply,
      timestamp: 'Now',
    };

    setMessages((prev) => [...prev, assistantMessage]);
    setIsSending(false);
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="AI Chatbot"
            subtitle="Ask farm questions and get instant, context-aware AI guidance."
          />

          <section className="grid gap-5 xl:grid-cols-[2fr_1fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Farm Assistant Chat</h3>
                  <p className="text-sm text-emerald-700">Message bubbles with simple, actionable responses.</p>
                </div>
                <button
                  type="button"
                  onClick={loadFarmContext}
                  disabled={isContextLoading}
                  className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isContextLoading ? 'Syncing...' : 'Refresh Context'}
                </button>
              </div>

              <div className="h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                {messages.map((message) => {
                  const isAssistant = message.role === 'assistant';
                  return (
                    <div
                      key={message.id}
                      className={`flex ${isAssistant ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm ${
                          isAssistant
                            ? 'border border-emerald-200 bg-white text-emerald-900'
                            : 'bg-emerald-700 text-white'
                        }`}
                      >
                        <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold">
                          {isAssistant ? <Bot size={14} /> : <User size={14} />}
                          {isAssistant ? 'AI Assistant' : 'You'}
                        </p>
                        <p className="text-sm leading-relaxed">{message.text}</p>
                        <p className={`mt-1 text-[10px] ${isAssistant ? 'text-emerald-600' : 'text-emerald-100'}`}>
                          {message.timestamp}
                        </p>
                      </div>
                    </div>
                  );
                })}

                {isSending ? (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-700">
                      <Loader2 size={13} className="animate-spin" />
                      Thinking...
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {starterQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => sendMessage(question)}
                    className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-left text-xs font-medium text-emerald-800 transition hover:bg-emerald-50"
                  >
                    {question}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      sendMessage();
                    }
                  }}
                  placeholder="Type your question..."
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                />
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={isSending}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <Send size={15} />
                  Send
                </button>
              </div>
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Context Awareness</h3>
              <p className="text-sm text-emerald-700">Chatbot uses these live inputs for smarter responses.</p>

              <p className="mt-3 rounded-lg bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-800">
                {contextNote}
              </p>

              <div className="mt-3 space-y-2">
                {contextSummary.map((line) => (
                  <div key={line} className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    {line}
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                  <Sprout size={15} />
                  Example AI Response
                </p>
                <p className="mt-2 text-sm text-emerald-900">
                  Your soil moisture is currently {context.sensors.soilMoisture}%. Irrigation is not required today.
                </p>
              </div>
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}
