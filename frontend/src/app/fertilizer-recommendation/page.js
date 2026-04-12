'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Droplets,
  Leaf,
  Loader2,
  Sprout,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';

const fallbackSensorData = {
  soilMoisture: 62,
  temperature: 28,
  humidity: 69,
  ph: 6.4,
};

const fallbackRecommendation = {
  nutrients: {
    nitrogen: '50 kg/acre',
    phosphorus: '30 kg/acre',
    potassium: '20 kg/acre',
  },
  products: [
    {
      name: 'Urea 46% N',
      type: 'Nitrogen',
      quantity: '54 kg/acre',
      priceRange: '$21 - $26 / bag',
    },
    {
      name: 'DAP 18-46-0',
      type: 'Phosphorus',
      quantity: '65 kg/acre',
      priceRange: '$26 - $33 / bag',
    },
    {
      name: 'MOP 0-0-60',
      type: 'Potassium',
      quantity: '34 kg/acre',
      priceRange: '$19 - $24 / bag',
    },
  ],
};

const cropOptions = ['Tomato', 'Chili', 'Maize', 'Wheat', 'Rice'];
const stageOptions = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Maturity'];

export default function FertilizerRecommendationPage() {
  const [formState, setFormState] = useState({
    cropType: 'Tomato',
    farmArea: '5',
    soilPh: '',
    growthStage: 'Vegetative',
  });
  const [sensorData, setSensorData] = useState(null);
  const [isSensorLoading, setIsSensorLoading] = useState(true);
  const [recommendation, setRecommendation] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchLatestSensors() {
      setIsSensorLoading(true);
      try {
        const response = await fetch('/api/sensors/latest');
        if (!response.ok) {
          throw new Error('Sensor endpoint unavailable');
        }

        const payload = await response.json();
        const normalized = {
          soilMoisture: payload?.soilMoisture ?? fallbackSensorData.soilMoisture,
          temperature: payload?.temperature ?? fallbackSensorData.temperature,
          humidity: payload?.humidity ?? fallbackSensorData.humidity,
          ph: payload?.ph ?? fallbackSensorData.ph,
        };
        setSensorData(normalized);
        setFormState((state) => ({ ...state, soilPh: String(normalized.ph) }));
      } catch {
        setSensorData(fallbackSensorData);
        setFormState((state) => ({ ...state, soilPh: String(fallbackSensorData.ph) }));
        setError('Live sensor feed unavailable. Showing latest demo sensor values.');
      } finally {
        setIsSensorLoading(false);
      }
    }

    fetchLatestSensors();
  }, []);

  const nutrientCards = useMemo(() => {
    if (!recommendation?.nutrients) {
      return [];
    }

    return [
      { label: 'Nitrogen', value: recommendation.nutrients.nitrogen, icon: Leaf },
      { label: 'Phosphorus', value: recommendation.nutrients.phosphorus, icon: Sprout },
      { label: 'Potassium', value: recommendation.nutrients.potassium, icon: Droplets },
    ];
  }, [recommendation]);

  const handleChange = (key, value) => {
    setFormState((state) => ({ ...state, [key]: value }));
  };

  const calculateRecommendation = async () => {
    setIsCalculating(true);
    setError('');

    try {
      const response = await fetch('/api/ai/fertilizer-recommendation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropType: formState.cropType,
          farmArea: Number(formState.farmArea),
          soilPh: Number(formState.soilPh),
          growthStage: formState.growthStage,
          sensors: sensorData,
        }),
      });

      if (!response.ok) {
        throw new Error('Fertilizer recommendation endpoint unavailable');
      }

      const payload = await response.json();
      setRecommendation({
        nutrients: payload?.nutrients ?? fallbackRecommendation.nutrients,
        products: payload?.products ?? fallbackRecommendation.products,
      });
    } catch {
      setRecommendation(fallbackRecommendation);
      setError('Live AI unavailable. Showing demo fertilizer recommendation.');
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Fertilizer Recommendation"
            subtitle="Generate nutrient plans using crop profile, growth stage, and live sensor conditions."
          />

          <section className="grid gap-5 xl:grid-cols-[1.15fr_1.85fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Input Panel</h3>
              <p className="mb-4 text-sm text-emerald-700">Provide crop details. Sensor-based values are auto-filled.</p>

              <div className="space-y-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-emerald-800">Crop Type</span>
                  <select
                    value={formState.cropType}
                    onChange={(event) => handleChange('cropType', event.target.value)}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                  >
                    {cropOptions.map((crop) => (
                      <option key={crop} value={crop}>
                        {crop}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-emerald-800">Farm Area (acres)</span>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={formState.farmArea}
                    onChange={(event) => handleChange('farmArea', event.target.value)}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-emerald-800">Soil pH</span>
                  <input
                    type="number"
                    min="1"
                    max="14"
                    step="0.1"
                    value={formState.soilPh}
                    onChange={(event) => handleChange('soilPh', event.target.value)}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-emerald-800">Growth Stage</span>
                  <select
                    value={formState.growthStage}
                    onChange={(event) => handleChange('growthStage', event.target.value)}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-sm outline-none ring-emerald-200 transition focus:ring"
                  >
                    {stageOptions.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={calculateRecommendation}
                disabled={isCalculating}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isCalculating ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} />}
                Calculate Fertilizer Plan
              </button>

              {error ? (
                <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800">{error}</p>
              ) : null}
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Live Sensor Inputs</h3>
              <p className="mb-4 text-sm text-emerald-700">Auto-filled from `GET /api/sensors/latest`</p>

              {isSensorLoading ? (
                <div className="flex min-h-44 items-center justify-center rounded-2xl bg-emerald-50 text-sm font-medium text-emerald-700">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading sensor data...
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <Droplets size={15} />
                      Soil Moisture
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-emerald-950">{sensorData?.soilMoisture}%</p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <Thermometer size={15} />
                      Temperature
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-emerald-950">{sensorData?.temperature}°C</p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <Wind size={15} />
                      Humidity
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-emerald-950">{sensorData?.humidity}%</p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <Leaf size={15} />
                      Soil pH
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-emerald-950">{sensorData?.ph}</p>
                  </div>
                </div>
              )}
            </article>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">AI Fertilizer Calculation</h3>
            <p className="mb-4 text-sm text-emerald-700">
              AI model factors soil conditions, crop type, growth stage, and weather patterns.
            </p>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              Model input summary: {formState.cropType} crop at {formState.growthStage.toLowerCase()} stage on{' '}
              {formState.farmArea} acres with soil pH {formState.soilPh || 'n/a'}.
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.1fr_1.9fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Output Recommendation</h3>
              <p className="mb-4 text-sm text-emerald-700">Target nutrient dosage per acre.</p>

              {nutrientCards.length ? (
                <div className="space-y-3">
                  {nutrientCards.map(({ label, value, icon: Icon }) => (
                    <div key={label} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
                        <Icon size={15} />
                        {label}
                      </p>
                      <p className="mt-2 text-2xl font-semibold text-emerald-950">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  Run AI calculation to generate NPK recommendation.
                </div>
              )}
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Fertilizer Products</h3>
              <p className="mb-4 text-sm text-emerald-700">Recommended products with quantity and price comparison.</p>

              {recommendation?.products?.length ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {recommendation.products.map((product) => (
                    <article key={product.name} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-base font-semibold text-emerald-900">{product.name}</p>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">{product.type}</p>
                      <div className="mt-3 space-y-2 text-sm">
                        <p className="rounded-lg bg-white px-3 py-2 text-emerald-900">Quantity: {product.quantity}</p>
                        <p className="rounded-lg bg-white px-3 py-2 text-emerald-900">Price: {product.priceRange}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  Product suggestions will appear after fertilizer calculation.
                </div>
              )}
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}
