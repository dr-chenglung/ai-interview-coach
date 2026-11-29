/**
 * The written report after an interview: rubric, measured numbers and totals.
 *
 * Shared by the page and the /api/report route. The language model scores
 * the items that need judgement (content, structure, ...); the items that can
 * be measured (speaking speed, filler words, length of the self-introduction)
 * are scored here by fixed rules, so they are the same every time.
 *
 * The camera items (plan section 5.3 D) are scored from the browser's camera
 * analysis (lib/camera-analyzer.ts); without the camera they drop out.
 */
import type { CameraStats } from '@/lib/camera-analyzer';
import type { ScenarioKey } from '@/lib/scenarios';

export interface RubricItem {
  key: string;
  name: string;
  /** What 1, 3 and 5 points look like (sent to the model). */
  anchors: [string, string, string];
  /** Scored by rules in this file instead of by the model. */
  auto?: 'speechRate' | 'fillers' | 'introLength' | 'gaze' | 'posture' | 'environment';
}

export interface RubricCategory {
  key: string;
  name: string;
  weight: number;
  items: RubricItem[];
}

const CLARITY: RubricItem = {
  key: 'clarity',
  name: '清楚與流暢',
  anchors: ['常常中斷、重說，聽不出意思', '大致聽得懂，偶爾重說', '句子完整、意思清楚'],
};
const SPEECH_RATE: RubricItem = {
  key: 'speechRate',
  name: '語速',
  anchors: ['明顯太快或太慢', '稍快或稍慢，但不影響理解', '速度適中'],
  auto: 'speechRate',
};
const FILLERS: RubricItem = {
  key: 'fillers',
  name: '贅字',
  anchors: ['「嗯」「那個」「就是」非常頻繁', '偶爾出現贅字', '很少贅字'],
  auto: 'fillers',
};

function cameraCategory(weight: number): RubricCategory {
  return {
    key: 'camera',
    name: '鏡頭表現',
    weight,
    items: [
      {
        key: 'gaze',
        name: '視線與鏡頭',
        anchors: ['大部分時間沒有朝向鏡頭', '大約一半時間朝向鏡頭', '回答時大多朝向鏡頭'],
        auto: 'gaze',
      },
      {
        key: 'posture',
        name: '坐姿與穩定',
        anchors: ['常離開畫面或一直晃動', '大致穩定，偶爾離開畫面', '穩定在畫面中'],
        auto: 'posture',
      },
      {
        key: 'environment',
        name: '視訊環境',
        anchors: [
          '太暗或太亮、臉沒有在畫面中',
          '看得清楚，但構圖或光線可以更好',
          '光線清楚、臉在畫面中央',
        ],
        auto: 'environment',
      },
    ],
  };
}

export const RUBRICS: Record<ScenarioKey, RubricCategory[]> = {
  admission: [
    {
      key: 'intro',
      name: '自我介紹',
      weight: 30,
      items: [
        {
          key: 'introLength',
          name: '時間控制',
          anchors: ['太短（不到 30 秒）或太長（超過兩分半）', '稍短或稍長', '大約一分鐘到一分半'],
          auto: 'introLength',
        },
        {
          key: 'introContent',
          name: '內容重點',
          anchors: [
            '只有姓名學校，看不出特色',
            '有背景和興趣，但和想讀的領域連不起來',
            '背景、興趣、相關經驗和想讀的領域都說清楚',
          ],
        },
        {
          key: 'introStructure',
          name: '結構',
          anchors: ['想到什麼說什麼', '有大致順序', '順序清楚，有開頭和結尾'],
        },
      ],
    },
    {
      key: 'answers',
      name: '回答內容',
      weight: 40,
      items: [
        {
          key: 'relevance',
          name: '切題程度',
          anchors: ['答非所問', '有回答到，但夾雜不相關的內容', '直接回答問題的重點'],
        },
        {
          key: 'motivation',
          name: '動機具體',
          anchors: [
            '只說「有興趣」，沒有例子',
            '有提到經驗，但不夠具體',
            '用具體經驗說明為什麼想讀這個領域',
          ],
        },
        {
          key: 'plan',
          name: '規劃清楚',
          anchors: ['沒有提到讀書計畫或未來方向', '有方向，但很籠統', '有具體的學習計畫或未來規劃'],
        },
      ],
    },
    { key: 'delivery', name: '表達方式', weight: 20, items: [CLARITY, SPEECH_RATE, FILLERS] },
    cameraCategory(10),
  ],
  job: [
    {
      key: 'content',
      name: '回答內容',
      weight: 50,
      items: [
        {
          key: 'relevance',
          name: '切題程度',
          anchors: ['答非所問', '有回答到，但夾雜不相關的內容', '直接回答問題的重點'],
        },
        {
          key: 'structure',
          name: '回答結構',
          anchors: [
            '想到什麼說什麼',
            '有順序，但缺少情境、任務、行動或結果其中一部分',
            '情境、任務、行動、結果完整且清楚',
          ],
        },
        {
          key: 'specificity',
          name: '具體程度',
          anchors: [
            '只有空泛形容',
            '有實際經驗，但缺少細節或成果',
            '有具體例子、自己做了什麼和可衡量的成果',
          ],
        },
        {
          key: 'jobFit',
          name: '與職位的關聯',
          anchors: [
            '看不出和職位的關係',
            '有關聯，但沒說清楚',
            '明確說出經驗為什麼對這個職位有幫助',
          ],
        },
      ],
    },
    {
      key: 'delivery',
      name: '表達方式',
      weight: 25,
      items: [
        CLARITY,
        SPEECH_RATE,
        FILLERS,
        {
          key: 'concise',
          name: '簡潔',
          anchors: ['一題講很久，重點被淹沒', '略長，但重點還在', '先講結論再補充，長度適中'],
        },
      ],
    },
    {
      key: 'interaction',
      name: '互動表現',
      weight: 10,
      items: [
        {
          key: 'followUp',
          name: '回應追問',
          anchors: ['重複前面的內容或答不出來', '能補充，但深度有限', '能補上新的細節或想法'],
        },
        {
          key: 'askBack',
          name: '反問面試官',
          anchors: [
            '沒有問題，或只問薪水休假',
            '有問題，但比較一般',
            '問題和職位或公司有關，顯示有準備',
          ],
        },
      ],
    },
    cameraCategory(15),
  ],
};

// ---------------------------------------------------------------------------
// Measured numbers

/** Common Mandarin filler words. Speech recognition may drop some of them. */
export const FILLER_WORDS = ['嗯', '呃', '欸', '那個', '就是說', '然後就'];

export interface DeliveryMetrics {
  /** Characters the person said (Chinese characters and English words). */
  chars: number;
  /** Seconds the person spoke, from the agent's voice detection (0 = unknown). */
  speakingSec: number;
  /** Seconds of the self-introduction (0 = unknown). */
  introSec: number;
  /** Characters per minute while speaking, or null if unknown. */
  charsPerMinute: number | null;
  fillerCount: number;
  /** Filler words per 100 characters. */
  fillersPer100: number;
}

export function countChars(text: string): number {
  const han = text.match(/[㐀-鿿]/g)?.length ?? 0;
  const words = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
  return han + words;
}

export function measureDelivery(
  myLines: string[],
  stats: { userSpeakingSec?: number; introSec?: number } | undefined
): DeliveryMetrics {
  const text = myLines.join('\n');
  const chars = countChars(text);
  const fillerCount = FILLER_WORDS.reduce((n, w) => n + (text.split(w).length - 1), 0);
  const speakingSec = stats?.userSpeakingSec ?? 0;
  return {
    chars,
    speakingSec,
    introSec: stats?.introSec ?? 0,
    charsPerMinute: speakingSec >= 15 ? Math.round(chars / (speakingSec / 60)) : null,
    fillerCount,
    fillersPer100: chars > 0 ? Math.round((fillerCount / chars) * 1000) / 10 : 0,
  };
}

function band(value: number, fives: [number, number], steps: [number, number][]): number {
  if (value >= fives[0] && value <= fives[1]) return 5;
  let score = 4;
  for (const [lo, hi] of steps) {
    if (value >= lo && value <= hi) return score;
    score -= 1;
  }
  return 1;
}

/** Rule-based scores (1-5) for the measured items, or null if not measurable. */
/** At least this much camera time is needed to score the camera items. */
const MIN_CAMERA_SAMPLES = 20;

function cameraScore(
  kind: 'gaze' | 'posture' | 'environment',
  c: CameraStats | undefined
): { score: number; evidence: string } | null {
  if (!c || c.samples < MIN_CAMERA_SAMPLES) return null;
  const pct = (r: number) => Math.round(r * 100);
  if (kind === 'gaze') {
    const r = c.facingRatio;
    const score = r >= 0.8 ? 5 : r >= 0.65 ? 4 : r >= 0.5 ? 3 : r >= 0.3 ? 2 : 1;
    return {
      score,
      evidence: `開攝影機的 ${c.cameraSec} 秒中，大約 ${pct(r)}% 的時間臉朝向鏡頭。`,
    };
  }
  if (kind === 'posture') {
    const r = c.faceRatio;
    let score = r >= 0.95 ? 5 : r >= 0.85 ? 4 : r >= 0.7 ? 3 : r >= 0.5 ? 2 : 1;
    const shaky = c.movement > 0.04;
    if (shaky) score = Math.max(1, score - 1);
    return {
      score,
      evidence: `大約 ${pct(r)}% 的時間臉在畫面中${shaky ? '，頭部移動比較多' : '，頭部大致穩定'}。`,
    };
  }
  const b = c.brightness;
  let score = 5;
  const notes: string[] = [];
  if (b < 70 || b > 210) {
    score -= 1;
    notes.push(b < 70 ? '畫面偏暗' : '畫面偏亮');
  }
  if (b < 50 || b > 230) score -= 1;
  if (c.framedRatio < 0.7) {
    score -= 1;
    notes.push('臉常不在畫面中央，或離鏡頭太近、太遠');
  }
  if (c.framedRatio < 0.4) score -= 1;
  return {
    score: Math.max(1, score),
    evidence: notes.length
      ? `${notes.join('；')}（亮度 ${b}／255，構圖合適的時間約 ${pct(c.framedRatio)}%）。`
      : `光線和構圖都合適（亮度 ${b}／255，構圖合適的時間約 ${pct(c.framedRatio)}%）。`,
  };
}

export function autoScore(
  kind: NonNullable<RubricItem['auto']>,
  m: DeliveryMetrics,
  camera?: CameraStats
): { score: number; evidence: string } | null {
  if (kind === 'gaze' || kind === 'posture' || kind === 'environment') {
    return cameraScore(kind, camera);
  }
  if (kind === 'speechRate') {
    if (m.charsPerMinute === null) return null;
    const score = band(
      m.charsPerMinute,
      [180, 260],
      [
        [150, 300],
        [120, 340],
        [100, 380],
      ]
    );
    return {
      score,
      evidence: `說話時每分鐘約 ${m.charsPerMinute} 字（一般說明的速度約每分鐘 180 到 260 字）。`,
    };
  }
  if (kind === 'fillers') {
    if (m.chars < 30) return null;
    const p = m.fillersPer100;
    const score = p <= 1 ? 5 : p <= 2 ? 4 : p <= 4 ? 3 : p <= 6 ? 2 : 1;
    return {
      score,
      evidence: `逐字稿中出現 ${m.fillerCount} 次贅字，約每 100 字 ${p} 次（語音辨識可能漏掉部分贅字）。`,
    };
  }
  if (m.introSec <= 0) return null;
  const sec = Math.round(m.introSec);
  const score = band(
    sec,
    [55, 95],
    [
      [40, 120],
      [30, 150],
      [20, 180],
    ]
  );
  return { score, evidence: `自我介紹大約說了 ${sec} 秒（建議一分鐘到一分半）。` };
}

// ---------------------------------------------------------------------------
// The report

export interface ItemResult {
  key: string;
  score: number;
  evidence: string;
}

export interface QuestionFeedback {
  question: string;
  answerSummary: string;
  score: number;
  strengths: string;
  improvements: string;
  betterAnswer: string;
}

/** What the language model returns (see app/api/report/route.ts). */
export interface ModelReport {
  items: ItemResult[];
  strengths: string[];
  topImprovements: { title: string; action: string }[];
  questions: QuestionFeedback[];
  overallComment: string;
}

export interface CategoryResult {
  key: string;
  name: string;
  weight: number;
  /** 0-100 for this category. */
  percent: number;
  items: (ItemResult & { name: string; auto: boolean })[];
}

export interface InterviewReport extends Omit<ModelReport, 'items'> {
  createdAt: number;
  model: string;
  total: number;
  level: string;
  categories: CategoryResult[];
  metrics: DeliveryMetrics;
  camera?: CameraStats;
}

export function levelOf(total: number): string {
  if (total >= 85) return '優秀';
  if (total >= 70) return '良好';
  if (total >= 55) return '尚可';
  return '需要加強';
}

/** Combine the model's item scores with the rule-based ones into totals. */
export function buildReport(
  scenario: ScenarioKey,
  model: ModelReport,
  metrics: DeliveryMetrics,
  modelName: string,
  camera?: CameraStats
): InterviewReport {
  const byKey = new Map(model.items.map((i) => [i.key, i]));
  const categories: CategoryResult[] = [];
  for (const cat of RUBRICS[scenario]) {
    const items: CategoryResult['items'] = [];
    for (const item of cat.items) {
      const auto = item.auto ? autoScore(item.auto, metrics, camera) : null;
      const fromModel = item.auto ? undefined : byKey.get(item.key);
      const result =
        auto ?? (fromModel ? { score: fromModel.score, evidence: fromModel.evidence } : null);
      if (!result) continue;
      const score = Math.min(5, Math.max(1, Math.round(result.score)));
      items.push({
        key: item.key,
        name: item.name,
        score,
        evidence: result.evidence,
        auto: !!auto,
      });
    }
    if (items.length === 0) continue;
    const mean = items.reduce((n, i) => n + i.score, 0) / items.length;
    // 1 point = 20%, 5 points = 100%.
    categories.push({
      key: cat.key,
      name: cat.name,
      weight: cat.weight,
      percent: Math.round(mean * 20),
      items,
    });
  }
  // Categories that could not be scored drop out; the others are rescaled.
  const weights = categories.reduce((n, c) => n + c.weight, 0);
  const total = weights
    ? Math.round(categories.reduce((n, c) => n + c.percent * c.weight, 0) / weights)
    : 0;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { items: _items, ...rest } = model;
  return {
    ...rest,
    createdAt: Date.now(),
    model: modelName,
    total,
    level: levelOf(total),
    categories,
    metrics,
    camera,
  };
}

/** Plain-text version of a report, for the download. */
export function reportToText(report: InterviewReport): string {
  const out: string[] = [];
  out.push(`總分：${report.total} 分（${report.level}）`, '');
  for (const c of report.categories) {
    out.push(`【${c.name}】${c.percent} 分（佔 ${c.weight}%）`);
    for (const i of c.items) out.push(`  - ${i.name}：${i.score} / 5。${i.evidence}`);
  }
  out.push('', '做得好的地方：');
  report.strengths.forEach((s) => out.push(`  - ${s}`));
  out.push('', '最優先的改進：');
  report.topImprovements.forEach((t, i) => out.push(`  ${i + 1}. ${t.title}：${t.action}`));
  out.push('', '逐題回饋：');
  report.questions.forEach((q, i) => {
    out.push(`  第 ${i + 1} 題：${q.question}`);
    out.push(`    回答摘要：${q.answerSummary}`);
    out.push(`    分數：${q.score} / 5`);
    out.push(`    做得好：${q.strengths}`);
    out.push(`    可以改進：${q.improvements}`);
    out.push(`    示範說法：${q.betterAnswer}`);
  });
  out.push('', `整體評語：${report.overallComment}`);
  out.push('', '說明：AI 評分只供練習參考，不代表實際的口試或面試結果。');
  return out.join('\n');
}
