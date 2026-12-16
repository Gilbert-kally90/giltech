// Turns the item-bank seed file into Firestore documents.
// Same logic as scripts/lib/transform.mjs (used by the command-line import), for the in-app import.

interface SeedPart { prompt: string | null; interaction: string; options: { id: string; text: string }[]; key: string; key_text: string; points: number; key_source: string }
interface SeedItem {
  item_code: string; test: string; edia_name: string; instruction: string | null; stem: string; stimulus: string | null;
  parts: SeedPart[]; max_score: number; edia_tags: unknown; review_flags?: string[]; author?: string; key_status?: string;
}
interface SeedTest { code: string; name: string; edia_name: string; item_codes: string[]; max_score: number; intro_pages?: string[] }
export interface Seed { format?: string; author?: string; tests: SeedTest[]; items: SeedItem[]; background_questionnaire?: Record<string, unknown> }

export interface BankDoc { path: string; data: Record<string, unknown> }

export function checkSeed(x: unknown): Seed {
  const s = x as Seed;
  if (!s || !Array.isArray(s.tests) || !Array.isArray(s.items)) throw new Error('This is not an item-bank seed file.');
  for (const it of s.items) {
    if (!it.item_code || !Array.isArray(it.parts) || !it.parts.length) throw new Error(`Item ${it.item_code ?? '?'} is incomplete.`);
    for (const p of it.parts) {
      if (!p.options?.some(o => o.id === p.key)) throw new Error(`Item ${it.item_code}: the key "${p.key}" is not one of its options.`);
    }
  }
  for (const t of s.tests) {
    const missing = t.item_codes.filter(c => !s.items.some(i => i.item_code === c));
    if (missing.length) throw new Error(`Test ${t.code} lists items that are not in the file: ${missing.join(', ')}`);
  }
  return s;
}

export function bankDocs(seed: Seed, now = new Date().toISOString()): BankDoc[] {
  const out: BankDoc[] = [];
  for (const t of seed.tests) {
    out.push({ path: `tests/${t.code}`, data: {
      code: t.code, name: t.name, ediaName: t.edia_name, itemCodes: t.item_codes, maxScore: t.max_score,
      questionnaireId: (t.intro_pages || []).includes('Background questionnaire') ? 'background' : null,
      status: 'pilot', importedAt: now,
    } });
  }
  for (const it of seed.items) {
    const item = {
      itemCode: it.item_code, test: it.test, version: 1, status: 'pilot',
      author: it.author ?? seed.author ?? null, ediaName: it.edia_name,
      instruction: it.instruction ?? null, stem: it.stem,
      stimulus: it.stimulus ? { description: it.stimulus, mediaPath: `/items/${it.item_code}.png`, altText: it.stimulus } : null,
      parts: it.parts.map((p, i) => ({ partNo: i + 1, prompt: p.prompt ?? null, interaction: p.interaction, options: p.options, points: p.points })),
      maxScore: it.max_score, language: 'en',
      tags: { constructIds: [], grade: null, edia: it.edia_tags ?? null },
      importedAt: now,
    };
    out.push({ path: `items/${it.item_code}`, data: item });
    out.push({ path: `items/${it.item_code}/versions/1`, data: item });
    out.push({ path: `itemKeys/${it.item_code}`, data: {
      itemCode: it.item_code, version: 1,
      parts: it.parts.map((p, i) => ({ partNo: i + 1, key: p.key, keyText: p.key_text, points: p.points, keySource: p.key_source })),
      maxScore: it.max_score, keyStatus: it.key_status ?? null, reviewFlags: it.review_flags ?? [],
    } });
  }
  if (seed.background_questionnaire) {
    out.push({ path: 'questionnaires/background', data: { ...seed.background_questionnaire, importedAt: now } });
  }
  return out;
}
