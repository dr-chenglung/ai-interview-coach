/**
 * Interview scenarios shown on the start page. Keep the keys and minute
 * options in sync with agent/scenarios.py (the agent checks them again).
 */
export type ScenarioKey = 'admission' | 'job';

export interface ScenarioInfo {
  key: ScenarioKey;
  title: string;
  description: string;
  interviewer: string;
  fieldLabel: string;
  fieldPlaceholder: string;
  minuteOptions: number[];
  defaultMinutes: number;
}

export const SCENARIOS: ScenarioInfo[] = [
  {
    key: 'admission',
    title: '入學口試',
    description: '自我介紹約一分鐘，再回答兩到三個問題。題目都是一般性的問題，不針對特定學校。',
    interviewer: '口試委員',
    fieldLabel: '想讀的科系或領域',
    fieldPlaceholder: '例如：資訊工程、餐旅管理、護理',
    minuteOptions: [3, 5],
    defaultMinutes: 5,
  },
  {
    key: 'job',
    title: '求職面試',
    description: '由資深 HR 主管沈經理面試：自我介紹、經歷與情境問題，最後可以反問。',
    interviewer: '沈經理',
    fieldLabel: '應徵的職位',
    fieldPlaceholder: '例如：前端工程師、行銷企劃、門市儲備幹部',
    minuteOptions: [10, 15, 20],
    defaultMinutes: 15,
  },
];

export function getScenario(key: string | undefined): ScenarioInfo {
  return SCENARIOS.find((s) => s.key === key) ?? SCENARIOS[0];
}

/** What the person chose on the start page. Sent to the agent as metadata. */
export interface InterviewSettings {
  scenario: ScenarioKey;
  field: string;
  minutes: number;
  camera: boolean;
  record: boolean;
}

export const FIELD_MAX_LENGTH = 40;
