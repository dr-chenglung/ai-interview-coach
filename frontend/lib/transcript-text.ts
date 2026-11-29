/**
 * Clean up the speech-to-text output before it is saved.
 *
 * Gemini's transcripts put spaces between Chinese words or even between
 * characters ("老 师 好 , 我"), and the person's own speech often comes back in
 * Simplified Chinese. The saved transcript should read as normal Taiwan
 * Traditional Chinese.
 */

// CJK characters and full-width punctuation.
const CJK = '⺀-鿿　-〿＀-￯';
const SPACE_BETWEEN_CJK = new RegExp(`([${CJK}])\\s+(?=[${CJK}])`, 'g');
const HALF_PUNCT_NEAR_CJK = new RegExp(`([${CJK}])\\s*([,.!?;:])\\s*`, 'g');
const FULL_WIDTH: Record<string, string> = {
  ',': '，',
  '.': '。',
  '!': '！',
  '?': '？',
  ';': '；',
  ':': '：',
};

export function tidySpaces(text: string): string {
  return text
    .replace(HALF_PUNCT_NEAR_CJK, (_m, ch: string, p: string) => ch + FULL_WIDTH[p])
    .replace(SPACE_BETWEEN_CJK, '$1')
    .replace(SPACE_BETWEEN_CJK, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

type Convert = (text: string) => string;
let converter: Promise<Convert> | null = null;

/** Simplified to Taiwan Traditional (with Taiwan wording), loaded on first use. */
function getConverter(): Promise<Convert> {
  if (!converter) {
    converter = import('opencc-js/cn2t').then((OpenCC) =>
      OpenCC.Converter({ from: 'cn', to: 'twp' })
    );
  }
  return converter;
}

export async function toTaiwanText(text: string): Promise<string> {
  const tidy = tidySpaces(text);
  try {
    const convert = await getConverter();
    return convert(tidy);
  } catch {
    return tidy;
  }
}
