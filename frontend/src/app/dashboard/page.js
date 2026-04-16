'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CloudRain, Droplets, Gauge, Sprout, Thermometer, Waves, Wind } from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import { fetchFromBackend, getApiBaseUrl } from '@/lib/backend';

const SensorChart = dynamic(() => import('./SensorChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center rounded-2xl bg-emerald-50 text-sm font-medium text-emerald-700">
      Loading live chart...
    </div>
  ),
});

const fallbackOverview = {
  soilMoisturePercent: 63,
  temperatureC: 27.4,
  humidityPercent: 71,
  phLevel: 6.4,
  waterUsageTodayLiters: 2480,
  irrigationStatus: 'OFF',
  activeZone: 'Zone B',
  manualOverride: false,
  updatedAt: null,
};

const fallbackTrends = {
  lastUpdated: null,
  series: [
    { time: '06:00', soil: 54, temperature: 22, humidity: 78 },
    { time: '08:00', soil: 56, temperature: 23, humidity: 76 },
    { time: '10:00', soil: 59, temperature: 25, humidity: 74 },
    { time: '12:00', soil: 61, temperature: 27, humidity: 72 },
    { time: '14:00', soil: 64, temperature: 29, humidity: 69 },
    { time: '16:00', soil: 63, temperature: 28, humidity: 70 },
    { time: '18:00', soil: 62, temperature: 27, humidity: 71 },
  ],
};

const fallbackWeather = {
  summary: '27C, light breeze',
  rainProbabilityPercent: 64,
  temperatureForecastC: { min: 25, max: 30 },
  humidityPercent: 68,
  windKmph: 14,
};

const fallbackIrrigation = {
  status: 'OFF',
  activeZone: 'Zone B',
  manualOverride: false,
  zoneStates: {
    'Zone A': 'OFF',
    'Zone B': 'OFF',
  },
  recommendation: 'Continue low-flow irrigation for 20 minutes to maintain moisture balance.',
};

const fallbackInsights = [
  'Mild yellowing detected in north field tomatoes. Consider nitrogen boost in 48 hours.',
  'Leaf spot risk is moderate due to rising humidity. Schedule preventive spray tomorrow morning.',
  'Irrigation pattern can be reduced by 9% in Zone A this week without crop stress.',
];

const fallbackActivity = [
  { event: 'Sensor sync complete', detail: 'All fields updated recently', tag: 'Sensor' },
  { event: 'Irrigation update', detail: 'Zone B command acknowledged', tag: 'Irrigation' },
];

function formatLastUpdated(value) {
  if (!value) return '--';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '--';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function DashboardPage() {
  const [overview, setOverview] = useState(fallbackOverview);
  const [trends, setTrends] = useState(fallbackTrends);
  const [weather, setWeather] = useState(fallbackWeather);
  const [irrigation, setIrrigation] = useState(fallbackIrrigation);
  const [aiInsights, setAiInsights] = useState(fallbackInsights);
  const [recentActivity, setRecentActivity] = useState(fallbackActivity);
  const [errorText, setErrorText] = useState('');

  const loadDashboardData = useCallback(async () => {
    const results = await Promise.allSettled([
      fetchFromBackend('/dashboard/overview'),
      fetchFromBackend('/dashboard/sensor-trends?limit=24'),
      fetchFromBackend('/dashboard/weather'),
      fetchFromBackend('/dashboard/irrigation'),
      fetchFromBackend('/dashboard/ai-insights'),
      fetchFromBackend('/dashboard/recent-activity?limit=8'),
    ]);

    const [overviewResult, trendsResult, weatherResult, irrigationResult, insightsResult, activityResult] =
      results;

    if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value);
    if (trendsResult.status === 'fulfilled') setTrends(trendsResult.value);
    if (weatherResult.status === 'fulfilled') setWeather(weatherResult.value);
    if (irrigationResult.status === 'fulfilled') setIrrigation(irrigationResult.value);
    if (insightsResult.status === 'fulfilled') setAiInsights(insightsResult.value.insights || fallbackInsights);
    if (activityResult.status === 'fulfilled')
      setRecentActivity(activityResult.value.items || fallbackActivity);

    const hasFailure = results.some((entry) => entry.status === 'rejected');
    setErrorText(
      hasFailure
        ? `Some live data is unavailable. Backend: ${getApiBaseUrl()}`
        : ''
    );
  }, []);

  useEffect(() => {
    const initialLoadId = setTimeout(() => {
      loadDashboardData();
    }, 0);
    const intervalId = setInterval(loadDashboardData, 10000);
    return () => {
      clearTimeout(initialLoadId);
      clearInterval(intervalId);
    };
  }, [loadDashboardData]);

  const priorityCards = useMemo(
    () => [
      {
        label: 'Water Usage Today',
        value: `${Math.round(overview.waterUsageTodayLiters || 0).toLocaleString()} L`,
        detail: `Source date: ${new Date().toLocaleDateString()}`,
        icon: Waves,
      },
      {
        label: 'Irrigation Status',
        value: irrigation.status === 'ON' ? 'Running' : 'Stopped',
        detail: `${['Zone A', 'Zone B']
          .map((zone) => `${zone}: ${irrigation.zoneStates?.[zone] || 'OFF'}`)
          .join(' | ')} ${irrigation.manualOverride ? '(Manual)' : '(AI)'}`,
        icon: Sprout,
      },
    ],
    [overview.waterUsageTodayLiters, irrigation.status, irrigation.manualOverride, irrigation.zoneStates]
  );

  const secondaryCards = useMemo(
    () => [
      {
        label: 'Soil Moisture',
        value: `${overview.soilMoisturePercent}%`,
        detail: 'From latest sensor update',
        icon: Droplets,
      },
      {
        label: 'Temperature',
        value: `${overview.temperatureC}\u00B0C`,
        detail: 'From latest sensor update',
        icon: Thermometer,
      },
      {
        label: 'Humidity',
        value: `${overview.humidityPercent}%`,
        detail: 'From latest sensor update',
        icon: CloudRain,
      },
      {
        label: 'pH Level',
        value: `${overview.phLevel}`,
        detail: 'Healthy range 6.0 - 7.0',
        icon: Gauge,
      },
    ],
    [overview]
  );

  const weatherStats = useMemo(
    () => [
      { label: 'Rain Probability', value: `${weather.rainProbabilityPercent}%`, icon: CloudRain },
      {
        label: 'Temperature Forecast',
        value: `${weather.temperatureForecastC.min}\u00B0C - ${weather.temperatureForecastC.max}\u00B0C`,
        icon: Thermometer,
      },
      { label: 'Humidity', value: `${weather.humidityPercent}%`, icon: Droplets },
      { label: 'Wind', value: `${weather.windKmph} km/h`, icon: Wind },
    ],
    [weather]
  );

  const irrigationStatusText = useMemo(() => {
    if (irrigation.manualOverride) {
      return `Manual override active in ${irrigation.activeZone}`;
    }
    return `AI controlled irrigation in ${irrigation.activeZone}`;
  }, [irrigation]);

  const updateIrrigation = async (payload) => {
    try {
      const updated = await fetchFromBackend('/dashboard/irrigation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setIrrigation(updated);
      setErrorText('');
      await loadDashboardData();
    } catch {
      setErrorText(`Could not update irrigation. Backend: ${getApiBaseUrl()}`);
    }
  };

  const renderCard = ({ label, value, detail, icon: Icon }) => (
    <article key={label} className="rounded-2xl border border-emerald-200/70 bg-white/85 p-4 shadow-sm backdrop-blur">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-emerald-700">{label}</p>
        <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
          <Icon size={16} />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold leading-none text-emerald-950">{value}</p>
      <p className="mt-2 text-sm text-emerald-700">{detail}</p>
    </article>
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />
        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Farm Dashboard"
            weatherSummary={weather.summary}
            rainChance={weather.rainProbabilityPercent}
            location={weather.location}
          />

          {errorText ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {errorText}
            </p>
          ) : null}

          <section className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">{priorityCards.map(renderCard)}</div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{secondaryCards.map(renderCard)}</div>
          </section>

          <section className="grid gap-5 xl:grid-cols-[2fr_1fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Real-Time Sensor Data</h3>
                  <p className="text-sm text-emerald-700">Soil moisture, temperature, and humidity trends</p>
                </div>
                <p className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                  Last updated: {formatLastUpdated(trends.lastUpdated || overview.updatedAt)}
                </p>
              </div>
              <div className="h-72 w-full">
                <SensorChart data={trends.series} />
              </div>
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Weather Forecast</h3>
              <p className="mb-4 text-sm text-emerald-700">Field weather outlook for next 12 hours</p>
              <div className="space-y-3">
                {weatherStats.map(({ label, value, icon: Icon }) => (
                  <div key={label} className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5">
                    <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <Icon size={16} />
                      <span>{label}</span>
                    </div>
                    <span className="text-sm font-semibold text-emerald-900">{value}</span>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <section className="grid gap-5 lg:grid-cols-2">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Smart Irrigation Panel</h3>
              <p className="text-sm text-emerald-700">AI-guided irrigation control by zone</p>
              <div className="mt-4 grid gap-4">
                <label className="text-sm font-medium text-emerald-800" htmlFor="zone-select">
                  Select Zone
                </label>
                <select
                  id="zone-select"
                  value={irrigation.activeZone}
                  onChange={(event) =>
                    updateIrrigation({
                      zone: event.target.value,
                      manual_override: irrigation.manualOverride,
                      state: irrigation.status,
                      command_source: 'dashboard-zone-select',
                    })
                  }
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                >
                  <option value="Zone A">Zone A</option>
                  <option value="Zone B">Zone B</option>
                </select>

                <div className="rounded-2xl bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">Current status</p>
                  <p className="mt-1 font-semibold text-emerald-900">{irrigationStatusText}</p>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                  <p className="text-sm text-emerald-700">AI recommendation</p>
                  <p className="mt-1 text-sm font-medium text-emerald-900">{irrigation.recommendation}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateIrrigation({
                      manual_override: !irrigation.manualOverride,
                      zone: irrigation.activeZone,
                      state: irrigation.status,
                      command_source: 'dashboard-manual-override',
                    })
                  }
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${
                    irrigation.manualOverride ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {irrigation.manualOverride ? 'Disable Manual Override' : 'Enable Manual Irrigation Override'}
                </button>
              </div>
            </article>

            <div className="space-y-5">
              <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
                <h3 className="text-lg font-semibold">AI Insights</h3>
                <p className="mb-3 text-sm text-emerald-700">Recommended actions from crop intelligence</p>
                <div className="space-y-3">
                  {aiInsights.map((insight) => (
                    <div key={insight} className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-900">
                      {insight}
                    </div>
                  ))}
                </div>
              </article>

              <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
                <h3 className="text-lg font-semibold">Recent Activity</h3>
                <p className="mb-3 text-sm text-emerald-700">Latest updates from sensors and automation</p>
                <ul className="space-y-2.5">
                  {recentActivity.map(({ event, detail, tag, time }) => (
                    <li key={`${event}-${time || detail}`} className="flex items-start justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2.5">
                      <div>
                        <p className="text-sm font-semibold text-emerald-900">{event}</p>
                        <p className="text-xs text-emerald-700">
                          {detail}
                          {time ? ` · ${formatLastUpdated(time)}` : ''}
                        </p>
                      </div>
                      <span className="rounded-md bg-white px-2 py-1 text-xs font-medium text-emerald-800">{tag}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
