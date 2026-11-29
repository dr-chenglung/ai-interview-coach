import { NextResponse } from 'next/server';
import { type ModelReport, RUBRICS } from '@/lib/report';
import { getScenario } from '@/lib/scenarios';

/**
 * Score one practice interview from its transcript.
 *
 * The page sends the transcript; this route asks Gemini to score the rubric
 * items that need judgement and to write per-question feedback, then returns
 * the result. Nothing is stored on the server. Rule-based items (speaking
 * speed, filler words, self-introduction length) are scored in lib/report.ts.
 */

const API_KEY = process.env.GOOGLE_API_KEY;
// Tried in order: a busy model (503/429) or an error moves on to the next one.
const MODELS = [
  process.env.REPORT_MODEL || 'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
].filter((m, i, all) => all.indexOf(m) === i);
const TIMEOUT_MS = 60_000;
const MAX_TRANSCRIPT_CHARS = 20_000;

export const revalidate = 0;

interface Line {
  role: 'interviewer' | 'me';
  text: string;
}

const STRING = { type: 'STRING' };
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { key: STRING, score: { type: 'INTEGER' }, evidence: STRING },
        required: ['key', 'score', 'evidence'],
      },
    },
    strengths: { type: 'ARRAY', items: STRING },
    topImprovements: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { title: STRING, action: STRING },
        required: ['title', 'action'],
      },
    },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: STRING,
          answerSummary: STRING,
          score: { type: 'INTEGER' },
          strengths: STRING,
          improvements: STRING,
          betterAnswer: STRING,
        },
        required: [
          'question',
          'answerSummary',
          'score',
          'strengths',
          'improvements',
          'betterAnswer',
        ],
      },
    },
    overallComment: STRING,
  },
  required: ['items', 'strengths', 'topImprovements', 'questions', 'overallComment'],
};

function buildPrompt(scenario: 'admission' | 'job', field: string, lines: Line[]) {
  const info = getScenario(scenario);
  const rubric = RUBRICS[scenario]
    .flatMap((c) => c.items.filter((i) => !i.auto).map((i) => ({ ...i, category: c.name })))
    .map(
      (i) =>
        `- key="${i.key}"（${i.category}・${i.name}）：1 分＝${i.anchors[0]}；3 分＝${i.anchors[1]}；5 分＝${i.anchors[2]}`
    )
    .join('\n');
  const transcript = lines
    .map((l) => `${l.role === 'me' ? '受試者' : info.interviewer}：${l.text}`)
    .join('\n');

  const system = `你是一位經驗豐富、語氣溫和的面試教練，要替一場「${info.title}」模擬練習寫評分回饋。受試者${
    scenario === 'admission' ? '想讀的科系或領域' : '應徵的職位'
  }是「${field || '未填寫'}」。${scenario === 'admission' ? '受試者多半是高中職學生，評分標準和用詞都要適合高中生。' : ''}

規則：
- 全部使用台灣慣用的繁體中文。
- 只根據逐字稿裡受試者實際說過的內容評分，不要編造。證據（evidence）要具體，盡量引用或描述受試者說過的話。
- 逐字稿是語音辨識產生的，可能有錯字或同音字（例如把「澆花」辨識成「交華」），不要因為明顯的辨識錯誤扣分。
- 不評論長相、口音、年齡或情緒，也不要猜測個性。
- 面試官最後的總評不是受試者的回答，不要評分。
- items：下面每一個 key 都要給一筆，分數是 1 到 5 的整數。
- 面試官問了問題、受試者卻沒有回答（例如一直沉默，或時間到才結束），就算是沒有回答：和回答有關的項目要依實際表現給低分（通常 1 到 2 分），evidence 說明哪一題沒有回答。
- 只有在面試官根本沒有問到、受試者沒有機會表現的項目（例如面試提早結束，還沒到反問的環節），才給 3 分，evidence 寫明「這次沒有機會表現」。
- strengths：兩點做得好的地方。
- topImprovements：最值得改進的三點，title 是一句話的重點，action 是下次可以怎麼做的具體做法。
- questions：面試官問的每一個主要問題各一筆（自我介紹也算一題），寫出題目、受試者的回答摘要、1 到 5 分、做得好的地方、可以改進的地方，以及 betterAnswer：一段改寫後的示範說法，用受試者的口吻、根據受試者自己說過的經驗改寫，不要捏造新的經歷，大約兩三句話。
- overallComment：兩三句鼓勵性的整體評語。

評分項目：
${rubric}`;

  return { system, user: `以下是這次練習的逐字稿：\n\n${transcript}` };
}

export async function POST(req: Request) {
  try {
    if (!API_KEY) throw new Error('GOOGLE_API_KEY is not defined');
    const body = await req.json();
    const scenario = body?.scenario === 'job' ? 'job' : 'admission';
    const field = String(body?.field ?? '').slice(0, 40);
    const lines: Line[] = (Array.isArray(body?.transcript) ? body.transcript : [])
      .filter((l: Line) => l && (l.role === 'me' || l.role === 'interviewer'))
      .map((l: Line) => ({ role: l.role, text: String(l.text ?? '').slice(0, 2000) }));
    if (!lines.some((l) => l.role === 'me')) {
      return new NextResponse('逐字稿裡沒有受試者的回答', { status: 400 });
    }
    if (lines.reduce((n, l) => n + l.text.length, 0) > MAX_TRANSCRIPT_CHARS) {
      return new NextResponse('逐字稿太長', { status: 413 });
    }

    const { system, user } = buildPrompt(scenario, field, lines);
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    let report: ModelReport | null = null;
    let usedModel = '';
    let lastError = '';
    for (const model of MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
            body: payload,
            signal: AbortSignal.timeout(TIMEOUT_MS),
          }
        );
        if (!res.ok) {
          lastError = `${model} 回應 ${res.status}`;
          console.warn('report model error', model, res.status, (await res.text()).slice(0, 200));
          continue;
        }
        const data = await res.json();
        const text: string | undefined = data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? '')
          .join('');
        if (!text) {
          lastError = `${model} 沒有回傳內容`;
          continue;
        }
        report = JSON.parse(text) as ModelReport;
        usedModel = model;
        break;
      } catch (error) {
        lastError = `${model}：${error instanceof Error ? error.message : 'error'}`;
        console.warn('report model failed', lastError);
      }
    }
    if (!report) {
      return new NextResponse(`評分模型目前忙碌，請稍後再試（${lastError}）`, { status: 503 });
    }
    return NextResponse.json(
      { model: usedModel, report },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error(error);
    return new NextResponse(error instanceof Error ? error.message : 'error', { status: 500 });
  }
}
