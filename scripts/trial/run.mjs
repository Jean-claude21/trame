/* global crypto, FormData, File */
// Says each phrase to a running Trame, with its real AI, on accounts made for it:
//   TRAME_TRIAL_URL=http://127.0.0.1:8787 TRAME_TRIAL_ORIGIN=http://localhost:3000 node scripts/trial/run.mjs [n n …]
// It costs what the AI costs: run it when the instructions, the tools or the skills change.
import { readFileSync } from 'node:fs';
import { PHRASES } from './phrases.mjs';

const URL_ = process.env.TRAME_TRIAL_URL ?? 'http://127.0.0.1:8787';
const origin = process.env.TRAME_TRIAL_ORIGIN ?? 'http://localhost:3000';
const TOGETHER = Number(process.env.TRAME_TRIAL_TOGETHER ?? 6);
const only = process.argv.slice(2).map(Number);
const wanted = only.length
  ? new Set(PHRASES.filter((p) => only.includes(p.n)).map((p) => p.group))
  : null;

async function person() {
  const password = `trial-${crypto.randomUUID()}`;
  let cookie = '';
  const ask = async (method, path, body, raw) => {
    const r = await fetch(URL_ + path, {
      method,
      headers: {
        origin,
        cookie,
        ...(raw ? { 'x-trame-upload': '1' } : { 'content-type': 'application/json' }),
      },
      ...(body ? { body: raw ? body : JSON.stringify(body) } : {}),
    });
    const set = r.headers.getSetCookie().map((c) => c.split(';')[0]);
    if (set.length) cookie = set.join('; ');
    return r;
  };
  const json = async (...a) => (await ask(...a)).json();
  await ask('POST', '/auth/sign-up', {
    email: `trial-${crypto.randomUUID()}@example.com`,
    password,
    confirm: password,
    terms: true,
    locale: 'fr',
  });
  const space = (await json('GET', '/v1/spaces')).spaces[0].id;
  return { ask, json, space, at: `/v1/spaces/${space}` };
}

const text = (key, label) => ({ key, label, kind: 'text' });
const money = (key, label) => ({ key, label, kind: 'money', currency: 'EUR' });
/** A space someone uses: accounts that count, appointments, people. */
async function furnish(p, bare) {
  const change = async (ops) => {
    const r = await p.json('POST', `${p.at}/changes`, { ops });
    if (!r.effects) throw new Error(JSON.stringify(r));
    return r.effects.map((e) => e.id);
  };
  const [app, accounts, kinds] = await change([
    { op: 'app.create', app: { name: 'Finances' } },
    {
      op: 'type.create',
      appOp: 0,
      type: { name: 'Comptes', fields: [text('title', 'Nom'), money('start', 'Solde initial')] },
    },
    { op: 'type.create', appOp: 0, type: { name: 'Catégories', fields: [text('title', 'Nom')] } },
    {
      op: 'type.create',
      type: {
        name: 'Rendez-vous',
        fields: [
          text('title', 'Objet'),
          { key: 'when', label: 'Quand', kind: 'date', time: true, required: true },
        ],
      },
    },
    {
      op: 'type.create',
      type: {
        name: 'Contacts',
        fields: [text('title', 'Nom'), text('phone', 'Téléphone'), text('mail', 'E-mail')],
      },
    },
  ]);
  const link = (key, label, target) => ({ key, label, kind: 'link', target });
  const [moves] = await change([
    {
      op: 'type.create',
      type: {
        name: 'Mouvements',
        appId: app,
        fields: [
          text('title', 'Libellé'),
          { key: 'date', label: 'Date', kind: 'date' },
          money('amount', 'Montant'),
          link('from', 'Compte source', accounts),
          link('to', 'Compte destination', accounts),
          link('cat', 'Catégorie', kinds),
        ],
      },
    },
  ]);
  const held = [
    { op: 'entry.create', type: accounts, values: { title: 'Revolut', start: 100 } },
    { op: 'entry.create', type: accounts, values: { title: 'Livret', start: 500 } },
    { op: 'entry.create', type: kinds, values: { title: 'Courses' } },
    { op: 'entry.create', type: kinds, values: { title: 'Santé' } },
  ];
  // The same app as made without care: nothing adds the amounts up.
  if (bare) return void (await change(held));
  const sum = (key, label, from) => ({
    key,
    label,
    kind: 'rollup',
    from: { type: moves, link: from },
    op: 'sum',
    of: 'amount',
  });
  await change([
    {
      op: 'type.update',
      type: accounts,
      values: {
        fields: [
          text('title', 'Nom'),
          money('start', 'Solde initial'),
          sum('in', 'Entrées', 'to'),
          sum('out', 'Sorties', 'from'),
          { key: 'now', label: 'Solde', kind: 'formula', expr: 'start + in - out' },
        ],
      },
    },
    ...held,
  ]);
}

async function group(phrases) {
  const p = await person();
  await furnish(p, phrases[0].bare);
  const seen = new Set((await p.json('GET', `${p.at}/changes`)).changes.map((c) => c.id));
  let talk;
  const out = [];
  for (const phrase of phrases) {
    const began = Date.now();
    if (phrase.fresh) talk = undefined;
    try {
      const last = (await p.json('GET', `${p.at}/changes?state=proposed`)).changes[0];
      if (phrase.refuse && last) await p.json('POST', `${p.at}/changes/${last.id}/refuse`, {});
      let files = [];
      if (phrase.file) {
        const form = new FormData();
        const png = readFileSync(new URL('./card.png', import.meta.url));
        form.set('file', new File([png], 'card.png', { type: 'image/png' }));
        files = [await p.json('POST', `${p.at}/talk/files`, form, true)];
      }
      for (const words of phrase.notes ?? []) {
        const { types } = await p.json('GET', `${p.at}/structure`);
        const notes = types.find((t) => t.name === 'Notes');
        const field = notes.fields.find((f) => f.long) ?? notes.fields[0];
        const made = await p.json('POST', `${p.at}/changes`, {
          ops: [{ op: 'entry.create', type: notes.id, values: { [field.key]: words } }],
        });
        seen.add(made.id);
      }
      let said = '';
      const shown = [];
      if (phrase.accept) {
        const r = await p.json('POST', `${p.at}/changes/${last.id}/accept`, {});
        if (r.error) throw new Error(`accept: ${JSON.stringify(r.error)}`);
      } else {
        const r = await p.ask('POST', `${p.at}/talk`, {
          text: phrase.say,
          timeZone: 'Europe/Paris',
          ...(talk ? { talk } : {}),
          ...(files.length ? { files } : {}),
        });
        for (const line of (await r.text()).split('\n')) {
          if (!line.startsWith('data:')) continue;
          const e = JSON.parse(line.slice(5));
          if (e.type === 'talk') talk = e.id;
          if (e.type === 'text') said += e.delta;
          if (e.type === 'step' && said) said += '\n';
          if (e.type === 'shown') shown.push(e.shown);
          if (e.type === 'error') throw new Error(`talk: ${e.code}`);
        }
      }
      const [{ types }, { entries }, { changes }, { routines }, { habits }] = await Promise.all([
        p.json('GET', `${p.at}/structure`),
        p.json('GET', `${p.at}/entries?limit=200`),
        p.json('GET', `${p.at}/changes`),
        p.json('GET', `${p.at}/routines`),
        p.json('GET', `${p.at}/habits`),
      ]);
      const fresh = changes.filter((c) => !seen.has(c.id));
      for (const c of fresh) seen.add(c.id);
      const proposals = fresh.filter((c) => c.state === 'proposed');
      const ops = proposals.flatMap((c) => c.ops);
      const entriesOf = (name) =>
        entries.filter((e) => e.typeId === types.find((t) => t.name === name)?.id);
      const seenNow = {
        text: said,
        shown,
        changes: fresh,
        proposals,
        routines,
        habits: habits.map((h) => h.text),
        all: entries,
        ops: JSON.stringify(fresh.flatMap((c) => c.ops)),
        entries: entriesOf,
        show: (name) => JSON.stringify(entriesOf(name).map((e) => e.values)).slice(0, 300),
        proposed: (op) => ops.some((o) => o.op === op),
        count: (op) => ops.filter((o) => o.op === op).length,
      };
      const wrong = phrase.want.map((w) => w(seenNow)).filter((r) => r !== true);
      out.push({ phrase, said, wrong, ms: Date.now() - began, seen: seenNow });
    } catch (error) {
      out.push({ phrase, said: '', wrong: [String(error)], ms: Date.now() - began });
    }
  }
  return out;
}

const groups = [...new Set(PHRASES.map((p) => p.group))].filter((g) => !wanted || wanted.has(g));
const results = [];
await Promise.all(
  Array.from({ length: Math.min(TOGETHER, groups.length) }, async () => {
    for (let g = groups.shift(); g; g = groups.shift())
      results.push(...(await group(PHRASES.filter((p) => p.group === g))));
  }),
);
results.sort((a, b) => a.phrase.n - b.phrase.n);
for (const r of results) {
  const say = r.phrase.say ?? (r.phrase.accept ? '(yes)' : '');
  console.log(
    `${r.wrong.length ? 'FAIL' : 'ok  '} ${String(r.phrase.n).padStart(2)} ${say.slice(0, 80)} (${(r.ms / 1000).toFixed(1)} s)`,
  );
  if (r.wrong.length || process.env.TRAME_TRIAL_ALL) {
    for (const w of r.wrong) console.log(`       ✗ ${w}`);
    console.log(`       → ${r.said.replace(/\s+/g, ' ').slice(0, 500)}`);
    if (r.wrong.length) console.log(`       ops ${r.seen?.ops ?? ''}`.slice(0, 900));
  }
}
const good = results.filter((r) => !r.wrong.length).length;
console.log(`\n${good} of ${results.length}`);
process.exitCode = good === results.length ? 0 : 1;
