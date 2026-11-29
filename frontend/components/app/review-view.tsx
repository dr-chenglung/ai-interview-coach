'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ReportPanel, type ReportState } from '@/components/app/report-panel';
import { Button } from '@/components/ui/button';
import {
  type PracticeRecord,
  deleteRecord,
  deleteVideo,
  formatDateTime,
  formatDuration,
  getRecord,
  saveRecord,
  transcriptToText,
} from '@/lib/practice-store';
import { countChars, reportToText } from '@/lib/report';
import { MIN_ANSWER_CHARS, myLines, requestReport } from '@/lib/report-client';
import { getScenario } from '@/lib/scenarios';
import { cn } from '@/lib/shadcn/utils';

interface ReviewViewProps {
  recordId: string;
  onBack: () => void;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileStamp(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export const ReviewView = ({
  recordId,
  onBack,
  ref,
}: React.ComponentProps<'div'> & ReviewViewProps) => {
  const [record, setRecord] = useState<PracticeRecord | null | undefined>(undefined);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reportState, setReportState] = useState<ReportState>({ status: 'loading' });
  const requested = useRef(false);

  const generate = useCallback(async (r: PracticeRecord) => {
    if (countChars(myLines(r).join('')) < MIN_ANSWER_CHARS) {
      setReportState({ status: 'too-short' });
      return;
    }
    setReportState({ status: 'loading' });
    try {
      const report = await requestReport(r);
      const updated = { ...r, report };
      // Save only the report; the video stays as it is in the stored record.
      const stored = await getRecord(r.id);
      if (stored) await saveRecord({ ...stored, report });
      setRecord(updated);
      setReportState({ status: 'ready', report });
    } catch (error) {
      setReportState({
        status: 'error',
        message: error instanceof Error ? error.message : '未知的錯誤',
      });
    }
  }, []);

  useEffect(() => {
    let url: string | null = null;
    getRecord(recordId)
      .then((r) => {
        setRecord(r ?? null);
        if (r?.report) {
          setReportState({ status: 'ready', report: r.report });
        } else if (r && !requested.current) {
          // First time this record is opened: score it automatically.
          requested.current = true;
          void generate(r);
        }
        if (r?.video) {
          url = URL.createObjectURL(r.video);
          setVideoUrl(url);
        }
      })
      .catch(() => setRecord(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [recordId, generate]);

  if (record === undefined) {
    return (
      <div ref={ref} className="text-muted-foreground p-10 text-center text-sm">
        載入中…
      </div>
    );
  }
  if (record === null) {
    return (
      <div ref={ref} className="flex flex-col items-center gap-4 p-10 text-sm">
        <p className="text-muted-foreground">找不到這筆紀錄，可能已經被刪除。</p>
        <Button onClick={onBack}>回到首頁</Button>
      </div>
    );
  }

  const info = getScenario(record.scenario);
  const stamp = fileStamp(record.createdAt);

  const seek = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      void videoRef.current.play();
    }
  };

  const removeVideo = async () => {
    if (!window.confirm('確定要刪除這次的錄影嗎？逐字稿會保留。')) return;
    await deleteVideo(record.id);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setRecord({ ...record, video: undefined, videoType: undefined });
  };

  const removeAll = async () => {
    if (!window.confirm('確定要刪除這次的錄影和逐字稿嗎？刪除後無法復原。')) return;
    await deleteRecord(record.id);
    onBack();
  };

  return (
    <div ref={ref} className="h-svh w-svw overflow-y-auto">
      <section className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-5 pt-14 pb-24">
        <header>
          <h1 className="text-foreground text-xl font-bold">
            {info.title}
            {record.field ? `・${record.field}` : ''}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {formatDateTime(record.createdAt)}・長度 {formatDuration(record.durationSec)}
            ・只存在這台裝置
          </p>
        </header>

        {videoUrl ? (
          <div className="flex flex-col gap-2">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              playsInline
              className="w-full rounded-xl bg-black"
            />
            <p className="text-muted-foreground text-xs leading-5">
              重播時可以注意：回答有沒有先講重點、說話速度、「嗯」「那個」這類贅字，以及開攝影機時的視線和坐姿。點下方逐字稿的時間，可以跳到那一段。
            </p>
          </div>
        ) : (
          <p className="border-input/60 text-muted-foreground rounded-xl border p-4 text-sm">
            這次沒有錄影，只保存了逐字稿。下次可以在開始前勾選「錄下這次面試」。
          </p>
        )}

        <ReportPanel state={reportState} onGenerate={() => void generate(record)} />

        <div className="flex flex-wrap gap-2">
          {record.report && (
            <Button
              variant="outline"
              onClick={() =>
                download(
                  new Blob(
                    [
                      `${info.title}（${record.field}）評分報告

${reportToText(record.report!)}

---

${transcriptToText(record, info.title)}`,
                    ],
                    { type: 'text/plain;charset=utf-8' }
                  ),
                  `面試報告-${stamp}.txt`
                )
              }
            >
              下載報告
            </Button>
          )}
          {record.video && (
            <Button
              variant="outline"
              onClick={() =>
                download(
                  record.video!,
                  `面試練習-${stamp}.${record.videoType?.includes('mp4') ? 'mp4' : 'webm'}`
                )
              }
            >
              下載影片
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() =>
              download(
                new Blob([transcriptToText(record, info.title)], {
                  type: 'text/plain;charset=utf-8',
                }),
                `面試練習-${stamp}.txt`
              )
            }
          >
            下載逐字稿
          </Button>
          {record.video && (
            <Button variant="ghost" className="text-destructive" onClick={() => void removeVideo()}>
              刪除錄影
            </Button>
          )}
          <Button variant="ghost" className="text-destructive" onClick={() => void removeAll()}>
            刪除整筆紀錄
          </Button>
        </div>

        <section className="flex flex-col gap-2">
          <h2 className="text-foreground text-sm font-semibold">逐字稿</h2>
          {record.transcript.length === 0 ? (
            <p className="text-muted-foreground text-sm">這次沒有留下逐字稿。</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {record.transcript.map((line, i) => (
                <li
                  key={i}
                  className={cn(
                    'flex gap-3 rounded-lg px-3 py-2 text-sm leading-6',
                    line.role === 'me' ? 'bg-primary/5' : 'bg-muted/50'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => seek(line.at)}
                    disabled={!videoUrl}
                    className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums enabled:hover:underline"
                    title={videoUrl ? '跳到這一段' : undefined}
                  >
                    {formatDuration(line.at)}
                  </button>
                  <span>
                    <span className="text-foreground font-semibold">
                      {line.role === 'me' ? '我' : info.interviewer}：
                    </span>
                    <span className="text-foreground">{line.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <Button size="lg" onClick={onBack} className="h-12 rounded-full font-bold">
          回到首頁，再練一次
        </Button>
      </section>
    </div>
  );
};
