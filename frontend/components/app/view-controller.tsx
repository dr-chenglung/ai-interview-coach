'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import {
  type ReceivedMessage,
  useSessionContext,
  useSessionMessages,
} from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import { ReviewView } from '@/components/app/review-view';
import { SessionView } from '@/components/app/session-view';
import { WelcomeView } from '@/components/app/welcome-view';
import { CameraAnalyzer } from '@/lib/camera-analyzer';
import { InterviewRecorder, canRecord } from '@/lib/interview-recorder';
import { type TranscriptLine, saveRecord } from '@/lib/practice-store';
import type { InterviewSettings } from '@/lib/scenarios';
import { SpeechMeter } from '@/lib/speech-meter';
import { toTaiwanText } from '@/lib/transcript-text';

const MotionWelcomeView = motion.create(WelcomeView);
const MotionSessionView = motion.create(SessionView);
const MotionReviewView = motion.create(ReviewView);

const VIEW_MOTION_PROPS = {
  variants: {
    visible: {
      opacity: 1,
    },
    hidden: {
      opacity: 0,
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
  transition: {
    duration: 0.4,
    ease: 'linear',
  },
};

interface ViewControllerProps {
  appConfig: AppConfig;
  settings: InterviewSettings | null;
  onBeginInterview: (settings: InterviewSettings) => void;
}

/**
 * Turn the session messages into transcript lines. A line's time is when the
 * message first appeared (closer to when the speech started than its final
 * timestamp), so the replay can jump to it.
 */
async function toTranscript(
  messages: ReceivedMessage[],
  firstSeen: Map<string, number>,
  startedAt: number
): Promise<TranscriptLine[]> {
  const lines = await Promise.all(
    messages
      .filter((m) => m.type === 'userTranscript' || m.type === 'agentTranscript')
      .map(async (m) => ({
        role: m.type === 'userTranscript' ? ('me' as const) : ('interviewer' as const),
        text: await toTaiwanText(m.message),
        at: Math.max(
          0,
          (Math.min(m.timestamp, firstSeen.get(m.id) ?? m.timestamp) - startedAt) / 1000
        ),
      }))
  );
  return lines.filter((l) => l.text.length > 0).sort((a, b) => a.at - b.at);
}

export function ViewController({ appConfig, settings, onBeginInterview }: ViewControllerProps) {
  const session = useSessionContext();
  const { isConnected, room } = session;
  const { messages } = useSessionMessages(session);

  // The record to show after an interview, or null for the start page.
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState(false);

  const messagesRef = useRef<ReceivedMessage[]>([]);
  const firstSeenRef = useRef(new Map<string, number>());
  const meterRef = useRef<SpeechMeter | null>(null);
  const cameraRef = useRef<CameraAnalyzer | null>(null);
  const startedAtRef = useRef(0);
  const recorderRef = useRef<InterviewRecorder | null>(null);
  const settingsRef = useRef(settings);
  const wasConnected = useRef(false);

  useEffect(() => {
    if (!isConnected) return;
    messagesRef.current = messages;
    const now = Date.now();
    for (const m of messages) {
      if (!firstSeenRef.current.has(m.id)) firstSeenRef.current.set(m.id, now);
    }
  }, [isConnected, messages]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Development only: let automated tests inspect the room.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      (window as unknown as { __lkRoom?: unknown }).__lkRoom = room;
    }
  }, [room]);

  // Start recording when the interview connects; save everything when it ends.
  useEffect(() => {
    if (isConnected && !wasConnected.current) {
      wasConnected.current = true;
      startedAtRef.current = Date.now();
      messagesRef.current = [];
      firstSeenRef.current = new Map();
      try {
        const meter = new SpeechMeter(room);
        meter.start();
        meterRef.current = meter;
        // Idles while the camera is off; analyses one frame a second when on.
        const camera = new CameraAnalyzer(room);
        camera.start();
        cameraRef.current = camera;
      } catch (error) {
        console.error(error);
      }
      setReviewId(null);
      if (settingsRef.current?.record && canRecord()) {
        try {
          const recorder = new InterviewRecorder(room);
          recorder.start();
          recorderRef.current = recorder;
          setRecording(true);
        } catch (error) {
          console.error(error);
          toast.warning('這個瀏覽器無法錄影，這次只保存逐字稿。');
        }
      }
      return;
    }

    if (!isConnected && wasConnected.current) {
      wasConnected.current = false;
      const current = settingsRef.current;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      const startedAt = startedAtRef.current;
      const finalMessages = messagesRef.current;
      const firstSeen = firstSeenRef.current;
      const stats = meterRef.current?.stop();
      meterRef.current = null;
      const camera = cameraRef.current?.stop();
      cameraRef.current = null;
      setSaving(true);

      void (async () => {
        try {
          const video = recorder ? await recorder.stop() : null;
          const transcript = await toTranscript(finalMessages, firstSeen, startedAt);
          if (!current || (transcript.length === 0 && !video)) {
            setReviewId(null);
            return;
          }
          const id = crypto.randomUUID();
          await saveRecord({
            id,
            createdAt: startedAt,
            scenario: current.scenario,
            field: current.field,
            minutes: current.minutes,
            durationSec: Math.round((Date.now() - startedAt) / 1000),
            transcript,
            stats,
            camera,
            ...(video ? { video: video.blob, videoType: video.type } : {}),
          });
          setReviewId(id);
        } catch (error) {
          console.error(error);
          toast.error('無法保存這次的紀錄', {
            description: '可能是瀏覽器的儲存空間不足，或使用了無痕視窗。',
          });
        } finally {
          setSaving(false);
        }
      })();
    }
  }, [isConnected, room]);

  const view = isConnected ? 'session' : reviewId ? 'review' : 'welcome';

  return (
    <AnimatePresence mode="wait">
      {view === 'welcome' && (
        <MotionWelcomeView
          key="welcome"
          {...VIEW_MOTION_PROPS}
          saving={saving}
          initialSettings={settings}
          onStart={onBeginInterview}
          onOpenRecord={setReviewId}
        />
      )}
      {view === 'session' && settings && (
        <MotionSessionView
          key="session-view"
          {...VIEW_MOTION_PROPS}
          appConfig={appConfig}
          settings={settings}
          recording={recording}
        />
      )}
      {view === 'review' && reviewId && (
        <MotionReviewView
          key={`review-${reviewId}`}
          {...VIEW_MOTION_PROPS}
          recordId={reviewId}
          onBack={() => setReviewId(null)}
        />
      )}
    </AnimatePresence>
  );
}
