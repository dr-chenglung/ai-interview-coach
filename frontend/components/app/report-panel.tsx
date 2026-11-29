'use client';

import { Button } from '@/components/ui/button';
import type { InterviewReport } from '@/lib/report';
import { cn } from '@/lib/shadcn/utils';

export type ReportState =
  | { status: 'ready'; report: InterviewReport }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'too-short' };

function scoreColor(percent: number) {
  if (percent >= 85) return 'bg-emerald-500';
  if (percent >= 70) return 'bg-sky-500';
  if (percent >= 55) return 'bg-amber-500';
  return 'bg-rose-500';
}

function Dots({ score }: { score: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${score} 分（滿分 5 分）`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn('size-2 rounded-full', n <= score ? 'bg-foreground' : 'bg-muted')}
        />
      ))}
    </span>
  );
}

export function ReportPanel({ state, onGenerate }: { state: ReportState; onGenerate: () => void }) {
  if (state.status === 'loading') {
    return (
      <section className="border-input/60 rounded-xl border p-5 text-sm">
        <p className="text-foreground font-semibold">正在產生評分報告…</p>
        <p className="text-muted-foreground mt-1">
          AI 正在依照評分標準閱讀逐字稿，大約需要十幾秒到一分鐘。
        </p>
      </section>
    );
  }
  if (state.status === 'too-short') {
    return (
      <section className="border-input/60 text-muted-foreground rounded-xl border p-5 text-sm">
        這次的回答太短，沒辦法評分。下次可以完整練習自我介紹和幾個問題，再來看報告。
      </section>
    );
  }
  if (state.status === 'error') {
    return (
      <section className="border-input/60 flex flex-col gap-3 rounded-xl border p-5 text-sm">
        <p className="text-foreground">評分報告沒有產生成功：{state.message}</p>
        <Button variant="outline" onClick={onGenerate} className="self-start">
          再試一次
        </Button>
      </section>
    );
  }

  const r = state.report;
  const m = r.metrics;
  return (
    <section className="border-input/60 flex flex-col gap-5 rounded-xl border p-5">
      {/* Total */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-foreground text-sm font-semibold">評分報告</h2>
          <p className="text-muted-foreground mt-1 text-xs">
            AI 評分只供練習參考，不代表實際的口試或面試結果。
          </p>
        </div>
        <div className="text-right">
          <span className="text-foreground text-4xl font-bold tabular-nums">{r.total}</span>
          <span className="text-muted-foreground ml-1 text-sm">分・{r.level}</span>
        </div>
      </div>

      {/* Categories */}
      <div className="flex flex-col gap-4">
        {r.categories.map((c) => (
          <details key={c.key} className="group">
            <summary className="flex cursor-pointer list-none flex-col gap-1.5">
              <span className="flex items-center justify-between text-sm">
                <span className="text-foreground font-medium">
                  {c.name}
                  <span className="text-muted-foreground ml-1 text-xs">（佔 {c.weight}%）</span>
                </span>
                <span className="text-foreground tabular-nums">
                  {c.percent} 分
                  <span className="text-muted-foreground ml-1 text-xs group-open:hidden">
                    看細項
                  </span>
                </span>
              </span>
              <span className="bg-muted block h-2 overflow-hidden rounded-full">
                <span
                  className={cn('block h-full rounded-full', scoreColor(c.percent))}
                  style={{ width: `${c.percent}%` }}
                />
              </span>
            </summary>
            <ul className="mt-3 flex flex-col gap-2">
              {c.items.map((i) => (
                <li key={i.key} className="bg-muted/40 rounded-lg px-3 py-2 text-sm leading-6">
                  <span className="flex items-center gap-2">
                    <span className="text-foreground font-medium">{i.name}</span>
                    <Dots score={i.score} />
                    {i.auto && <span className="text-muted-foreground text-xs">依數據計分</span>}
                  </span>
                  <span className="text-muted-foreground block">{i.evidence}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>

      {/* Strengths and top improvements */}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-foreground mb-2 text-sm font-semibold">做得好的地方</h3>
          <ul className="text-foreground flex list-disc flex-col gap-1 pl-5 text-sm leading-6">
            {r.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-foreground mb-2 text-sm font-semibold">最優先的改進</h3>
          <ol className="text-foreground flex list-decimal flex-col gap-2 pl-5 text-sm leading-6">
            {r.topImprovements.map((t, i) => (
              <li key={i}>
                <span className="font-medium">{t.title}</span>
                <span className="text-muted-foreground block">{t.action}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Per question */}
      <div className="flex flex-col gap-2">
        <h3 className="text-foreground text-sm font-semibold">逐題回饋</h3>
        {r.questions.map((q, i) => (
          <details key={i} className="bg-muted/40 rounded-lg px-3 py-2 text-sm leading-6">
            <summary className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-foreground font-medium">
                第 {i + 1} 題：{q.question}
              </span>
              <Dots score={q.score} />
            </summary>
            <dl className="mt-2 flex flex-col gap-1.5">
              <div>
                <dt className="text-muted-foreground inline">回答摘要：</dt>
                <dd className="text-foreground inline">{q.answerSummary}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground inline">做得好：</dt>
                <dd className="text-foreground inline">{q.strengths}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground inline">可以改進：</dt>
                <dd className="text-foreground inline">{q.improvements}</dd>
              </div>
              <div className="bg-background rounded-md p-2">
                <dt className="text-muted-foreground text-xs">示範說法</dt>
                <dd className="text-foreground">{q.betterAnswer}</dd>
              </div>
            </dl>
          </details>
        ))}
      </div>

      {/* Numbers */}
      <div className="text-muted-foreground grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
        <span>
          說話時間
          <b className="text-foreground block text-sm">
            {m.speakingSec ? `${Math.round(m.speakingSec)} 秒` : '—'}
          </b>
        </span>
        <span>
          自我介紹
          <b className="text-foreground block text-sm">
            {m.introSec ? `${Math.round(m.introSec)} 秒` : '—'}
          </b>
        </span>
        <span>
          語速
          <b className="text-foreground block text-sm">
            {m.charsPerMinute ? `每分鐘 ${m.charsPerMinute} 字` : '—'}
          </b>
        </span>
        <span>
          贅字
          <b className="text-foreground block text-sm">
            {m.fillerCount} 次（每百字 {m.fillersPer100}）
          </b>
        </span>
        {r.camera && (
          <>
            <span>
              臉朝向鏡頭
              <b className="text-foreground block text-sm">
                {Math.round(r.camera.facingRatio * 100)}% 的時間
              </b>
            </span>
            <span>
              臉在畫面中
              <b className="text-foreground block text-sm">
                {Math.round(r.camera.faceRatio * 100)}% 的時間
              </b>
            </span>
            <span>
              畫面亮度
              <b className="text-foreground block text-sm">{r.camera.brightness}／255</b>
            </span>
            <span>
              攝影機分析
              <b className="text-foreground block text-sm">{r.camera.cameraSec} 秒</b>
            </span>
          </>
        )}
      </div>
      {!r.camera && (
        <p className="text-muted-foreground -mt-2 text-xs">
          這次沒有開攝影機（或開啟時間太短），所以「鏡頭表現」不列入計分。
        </p>
      )}
      {r.camera && (
        <p className="text-muted-foreground -mt-2 text-xs">
          鏡頭表現是在你的瀏覽器裡分析畫面算出來的，畫面不會上傳，也不評論長相或服裝。
        </p>
      )}

      <p className="text-foreground text-sm leading-6">{r.overallComment}</p>
    </section>
  );
}
