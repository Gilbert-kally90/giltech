'use client';
// Setup check: shows the Firebase web settings this build of the site is using and tests
// the API key against Google. These values are public by design (they are in every page),
// so showing them is safe. Server secrets are never shown.
import { useState } from 'react';
import { configNotes, webConfig } from '../../lib/firebaseConfig';

const cfg = webConfig;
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
  const [server, setServer] = useState<string | null>(null);

  async function testKey() {
    setBusy(true); setResult(null);
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(cfg.apiKey.trim())}`);
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        // Google answers with the project number; the appId contains the same number.
        const pid = String(body.projectId ?? '');
        const projectNumber = cfg.appId.split(':')[1] ?? '';
        setResult(pid && pid !== cfg.projectId && pid !== projectNumber
          ? `The key works, but it belongs to another project (${pid}). Use the key from project ${cfg.projectId}.`
          : `The key works for project ${cfg.projectId}. Sign-in should work.`);
      } else {
        setResult(`Google rejected the key: ${body?.error?.message ?? res.status}. Copy the key again from Firebase > Project settings > General > Your apps > Config.`);
      }
    } catch {
      setResult('Could not reach Google. Check the internet connection.');
    } finally { setBusy(false); }
  }

  async function testServer() {
    setServer('Testing…');
    try {
      const r = await fetch('/api/setup-check', { cache: 'no-store' });
      const b = await r.json();
      setServer(Object.entries(b.checks as Record<string, string>).map(([k, v]) => `${k}: ${v}`).join('\n') + `\nFirestore from the server: ${b.firestore}`);
    } catch { setServer('Could not reach the server check.'); }
  }

  const rows = (Object.keys(cfg) as (keyof typeof cfg)[]).map(k => ({ k, v: cfg[k], p: problems(k, cfg[k]) }));
  return (
    <main style={{ font: '15px/1.5 system-ui, sans-serif', maxWidth: 760, margin: '24px auto', padding: 16 }}>
      <h1 style={{ fontSize: 22 }}>Setup check</h1>
      <p>Build: commit <b>{build.commit}</b> ({build.env}). These are the Firebase web settings this version of the site uses.</p>
      {configNotes.map(n => <p key={n} style={{ padding: 10, background: '#fff4e0', color: '#9a5b00', borderRadius: 8 }}>{n}</p>)}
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
      <h2 style={{ fontSize: 17, marginTop: 28 }}>Server settings</h2>
      <p>Used when learners join and when tests are scored. The private key is never shown.</p>
      <p><button onClick={testServer}
        style={{ font: 'inherit', fontWeight: 600, padding: '10px 18px', borderRadius: 8, border: 0, background: '#0f6e6a', color: '#fff' }}>
        Test the server settings</button></p>
      {server && <pre style={{ whiteSpace: 'pre-wrap', padding: 12, background: '#f4f6f8', borderRadius: 8, font: '14px/1.5 ui-monospace, monospace' }}>{server}</pre>}
      <p style={{ color: '#5b6876', fontSize: 13 }}>If you change a value in Vercel, redeploy with “Use existing Build Cache” switched off, then reload this page.</p>
    </main>
  );
}
