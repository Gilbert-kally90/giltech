// Firebase web settings for the gilly-tech-513c3 project.
// These values are public by design: Firebase puts them in every page a visitor loads.
// Data is protected by the Firestore security rules, not by hiding these values.
// The NEXT_PUBLIC_FIREBASE_* variables in Vercel override them only if they look valid,
// so a mistyped variable can no longer break sign-in.

export const DEFAULT_WEB_CONFIG = {
  apiKey: 'AIzaSyDIF7zVqu7dwte6_EiByrrzjm53PpSQVWc',
  authDomain: 'gilly-tech-513c3.firebaseapp.com',
  projectId: 'gilly-tech-513c3',
  appId: '1:968781553221:web:e9219003662f324f334d2c',
};

type Key = keyof typeof DEFAULT_WEB_CONFIG;

const valid: Record<Key, (v: string) => boolean> = {
  apiKey: v => /^AIza[0-9A-Za-z_-]{35}$/.test(v),
  authDomain: v => /^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/.test(v),
  projectId: v => /^[a-z0-9-]{4,40}$/.test(v),
  appId: v => /^1:\d+:web:[0-9a-f]+$/.test(v),
};

// Each variable is read by its full name so Next.js can build its value into the page.
const fromEnv: Record<Key, string | undefined> = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const clean = (v?: string) => (v ?? '').trim().replace(/^["']|["',]$/g, '').trim();

export const configNotes: string[] = [];
export const webConfig: Record<Key, string> = { ...DEFAULT_WEB_CONFIG };
(Object.keys(DEFAULT_WEB_CONFIG) as Key[]).forEach(k => {
  const v = clean(fromEnv[k]);
  if (!v) return;
  if (valid[k](v)) webConfig[k] = v;
  else configNotes.push(`The Vercel value for ${k} (${JSON.stringify(fromEnv[k])}) is not valid, so the built-in value is used.`);
});
