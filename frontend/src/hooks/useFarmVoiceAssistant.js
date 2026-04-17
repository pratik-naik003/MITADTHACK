'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionState, Room, RoomEvent, Track } from 'livekit-client';

import { createVoiceSession } from '@/services/voiceAssistantService';

const PHASES = {
  idle: 'idle',
  connecting: 'connecting',
  intro: 'intro',
  listening: 'listening',
  processing: 'processing',
  speaking: 'speaking',
  error: 'error',
};

const INTRO_MIC_DELAY_MS = 7000;
const DISEASE_INTENT_REGEX =
  /\b(detect|check|scan|identify|analyze)\b.*\b(disease|infection|pest|leaf|plant)\b|\b(disease|infection|pest)\b.*\b(detect|check|scan|identify|analyze)\b/i;
const DISEASE_CAPTURE_MARKER = 'DISEASE_CAPTURE_REQUESTED';

function upsertTranscript(previous, nextEntry) {
  const existingIndex = previous.findIndex((entry) => entry.id === nextEntry.id);

  if (existingIndex === -1) {
    return [...previous, nextEntry].sort((a, b) => a.timestamp - b.timestamp);
  }

  const updated = [...previous];
  updated[existingIndex] = {
    ...updated[existingIndex],
    ...nextEntry,
    final: updated[existingIndex].final || nextEntry.final,
  };
  return updated.sort((a, b) => a.timestamp - b.timestamp);
}

export function useFarmVoiceAssistant() {
  const [participantName, setParticipantName] = useState('Farmer');
  const [room, setRoom] = useState(null);
  const [phase, setPhase] = useState(PHASES.idle);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [transcript, setTranscript] = useState([]);
  const [error, setError] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [agentConnected, setAgentConnected] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [pendingDiseaseCapture, setPendingDiseaseCapture] = useState(false);

  const roomRef = useRef(null);
  const localWasSpeakingRef = useRef(false);
  const remoteWasSpeakingRef = useRef(false);
  const awaitingAgentRef = useRef(false);
  const isMutedRef = useRef(false);
  const introActiveRef = useRef(false);
  const introTimerRef = useRef(null);
  const diseaseCapturePendingRef = useRef(false);

  const disconnectRoom = async (targetRoom = roomRef.current) => {
    if (!targetRoom) {
      return;
    }

    try {
      await targetRoom.disconnect();
    } catch {
      // Best-effort cleanup so the assistant can reconnect cleanly.
    }
  };

  useEffect(() => {
    return () => {
      disconnectRoom();
    };
  }, []);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    introActiveRef.current = introActive;
  }, [introActive]);

  useEffect(() => {
    return () => {
      if (introTimerRef.current) {
        clearTimeout(introTimerRef.current);
      }
    };
  }, []);

  const startSession = async () => {
    if (roomRef.current || phase === PHASES.connecting) {
      return;
    }

    setError('');
    setTranscript([]);
    setAgentConnected(false);
    setIsMuted(false);
    setIntroActive(true);
    setPendingDiseaseCapture(false);
    setPhase(PHASES.connecting);
    awaitingAgentRef.current = false;
    localWasSpeakingRef.current = false;
    remoteWasSpeakingRef.current = false;

    try {
      const session = await createVoiceSession(participantName);
      const nextRoom = new Room({
        adaptiveStream: true,
        dynacast: true,
      });

      nextRoom
        .on(RoomEvent.ConnectionStateChanged, (nextState) => {
          setConnectionState(nextState);

          if (nextState === ConnectionState.Connected) {
            setPhase((currentPhase) =>
              currentPhase === PHASES.connecting ? PHASES.intro : currentPhase
            );
          }

          if (nextState === ConnectionState.Disconnected) {
            setPhase(PHASES.idle);
            setAgentConnected(false);
            setIntroActive(false);
          }
        })
        .on(RoomEvent.ParticipantConnected, (participant) => {
          if (participant.identity !== nextRoom.localParticipant.identity) {
            setAgentConnected(true);
          }
        })
        .on(RoomEvent.ParticipantDisconnected, (participant) => {
          if (participant.identity !== nextRoom.localParticipant.identity) {
            setAgentConnected(false);
          }
        })
        .on(RoomEvent.TrackSubscribed, (_track, publication, participant) => {
          if (
            publication.kind === Track.Kind.Audio &&
            participant.identity !== nextRoom.localParticipant.identity
          ) {
            setAgentConnected(true);
          }
        })
        .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          const localIdentity = nextRoom.localParticipant.identity;
          const localIsSpeaking = speakers.some((speaker) => speaker.identity === localIdentity);
          const remoteIsSpeaking = speakers.some((speaker) => speaker.identity !== localIdentity);

          if (remoteIsSpeaking) {
            awaitingAgentRef.current = false;
            remoteWasSpeakingRef.current = true;
            setPhase(PHASES.speaking);
          } else if (localIsSpeaking) {
            awaitingAgentRef.current = false;
            localWasSpeakingRef.current = true;
            setPhase(PHASES.listening);
          } else if (localWasSpeakingRef.current) {
            awaitingAgentRef.current = true;
            localWasSpeakingRef.current = false;
            setPhase(PHASES.processing);
          } else if (remoteWasSpeakingRef.current) {
            remoteWasSpeakingRef.current = false;
            setPhase(
              introActiveRef.current || isMutedRef.current ? PHASES.processing : PHASES.listening
            );
          } else if (awaitingAgentRef.current) {
            setPhase(PHASES.processing);
          } else if (
            !introActiveRef.current &&
            !isMutedRef.current &&
            nextRoom.state === ConnectionState.Connected
          ) {
            setPhase(PHASES.listening);
          }
        })
        .on(RoomEvent.TranscriptionReceived, (segments, participant) => {
          const isUser = participant?.identity === nextRoom.localParticipant.identity;

          segments.forEach((segment) => {
            const text = segment.text?.trim();
            if (!text) {
              return;
            }

            setTranscript((previous) =>
              upsertTranscript(previous, {
                id: segment.id,
                speaker: isUser ? 'user' : 'assistant',
                text,
                final: Boolean(segment.final),
                timestamp:
                  typeof segment.firstReceivedTime === 'number'
                    ? segment.firstReceivedTime
                    : Date.now(),
              })
            );

            if (
              isUser &&
              segment.final &&
              !diseaseCapturePendingRef.current &&
              DISEASE_INTENT_REGEX.test(text)
            ) {
              diseaseCapturePendingRef.current = true;
              setPendingDiseaseCapture(true);
            }

            if (
              !isUser &&
              segment.final &&
              !diseaseCapturePendingRef.current &&
              text.includes(DISEASE_CAPTURE_MARKER)
            ) {
              diseaseCapturePendingRef.current = true;
              setPendingDiseaseCapture(true);
            }
          });
        });

      roomRef.current = nextRoom;
      setRoom(nextRoom);

      await nextRoom.prepareConnection(session.server_url, session.token);
      await nextRoom.connect(session.server_url, session.token);
      await nextRoom.localParticipant.setMicrophoneEnabled(false);
      await nextRoom.startAudio();
      setPhase(PHASES.intro);

      if (introTimerRef.current) {
        clearTimeout(introTimerRef.current);
      }

      introTimerRef.current = setTimeout(async () => {
        if (roomRef.current !== nextRoom || nextRoom.state !== ConnectionState.Connected) {
          return;
        }

        try {
          await nextRoom.localParticipant.setMicrophoneEnabled(true);
          setIntroActive(false);
          setPhase(PHASES.listening);
        } catch (introError) {
          setError(
            introError instanceof Error
              ? introError.message
              : 'Unable to enable the microphone after the assistant introduction.'
          );
          setPhase(PHASES.error);
        }
      }, INTRO_MIC_DELAY_MS);
    } catch (caughtError) {
      await disconnectRoom(roomRef.current);
      roomRef.current = null;
      setRoom(null);
      setConnectionState(ConnectionState.Disconnected);
      setPhase(PHASES.error);
      setAgentConnected(false);
      setIntroActive(false);
      setError(
        caughtError instanceof Error ? caughtError.message : 'Unable to start the farm assistant.'
      );
    }
  };

  const toggleMute = async () => {
    if (!roomRef.current) {
      return;
    }

    if (introActive) {
      return;
    }

    const nextMuted = !isMuted;

    try {
      await roomRef.current.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMuted(nextMuted);
      setPhase(nextMuted ? PHASES.processing : PHASES.listening);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Unable to change microphone state.'
      );
    }
  };

  const endSession = async () => {
    await disconnectRoom(roomRef.current);
    roomRef.current = null;
    setRoom(null);
    setConnectionState(ConnectionState.Disconnected);
    setPhase(PHASES.idle);
    setIsMuted(false);
    setAgentConnected(false);
    setIntroActive(false);
    setTranscript([]);
    setError('');
    setPendingDiseaseCapture(false);
    diseaseCapturePendingRef.current = false;

    if (introTimerRef.current) {
      clearTimeout(introTimerRef.current);
      introTimerRef.current = null;
    }
  };

  const statusText = useMemo(() => {
    switch (phase) {
      case PHASES.connecting:
        return 'Connecting to your farm assistant...';
      case PHASES.intro:
        return 'Farm assistant is introducing itself...';
      case PHASES.listening:
        return isMuted ? 'Microphone muted' : 'Farm assistant is listening...';
      case PHASES.processing:
        return 'Farm assistant is preparing a response...';
      case PHASES.speaking:
        return 'Farm assistant is speaking...';
      case PHASES.error:
        return 'Connection issue';
      default:
        return 'Ready to start a voice conversation';
    }
  }, [isMuted, phase]);

  const markDiseaseCaptureHandled = () => {
    diseaseCapturePendingRef.current = false;
    setPendingDiseaseCapture(false);
  };

  return {
    room,
    participantName,
    setParticipantName,
    phase,
    error,
    transcript,
    pendingDiseaseCapture,
    markDiseaseCaptureHandled,
    isMuted,
    introActive,
    isConnected: connectionState === ConnectionState.Connected,
    isStarting: phase === PHASES.connecting,
    agentConnected,
    statusText,
    startSession,
    toggleMute,
    endSession,
  };
}
