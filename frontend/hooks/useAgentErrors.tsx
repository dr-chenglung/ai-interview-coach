import { ReactNode, useEffect } from 'react';
import { ParticipantKind, type Room } from 'livekit-client';
import { toast as sonnerToast } from 'sonner';
import { useAgent, useSessionContext } from '@livekit/components-react';
import { WarningIcon } from '@phosphor-icons/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface ToastProps {
  title: ReactNode;
  description: ReactNode;
}

function toastAlert(toast: ToastProps) {
  const { title, description } = toast;

  return sonnerToast.custom(
    (id) => (
      <Alert onClick={() => sonnerToast.dismiss(id)} className="bg-accent w-full md:w-[364px]">
        <WarningIcon weight="bold" />
        <AlertTitle>{title}</AlertTitle>
        {description && <AlertDescription>{description}</AlertDescription>}
      </Alert>
    ),
    { duration: 10_000 }
  );
}

const WORKING_STATES = ['listening', 'thinking', 'speaking'];

/**
 * True if an agent in the room reports that it is working. The session hook's
 * 20-second "agent ready" check sometimes misses an agent that became ready
 * very quickly and then stayed in one state (e.g. listening to a long
 * self-introduction); ending the interview then would be wrong.
 */
function agentIsWorking(room: Room): boolean {
  return Array.from(room.remoteParticipants.values()).some(
    (p) =>
      p.kind === ParticipantKind.AGENT &&
      WORKING_STATES.includes(p.attributes['lk.agent.state'] ?? '')
  );
}

export function useAgentErrors() {
  const agent = useAgent();
  const { isConnected, end, room } = useSessionContext();

  useEffect(() => {
    if (isConnected && agent.state === 'failed') {
      if (agentIsWorking(room)) {
        console.warn('Agent readiness check failed, but the agent is working; continuing.');
        return;
      }
      const reasons = agent.failureReasons;

      toastAlert({
        title: '面試已中斷',
        description: (
          <>
            {reasons.length > 1 && (
              <ul className="list-inside list-disc">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            {reasons.length === 1 && <p className="w-full">{reasons[0]}</p>}
            <p className="w-full">面試官沒有順利加入，請稍後再試一次。</p>
          </>
        ),
      });

      end();
    }
  }, [agent, isConnected, end, room]);
}
