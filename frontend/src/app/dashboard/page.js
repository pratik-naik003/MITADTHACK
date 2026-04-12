'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import {
  CloudRain,
  Droplets,
  Gauge,
  Sprout,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';

const SensorChart = dynamic(() => import('./SensorChart'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center rounded-2xl bg-emerald-50 text-sm font-medium text-emerald-700">
      Loading live chart...
    </div>
  ),
});

const overviewCards = [
  { label: 'Soil Moisture', value: '63%', detail: 'Optimal range', icon: Droplets },
  { label: 'Temperature', value: '27.4°C', detail: 'Stable', icon: Thermometer },
  { label: 'Humidity', value: '71%', detail: 'Slightly high', icon: CloudRain },
  { label: 'pH Level', value: '6.4', detail: 'Healthy soil', icon: Gauge },
  { label: 'Water Usage Today', value: '2,480 L', detail: '8% less than yesterday', icon: Waves },
  { label: 'Irrigation Status', value: 'Running', detail: 'Zone B active', icon: Sprout },
];

const sensorSeries = [
  { time: '06:00', soil: 54, temperature: 22, humidity: 78 },
  { time: '08:00', soil: 56, temperature: 23, humidity: 76 },
  { time: '10:00', soil: 59, temperature: 25, humidity: 74 },
  { time: '12:00', soil: 61, temperature: 27, humidity: 72 },
  { time: '14:00', soil: 64, temperature: 29, humidity: 69 },
  { time: '16:00', soil: 63, temperature: 28, humidity: 70 },
  { time: '18:00', soil: 62, temperature: 27, humidity: 71 },
];

const zoneRecommendations = {
  'Zone A': 'Hold irrigation for 35 minutes. Soil level is currently above threshold.',
  'Zone B': 'Continue low-flow irrigation for 20 minutes to maintain moisture balance.',
  'Zone C': 'Start irrigation in 10 minutes. Predicted moisture drop due to wind.',
};

const weatherStats = [
  { label: 'Rain Probability', value: '64%', icon: CloudRain },
  { label: 'Temperature Forecast', value: '25°C - 30°C', icon: Thermometer },
  { label: 'Humidity', value: '68%', icon: Droplets },
  { label: 'Wind', value: '14 km/h', icon: Wind },
];

const aiInsights = [
  'Mild yellowing detected in north field tomatoes. Consider nitrogen boost in 48 hours.',
  'Leaf spot risk is moderate due to rising humidity. Schedule preventive spray tomorrow morning.',
  'Irrigation pattern can be reduced by 9% in Zone A this week without crop stress.',
];

const recentActivity = [
  { event: 'Sensor sync complete', detail: 'All fields updated at 16:48', tag: 'Sensor' },
  { event: 'Irrigation auto-started', detail: 'Zone B started at 16:30', tag: 'Irrigation' },
  { event: 'AI warning generated', detail: 'Disease risk increased in Zone C', tag: 'Alert' },
  { event: 'Water usage update', detail: 'Daily consumption crossed 2,400 L', tag: 'System' },
];

export default function DashboardPage() {
  const [zone, setZone] = useState('Zone B');
  const [manualOverride, setManualOverride] = useState(false);

  const irrigationStatus = useMemo(() => {
    if (manualOverride) {
      return `Manual override active in ${zone}`;
    }

    return `AI controlled irrigation in ${zone}`;
  }, [manualOverride, zone]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader title="Farm Dashboard" />

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {overviewCards.map(({ label, value, detail, icon: Icon }) => (
              <article
                key={label}
                className="rounded-2xl border border-emerald-200/70 bg-white/85 p-4 shadow-sm backdrop-blur"
              >
                <div className="flex items-start justify-between">
                  <p className="text-sm font-medium text-emerald-700">{label}</p>
                  <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <Icon size={16} />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-semibold leading-none text-emerald-950">{value}</p>
                <p className="mt-2 text-sm text-emerald-700">{detail}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-5 xl:grid-cols-[2fr_1fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Real-Time Sensor Data</h3>
                  <p className="text-sm text-emerald-700">Soil moisture, temperature, and humidity trends</p>
                </div>
                <p className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                  Last updated: 16:48
                </p>
              </div>

              <div className="h-72 w-full">
                <SensorChart data={sensorSeries} />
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
                  value={zone}
                  onChange={(event) => setZone(event.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                >
                  <option value="Zone A">Zone A</option>
                  <option value="Zone B">Zone B</option>
                  <option value="Zone C">Zone C</option>
                </select>

                <div className="rounded-2xl bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">Current status</p>
                  <p className="mt-1 font-semibold text-emerald-900">{irrigationStatus}</p>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                  <p className="text-sm text-emerald-700">AI recommendation</p>
                  <p className="mt-1 text-sm font-medium text-emerald-900">{zoneRecommendations[zone]}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setManualOverride((value) => !value)}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${
                    manualOverride ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {manualOverride ? 'Disable Manual Override' : 'Enable Manual Irrigation Override'}
                </button>
              </div>
            </article>

            <div className="space-y-5">
              <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
                <h3 className="text-lg font-semibold">AI Insights</h3>
                <p className="mb-3 text-sm text-emerald-700">Recommended actions from crop intelligence</p>
                <div className="space-y-3">
                  {aiInsights.map((insight) => (
                    <div
                      key={insight}
                      className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-900"
                    >
                      {insight}
                    </div>
                  ))}
                </div>
              </article>

              <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
                <h3 className="text-lg font-semibold">Recent Activity</h3>
                <p className="mb-3 text-sm text-emerald-700">Latest updates from sensors and automation</p>
                <ul className="space-y-2.5">
                  {recentActivity.map(({ event, detail, tag }) => (
                    <li
                      key={event}
                      className="flex items-start justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-semibold text-emerald-900">{event}</p>
                        <p className="text-xs text-emerald-700">{detail}</p>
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
