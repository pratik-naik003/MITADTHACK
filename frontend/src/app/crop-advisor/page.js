'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sprout } from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import localCropLifecycleData from '@/data/cropLifecycle.json';
import { fetchFromBackend, getApiBaseUrl } from '@/lib/backend';

function getSubtitle(name) {
  const open = name.indexOf('(');
  const close = name.indexOf(')');
  if (open !== -1 && close !== -1 && close > open) {
    return name.slice(open + 1, close);
  }
  return 'Crop';
}

function getShortLabel(name) {
  return name.split('(')[0].trim();
}

export default function CropAdvisorPage() {
  const [selectedCrop, setSelectedCrop] = useState('bajra');
  const [cropData, setCropData] = useState(localCropLifecycleData);
  const [cropList, setCropList] = useState([
    { key: 'ragi', name: 'Ragi (Finger Millet)' },
    { key: 'bajra', name: 'Bajra (Pearl Millet)' },
    { key: 'maize', name: 'Maize (Corn)' },
  ]);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    const loadCropData = async () => {
      try {
        const [listResponse, lifecycleResponse] = await Promise.all([
          fetchFromBackend('/crop-advisor/crops'),
          fetchFromBackend('/crop-advisor/lifecycle'),
        ]);

        setCropList(listResponse.crops || []);
        setCropData(lifecycleResponse || localCropLifecycleData);
        setErrorText('');
      } catch {
        setErrorText(`Showing local advisory fallback. Backend: ${getApiBaseUrl()}`);
      }
    };

    loadCropData();
  }, []);

  const selectedCropLifecycle = cropData[selectedCrop] || localCropLifecycleData.bajra;

  const cropSelectorItems = useMemo(() => {
    const sourceList = cropList.length > 0 ? cropList : Object.keys(cropData).map((key) => ({ key, name: cropData[key].name }));
    return sourceList.map((crop) => ({
      key: crop.key,
      shortLabel: getShortLabel(crop.name),
      subtitle: getSubtitle(crop.name),
    }));
  }, [cropData, cropList]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader title="Crop Advisor" subtitle="Choose a crop to view complete guidance from seed sowing to harvesting." />

          {errorText ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {errorText}
            </p>
          ) : null}

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Select Crop</h3>
            <p className="text-sm text-emerald-700">English advisory available for Ragi, Bajra, and Maize.</p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {cropSelectorItems.map((crop) => {
                const isActive = selectedCrop === crop.key;

                return (
                  <button
                    key={crop.key}
                    type="button"
                    onClick={() => setSelectedCrop(crop.key)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                        : 'border-emerald-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-emerald-400 bg-white text-center text-[10px] font-semibold leading-tight text-emerald-700">
                        Image
                        <br />
                        Placeholder
                      </div>
                      <div>
                        <p className="text-base font-semibold text-emerald-900">{crop.shortLabel}</p>
                        <p className="text-xs text-emerald-700">{crop.subtitle}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">{selectedCropLifecycle.name} Lifecycle</h3>
                <p className="text-sm text-emerald-700">From sowing preparation to harvest planning</p>
              </div>
              <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                English
              </span>
            </div>

            <div className="mt-4 grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-emerald-700">Season</p>
                <p className="text-sm font-semibold text-emerald-900">{selectedCropLifecycle.season}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-emerald-700">Crop Duration</p>
                <p className="text-sm font-semibold text-emerald-900">{selectedCropLifecycle.durationDays}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-emerald-700">Best Sowing Window</p>
                <p className="text-sm font-semibold text-emerald-900">{selectedCropLifecycle.sowingWindow}</p>
              </div>
            </div>

            <div className="mt-5 space-y-3 border-l-2 border-emerald-200 pl-4">
              {selectedCropLifecycle.lifecycle.map((item, idx) => (
                <article key={item.stage} className="relative rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
                  <span className="absolute -left-[30px] top-5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-semibold text-emerald-800">
                    {idx + 1}
                  </span>

                  <div className="flex items-start gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-emerald-300 bg-emerald-50 text-center text-[10px] font-semibold leading-tight text-emerald-700">
                      Stage Image
                      <br />
                      Placeholder
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Sprout size={15} className="text-emerald-700" />
                        <h4 className="text-base font-semibold text-emerald-900">{item.stage}</h4>
                      </div>
                      <p className="mt-1 text-xs font-medium text-emerald-700">{item.window}</p>
                      <p className="mt-2 text-sm text-emerald-900">{item.advisory}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
