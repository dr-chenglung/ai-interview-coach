'use client';

import React, { useEffect, useState } from 'react';
import { type Participant, ParticipantKind, type Room, RoomEvent } from 'livekit-client';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { useAgent, useSessionContext } from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import {
  AgentControlBar,
  type AgentControlBarControls,
} from '@/components/agents-ui/agent-control-bar';
import { TileLayout } from '@/components/app/tile-layout';
import { Button } from '@/components/ui/button';
import { type InterviewSettings, getScenario } from '@/lib/scenarios';
import { cn } from '@/lib/shadcn/utils';

const MotionBottom = motion.create('div');

const BOTTOM_VIEW_MOTION_PROPS = {
  variants: {
    visible: {
      opacity: 1,
      translateY: '0%',
    },
    hidden: {
      opacity: 0,
      translateY: '100%',
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
  transition: {
    duration: 0.3,
    delay: 0.5,
    ease: 'easeOut',
  },
};

/** Self-introduction hint is shown for this long at the start (seconds). */
const INTRO_HINT_SECONDS = 100;

type Phase = 'waiting' | 'interview' | 'feedback' | 'done';

function useNow(intervalMs = 500) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

interface AgentStatus {
  phase?: string;
  deadline?: number;
}

/**
 * The interviewer agent reports its phase and end time in its participant
 * metadata (JSON), see agent/agent.py.
 */
function useAgentStatus(room: Room): AgentStatus {
  const [status, setStatus] = useState<AgentStatus>({});
  useEffect(() => {
    const read = (p?: Participant) => {
      if (!p || p.kind !== ParticipantKind.AGENT || !p.metadata) return;
      try {
        setStatus(JSON.parse(p.metadata));
      } catch {
        // ignore malformed metadata
      }
    };
    room.remoteParticipants.forEach((p) => read(p));
    const onChange = (_old: string | undefined, p: Participant) => read(p);
    const onJoin = (p: Participant) => read(p);
    room.on(RoomEvent.ParticipantMetadataChanged, onChange);
    room.on(RoomEvent.ParticipantConnected, onJoin);
    return () => {
      room.off(RoomEvent.ParticipantMetadataChanged, onChange);
      room.off(RoomEvent.ParticipantConnected, onJoin);
    };
  }, [room]);
  return status;
}

function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

interface SessionViewProps {
  appConfig: AppConfig;
  settings: InterviewSettings;
  recording: boolean;
}

export const SessionView = ({
  appConfig,
  settings,
  recording,
  ...props
}: React.ComponentProps<'section'> & SessionViewProps) => {
  const session = useSessionContext();
  const agent = useAgent();
  const now = useNow();
  const [ending, setEnding] = useState(false);

  const info = getScenario(settings.scenario);
  const agentStatus = useAgentStatus(session.room);
  const phase: Phase = (['interview', 'feedback', 'done'] as Phase[]).includes(
    agentStatus.phase as Phase
  )
    ? (agentStatus.phase as Phase)
    : 'waiting';
  const deadline = Number(agentStatus.deadline) || 0;
  const remaining = deadline ? deadline - now : settings.minutes * 60_000;
  const elapsed = deadline ? settings.minutes * 60_000 - remaining : 0;

  const controls: AgentControlBarControls = {
    leave: false,
    microphone: true,
    chat: false,
    camera: appConfig.supportsVideoInput,
    screenShare: false,
  };

  const askToEnd = async () => {
    if (!agent.identity || phase !== 'interview') {
      session.end();
      return;
    }
    setEnding(true);
    try {
      await session.room.localParticipant.performRpc({
        destinationIdentity: agent.identity,
        method: 'end_interview',
        payload: '',
      });
    } catch (error) {
      console.error(error);
      toast.error('無法通知面試官，直接離開。');
      session.end();
    }
  };

  let status: React.ReactNode;
  if (phase === 'waiting') status = '等待面試官加入…';
  else if (phase === 'feedback') status = '面試官正在給總評';
  else if (phase === 'done') status = '面試結束';
  else if (remaining <= 0) status = '時間到';
  else status = `剩下 ${formatClock(remaining)}`;

  const showIntroHint =
    phase === 'interview' && deadline > 0 && elapsed < INTRO_HINT_SECONDS * 1000;

  return (
    <section className="bg-background relative z-10 h-svh w-svw overflow-hidden" {...props}>
      {/* Top bar */}
      <div className="fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 px-4 pt-4">
        <div className="border-input/50 bg-background/90 flex items-center gap-3 rounded-full border px-4 py-2 text-sm drop-shadow-md/5">
          <span className="text-foreground font-semibold">
            {info.title}
            {settings.field ? `・${settings.field}` : ''}
          </span>
          <span
            className={cn(
              'font-mono tabular-nums',
              phase === 'interview' && remaining <= 60_000 && remaining > 0
                ? 'font-bold text-amber-600'
                : 'text-muted-foreground'
            )}
          >
            {status}
          </span>
          {recording && (
            <span className="flex items-center gap-1 text-xs font-bold text-red-600">
              <span className="size-2 animate-pulse rounded-full bg-red-600" />
              錄影中
            </span>
          )}
        </div>
        {showIntroHint && (
          <p className="text-muted-foreground bg-background/90 rounded-full px-3 py-1 text-xs">
            提示：自我介紹大約一分鐘就好，先講重點。
          </p>
        )}
      </div>

      {/* Interviewer and camera */}
      <TileLayout chatOpen={false} />

      {/* Bottom */}
      <MotionBottom
        {...BOTTOM_VIEW_MOTION_PROPS}
        className="fixed inset-x-3 bottom-0 z-50 md:inset-x-12"
      >
        {phase === 'done' && (
          <p className="text-foreground mx-auto max-w-2xl pb-3 text-center text-sm font-semibold">
            面試結束了。按「查看紀錄」可以重播這次的表現。
          </p>
        )}
        <div className="bg-background relative mx-auto flex max-w-2xl items-center gap-2 pb-3 md:pb-12">
          <AgentControlBar
            variant="livekit"
            controls={controls}
            isConnected={session.isConnected}
            className="grow"
          />
          {phase === 'done' ? (
            <Button
              size="lg"
              onClick={() => session.end()}
              className="h-14 rounded-full px-6 font-bold"
            >
              查看紀錄
            </Button>
          ) : phase === 'feedback' || ending ? (
            <Button
              size="lg"
              variant="outline"
              onClick={() => session.end()}
              className="h-14 rounded-full px-5"
            >
              直接離開
            </Button>
          ) : (
            <Button
              size="lg"
              variant="destructive"
              onClick={() => void askToEnd()}
              className="h-14 rounded-full px-5 font-bold"
            >
              結束面試
            </Button>
          )}
        </div>
      </MotionBottom>
    </section>
  );
};
