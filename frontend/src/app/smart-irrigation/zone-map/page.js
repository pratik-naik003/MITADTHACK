'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { fetchFromBackend } from '@/lib/backend';

const FieldZone3DMap = dynamic(() => import('../FieldZone3DMap'), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-full bg-emerald-50" />
  ),
});

export default function SmartIrrigationZoneMapPage() {
  const [liveOverview, setLiveOverview] = useState(null);
  const [liveIrrigation, setLiveIrrigation] = useState(null);
  const [sensorSnapshot, setSensorSnapshot] = useState(null);

  useEffect(() => {
    async function loadData() {
      try {
        const [overviewData, irrigationData, sensorsData] = await Promise.all([
          fetchFromBackend('/dashboard/overview'),
          fetchFromBackend('/dashboard/irrigation'),
          fetchFromBackend('/sensor-data'),
        ]);
        setLiveOverview(overviewData);
        setLiveIrrigation(irrigationData);
        setSensorSnapshot(sensorsData || null);
      } catch (e) {
        console.error('Failed to load 3D map data', e);
      }
    }

    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, []);

  const zoneMoisture = useMemo(() => {
    const node1 = Number(sensorSnapshot?.node_1?.SoilMoisture);
    const node2 = Number(sensorSnapshot?.node_2?.SoilMoisture);
    const fallback = Number(liveOverview?.soilMoisturePercent) || 50;

    const valueA = Number.isFinite(node1) ? node1 : fallback;
    const valueB = Number.isFinite(node2) ? node2 : fallback;

    return {
      zoneA: Math.round(valueA * 10) / 10,
      zoneB: Math.round(valueB * 10) / 10,
    };
  }, [sensorSnapshot, liveOverview]);

  const zoneDetails = useMemo(() => {
    const defaultTemp = Number(liveOverview?.temperatureC) || 27.0;
    const defaultHumidity = Number(liveOverview?.humidityPercent) || 70.0;

    const node1Temp = Number(sensorSnapshot?.node_1?.Temperature);
    const node1Humidity = Number(sensorSnapshot?.node_1?.Humidity);
    const node2Temp = Number(sensorSnapshot?.node_2?.Temperature);
    const node2Humidity = Number(sensorSnapshot?.node_2?.Humidity);

    return [
      {
        zone: 'Zone A',
        node: 'node_1',
        moisture: zoneMoisture.zoneA,
        state: liveIrrigation?.zoneStates?.['Zone A'] || 'OFF',
        temperature: Number.isFinite(node1Temp) ? node1Temp : defaultTemp,
        humidity: Number.isFinite(node1Humidity) ? node1Humidity : defaultHumidity,
        soilType: 'Black Soil',
        crop: 'Bajra',
      },
      {
        zone: 'Zone B',
        node: 'node_2',
        moisture: zoneMoisture.zoneB,
        state: liveIrrigation?.zoneStates?.['Zone B'] || 'OFF',
        temperature: Number.isFinite(node2Temp) ? node2Temp : defaultTemp,
        humidity: Number.isFinite(node2Humidity) ? node2Humidity : defaultHumidity,
        soilType: 'Black Soil',
        crop: 'Wheat',
      },
    ];
  }, [liveOverview, liveIrrigation, sensorSnapshot, zoneMoisture]);

  return (
    <main className="relative h-screen w-full overflow-hidden bg-[#dbe9d3]">
      <FieldZone3DMap
        zoneMoisture={zoneMoisture}
        zoneStates={liveIrrigation?.zoneStates}
        className="h-screen w-full overflow-hidden bg-[radial-gradient(circle_at_top,#eef8e9,#d9ebd4_46%,#c1d8b9)]"
      />

      <div className="pointer-events-none absolute left-4 right-4 top-4 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-2xl border border-emerald-200/80 bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
          <h1 className="text-base font-semibold text-emerald-950">3D Field Zone Map</h1>
          <p className="text-xs text-emerald-700">Drag with mouse to rotate. Scroll to zoom.</p>
        </div>

        <Link
          href="/smart-irrigation"
          className="pointer-events-auto rounded-xl border border-emerald-300 bg-white/90 px-4 py-2 text-sm font-semibold text-emerald-900 shadow-sm transition hover:bg-emerald-50"
        >
          Back to Smart Irrigation
        </Link>
      </div>

      <div className="pointer-events-none absolute bottom-4 left-4 right-4 grid gap-3 sm:grid-cols-2">
        {zoneDetails.map((entry) => (
          <div
            key={entry.zone}
            className="pointer-events-auto flex items-center justify-between rounded-xl border border-emerald-200/85 bg-white/88 px-4 py-3 text-sm shadow-sm backdrop-blur"
          >
            <div>
              <p className="font-semibold text-emerald-950">{entry.zone}</p>
              <p className="text-xs text-emerald-700">Sensor: {entry.node}</p>
              <p className="text-xs text-emerald-700">Soil: {entry.soilType}</p>
              <p className="text-xs text-emerald-700">Crop: {entry.crop}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-emerald-950">{entry.moisture}% moisture</p>
              <p className="text-xs text-emerald-700">State: {entry.state}</p>
              <p className="text-xs text-emerald-700">Temp: {entry.temperature.toFixed(1)}C</p>
              <p className="text-xs text-emerald-700">Humidity: {entry.humidity.toFixed(1)}%</p>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
