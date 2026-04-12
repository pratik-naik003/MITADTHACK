'use client';

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function SensorChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#d7e8d1" />
        <XAxis dataKey="time" stroke="#53745d" fontSize={12} />
        <YAxis stroke="#53745d" fontSize={12} />
        <Tooltip />
        <Legend />
        <Line type="monotone" dataKey="soil" name="Soil Moisture (%)" stroke="#2f855a" strokeWidth={3} dot={{ r: 2 }} />
        <Line
          type="monotone"
          dataKey="temperature"
          name="Temperature (°C)"
          stroke="#e38b2f"
          strokeWidth={2.5}
          dot={{ r: 2 }}
        />
        <Line
          type="monotone"
          dataKey="humidity"
          name="Humidity (%)"
          stroke="#2563eb"
          strokeWidth={2.5}
          dot={{ r: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
