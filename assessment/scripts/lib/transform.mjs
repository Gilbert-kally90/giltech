// Turns the seed file into Firestore documents.
// Kept separate from the database code so it can be tested without credentials.

export function buildDocs(seed, now = new Date().toISOString()) {
  const tests = seed.tests.map(t => ({
    id: t.code,
    data: {
      code: t.code,
      name: t.name,
      ediaName: t.edia_name,
      itemCodes: t.item_codes,
      maxScore: t.max_score,
      questionnaireId: (t.intro_pages || []).includes('Background questionnaire') ? 'background' : null,
      status: 'pilot',
      importedAt: now,
    },
  }));

  const items = [];
  const keys = [];
  for (const it of seed.items) {
    const parts = it.parts.map((p, i) => ({
      partNo: i + 1,
      prompt: p.prompt ?? null,
      interaction: p.interaction,           // single_choice | drag_to_target
      options: p.options,                   // [{id, text}]
      points: p.points,
    }));
    items.push({
      id: it.item_code,
      data: {
        itemCode: it.item_code,
        test: it.test,
        version: 1,
        status: 'pilot',
        author: it.author ?? seed.author ?? null,
        ediaName: it.edia_name,
        instruction: it.instruction ?? null,
        stem: it.stem,
        stimulus: it.stimulus
          ? { description: it.stimulus, mediaPath: `/items/${it.item_code}.png`, altText: it.stimulus }
          : null,
        parts,
        maxScore: it.max_score,
        language: 'en',
        tags: {
          constructIds: [],                 // fill in with framework sub-skills
          grade: null,                      // fill in; eDia tags say grade 4
          edia: it.edia_tags ?? null,
        },
        importedAt: now,
      },
    });
    keys.push({
      id: it.item_code,
      data: {
        itemCode: it.item_code,
        version: 1,
        parts: it.parts.map((p, i) => ({
          partNo: i + 1,
          key: p.key,
          keyText: p.key_text,
          points: p.points,
          keySource: p.key_source,
        })),
        maxScore: it.max_score,
        keyStatus: it.key_status ?? null,
        reviewFlags: it.review_flags ?? [],
      },
    });
  }

  const questionnaires = seed.background_questionnaire
    ? [{ id: 'background', data: { ...seed.background_questionnaire, importedAt: now } }]
    : [];

  return { tests, items, keys, questionnaires };
}
