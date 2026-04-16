'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Droplets,
  Gauge,
  Lightbulb,
  Power,
  Timer,
  Waves,
  Workflow,
} from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import { fetchFromBackend } from '@/lib/backend';

const IrrigationAnalyticsCharts = dynamic(() => import('./IrrigationAnalyticsCharts'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-72 items-center justify-center rounded-2xl bg-emerald-50 text-sm font-medium text-emerald-700">
      Loading irrigation analytics...
    </div>
  ),
});

const overviewCards = [
  { label: 'Pump Status', value: 'Running', detail: 'Main pump online', icon: Power },
  { label: 'Valve Status', value: '7 Open / 2 Closed', detail: 'Across active zones', icon: Workflow },
  { label: 'Water Used Today', value: '3,120 L', detail: '6% lower than last week average', icon: Waves },
  { label: 'Last Irrigation Time', value: '05:45 PM', detail: 'Zone B completed cycle', icon: CalendarClock },
  {
    label: 'AI Irrigation Recommendation',
    value: 'Irrigate Zone B',
    detail: 'Start in 20 minutes for 18 minutes',
    icon: Lightbulb,
  },
];

const zones = [
  {
    id: 'zone-a',
    name: 'Zone A',
    cropType: 'Tomato',
    moisture: '58%',
    aiRecommendation: 'Wait',
    duration: '0 min',
    running: false,
  },
  {
    id: 'zone-b',
    name: 'Zone B',
    cropType: 'Chili',
    moisture: '44%',
    aiRecommendation: 'Irrigate',
    duration: '22 min',
    running: true,
  },
];

const analyticsDataByRange = {
  '24h': [
    { time: '06:00', waterUsage: 340, eventCount: 1, moisture: 41 },
    { time: '09:00', waterUsage: 460, eventCount: 2, moisture: 45 },
    { time: '12:00', waterUsage: 390, eventCount: 1, moisture: 48 },
    { time: '15:00', waterUsage: 520, eventCount: 2, moisture: 44 },
    { time: '18:00', waterUsage: 430, eventCount: 1, moisture: 47 },
  ],
  '7d': [
    { time: 'Mon', waterUsage: 2680, eventCount: 8, moisture: 46 },
    { time: 'Tue', waterUsage: 2810, eventCount: 7, moisture: 45 },
    { time: 'Wed', waterUsage: 2950, eventCount: 9, moisture: 43 },
    { time: 'Thu', waterUsage: 2720, eventCount: 8, moisture: 47 },
    { time: 'Fri', waterUsage: 3010, eventCount: 10, moisture: 42 },
    { time: 'Sat', waterUsage: 2870, eventCount: 8, moisture: 44 },
    { time: 'Sun', waterUsage: 3120, eventCount: 9, moisture: 41 },
  ],
  '30d': [
    { time: 'Week 1', waterUsage: 19450, eventCount: 58, moisture: 44 },
    { time: 'Week 2', waterUsage: 20130, eventCount: 61, moisture: 43 },
    { time: 'Week 3', waterUsage: 18790, eventCount: 56, moisture: 46 },
    { time: 'Week 4', waterUsage: 20940, eventCount: 63, moisture: 42 },
  ],
};

const activityLog = [
  { time: '06:35 PM', zone: 'Zone B', action: 'Stopped irrigation', waterUsed: '420 L', trigger: 'AI' },
  { time: '05:45 PM', zone: 'Zone B', action: 'Started irrigation', waterUsed: '0 L', trigger: 'AI' },
  { time: '04:20 PM', zone: 'Zone A', action: 'Scheduled for 08:00 PM', waterUsed: '0 L', trigger: 'Manual' },
];

const filterOptions = [
  { key: '24h', label: 'Last 24 hours' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
];

function ToggleField({ id, label, enabled, onToggle }) {
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3">
      <span className="text-sm font-medium text-emerald-900">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        className={`relative h-7 w-12 rounded-full transition ${
          enabled ? 'bg-emerald-600' : 'bg-emerald-200'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
            enabled ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    </label>
  );
}

export default function SmartIrrigationPage() {
  const [selectedRange, setSelectedRange] = useState('7d');
  const [automationState, setAutomationState] = useState({
    aiAutomatic: true,
    weatherBased: true,
    waterSaving: false,
  });

  const [liveOverview, setLiveOverview] = useState(null);
  const [liveIrrigation, setLiveIrrigation] = useState(null);
  const [liveHistory, setLiveHistory] = useState([]);

  useEffect(() => {
    async function loadData() {
      try {
        const [overviewData, irrigationData, historyData] = await Promise.all([
          fetchFromBackend('/dashboard/overview'),
          fetchFromBackend('/dashboard/irrigation'),
          fetchFromBackend('/ai/irrigation/history?limit=5'),
        ]);
        setLiveOverview(overviewData);
        setLiveIrrigation(irrigationData);
        setLiveHistory(historyData.decisions || []);
      } catch (e) {
        console.error('Failed to load live irrigation data', e);
      }
    }
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, []);

  const updateIrrigation = async (payload) => {
    try {
      const updated = await fetchFromBackend('/dashboard/irrigation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setLiveIrrigation(updated);
    } catch {
      console.error('Could not update irrigation');
    }
  };

  const analyticsData = useMemo(() => analyticsDataByRange[selectedRange], [selectedRange]);

  const displayOverviewCards = useMemo(() => {
    if (!liveOverview || !liveIrrigation) return overviewCards;
    return [
      { label: 'Pump Status', value: liveIrrigation.status === 'ON' ? 'Running' : 'Stopped', detail: 'Main pump online', icon: Power },
      { label: 'Valve Status', value: liveIrrigation.status === 'ON' ? '1 Open / 8 Closed' : 'All Closed', detail: 'Across active zones', icon: Workflow },
      { label: 'Water Used Today', value: `${Math.round(liveOverview.waterUsageTodayLiters)} L`, detail: 'Updated recently', icon: Waves },
      { label: 'Last Irrigation Time', value: '--:--', detail: 'Based on sensor data', icon: CalendarClock },
      {
        label: 'AI Recommendation',
        value: liveIrrigation.recommendation,
        detail: `Focusing on ${liveIrrigation.activeZone}`,
        icon: Lightbulb,
      },
    ];
  }, [liveOverview, liveIrrigation]);

  const displayZones = useMemo(() => {
    if (!liveOverview || !liveIrrigation) return zones;
    return zones.map(z => {
      if (z.name === liveIrrigation.activeZone) {
        return {
          ...z,
          moisture: `${liveOverview.soilMoisturePercent}%`,
          running: liveIrrigation.status === 'ON',
          aiRecommendation: liveHistory[0]?.irrigation_required ? 'Irrigate' : 'Wait',
          duration: `${liveHistory[0]?.valve_time ?? 0} min`,
        };
      }
      return z;
    });
  }, [liveOverview, liveIrrigation, liveHistory]);

  const displayLog = useMemo(() => {
    if (!liveHistory.length) return activityLog;
    return liveHistory.map(entry => ({
      time: new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      zone: entry.device_id === 'node_1' ? 'Zone A' : entry.device_id,
      action: entry.irrigation_required ? `Requires ${entry.water_volume}L` : 'No irrigation needed',
      waterUsed: `${entry.water_volume} L`,
      trigger: entry.source === 'llm' ? 'AI (Cerebras)' : 'AI (Fallback)',
    }));
  }, [liveHistory]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Smart Irrigation"
            subtitle="Monitor irrigation status, apply AI guidance, and control zone-wise watering."
          />

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {displayOverviewCards.map(({ label, value, detail, icon: Icon }) => (
              <article
                key={label}
                className="rounded-2xl border border-emerald-200/70 bg-white/85 p-4 shadow-sm backdrop-blur"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-emerald-700">{label}</p>
                  <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <Icon size={16} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold leading-tight text-emerald-950 md:text-3xl">{value}</p>
                <p className="mt-2 text-sm text-emerald-700">{detail}</p>
              </article>
            ))}
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">3D Zone Map</h3>
                <p className="text-sm text-emerald-700">Open the dedicated full-page 3D map for better interaction</p>
              </div>
              <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                2 zones · 2 nodes
              </span>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
              <p className="text-sm text-emerald-800">
                The interactive map is now hosted on a dedicated route to avoid constrained layout issues.
              </p>
              <Link
                href="/smart-irrigation/zone-map"
                className="mt-4 inline-flex rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Open 3D Map Page
              </Link>
            </div>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">Zone Irrigation Control</h3>
                <p className="text-sm text-emerald-700">Manage irrigation and scheduling for each field zone</p>
              </div>
              <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                AI assisted
              </span>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {displayZones.map((zone) => (
                <article key={zone.id} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-base font-semibold text-emerald-900">{zone.name}</h4>
                      <p className="text-sm text-emerald-700">{zone.cropType}</p>
                    </div>
                    <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${zone.running ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-800'}`}>
                      {zone.running ? 'Running' : 'Idle'}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-2 text-sm">
                    <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2">
                      <span className="text-emerald-700">Current Soil Moisture</span>
                      <span className="font-semibold text-emerald-900">{zone.moisture}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2">
                      <span className="text-emerald-700">AI Recommendation</span>
                      <span
                        className={`font-semibold ${
                          zone.aiRecommendation === 'Irrigate' ? 'text-emerald-800' : 'text-amber-700'
                        }`}
                      >
                        {zone.aiRecommendation}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2">
                      <span className="text-emerald-700">Duration Suggestion</span>
                      <span className="font-semibold text-emerald-900">{zone.duration}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => updateIrrigation({ zone: zone.name, state: 'ON', command_source: 'smart-irrigation-panel' })}
                      className="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      onClick={() => updateIrrigation({ zone: zone.name, state: 'OFF', command_source: 'smart-irrigation-panel' })}
                      className="rounded-xl bg-amber-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-amber-700"
                    >
                      Stop
                    </button>
                    <button
                      type="button"
                      onClick={() => updateIrrigation({ zone: zone.name })}
                      className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      Select
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">Irrigation Analytics</h3>
                <p className="text-sm text-emerald-700">Track usage trends, activity frequency, and soil response</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {filterOptions.map((option) => {
                  const isActive = selectedRange === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setSelectedRange(option.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'bg-emerald-700 text-white'
                          : 'border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <IrrigationAnalyticsCharts data={analyticsData} />
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.15fr_1.85fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Automation Settings</h3>
              <p className="mb-4 text-sm text-emerald-700">Set how automated irrigation should behave across zones</p>

              <div className="space-y-3">
                <ToggleField
                  id="toggle-ai-automatic"
                  label="Enable AI Automatic Irrigation"
                  enabled={automationState.aiAutomatic}
                  onToggle={() =>
                    setAutomationState((state) => ({ ...state, aiAutomatic: !state.aiAutomatic }))
                  }
                />
                <ToggleField
                  id="toggle-weather-based"
                  label="Enable Weather-Based Irrigation"
                  enabled={automationState.weatherBased}
                  onToggle={() =>
                    setAutomationState((state) => ({ ...state, weatherBased: !state.weatherBased }))
                  }
                />
                <ToggleField
                  id="toggle-water-saving"
                  label="Enable Water Saving Mode"
                  enabled={automationState.waterSaving}
                  onToggle={() =>
                    setAutomationState((state) => ({ ...state, waterSaving: !state.waterSaving }))
                  }
                />
              </div>

              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm text-emerald-700">Current profile</p>
                <p className="mt-1 text-sm font-semibold text-emerald-900">
                  {automationState.waterSaving ? 'Conservative watering enabled' : 'Balanced watering strategy active'}
                </p>
              </div>
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Irrigation Activity Log</h3>
              <p className="mb-4 text-sm text-emerald-700">Recent irrigation operations and trigger source</p>

              <div className="overflow-x-auto rounded-2xl border border-emerald-200">
                <table className="min-w-full divide-y divide-emerald-200 text-sm">
                  <thead className="bg-emerald-50 text-left text-xs uppercase tracking-wide text-emerald-700">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Time</th>
                      <th className="px-4 py-3 font-semibold">Zone</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Water Used</th>
                      <th className="px-4 py-3 font-semibold">Trigger</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100 bg-white">
                    {displayLog.map((event) => (
                      <tr key={`${event.time}-${event.zone}-${event.action}`}>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-emerald-900">{event.time}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-emerald-800">{event.zone}</td>
                        <td className="px-4 py-3 text-emerald-900">{event.action}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-emerald-900">{event.waterUsed}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800">
                            {event.trigger}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}
