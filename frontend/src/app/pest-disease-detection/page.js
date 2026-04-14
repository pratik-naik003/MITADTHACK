'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudUpload,
  FlaskConical,
  Leaf,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';
import { getApiBaseUrl } from '@/lib/backend';

const fallbackDetection = {
  disease: 'Early Blight',
  confidence: 91,
  severity: 'Medium',
  treatmentPlan: {
    preventive: [
      'Use certified disease-free seedlings and avoid overcrowding plants.',
      'Apply mulch to reduce soil splash and pathogen spread.',
      'Rotate with non-solanaceous crops for at least one season.',
    ],
    curative: [
      'Remove and dispose of infected leaves immediately.',
      'Apply recommended fungicide at 7-10 day intervals.',
      'Monitor new lesions and repeat treatment based on field conditions.',
    ],
    irrigationAdjustments: [
      'Avoid overhead irrigation in late evening.',
      'Prefer morning drip irrigation to keep foliage dry.',
      'Reduce watering frequency by 10% for 3 days if humidity remains high.',
    ],
  },
  products: [
    {
      type: 'Pesticide',
      name: 'Mancozeb 75% WP',
      priceRange: '$18 - $24 / kg',
      usage: '2 g per liter spray every 7 days',
      buyLink: 'https://example.com/products/mancozeb-75wp',
    },
    {
      type: 'Pesticide',
      name: 'Chlorothalonil 75% WP',
      priceRange: '$20 - $27 / kg',
      usage: '2.5 g per liter spray at early symptom stage',
      buyLink: 'https://example.com/products/chlorothalonil-75wp',
    },
    {
      type: 'Fertilizer',
      name: 'Calcium Nitrate',
      priceRange: '$14 - $19 / bag',
      usage: 'Foliar feed 1.5 g per liter weekly',
      buyLink: 'https://example.com/products/calcium-nitrate',
    },
  ],
};

const severityStyles = {
  Low: 'bg-emerald-100 text-emerald-800',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-rose-100 text-rose-800',
};

export default function PestDiseaseDetectionPage() {
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  useEffect(() => {
    if (!selectedImage) {
      setImagePreviewUrl('');
      return;
    }

    const url = URL.createObjectURL(selectedImage);
    setImagePreviewUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedImage]);

  const handleFileSelection = (file) => {
    if (!file) {
      return;
    }
    setError('');
    setResult(null);
    setSelectedImage(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    handleFileSelection(file);
  };

  const detectDisease = async () => {
    if (!selectedImage) {
      setError('Please upload or capture a plant image before running AI detection.');
      return;
    }

    setIsLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('image', selectedImage);

    try {
      const response = await fetch(`${getApiBaseUrl()}/ai/crop-analysis/analyze`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Detection endpoint returned an unsuccessful response.');
      }

      const payload = await response.json();
      const analysis = payload?.analysis || {};

      setResult({
        disease: analysis.possible_causes?.[0] ?? fallbackDetection.disease,
        confidence: analysis.confidence === 'high' ? 92 : analysis.confidence === 'medium' ? 75 : 55,
        severity: analysis.severity ? analysis.severity.charAt(0).toUpperCase() + analysis.severity.slice(1) : fallbackDetection.severity,
        treatmentPlan: {
          preventive: analysis.advice ? [analysis.advice] : fallbackDetection.treatmentPlan.preventive,
          curative: analysis.symptoms ? [analysis.symptoms] : fallbackDetection.treatmentPlan.curative,
          irrigationAdjustments: fallbackDetection.treatmentPlan.irrigationAdjustments,
        },
        products: fallbackDetection.products,
      });
    } catch {
      setResult(fallbackDetection);
      setError('Live API unavailable. Showing demo detection output for UI preview.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Pest & Disease Detection"
            subtitle="Upload crop images and get AI-powered disease diagnosis with treatment guidance."
          />

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Image Upload</h3>
            <p className="text-sm text-emerald-700">Drag and drop a plant image or capture directly from mobile camera.</p>

            <div
              className="mt-4 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50 p-6 text-center"
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
            >
              <CloudUpload size={26} className="mx-auto text-emerald-700" />
              <p className="mt-2 text-sm font-medium text-emerald-900">Drop image here</p>
              <p className="text-xs text-emerald-700">PNG, JPG up to 10MB</p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
                >
                  Choose Image
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
                >
                  <Camera size={16} />
                  Camera Capture
                </button>
                <button
                  type="button"
                  onClick={detectDisease}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Leaf size={16} />}
                  Detect Disease
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => handleFileSelection(event.target.files?.[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(event) => handleFileSelection(event.target.files?.[0])}
              />
            </div>

            {selectedImage ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_2fr]">
                <div className="rounded-2xl border border-emerald-200 bg-white p-3">
                  <Image
                    src={imagePreviewUrl}
                    alt="Uploaded plant sample"
                    width={640}
                    height={360}
                    className="h-48 w-full rounded-xl object-cover"
                  />
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">Selected file</p>
                  <p className="mt-1 text-base font-semibold text-emerald-900">{selectedImage.name}</p>
                  <p className="mt-2 text-sm text-emerald-800">
                    Size: {(selectedImage.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
            ) : null}

            {error ? (
              <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800">
                <AlertTriangle size={14} />
                {error}
              </p>
            ) : null}
          </section>

          <section className="grid gap-5 xl:grid-cols-[1fr_2fr]">
            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">AI Detection Results</h3>
              <p className="mb-4 text-sm text-emerald-700">Detected disease, confidence score, and severity level.</p>

              {result ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-emerald-700">Disease</p>
                    <p className="text-xl font-semibold text-emerald-950">{result.disease}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-emerald-700">Confidence</p>
                    <p className="text-xl font-semibold text-emerald-950">{result.confidence}%</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-emerald-700">Severity</p>
                    <span
                      className={`mt-1 inline-flex rounded-md px-2.5 py-1 text-sm font-semibold ${
                        severityStyles[result.severity] ?? severityStyles.Medium
                      }`}
                    >
                      {result.severity}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  Run AI detection to view the diagnosis summary.
                </div>
              )}
            </article>

            <article className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
              <h3 className="text-lg font-semibold">Treatment Plan</h3>
              <p className="mb-4 text-sm text-emerald-700">Preventive and curative actions with irrigation adjustment guidance.</p>

              {result ? (
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                      <ShieldCheck size={16} />
                      Preventive Measures
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-emerald-900">
                      {result.treatmentPlan.preventive.map((item) => (
                        <li key={item} className="rounded-lg bg-white px-2.5 py-2">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                      <FlaskConical size={16} />
                      Curative Measures
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-emerald-900">
                      {result.treatmentPlan.curative.map((item) => (
                        <li key={item} className="rounded-lg bg-white px-2.5 py-2">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                      <CheckCircle2 size={16} />
                      Irrigation Adjustments
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-emerald-900">
                      {result.treatmentPlan.irrigationAdjustments.map((item) => (
                        <li key={item} className="rounded-lg bg-white px-2.5 py-2">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                  Treatment plan appears after successful disease detection.
                </div>
              )}
            </article>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Recommended Products</h3>
            <p className="mb-4 text-sm text-emerald-700">Suggested pesticides and fertilizers with price comparison and usage.</p>

            {result ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {result.products.map((product) => (
                  <article key={product.name} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-base font-semibold text-emerald-900">{product.name}</p>
                      <span className="rounded-md bg-white px-2 py-1 text-xs font-semibold text-emerald-800">
                        {product.type}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-emerald-700">Price: {product.priceRange}</p>
                    <p className="mt-2 rounded-lg bg-white px-3 py-2 text-sm text-emerald-900">{product.usage}</p>
                    <a
                      href={product.buyLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                    >
                      Compare & Buy
                    </a>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                Product recommendations will appear after AI diagnosis.
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
