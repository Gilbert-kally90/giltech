'use client';
// Setup check: shows the Firebase web settings this build of the site is using and tests
// the API key against Google. These values are public by design (they are in every page),
// so showing them is safe. Server secrets are never shown.
import { useState } from 'react';

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};
const build = {
  commit: (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || 'unknown',
  env: process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'unknown',
};

function problems(name: string, v: string): string[] {
  const out: string[] = [];
  if (!v) return ['missing (not set when the site was built)'];
  if (v !== v.trim()) out.push('has a space or line break at the start or end');
  if (/["',]/.test(v)) out.push('contains a quote mark or comma');
  if (name === 'apiKey' && (!v.trim().startsWith('AIza') || v.trim().length !== 39)) out.push(`should start with AIza and be 39 characters (it is ${v.trim().length})`);
  if (name === 'authDomain' && !/\.(firebaseapp\.com|web\.app)$/.test(v.trim())) out.push('should end with .firebaseapp.com');
  if (name === 'appId' && !/^1:\d+:web:[0-9a-f]+$/.test(v.trim())) out.push('should look like 1:123456789:web:abc123');
  return out;
}

export default function SetupCheck() {
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function testKey() {
    setBusy(true); setResult(null);
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(cfg.apiKey.trim())}`);
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        const pid = body.projectId as string | undefined;
        setResult(pid && pid !== cfg.projectId.trim()
          ? `The key works, but it belongs to project "${pid}", not "${cfg.projectId}". Use the key from the right project.`
          : `The key works for project "${pid ?? cfg.projectId}". Sign-in should work.`);
      } else {
        setResult(`Google rejected the key: ${body?.error?.message ?? res.status}. Copy the key again from Firebase > Project settings > General > Your apps > Config.`);
      }
    } catch {
      setResult('Could not reach Google. Check the internet connection.');
    } finally { setBusy(false); }
  }

  const rows = (Object.keys(cfg) as (keyof typeof cfg)[]).map(k => ({ k, v: cfg[k], p: problems(k, cfg[k]) }));
  return (
    <main style={{ font: '15px/1.5 system-ui, sans-serif', maxWidth: 760, margin: '24px auto', padding: 16 }}>
      <h1 style={{ fontSize: 22 }}>Setup check</h1>
      <p>Build: commit <b>{build.commit}</b> ({build.env}). These are the Firebase web settings built into this version of the site.</p>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <tbody>
          {rows.map(r => (
            <tr key={r.k} style={{ borderBottom: '1px solid #ddd' }}>
              <td style={{ padding: 8, fontWeight: 600, verticalAlign: 'top' }}>{r.k}</td>
              <td style={{ padding: 8, fontFamily: 'ui-monospace, monospace', wordBreak: 'break-all' }}>
                {r.v ? JSON.stringify(r.v) : '—'}
                <div style={{ fontFamily: 'system-ui', color: r.p.length ? '#a1261b' : '#0f6e6a' }}>{r.p.length ? r.p.join('; ') : 'looks right'}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><button onClick={testKey} disabled={busy || !cfg.apiKey}
        style={{ font: 'inherit', fontWeight: 600, padding: '10px 18px', borderRadius: 8, border: 0, background: '#0f6e6a', color: '#fff' }}>
        {busy ? 'Testing…' : 'Test the API key with Google'}</button></p>
      {result && <p style={{ padding: 12, background: '#f4f6f8', borderRadius: 8 }}>{result}</p>}
      <p style={{ color: '#5b6876', fontSize: 13 }}>If you change a value in Vercel, redeploy with “Use existing Build Cache” switched off, then reload this page.</p>
    </main>
  );
}
