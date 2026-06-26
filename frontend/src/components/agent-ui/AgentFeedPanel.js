'use client';
/* eslint-disable react-hooks/set-state-in-effect */

import { useMemo, useState, useEffect, useRef } from 'react';
import { Loader2, Zap, CheckCircle2, Droplets, Thermometer, Wind, CloudRain, Clock, Gauge } from 'lucide-react';

/* ── Human-readable tool labels ────────────────────────────── */
const TOOL_LABELS = {
  get_sensor_data:          'Fetching Sensor Data',
  get_weather_data:         'Analyzing Weather Conditions',
  calculate_water_needed:   'Calculating Water Requirements',
  get_last_irrigation_time: 'Checking Irrigation History',
  inject_demo_sensor_tick:  'Simulating Sensor Environment',
};
const TOOL_DESCRIPTIONS = {
  get_sensor_data:          'Querying soil moisture, temperature and humidity from field sensors',
  get_weather_data:         'Pulling regional rain probability and forecast data',
  calculate_water_needed:   'Computing precise water volume from soil moisture deficit',
  get_last_irrigation_time: 'Verifying last irrigation timestamp for safe intervals',
  inject_demo_sensor_tick:  'Generating deterministic sensor readings for demo',
};
function getToolLabel(tool) {
  return TOOL_LABELS[tool] || tool?.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Processing';
}
function getToolDescription(tool) {
  return TOOL_DESCRIPTIONS[tool] || 'Running subprocess...';
}

/* ── Extract just the "Thought:" portion from raw ReAct text ── */
function extractThought(raw) {
  if (!raw) return '';
  const match = raw.match(/Thought:\s*([\s\S]*?)(?=\n\s*Action:|\n\s*Final Answer:|$)/i);
  if (match) return match[1].trim();
  return raw.replace(/Action:[\s\S]*/i, '').replace(/Final Answer:[\s\S]*/i, '').replace(/^Thought:\s*/i, '').trim();
}

/* ── Derive what the box should show RIGHT NOW ─────────────── */
function deriveBoxState(events) {
  let box = {
    phase: 'idle',        // idle | thinking | executing | result | done | error
    stepIndex: 0,         // current step counter
    zoneId: null,
    thinkingRaw: '',
    isStreaming: false,
    toolName: null,
    toolResult: null,
    finalText: null,
    completedSteps: [],   // { label, zone }
    boxKey: 0,            // changes to trigger re-mount animation
  };

  for (const event of events) {
    const p = event.payload || {};

    if (event.type === 'RUN_STARTED') {
      box.phase = 'thinking';
      box.stepIndex = 0;
      box.completedSteps = [];
      box.thinkingRaw = '';
      box.toolName = null;
      box.toolResult = null;
      box.finalText = null;
      box.boxKey++;
    }
    else if (event.type === 'AGENT_THOUGHT') {
      box.zoneId = p.zone_id || box.zoneId;
    }
    else if (event.type === 'STREAM_DELTA') {
      // If we were showing a result, transition to new thinking
      if (box.phase === 'result' || box.phase === 'executing') {
        box.thinkingRaw = '';
        box.toolResult = null;
        box.toolName = null;
        box.boxKey++;
      }
      box.phase = 'thinking';
      box.isStreaming = true;
      box.thinkingRaw += p.delta || '';
    }
    else if (event.type === 'STREAM_END') {
      box.isStreaming = false;
    }
    else if (event.type === 'TOOL_CALL_START') {
      box.stepIndex++;
      box.toolName = p.tool;
      box.toolResult = null;
      box.phase = 'executing';
      box.boxKey++;
    }
    else if (event.type === 'TOOL_RESULT') {
      box.phase = 'result';
      box.toolResult = p.result;
      box.completedSteps.push({ label: getToolLabel(box.toolName), zone: box.zoneId });
    }
    else if (event.type === 'FINAL_MESSAGE') {
      box.finalText = p.text;
    }
    else if (event.type === 'RUN_FINISHED') {
      box.phase = 'done';
    }
    else if (event.type === 'RUN_ERROR') {
      box.phase = 'error';
    }
  }

  return box;
}

/* ── Pretty Data Cards ─────────────────────────────────────── */

function DataChip({ icon, label, value, color = 'emerald' }) {
  const colors = {
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    blue: 'bg-blue-50 border-blue-200 text-blue-800',
    red: 'bg-red-50 border-red-200 text-red-800',
    amber: 'bg-amber-50 border-amber-200 text-amber-800',
    cyan: 'bg-cyan-50 border-cyan-200 text-cyan-800',
    slate: 'bg-slate-50 border-slate-200 text-slate-700',
  };
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[12px] font-semibold ${colors[color]}`}>
      {icon}
      <div>
        <p className="text-[10px] opacity-60 uppercase tracking-wider leading-none">{label}</p>
        <p className="mt-0.5 leading-tight">{String(value)}</p>
      </div>
    </div>
  );
}

function ToolResultData({ tool, result }) {
  if (!result || typeof result !== 'object') return null;

  if (tool === 'get_sensor_data') {
    return (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <DataChip icon={<Droplets size={14} />} label="Soil Moisture" value={`${result.soil_moisture}%`} color="blue" />
        <DataChip icon={<Thermometer size={14} />} label="Temperature" value={`${result.temperature}°C`} color="red" />
        <DataChip icon={<Wind size={14} />} label="Humidity" value={`${result.humidity}%`} color="cyan" />
        <DataChip icon={<Gauge size={14} />} label="Target" value={`${result.target_threshold}%`} color="emerald" />
        {result.moisture_deficit != null && <DataChip icon={<Droplets size={14} />} label="Deficit" value={`${result.moisture_deficit}%`} color="amber" />}
        {result.zone_id && <DataChip icon={<Zap size={14} />} label="Zone" value={result.zone_id} color="slate" />}
      </div>
    );
  }

  if (tool === 'get_weather_data') {
    return (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <DataChip icon={<CloudRain size={14} />} label="Rain Chance" value={`${result.rain_probability}%`} color="blue" />
        <DataChip icon={<Droplets size={14} />} label="Rainfall" value={`${result.rainfall_mm}mm`} color="cyan" />
        <DataChip icon={<Thermometer size={14} />} label="Temp" value={`${result.temperature_c}°C`} color="red" />
        <DataChip icon={<Zap size={14} />} label="Source" value={result.source?.replace(/-/g, ' ')} color="slate" />
      </div>
    );
  }

  if (tool === 'get_last_irrigation_time') {
    const lastTime = result.last_irrigation_time ? new Date(result.last_irrigation_time).toLocaleString() : 'Never';
    return (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <DataChip icon={<Clock size={14} />} label="Last Irrigated" value={lastTime} color="blue" />
        <DataChip icon={<Gauge size={14} />} label="Minutes Since" value={result.minutes_since_last_irrigation ?? 'N/A'} color="amber" />
        <DataChip icon={<Zap size={14} />} label="Zone" value={result.zone_id} color="slate" />
      </div>
    );
  }

  if (tool === 'calculate_water_needed') {
    return (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <DataChip icon={<Droplets size={14} />} label="Water Needed" value={`${result.water_amount}L`} color="blue" />
        <DataChip icon={<Clock size={14} />} label="Valve Time" value={`${result.valve_time}min`} color="cyan" />
        <DataChip icon={<Gauge size={14} />} label="Deficit" value={`${result.moisture_deficit}%`} color="amber" />
        <DataChip icon={<Zap size={14} />} label="Zone" value={result.zone_id} color="slate" />
      </div>
    );
  }

  if (tool === 'inject_demo_sensor_tick' && result.inserted) {
    return (
      <div className="space-y-2 mt-3">
        {result.inserted.map((node, i) => (
          <div key={i} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-2.5">
            <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider mb-1.5">📡 {node.zone_id?.replace('_', ' ')}</p>
            <div className="grid grid-cols-2 gap-1.5">
              <DataChip icon={<Droplets size={14} />} label="Soil" value={`${node.soil_moisture}%`} color="blue" />
              <DataChip icon={<Thermometer size={14} />} label="Temp" value={`${node.temperature}°C`} color="red" />
              <DataChip icon={<Wind size={14} />} label="Humidity" value={`${node.humidity}%`} color="cyan" />
              <DataChip icon={<Gauge size={14} />} label="pH" value={node.ph_level} color="emerald" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Generic fallback
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {Object.entries(result).slice(0, 6).map(([key, val]) => (
        <DataChip key={key} icon={<Zap size={14} />} label={key.replace(/_/g, ' ')} value={String(val)} color="slate" />
      ))}
    </div>
  );
}

/* ── Streaming Text Component ──────────────────────────────── */

function StreamingText({ text, isLive }) {
  const [displayed, setDisplayed] = useState('');
  const indexRef = useRef(0);

  useEffect(() => {
    if (!text) { setDisplayed(''); indexRef.current = 0; return; }

    // If text grew beyond what we've shown, animate the new chars
    if (text.length > indexRef.current) {
      const interval = setInterval(() => {
        if (indexRef.current < text.length) {
          indexRef.current = Math.min(indexRef.current + 2, text.length);
          setDisplayed(text.slice(0, indexRef.current));
        } else {
          clearInterval(interval);
        }
      }, 12);
      return () => clearInterval(interval);
    } else {
      setDisplayed(text);
    }
  }, [text]);

  // Reset when text changes completely (new step)
  useEffect(() => {
    if (text && text.length < indexRef.current) {
      indexRef.current = 0;
      setDisplayed('');
    }
  }, [text]);

  return (
    <p className="text-[14px] text-emerald-900 leading-relaxed whitespace-pre-wrap">
      {displayed}
      {isLive && <span className="animate-pulse text-amber-500 font-bold ml-0.5 text-lg">|</span>}
    </p>
  );
}

/* ── Skeleton with fade-out ────────────────────────────────── */

function SkeletonLoader() {
  return (
    <div className="animate-pulse space-y-2.5">
      <div className="h-2.5 bg-emerald-200/60 rounded-full w-full" />
      <div className="h-2.5 bg-emerald-200/50 rounded-full w-5/6" />
      <div className="h-2.5 bg-emerald-200/40 rounded-full w-3/5" />
      <div className="h-2.5 bg-emerald-200/30 rounded-full w-4/6" />
    </div>
  );
}

/* ── Main Component ────────────────────────────────────────── */

export default function AgentFeedPanel({ events }) {
  const box = useMemo(() => deriveBoxState(events), [events]);
  const thoughtText = extractThought(box.thinkingRaw);

  return (
    <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-6 shadow-sm flex flex-col h-[650px] text-emerald-950">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5 pb-4 border-b border-emerald-100">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 shadow-sm">
          <Zap className="text-emerald-600" size={20} />
        </div>
        <div>
          <h3 className="text-lg font-bold text-emerald-900 leading-tight">Execution Monitor</h3>
          <p className="text-[11px] text-emerald-500 font-semibold uppercase tracking-widest mt-0.5">Live Agent Activity</p>
        </div>
        <div className="ml-auto">
          {(box.phase === 'thinking' || box.phase === 'executing') ? (
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> LIVE
            </span>
          ) : box.phase === 'done' ? (
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
              <CheckCircle2 size={12} /> COMPLETE
            </span>
          ) : null}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col min-h-0">

        {/* ── Idle ── */}
        {box.phase === 'idle' && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center p-8 rounded-3xl border-2 border-dashed border-emerald-200/60 bg-emerald-50/30 max-w-sm">
              <div className="text-3xl mb-3">🌱</div>
              <p className="text-emerald-700 font-semibold">Ready to Execute</p>
              <p className="text-emerald-500 text-sm mt-1">Press Start to initiate the irrigation agent</p>
            </div>
          </div>
        )}

        {/* ── Active Phases (thinking / executing / result) ── */}
        {(box.phase === 'thinking' || box.phase === 'executing' || box.phase === 'result') && (
          <div className="flex-1 flex flex-col min-h-0 gap-3">

            {/* Completed Steps Pills */}
            {box.completedSteps.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                {box.completedSteps.map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200/80 px-2 py-1 rounded-full">
                    <CheckCircle2 size={10} className="text-emerald-500" /> {s.label}
                  </span>
                ))}
              </div>
            )}

            {/* THE BOX — re-mounts on boxKey change for smooth transition */}
            <div
              key={box.boxKey}
              className="flex-1 rounded-2xl border border-emerald-200/80 bg-gradient-to-b from-white to-emerald-50/30 p-5 shadow-sm flex flex-col min-h-0 overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-400"
            >
              {/* Box Header */}
              <div className="flex items-center gap-3 mb-4 pb-3 border-b border-emerald-100/60">
                {box.phase === 'executing' ? (
                  <Loader2 size={20} className="animate-spin text-amber-500 flex-shrink-0" />
                ) : box.phase === 'result' ? (
                  <CheckCircle2 size={20} className="text-emerald-500 flex-shrink-0" />
                ) : (
                  <Loader2 size={20} className="animate-spin text-emerald-500 flex-shrink-0" />
                )}
                <div>
                  <h4 className="font-bold text-emerald-800 text-[16px] leading-tight">
                    {box.phase === 'executing' ? getToolLabel(box.toolName)
                     : box.phase === 'result' ? `${getToolLabel(box.toolName)}`
                     : `Step ${box.stepIndex + 1} · Reasoning`}
                  </h4>
                  <p className="text-[12px] text-emerald-500/80 mt-0.5">
                    {box.phase === 'executing' ? getToolDescription(box.toolName)
                     : box.phase === 'result' ? 'Data retrieved successfully'
                     : box.zoneId ? `Analyzing zone ${box.zoneId.replace('_', ' ')}` : 'Agent is formulating its next move'}
                  </p>
                </div>
              </div>

              {/* Box Content */}
              <div className="flex-1 overflow-y-auto hide-scrollbar space-y-4">

                {/* Skeleton while executing */}
                {box.phase === 'executing' && (
                  <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-100">
                    <div className="animate-pulse space-y-2.5">
                      <div className="h-2.5 bg-amber-200/60 rounded-full w-full" />
                      <div className="h-2.5 bg-amber-200/50 rounded-full w-5/6" />
                      <div className="h-2.5 bg-amber-200/40 rounded-full w-3/5" />
                    </div>
                  </div>
                )}

                {/* Tool result data cards */}
                {box.phase === 'result' && box.toolResult && (
                  <div className="animate-in fade-in duration-500">
                    <ToolResultData tool={box.toolName} result={box.toolResult} />
                  </div>
                )}

                {/* Streamed thinking */}
                {thoughtText && (box.phase === 'thinking' || box.phase === 'result') && (
                  <div className="p-4 rounded-xl bg-white border border-emerald-100">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400 mb-2 flex items-center gap-1.5">
                      🧠 Agent Thinking
                      {box.isStreaming && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                    </p>
                    <StreamingText text={thoughtText} isLive={box.isStreaming} />
                  </div>
                )}

                {/* Initial skeleton when thinking hasn't arrived yet */}
                {!thoughtText && box.phase === 'thinking' && <SkeletonLoader />}
              </div>
            </div>
          </div>
        )}

        {/* ── Done ── */}
        {box.phase === 'done' && (
          <div className="flex-1 flex flex-col gap-4 animate-in fade-in duration-500">
            {box.completedSteps.length > 0 && (
              <div className="space-y-2">
                {box.completedSteps.map((s, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                    <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0" />
                    <span className="text-sm font-semibold text-emerald-800">{s.label}</span>
                    {s.zone && <span className="text-[11px] text-emerald-500 ml-auto font-medium">{s.zone.replace('_', ' ')}</span>}
                  </div>
                ))}
              </div>
            )}
            {box.finalText && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-500 mb-2">📝 Final Summary</p>
                <p className="text-[14px] text-emerald-900 leading-relaxed">{box.finalText}</p>
              </div>
            )}
            <div className="flex items-center justify-center py-4">
              <div className="text-center">
                <CheckCircle2 size={36} className="text-emerald-500 mx-auto mb-2" />
                <p className="text-emerald-800 font-bold text-lg">All Steps Completed</p>
                <p className="text-emerald-500 text-sm">{box.stepIndex} actions executed successfully</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Error ── */}
        {box.phase === 'error' && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center p-8 rounded-3xl border border-red-200 bg-red-50">
              <p className="text-red-700 font-bold">Execution Failed</p>
              <p className="text-red-500 text-sm mt-1">The agent encountered an error during processing</p>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
