'use client';

import { useEffect, useMemo, useState } from 'react';
import { Sprout } from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import localCropLifecycleData from '@/data/cropLifecycle.json';
import { fetchFromBackend, getApiBaseUrl } from '@/lib/backend';

// 🌱 Crop Images
const cropImages = {
  ragi: "https://t4.ftcdn.net/jpg/01/04/98/71/360_F_104987142_h0WfWGsgzWCxkM3eUVtZVxOb6guy9qXh.jpg",
  bajra: "https://karthickorganics.com/wp-content/uploads/2023/11/bajra.webp",
  maize: "https://cdn.britannica.com/36/167236-050-BF90337E/Ears-corn.jpg",
};

// 🌿 Stage Images (lowercase keys for safety)
const stageImages = {
  "land preparation": "https://images.unsplash.com/photo-1500382017468-9049fed747ef",
  "sowing": "https://images.unsplash.com/photo-1598514982841-6c9c0f3cba7e",
  "germination": "https://images.unsplash.com/photo-1586773860418-d37222d8fce3",
  "vegetative growth": "https://images.unsplash.com/photo-1471193945509-9ad0617afabf",
  "flowering": "https://images.unsplash.com/photo-1501004318641-b39e6451bec6",
  "harvesting": "https://images.unsplash.com/photo-1500595046743-ee8a4a0b0a3b",
};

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
    const sourceList =
      cropList.length > 0
        ? cropList
        : Object.keys(cropData).map((key) => ({
            key,
            name: cropData[key].name,
          }));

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
          <FarmTopHeader
            title="Crop Advisor"
            subtitle="Choose a crop to view complete guidance from seed sowing to harvesting."
          />

          {errorText ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {errorText}
            </p>
          ) : null}

          {/* 🌱 Crop Selection */}
          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Select Crop</h3>
            <p className="text-sm text-emerald-700">
              English advisory available for Ragi, Bajra, and Maize.
            </p>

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
                      <img
                        src={cropImages[crop.key]}
                        alt={crop.shortLabel}
                        className="h-16 w-16 rounded-full object-cover border"
                      />

                      <div>
                        <p className="text-base font-semibold text-emerald-900">
                          {crop.shortLabel}
                        </p>
                        <p className="text-xs text-emerald-700">
                          {crop.subtitle}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 🌿 Lifecycle */}
          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">
                  {selectedCropLifecycle.name} Lifecycle
                </h3>
                <p className="text-sm text-emerald-700">
                  From sowing preparation to harvest planning
                </p>
              </div>
              <span className="rounded-lg bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                English
              </span>
            </div>

            {/* Info */}
            <div className="mt-4 grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase text-emerald-700">Season</p>
                <p className="text-sm font-semibold text-emerald-900">
                  {selectedCropLifecycle.season}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-emerald-700">Crop Duration</p>
                <p className="text-sm font-semibold text-emerald-900">
                  {selectedCropLifecycle.durationDays}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-emerald-700">Best Sowing Window</p>
                <p className="text-sm font-semibold text-emerald-900">
                  {selectedCropLifecycle.sowingWindow}
                </p>
              </div>
            </div>

            {/* Stages */}
            <div className="mt-5 space-y-3 border-l-2 border-emerald-200 pl-4">
              {selectedCropLifecycle.lifecycle.map((item, idx) => (
                <article
                  key={item.stage}
                  className="relative rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm"
                >
                  <span className="absolute -left-[30px] top-5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-semibold text-emerald-800">
                    {idx + 1}
                  </span>

                  <div className="flex items-start gap-3">
                    <img
                      src={
                        stageImages[item.stage.toLowerCase()] ||
                        "https://images.unsplash.com/photo-1501004318641-b39e6451bec6"
                      }
                      alt={item.stage}
                      className="h-16 w-16 rounded-xl object-cover border"
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Sprout size={15} className="text-emerald-700" />
                        <h4 className="text-base font-semibold text-emerald-900">
                          {item.stage}
                        </h4>
                      </div>
                      <p className="mt-1 text-xs font-medium text-emerald-700">
                        {item.window}
                      </p>
                      <p className="mt-2 text-sm text-emerald-900">
                        {item.advisory}
                      </p>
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