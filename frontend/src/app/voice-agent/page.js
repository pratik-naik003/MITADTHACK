'use client';

import { RoomAudioRenderer } from '@livekit/components-react';
import { Mic, MicOff, PhoneCall, PhoneOff, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { useFarmVoiceAssistant } from '@/hooks/useFarmVoiceAssistant';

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
  } = useFarmVoiceAssistant();

  const handleClose = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    router.push('/dashboard');
  };

  const isSpeakingVisual = introActive || phase === 'speaking';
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
                    <Image
                      src="/farm-voice-guide.jpg"
                      alt="Female farm voice assistant"
                      fill
                      className={`object-cover object-center transition-transform duration-700 ${isSpeakingVisual ? 'scale-[1.04]' : 'scale-100'}`}
                      priority
                    />
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(16,24,20,0.02),rgba(16,24,20,0.18))]" />
                    <div
                      className={`absolute inset-x-6 bottom-4 rounded-2xl bg-[linear-gradient(180deg,rgba(8,47,73,0.08),rgba(8,47,73,0.5))] px-3 py-2 text-center text-[11px] font-medium tracking-[0.18em] text-white/95 backdrop-blur-sm transition-all duration-300 ${
                        isSpeakingVisual ? 'assistant-speaking' : 'opacity-90'
                      }`}
                    >
                      VOICE GUIDE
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
            </div>
          </div>
        </section>
      </main>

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

      `}</style>
    </div>
  );
}
