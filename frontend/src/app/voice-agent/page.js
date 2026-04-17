'use client';

import { useEffect, useRef, useState } from 'react';
import { RoomAudioRenderer } from '@livekit/components-react';
import { AlertTriangle, CheckCircle2, Loader2, Mic, MicOff, PhoneCall, PhoneOff, SlidersHorizontal, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { useFarmVoiceAssistant } from '@/hooks/useFarmVoiceAssistant';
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
  },
};

const severityStyles = {
  Low: 'bg-emerald-100 text-emerald-800',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-rose-100 text-rose-800',
};
const AUTO_CAPTURE_SECONDS = 3;
const CAMERA_POSITIONING_SECONDS = 3;

function ControlButton({ onClick, disabled, tone, icon: Icon, label }) {
  const styles = {
    start:
      'bg-gradient-to-r from-emerald-500 via-green-500 to-lime-500 text-white shadow-[0_18px_40px_rgba(34,197,94,0.26)] hover:brightness-105',
    neutral:
      'bg-white/86 text-emerald-900 ring-1 ring-emerald-200/80 shadow-[0_10px_25px_rgba(15,118,110,0.10)] hover:bg-white',
    stop:
      'bg-white/86 text-rose-600 ring-1 ring-rose-200/80 shadow-[0_10px_25px_rgba(244,63,94,0.10)] hover:bg-white',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-w-36 items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-45 ${styles[tone]}`}
    >
      <Icon size={18} />
      {label}
    </button>
  );
}

export default function VoiceAgentPage() {
  const router = useRouter();
  const [diseaseModalOpen, setDiseaseModalOpen] = useState(false);
  const [isDetectingDisease, setIsDetectingDisease] = useState(false);
  const [diseaseError, setDiseaseError] = useState('');
  const [diseaseResult, setDiseaseResult] = useState(null);
  const [capturedImageName, setCapturedImageName] = useState('');
  const [capturedImageUrl, setCapturedImageUrl] = useState('');
  const [cameraState, setCameraState] = useState('idle');
  const [cameraCountdown, setCameraCountdown] = useState(AUTO_CAPTURE_SECONDS);
  const [manualOverride, setManualOverride] = useState(false);
  const [manualToggleLoading, setManualToggleLoading] = useState(false);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const captureTimerRef = useRef(null);
  const {
    room,
    phase,
    error,
    isMuted,
    introActive,
    isConnected,
    isStarting,
    startSession,
    toggleMute,
    endSession,
    pendingDiseaseCapture,
    markDiseaseCaptureHandled,
  } = useFarmVoiceAssistant();

  useEffect(() => {
    const loadIrrigationState = async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/dashboard/irrigation`);
        if (!response.ok) {
          return;
        }
        const payload = await response.json();
        setManualOverride(Boolean(payload?.manualOverride));
      } catch {
        // no-op for voice UI
      }
    };
    void loadIrrigationState();
  }, []);

  useEffect(() => {
    return () => {
      if (capturedImageUrl) {
        URL.revokeObjectURL(capturedImageUrl);
      }
      if (captureTimerRef.current) {
        window.clearInterval(captureTimerRef.current);
      }
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [capturedImageUrl]);

  useEffect(() => {
    if (
      !['positioning', 'countdown', 'capturing'].includes(cameraState) ||
      !videoRef.current ||
      !cameraStreamRef.current
    ) {
      return;
    }

    const videoElement = videoRef.current;
    videoElement.srcObject = cameraStreamRef.current;
    void videoElement.play().catch(() => {
      setDiseaseError('Camera preview could not start. Please retry.');
      setCameraState('blocked');
    });
  }, [cameraState]);

  /* eslint-disable react-hooks/exhaustive-deps */
  // We intentionally trigger this once per voice intent and handle/reset immediately.
  useEffect(() => {
    if (!pendingDiseaseCapture) {
      return;
    }
    setDiseaseModalOpen(true);
    setDiseaseError('');
    setDiseaseResult(null);
    setCapturedImageName('');
    if (capturedImageUrl) {
      URL.revokeObjectURL(capturedImageUrl);
      setCapturedImageUrl('');
    }
    setCameraState('idle');
    setCameraCountdown(AUTO_CAPTURE_SECONDS);
    markDiseaseCaptureHandled();
    void openDiseaseCamera();
  }, [capturedImageUrl, markDiseaseCaptureHandled, pendingDiseaseCapture]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const detectDisease = async (imageFile) => {
    if (!imageFile) {
      return;
    }
    setIsDetectingDisease(true);
    setDiseaseError('');

    const formData = new FormData();
    formData.append('image', imageFile);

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
      setDiseaseResult({
        disease: analysis.possible_causes?.[0] ?? fallbackDetection.disease,
        confidence: analysis.confidence === 'high' ? 92 : analysis.confidence === 'medium' ? 75 : 55,
        severity: analysis.severity
          ? analysis.severity.charAt(0).toUpperCase() + analysis.severity.slice(1)
          : fallbackDetection.severity,
        treatmentPlan: {
          preventive: analysis.advice ? [analysis.advice] : fallbackDetection.treatmentPlan.preventive,
          curative: analysis.symptoms ? [analysis.symptoms] : fallbackDetection.treatmentPlan.curative,
        },
      });
    } catch {
      setDiseaseResult(fallbackDetection);
      setDiseaseError('Live API unavailable. Showing demo detection output for preview.');
    } finally {
      setIsDetectingDisease(false);
    }
  };

  const stopCameraStream = () => {
    if (captureTimerRef.current) {
      window.clearInterval(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const captureDiseasePhoto = async () => {
    if (!videoRef.current || !cameraStreamRef.current) {
      setDiseaseError('Camera preview is not ready yet.');
      setCameraState('blocked');
      return;
    }

    const videoElement = videoRef.current;
    const width = videoElement.videoWidth || 1280;
    const height = videoElement.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      setDiseaseError('Unable to capture camera frame.');
      setCameraState('blocked');
      return;
    }

    setCameraState('capturing');
    context.drawImage(videoElement, 0, 0, width, height);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.92);
    });
    if (!blob) {
      setDiseaseError('Image capture failed. Please retry camera access.');
      setCameraState('blocked');
      return;
    }

    stopCameraStream();
    const file = new File([blob], `farm-disease-${Date.now()}.jpg`, { type: 'image/jpeg' });
    setCapturedImageName(file.name);
    if (capturedImageUrl) {
      URL.revokeObjectURL(capturedImageUrl);
    }
    setCapturedImageUrl(URL.createObjectURL(file));
    setCameraState('submitting');
    await detectDisease(file);
    setCameraState('done');
    setCameraCountdown(0);
  };

  const beginCaptureCountdown = () => {
    if (captureTimerRef.current) {
      window.clearInterval(captureTimerRef.current);
    }
    setCameraState('countdown');
    setCameraCountdown(AUTO_CAPTURE_SECONDS);
    captureTimerRef.current = window.setInterval(() => {
      setCameraCountdown((previous) => {
        if (previous <= 1) {
          if (captureTimerRef.current) {
            window.clearInterval(captureTimerRef.current);
            captureTimerRef.current = null;
          }
          void captureDiseasePhoto();
          return 0;
        }
        return previous - 1;
      });
    }, 1000);
  };

  const beginPositioningCountdown = () => {
    if (captureTimerRef.current) {
      window.clearInterval(captureTimerRef.current);
    }
    setCameraState('positioning');
    setCameraCountdown(CAMERA_POSITIONING_SECONDS);
    captureTimerRef.current = window.setInterval(() => {
      setCameraCountdown((previous) => {
        if (previous <= 1) {
          if (captureTimerRef.current) {
            window.clearInterval(captureTimerRef.current);
            captureTimerRef.current = null;
          }
          beginCaptureCountdown();
          return 0;
        }
        return previous - 1;
      });
    }, 1000);
  };

  async function openDiseaseCamera() {
    if (['requesting', 'positioning', 'countdown', 'capturing', 'submitting'].includes(cameraState)) {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setDiseaseError('This browser does not support automatic camera capture.');
      setCameraState('blocked');
      return;
    }

    stopCameraStream();
    setDiseaseError('');
    setCameraState('requesting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      beginPositioningCountdown();
    } catch (caughtError) {
      stopCameraStream();
      setCameraState('blocked');
      setDiseaseError(
        caughtError?.message || 'Camera access was blocked. Please allow permission and retry.'
      );
    }
  }

  const handleClose = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    router.push('/dashboard');
  };

  const isSpeakingVisual = introActive || phase === 'speaking';
  const isAgentThinking = phase === 'processing';

  const toggleManualOverride = async () => {
    if (manualToggleLoading) {
      return;
    }
    setManualToggleLoading(true);
    try {
      const response = await fetch(`${getApiBaseUrl()}/dashboard/irrigation`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manual_override: !manualOverride,
          command_source: 'voice-agent-manual-toggle',
        }),
      });
      if (!response.ok) {
        throw new Error('failed');
      }
      const payload = await response.json();
      setManualOverride(Boolean(payload?.manualOverride));
    } catch {
      // keep previous state on failure
    } finally {
      setManualToggleLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#eef3eb]">
      <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=1800&q=80')] bg-cover bg-center" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(244,248,241,0.70),rgba(236,243,234,0.62),rgba(222,230,217,0.78))] backdrop-blur-[10px]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(196,255,169,0.18),rgba(255,255,255,0)_34%)]" />

      {room ? <RoomAudioRenderer room={room} /> : null}

      <main className="relative flex min-h-screen items-center justify-center p-4 md:p-6">
        <section className="w-full max-w-3xl overflow-hidden rounded-[2.1rem] border border-white/75 bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(247,250,246,0.92))] shadow-[0_26px_72px_rgba(36,56,32,0.18)] backdrop-blur-xl">
          <div className="relative px-5 pb-5 pt-5 md:px-7 md:pb-6 md:pt-5">
            <button
              type="button"
              onClick={handleClose}
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-100 hover:text-slate-500"
              aria-label="Close voice assistant"
            >
              <X size={26} strokeWidth={2.2} />
            </button>

            <div className="mx-auto w-fit rounded-full bg-gradient-to-r from-lime-500 to-emerald-500 px-6 py-2.5 shadow-[0_12px_24px_rgba(74,222,128,0.22)]">
              <p className="text-[clamp(1.15rem,2.2vw,1.75rem)] font-semibold tracking-tight text-white">
                Farm Voice Assistant
              </p>
            </div>

            <div className="mt-5 flex justify-center">
              <div className="rounded-[1.7rem] bg-[linear-gradient(180deg,rgba(247,252,247,0.95),rgba(232,243,234,0.88))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_14px_26px_rgba(148,163,184,0.14)]">
                <div className="relative mx-auto flex h-[205px] w-full max-w-[195px] items-center justify-center">
                  <div className="absolute inset-0 rounded-[2rem] bg-[radial-gradient(circle_at_top,rgba(219,255,211,0.9),rgba(255,255,255,0.98)_40%,rgba(231,241,233,0.96))]" />
                  <div className="absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.85),rgba(214,226,232,0.42))] blur-lg orb-drift" />
                  <div className="absolute left-3 top-5 h-10 w-10 rounded-full bg-emerald-200/45 blur-md orb-drift-delayed" />
                  <div className="absolute bottom-6 right-4 h-12 w-12 rounded-full bg-lime-200/55 blur-md orb-drift" />
                  <div className={`relative h-44 w-44 overflow-hidden rounded-[1.7rem] ring-1 ring-emerald-100 shadow-[0_18px_30px_rgba(36,56,32,0.12)] ${isSpeakingVisual ? 'assistant-card-speaking' : 'assistant-card-idle'}`}>
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#d9f99d,#86efac_45%,#34d399)]" />
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(16,24,20,0.02),rgba(16,24,20,0.20))]" />
                    <div className={`absolute inset-4 rounded-full border border-white/35 ${isSpeakingVisual ? 'agent-pulse-ring' : 'opacity-50'}`} />
                    <div className={`absolute inset-7 rounded-full border border-white/25 ${isAgentThinking ? 'agent-think-ring' : 'opacity-35'}`} />
                    <div className="absolute inset-x-8 top-12 flex h-14 items-end justify-center gap-1.5">
                      {[0, 1, 2, 3, 4].map((bar) => (
                        <span
                          key={bar}
                          className={`block w-1.5 rounded-full bg-white/90 ${isSpeakingVisual ? 'voice-bar-active' : 'voice-bar-idle'}`}
                          style={{ animationDelay: `${bar * 120}ms` }}
                        />
                      ))}
                    </div>
                    <div
                      className={`absolute inset-x-6 bottom-4 rounded-2xl bg-[linear-gradient(180deg,rgba(8,47,73,0.08),rgba(8,47,73,0.5))] px-3 py-2 text-center text-[11px] font-medium tracking-[0.18em] text-white/95 backdrop-blur-sm transition-all duration-300 ${
                        isSpeakingVisual ? 'assistant-speaking' : 'opacity-90'
                      }`}
                    >
                      FARM AI
                    </div>
                    <div
                      className={`absolute inset-0 rounded-[1.7rem] ring-2 ring-emerald-300/60 transition-opacity duration-300 ${
                        isSpeakingVisual ? 'opacity-100 assistant-ring' : 'opacity-0'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-emerald-100/80 bg-[linear-gradient(180deg,rgba(250,252,250,0.88),rgba(255,255,255,0.98))] px-5 py-4 md:px-7">
            <div className="flex flex-col items-center justify-center gap-3">
              <ControlButton
                onClick={startSession}
                disabled={isConnected || isStarting}
                tone="start"
                icon={PhoneCall}
                label={isStarting ? 'Starting...' : 'Start'}
              />
              <ControlButton
                onClick={toggleMute}
                disabled={!isConnected || introActive}
                tone="neutral"
                icon={isMuted ? MicOff : Mic}
                label={isMuted ? 'Unmute' : 'Mute'}
              />
              <ControlButton
                onClick={endSession}
                disabled={!isConnected && !isStarting}
                tone="stop"
                icon={PhoneOff}
                label="End"
              />
              <ControlButton
                onClick={toggleManualOverride}
                disabled={manualToggleLoading}
                tone="neutral"
                icon={SlidersHorizontal}
                label={manualOverride ? 'Manual ON' : 'Manual OFF'}
              />
            </div>
          </div>
        </section>
      </main>

      {diseaseModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-emerald-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold text-emerald-950">Disease Scan</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraState('idle');
                  setDiseaseModalOpen(false);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-emerald-200 text-emerald-800 hover:bg-emerald-50"
              >
                <X size={18} />
              </button>
            </div>

            {capturedImageName ? (
              <div className="mb-4">
                <span className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  {capturedImageName}
                </span>
              </div>
            ) : null}

            {cameraState === 'requesting' ? (
              <div className="mb-4 rounded-3xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-100">
                Opening camera...
              </div>
            ) : null}

            {['positioning', 'countdown', 'capturing'].includes(cameraState) ? (
              <div className="mb-4 overflow-hidden rounded-xl border border-emerald-200">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-56 w-full object-cover"
                />
              </div>
            ) : null}

            {cameraState === 'positioning' ? (
              <div className="mb-4 rounded-3xl bg-emerald-50 p-4 text-center text-sm text-emerald-800 ring-1 ring-emerald-100">
                Hold leaf steady. {cameraCountdown}s
              </div>
            ) : null}

            {cameraState === 'countdown' ? (
              <div className="mb-4 rounded-3xl bg-emerald-50 p-4 text-center text-sm text-emerald-800 ring-1 ring-emerald-100">
                Capturing in {cameraCountdown}s
              </div>
            ) : null}

            {cameraState === 'capturing' ? (
              <div className="mb-4 rounded-3xl bg-emerald-50 p-4 text-center text-sm text-emerald-800 ring-1 ring-emerald-100">
                Capturing...
              </div>
            ) : null}

            {capturedImageUrl ? (
              <div className="mb-4 overflow-hidden rounded-xl border border-emerald-200">
                <Image
                  src={capturedImageUrl}
                  alt="Captured leaf"
                  width={900}
                  height={360}
                  unoptimized
                  className="h-48 w-full object-cover"
                />
              </div>
            ) : null}

            {isDetectingDisease ? (
              <div className="mb-4 inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                <Loader2 size={15} className="animate-spin" />
                Analyzing...
              </div>
            ) : null}

            {cameraState === 'blocked' ? (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => void openDiseaseCamera()}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {diseaseError ? (
              <p className="mb-4 inline-flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800">
                <AlertTriangle size={14} />
                {diseaseError}
              </p>
            ) : null}

            {diseaseResult ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-emerald-50 px-4 py-3">
                  <p className="text-xs uppercase tracking-wide text-emerald-700">Result</p>
                  <p className="text-xl font-semibold text-emerald-950">{diseaseResult.disease}</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-emerald-700">Conf.</p>
                    <p className="text-xl font-semibold text-emerald-950">{diseaseResult.confidence}%</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs uppercase tracking-wide text-emerald-700">Level</p>
                    <span
                      className={`mt-1 inline-flex rounded-md px-2.5 py-1 text-sm font-semibold ${
                        severityStyles[diseaseResult.severity] ?? severityStyles.Medium
                      }`}
                    >
                      {diseaseResult.severity}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle2 size={16} />
                    Advice
                  </p>
                  <p className="rounded-lg bg-white px-2.5 py-2 text-sm text-emerald-900">
                    {diseaseResult.treatmentPlan.preventive?.[0] || diseaseResult.treatmentPlan.curative?.[0] || 'No advice available.'}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <style jsx>{`
        .assistant-card-idle {
          animation: assistantFloat 4.2s ease-in-out infinite;
        }

        .assistant-card-speaking {
          animation: assistantFloat 2.2s ease-in-out infinite;
        }

        .assistant-speaking {
          animation: assistantBadge 900ms ease-in-out infinite;
        }

        .assistant-ring {
          animation: assistantGlow 1.1s ease-in-out infinite;
        }

        .orb-drift {
          animation: orbDrift 6s ease-in-out infinite;
        }

        .orb-drift-delayed {
          animation: orbDrift 7.5s ease-in-out infinite reverse;
        }

        .voice-bar-idle {
          height: 14px;
          opacity: 0.8;
        }

        .voice-bar-active {
          height: 14px;
          animation: voiceBars 900ms ease-in-out infinite;
        }

        .agent-pulse-ring {
          animation: pulseRing 1.2s ease-in-out infinite;
        }

        .agent-think-ring {
          animation: thinkRing 1.6s ease-in-out infinite;
        }

        @keyframes assistantFloat {
          0%,
          100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-7px);
          }
        }

        @keyframes assistantBadge {
          0% {
            transform: translateY(0);
            box-shadow: 0 10px 20px rgba(8, 47, 73, 0.14);
          }
          50% {
            transform: translateY(-1px);
            box-shadow: 0 14px 28px rgba(16, 185, 129, 0.18);
          }
          100% {
            transform: translateY(0);
            box-shadow: 0 10px 20px rgba(8, 47, 73, 0.14);
          }
        }

        @keyframes assistantGlow {
          0%,
          100% {
            box-shadow: inset 0 0 0 0 rgba(110, 231, 183, 0.12), 0 0 0 0 rgba(16, 185, 129, 0.12);
          }
          50% {
            box-shadow: inset 0 0 0 3px rgba(110, 231, 183, 0.35), 0 0 30px rgba(52, 211, 153, 0.18);
          }
        }

        @keyframes orbDrift {
          0%,
          100% {
            transform: translate3d(0, 0, 0) scale(1);
            opacity: 0.7;
          }
          50% {
            transform: translate3d(4px, -8px, 0) scale(1.08);
            opacity: 1;
          }
        }

        @keyframes voiceBars {
          0%,
          100% {
            height: 12px;
            opacity: 0.7;
          }
          50% {
            height: 42px;
            opacity: 1;
          }
        }

        @keyframes pulseRing {
          0%,
          100% {
            transform: scale(0.98);
            opacity: 0.7;
          }
          50% {
            transform: scale(1.03);
            opacity: 1;
          }
        }

        @keyframes thinkRing {
          0%,
          100% {
            transform: scale(0.96);
            opacity: 0.35;
          }
          50% {
            transform: scale(1);
            opacity: 0.9;
          }
        }

      `}</style>
    </div>
  );
}
