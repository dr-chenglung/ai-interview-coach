/** Ask the server to score a practice record and build the full report. */
import type { PracticeRecord } from '@/lib/practice-store';
import { type InterviewReport, type ModelReport, buildReport, measureDelivery } from '@/lib/report';

/** Enough of an answer to be worth scoring (Chinese characters or words). */
export const MIN_ANSWER_CHARS = 40;

export function myLines(record: PracticeRecord): string[] {
  return record.transcript.filter((l) => l.role === 'me').map((l) => l.text);
}

export async function requestReport(record: PracticeRecord): Promise<InterviewReport> {
  const res = await fetch('/api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scenario: record.scenario,
      field: record.field,
      transcript: record.transcript.map(({ role, text }) => ({ role, text })),
    }),
  });
  if (!res.ok) throw new Error((await res.text()) || `評分失敗（${res.status}）`);
  const { model, report } = (await res.json()) as { model: string; report: ModelReport };
  const metrics = measureDelivery(myLines(record), record.stats);
  return buildReport(record.scenario, report, metrics, model, record.camera);
}
