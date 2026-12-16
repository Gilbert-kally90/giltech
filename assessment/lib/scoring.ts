// Scoring used by /api/score. Pure function, no database access, so it is easy to test.

export interface KeyPart { partNo: number; key: string; keyText: string; points: number; keySource?: string }
export interface ItemKey { itemCode: string; version: number; parts: KeyPart[]; maxScore: number }
// answers: one selected option id per part, in part order (for drag items: one label id per target)
export interface ItemLog { answers?: (string | null)[]; reasoningText?: string | null }

export interface PartResult { partNo: number; answer: string | null; correct: boolean; points: number }
export interface ItemResult { score: number; max: number; parts: PartResult[] }

export function scoreAttempt(
  itemCodes: string[],
  keysByItem: Record<string, ItemKey>,
  answersByItem: Record<string, ItemLog>,
): { total: number; max: number; byItem: Record<string, ItemResult> } {
  const byItem: Record<string, ItemResult> = {};
  let total = 0;
  let max = 0;
  for (const code of itemCodes) {
    const k = keysByItem[code];
    if (!k) continue;
    const given = answersByItem[code]?.answers ?? [];
    const parts = k.parts.map((p, i) => {
      const answer = given[i] ?? null;
      const correct = answer === p.key;
      return { partNo: p.partNo, answer, correct, points: correct ? p.points : 0 };
    });
    const score = parts.reduce((s, p) => s + p.points, 0);
    byItem[code] = { score, max: k.maxScore, parts };
    total += score;
    max += k.maxScore;
  }
  return { total, max, byItem };
}
