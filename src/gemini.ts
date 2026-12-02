export interface SatFacts {
  name: string;
  norad: string;
  altKm: number;
  speedKms: number;
  inclinationDeg: number;
  periodMin: number;
}
export interface Turn {
  role: 'user' | 'model';
  text: string;
}

const KEY = import.meta.env.VITE_GEMINI_KEY as string | undefined;
const PRIMARY = (import.meta.env.VITE_GEMINI_MODEL as string | undefined) || 'gemini-3.8-flash';
// If the main model is overloaded (503), these are tried in order. Override with VITE_GEMINI_FALLBACK.
const FALLBACKS = (
  (import.meta.env.VITE_GEMINI_FALLBACK as string | undefined) || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const MODELS = [PRIMARY, ...FALLBACKS.filter((m) => m !== PRIMARY)];
export const geminiEnabled = !!KEY;

export async function askGemini(sat: SatFacts, history: Turn[], question: string): Promise<string> {
  if (!KEY) throw new Error('Missing VITE_GEMINI_KEY in .env');

  const system =
    `You are a friendly space-trivia guide inside a live satellite tracker. ` +
    `The user selected: ${sat.name} (NORAD ID ${sat.norad}). ` +
    `Live orbit data: altitude ${sat.altKm.toFixed(0)} km, speed ${sat.speedKms.toFixed(2)} km/s, ` +
    `inclination ${sat.inclinationDeg.toFixed(1)} deg, period ${sat.periodMin.toFixed(1)} min. ` +
    `Answer questions about this satellite: who built/operates it, launch, purpose, history, fun facts. ` +
    `Keep answers under 120 words. If you are not sure about a fact, say so instead of guessing. ` +
    `Never invent launch dates or numbers.`;

  const body = JSON.stringify({
    system_instruction: { parts: [{ text: system }] },
    contents: [...history, { role: 'user', text: question } as Turn].map((t) => ({
      role: t.role,
      parts: [{ text: t.text }],
    })),
    generationConfig: { maxOutputTokens: 1000 },
  });

  // Try each model in turn. Temporary errors (429/500/503) get one quick retry, then we move on.
  let res: Response | null = null;
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
          body,
        }
      );
      if (![429, 500, 503].includes(res.status)) break;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
    if (res && ![429, 500, 503].includes(res.status)) break; // success or a real error: stop trying
  }

  if (!res || !res.ok) {
    const detail = res ? (await res.text()).slice(0, 200) : '';
    throw new Error(`Gemini error ${res?.status ?? ''} ${detail}`);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '(no answer)';
}