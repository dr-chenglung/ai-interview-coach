'use client';

import { useEffect, useState } from 'react';
import { ProgressChart } from '@/components/app/progress-chart';
import { Button } from '@/components/ui/button';
import { canRecord } from '@/lib/interview-recorder';
import {
  type PracticeSummary,
  deleteRecord,
  formatDateTime,
  formatDuration,
  listRecords,
  scoresToCsv,
} from '@/lib/practice-store';
import {
  FIELD_MAX_LENGTH,
  type InterviewSettings,
  SCENARIOS,
  type ScenarioKey,
  getScenario,
} from '@/lib/scenarios';
import { cn } from '@/lib/shadcn/utils';

interface WelcomeViewProps {
  saving: boolean;
  initialSettings: InterviewSettings | null;
  onStart: (settings: InterviewSettings) => void;
  onOpenRecord: (id: string) => void;
}

export const WelcomeView = ({
  saving,
  initialSettings,
  onStart,
  onOpenRecord,
  ref,
}: React.ComponentProps<'div'> & WelcomeViewProps) => {
  const [scenario, setScenario] = useState<ScenarioKey>(initialSettings?.scenario ?? 'admission');
  const [field, setField] = useState(initialSettings?.field ?? '');
  const [minutes, setMinutes] = useState(
    initialSettings?.minutes ?? getScenario(initialSettings?.scenario).defaultMinutes
  );
  const [camera, setCamera] = useState(initialSettings?.camera ?? false);
  const [record, setRecord] = useState(initialSettings?.record ?? false);
  const [records, setRecords] = useState<PracticeSummary[]>([]);
  const [recordingSupported, setRecordingSupported] = useState(true);

  const info = getScenario(scenario);

  useEffect(() => {
    setRecordingSupported(canRecord());
    listRecords()
      .then(setRecords)
      .catch(() => setRecords([]));
  }, [saving]);

  const chooseScenario = (key: ScenarioKey) => {
    setScenario(key);
    setMinutes(getScenario(key).defaultMinutes);
  };

  const removeRecord = async (id: string) => {
    if (!window.confirm('確定要刪除這次的練習紀錄嗎？刪除後無法復原。')) return;
    await deleteRecord(id);
    setRecords((list) => list.filter((r) => r.id !== id));
  };

  const start = () => {
    onStart({
      scenario,
      field: field.trim().slice(0, FIELD_MAX_LENGTH),
      minutes,
      camera,
      record: record && recordingSupported,
    });
  };

  return (
    <div ref={ref} className="h-svh w-svw overflow-y-auto">
      <section className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 pt-16 pb-24">
        <header className="text-center">
          <h1 className="text-foreground text-2xl font-bold">AI 面試教練</h1>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            用說的和 AI 面試官進行一場模擬面試。結束後可以重播自己的表現，看看哪裡可以更好。
          </p>
        </header>

        {/* Scenario */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-foreground mb-2 text-sm font-semibold">1. 選擇面試情境</legend>
          {SCENARIOS.map((s) => (
            <label
              key={s.key}
              className={cn(
                'border-input/60 hover:bg-muted/40 flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors',
                scenario === s.key && 'border-primary bg-primary/5'
              )}
            >
              <input
                type="radio"
                name="scenario"
                value={s.key}
                checked={scenario === s.key}
                onChange={() => chooseScenario(s.key)}
                className="accent-primary mt-1"
              />
              <span>
                <span className="text-foreground block font-semibold">{s.title}</span>
                <span className="text-muted-foreground block text-sm leading-6">
                  {s.description}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        {/* Field and length */}
        <div className="flex flex-col gap-4">
          <p className="text-foreground text-sm font-semibold">2. 填寫面試設定</p>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-foreground">{info.fieldLabel}</span>
            <input
              type="text"
              value={field}
              maxLength={FIELD_MAX_LENGTH}
              onChange={(e) => setField(e.target.value)}
              placeholder={info.fieldPlaceholder}
              className="border-input bg-background text-foreground focus-visible:ring-primary/40 rounded-lg border px-3 py-2 outline-none focus-visible:ring-2"
            />
          </label>
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="text-foreground">面試長度</span>
            <div className="flex gap-2">
              {info.minuteOptions.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutes(m)}
                  className={cn(
                    'border-input text-foreground rounded-full border px-4 py-1.5',
                    minutes === m && 'border-primary bg-primary text-primary-foreground'
                  )}
                >
                  {m} 分鐘
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Camera and recording */}
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-foreground font-semibold">3. 攝影機與錄影</p>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={camera}
              onChange={(e) => setCamera(e.target.checked)}
              className="accent-primary mt-1"
            />
            <span className="text-foreground leading-6">
              開啟攝影機
              <span className="text-muted-foreground block">
                練習視訊面試時建議開啟。面試中也可以隨時開關。
              </span>
            </span>
          </label>
          <label
            className={cn(
              'flex cursor-pointer items-start gap-3',
              !recordingSupported && 'cursor-not-allowed opacity-50'
            )}
          >
            <input
              type="checkbox"
              checked={record && recordingSupported}
              disabled={!recordingSupported}
              onChange={(e) => setRecord(e.target.checked)}
              className="accent-primary mt-1"
            />
            <span className="text-foreground leading-6">
              錄下這次面試，結束後可以重播
              <span className="text-muted-foreground block">
                {recordingSupported
                  ? '錄影只存在這台裝置的瀏覽器裡，不會上傳。換裝置或清除瀏覽器資料就會消失，你也可以隨時刪除或下載。'
                  : '這個瀏覽器不支援錄影，這次只會保存逐字稿。'}
              </span>
            </span>
          </label>
        </div>

        <Button
          size="lg"
          onClick={start}
          disabled={saving}
          className="h-12 w-full rounded-full text-base font-bold"
        >
          {saving ? '正在保存上一次的紀錄…' : `開始${info.title}`}
        </Button>
        <p className="text-muted-foreground -mt-3 text-center text-xs leading-5">
          按下開始後，瀏覽器會詢問是否允許使用麥克風{camera ? '和攝影機' : ''}，請選擇允許。
        </p>

        {/* Progress over time */}
        <ProgressChart records={records} />

        {/* Past records */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-foreground text-sm font-semibold">
              我的練習紀錄（只存在這台裝置）
            </h2>
            {records.some((r) => r.total !== undefined) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const csv = scoresToCsv(records, (k) => getScenario(k).title);
                  const url = URL.createObjectURL(
                    new Blob([csv], { type: 'text/csv;charset=utf-8' })
                  );
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = '面試練習成績.csv';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                匯出成績（CSV）
              </Button>
            )}
          </div>
          {records.length === 0 ? (
            <p className="text-muted-foreground text-sm">還沒有練習紀錄。</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {records.map((r) => (
                <li
                  key={r.id}
                  className="border-input/60 flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => onOpenRecord(r.id)}
                    className="flex grow flex-col text-left"
                  >
                    <span className="text-foreground font-medium">
                      {getScenario(r.scenario).title}
                      {r.field ? `・${r.field}` : ''}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(r.createdAt)}・{formatDuration(r.durationSec)}
                      {r.hasVideo ? '・有錄影' : '・只有逐字稿'}
                      {r.total !== undefined ? `・${r.total} 分` : ''}
                    </span>
                  </button>
                  <Button variant="ghost" size="sm" onClick={() => onOpenRecord(r.id)}>
                    查看
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => void removeRecord(r.id)}
                  >
                    刪除
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>
    </div>
  );
};
