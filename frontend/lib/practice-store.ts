/**
 * Practice records kept ONLY in this browser (IndexedDB). Nothing here is sent
 * to a server: the person can replay, download and delete their own records.
 */
import type { CameraStats } from '@/lib/camera-analyzer';
import type { InterviewReport } from '@/lib/report';
import type { ScenarioKey } from '@/lib/scenarios';

export interface TranscriptLine {
  role: 'interviewer' | 'me';
  text: string;
  /** Seconds from the start of the interview. */
  at: number;
}

export interface PracticeRecord {
  id: string;
  createdAt: number;
  scenario: ScenarioKey;
  field: string;
  minutes: number;
  durationSec: number;
  transcript: TranscriptLine[];
  /** How long the person spoke, measured by the agent (seconds). */
  stats?: { userSpeakingSec?: number; introSec?: number };
  /** Totals of the in-browser camera analysis (no images are kept). */
  camera?: CameraStats;
  /** The written report, once generated. */
  report?: InterviewReport;
  video?: Blob;
  videoType?: string;
}

/** The list view does not load the video blobs. */
export type PracticeSummary = Omit<PracticeRecord, 'video' | 'transcript' | 'report'> & {
  hasVideo: boolean;
  lines: number;
  total?: number;
  level?: string;
  categories?: { name: string; percent: number }[];
};

const DB_NAME = 'interview-coach';
const STORE = 'records';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function saveRecord(record: PracticeRecord): Promise<IDBValidKey> {
  return withStore('readwrite', (s) => s.put(record));
}

export function getRecord(id: string): Promise<PracticeRecord | undefined> {
  return withStore('readonly', (s) => s.get(id) as IDBRequest<PracticeRecord | undefined>);
}

export function deleteRecord(id: string): Promise<undefined> {
  return withStore('readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
}

export async function listRecords(): Promise<PracticeSummary[]> {
  const all = await withStore('readonly', (s) => s.getAll() as IDBRequest<PracticeRecord[]>);
  return all
    .map(({ video, transcript, report, ...rest }) => ({
      ...rest,
      hasVideo: !!video,
      lines: transcript.length,
      total: report?.total,
      level: report?.level,
      categories: report?.categories.map((c) => ({ name: c.name, percent: c.percent })),
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Remove only the video of a record and keep its transcript. */
export async function deleteVideo(id: string): Promise<void> {
  const record = await getRecord(id);
  if (!record) return;
  delete record.video;
  delete record.videoType;
  await saveRecord(record);
}

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function transcriptToText(record: PracticeRecord, scenarioTitle: string): string {
  const head = [
    `${scenarioTitle}（${record.field}）`,
    `練習時間：${new Date(record.createdAt).toLocaleString('zh-TW')}`,
    `長度：${formatDuration(record.durationSec)}`,
    '',
  ];
  const body = record.transcript.map(
    (l) => `[${formatDuration(l.at)}] ${l.role === 'me' ? '我' : '面試官'}：${l.text}`
  );
  return [...head, ...body].join('\n');
}

/**
 * Scores of all records as CSV (opens in Excel), for the person's own records
 * or for comparing AI scores with a teacher's scores.
 */
export function scoresToCsv(
  records: PracticeSummary[],
  titleOf: (key: ScenarioKey) => string
): string {
  const names = Array.from(new Set(records.flatMap((r) => r.categories?.map((c) => c.name) ?? [])));
  const esc = (v: string | number | undefined) => {
    const t = v === undefined ? '' : String(v);
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = ['日期時間', '情境', '科系或職位', '長度（秒）', '總分', '等級', ...names];
  const rows = records
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => [
      new Date(r.createdAt).toLocaleString('zh-TW'),
      titleOf(r.scenario),
      r.field,
      r.durationSec,
      r.total,
      r.level,
      ...names.map((n) => r.categories?.find((c) => c.name === n)?.percent),
    ]);
  // BOM so Excel reads the Chinese text as UTF-8.
  return '﻿' + [head, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
}
