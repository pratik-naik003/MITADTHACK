'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';

export default function IrrigationAnalyticsCharts({ data }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <article className="rounded-2xl border border-emerald-200/70 bg-white p-4">
        <h4 className="text-sm font-semibold text-emerald-900">Water Usage Over Time</h4>
        <p className="mb-3 text-xs text-emerald-700">Liters consumed in each time block</p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d7e8d1" />
              <XAxis dataKey="time" stroke="#53745d" fontSize={11} />
              <YAxis stroke="#53745d" fontSize={11} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="waterUsage"
                name="Water Usage (L)"
                stroke="#2f855a"
                strokeWidth={3}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>

      <article className="rounded-2xl border border-emerald-200/70 bg-white p-4">
        <h4 className="text-sm font-semibold text-emerald-900">Irrigation Events Timeline</h4>
        <p className="mb-3 text-xs text-emerald-700">Number of start and stop actions</p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d7e8d1" />
              <XAxis dataKey="time" stroke="#53745d" fontSize={11} />
              <YAxis stroke="#53745d" fontSize={11} />
              <Tooltip />
              <Legend />
              <Bar dataKey="eventCount" name="Events" fill="#2563eb" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      <article className="rounded-2xl border border-emerald-200/70 bg-white p-4">
        <h4 className="text-sm font-semibold text-emerald-900">Soil Moisture vs Irrigation</h4>
        <p className="mb-3 text-xs text-emerald-700">Moisture level against water volume applied</p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart>
              <CartesianGrid strokeDasharray="3 3" stroke="#d7e8d1" />
              <XAxis type="number" dataKey="moisture" name="Soil Moisture (%)" stroke="#53745d" fontSize={11} />
              <YAxis type="number" dataKey="waterUsage" name="Water Usage (L)" stroke="#53745d" fontSize={11} />
              <ZAxis type="number" dataKey="eventCount" range={[80, 220]} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} />
              <Scatter name="Zones" data={data} fill="#e38b2f" />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </article>
    </div>
  );
}
