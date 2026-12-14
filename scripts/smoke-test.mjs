// Production smoke test for m.bizhelp.kr. Read-only GET checks only;
// never creates a lead/order. Exits 1 if any check fails.
const BASE = process.env.SMOKE_BASE_URL || 'https://m.bizhelp.kr';
const MIN_TEMPLATES = Number(process.env.SMOKE_MIN_TEMPLATES || 84);

const checks = [
  { path: '/', expect: ['템플릿 84종'], templates: true },
  { path: '/free', expect: [] },
  { path: '/home.css', expect: [] },
  { path: '/home.js', expect: [] },
  { path: '/templates/corp-tech/', expect: [] },
];

let failed = 0;
for (const c of checks) {
  const url = BASE + c.path;
  const t0 = Date.now();
  try {
    const res = await fetch(url, { redirect: 'follow' });
    const body = await res.text();
    const ms = Date.now() - t0;
    let ok = res.status === 200;
    const notes = [];
    for (const needle of c.expect) {
      if (!body.includes(needle)) { ok = false; notes.push(`missing "${needle}"`); }
    }
    if (c.templates) {
      const slugs = new Set([...body.matchAll(/\/templates\/([a-z0-9-]+)\//g)].map((m) => m[1]));
      notes.push(`template slugs=${slugs.size} (min ${MIN_TEMPLATES})`);
      if (slugs.size < MIN_TEMPLATES) ok = false;
    }
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${res.status} ${ms}ms ${url} ${notes.join(' ')}`);
    if (!ok) failed++;
  } catch (e) {
    console.log(`FAIL ERR ${Date.now() - t0}ms ${url} ${e.message}`);
    failed++;
  }
}
if (failed) { console.error(`smoke-test: ${failed} check(s) failed`); process.exit(1); }
console.log('smoke-test: all checks passed');
