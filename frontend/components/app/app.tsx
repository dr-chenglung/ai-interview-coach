'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TokenSource } from 'livekit-client';
import { toast } from 'sonner';
import { useSession } from '@livekit/components-react';
import { WarningIcon } from '@phosphor-icons/react/dist/ssr';
import type { AppConfig } from '@/app-config';
import { AgentSessionProvider } from '@/components/agents-ui/agent-session-provider';
import { StartAudioButton } from '@/components/agents-ui/start-audio-button';
import { ViewController } from '@/components/app/view-controller';
import { Toaster } from '@/components/ui/sonner';
import { useAgentErrors } from '@/hooks/useAgentErrors';
import { useDebugMode } from '@/hooks/useDebug';
import type { InterviewSettings } from '@/lib/scenarios';

const IN_DEVELOPMENT = process.env.NODE_ENV !== 'production';

function AppSetup() {
  useDebugMode({ enabled: IN_DEVELOPMENT });
  useAgentErrors();

  return null;
}

interface AppProps {
  appConfig: AppConfig;
}

export function App({ appConfig }: AppProps) {
  // The interview settings travel to the agent as the participant's metadata.
  // A "literal" token source calls our function on every start, so each
  // interview gets a fresh token (and a new room) with the current settings.
  // (A configurable source caches the first token and would reuse it.)
  const [settings, setSettings] = useState<InterviewSettings | null>(null);
  const [pendingStart, setPendingStart] = useState(false);
  const settingsRef = useRef<InterviewSettings | null>(null);
  const agentName = appConfig.agentName;

  const tokenSource = useMemo(
    () =>
      TokenSource.literal(async () => {
        const res = await fetch('/api/connection-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participant_metadata: JSON.stringify(settingsRef.current ?? {}),
            agent_name: agentName,
          }),
        });
        if (!res.ok) throw new Error(`無法取得連線權杖（${res.status}）`);
        return await res.json();
      }),
    [agentName]
  );

  const session = useSession(tokenSource);

  const beginInterview = useCallback((next: InterviewSettings) => {
    settingsRef.current = next;
    setSettings(next);
    setPendingStart(true);
  }, []);

  // Start after the render that shows the new settings.
  useEffect(() => {
    if (!pendingStart || !settings) return;
    setPendingStart(false);
    session
      .start({
        tracks: {
          microphone: { enabled: true },
          camera: { enabled: settings.camera },
        },
      })
      .catch((error: Error) => {
        console.error(error);
        toast.error('無法開始面試', { description: error.message });
      });
  }, [pendingStart, settings, session]);

  return (
    <AgentSessionProvider session={session}>
      <AppSetup />
      <main className="grid h-svh grid-cols-1 place-content-center">
        <ViewController
          appConfig={appConfig}
          settings={settings}
          onBeginInterview={beginInterview}
        />
      </main>
      <StartAudioButton label="點這裡開啟聲音" />
      <Toaster
        icons={{
          warning: <WarningIcon weight="bold" />,
        }}
        position="top-center"
        className="toaster group"
        style={
          {
            '--normal-bg': 'var(--popover)',
            '--normal-text': 'var(--popover-foreground)',
            '--normal-border': 'var(--border)',
          } as React.CSSProperties
        }
      />
    </AgentSessionProvider>
  );
}
