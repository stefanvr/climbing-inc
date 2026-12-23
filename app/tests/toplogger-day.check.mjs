// I53 (scenarios/import.md). Check for tools/toplogger-day.js: mapDay rows, and main() with a fake fetch and fake storage.
// Run with node; exits 1 on failure.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failures++; console.log('FAIL ' + msg); } };
const J = o => JSON.stringify(o);

const src = fs.readFileSync(path.join(root, 'tools/toplogger-day.js'), 'utf8');
const ctx = vm.createContext({ console });   // no window: the file must not start the run
vm.runInContext(src, ctx);
const { mapDay, gradeText, main } = vm.runInContext('({mapDay, gradeText, main})', ctx);

const fixtureText = fs.readFileSync(path.join(root, 'app/tests/fixtures/day/toplogger-climblogs-sample.json'), 'utf8');
const fixture = JSON.parse(fixtureText);
ok(!/userId|eyJ|"token"/.test(fixtureText), 'fixture: no user id and no token');

// A synthetic try log, with overrides.
const log = (o = {}) => ({
  climbId: 'c1', climbType: 'route', tryIndex: 0, tickIndex: -1, ticked: false, tickType: 0, topped: false,
  lead: false, foreknowledge: false, comments: null, climbedAtDate: '2026-01-02',
  climb: { id: 'c1', name: 'N', grade: 600, climbType: 'route', holdColor: { color: '#FF0000', colorSecondary: null }, wall: { nameLoc: 'W' }, gym: { id: 'g1', name: 'Gym' } },
  ...o,
});
const withClimb = (o, c) => ({ ...log(o), climb: { ...log().climb, ...c } });

// S1: the 11 Dec sample
const day = mapDay(fixture.logs, '2026-12-11');
ok(J(Object.keys(day)) === J(['source', 'date', 'rows']), 'shape: top-level keys in order');
ok(day.source === 'toplogger' && day.date === '2026-12-11' && day.rows.length === 5, 'shape: source, date, five rows');
ok(J(Object.keys(day.rows[0])) === J(['date', 'source', 'source_id', 'kind', 'grade', 'rope', 'result', 'repeat', 'tries', 'name', 'wall', 'colour', 'colour2', 'comment', 'gym', 'gym_id', 'extra']), 'shape: row keys in order');
ok(J(Object.keys(day.rows[0].extra)) === J(['grade_value', 'tick_type', 'foreknowledge']), 'shape: extra keys in order');
ok(J(day.rows.map(r => [r.name, r.grade, r.result])) === J([['Series k', '6a', 'flash'], ['Series L', '5b', 'flash'], ['Series I', '5a', 'onsight'], ['Series B', '6a', 'attempt'], ['Series A', '6a+', 'attempt']]), 'S1: five rows with grade and result, in API order');
ok(day.rows.every(r => r.tries === 1 && r.source === 'toplogger' && r.date === '2026-12-11' && r.kind === 'route' && r.gym === 'Neoliet Heerlen' && r.rope === 'top_rope'), 'S1: tries 1, source, date, route, gym, rope top_rope');
ok(day.rows[0].colour === '#00FFFF' && day.rows[0].wall === 'De Holle-Bolle Regio', 'the wall is the raw wall name');
ok(day.rows.every(r => r.repeat === false && r.comment === null), 'sample: no repeat, no comment');
ok(mapDay(fixture.logs, '2026-12-10').rows.length === 0, 'date filter: other date gives no rows');

// S2: two try logs of one climb, one row
{
  const d = mapDay([log({ tryIndex: 0 }), log({ tryIndex: 1, ticked: true, topped: true, tickType: 1, tickIndex: 0 })], '2026-01-02');
  ok(d.rows.length === 1 && d.rows[0].result === 'redpoint' && d.rows[0].tries === 2 && d.rows[0].extra.tick_type === 1, 'S2: one row, redpoint, tries 2');
  const d2 = mapDay([log({ tryIndex: 0 }), log({ tryIndex: 1 })], '2026-01-02');
  ok(d2.rows.length === 1 && d2.rows[0].result === 'attempt' && d2.rows[0].tries === 2, 'two failed tries: attempt, tries 2');
  const d3 = mapDay([log(), withClimb({ climbId: 'c2' }, { id: 'c2', name: 'Other' })], '2026-01-02');
  ok(d3.rows.length === 2 && d3.rows[1].name === 'Other' && d3.rows[0].source_id === 'c1', 'two climbs: two rows in order of first try');
  const d4 = mapDay([log({ ticked: true, topped: true, tickType: 2, tickIndex: 0 }), log({ tryIndex: 1, ticked: true, topped: true, tickType: 3, tickIndex: 1 })], '2026-01-02');
  ok(d4.rows[0].result === 'onsight' && d4.rows[0].extra.tick_type === 3, 'best result wins: onsight above flash');
  const d5 = mapDay([log({ topped: true, ticked: false })], '2026-01-02');
  ok(d5.rows[0].result === 'attempt', 'P8: topped but not ticked is an attempt');
  const d6 = mapDay([log({ ticked: true, topped: true, tickType: 2, tickIndex: 1 })], '2026-01-02');
  ok(d6.rows[0].repeat === true, 'tickIndex above 0 marks a repeat');
  ok(mapDay([log({ ticked: true, topped: true, tickType: 2, tickIndex: 0 })], '2026-01-02').rows[0].repeat === false, 'tickIndex 0 is no repeat');
}

// S3: rope from lead
{
  const a = mapDay([log({ lead: false })], '2026-01-02').rows[0];
  const b = mapDay([log({ lead: true })], '2026-01-02').rows[0];
  ok(J([a.rope, b.rope]) === J(['top_rope', 'lead']), 'S3: lead false is top_rope, lead true is lead');
}

// S4: grades
ok(J([gradeText(500), gradeText(617), gradeText(433), gradeText(300), gradeText(333), gradeText(400), gradeText(800), gradeText(650), gradeText(583)]) === J(['5a', '6a+', '4+', '3', '3+', '4', '8a', '6b+', '5c+']), 'S4: grade table');
{
  const x = mapDay([withClimb({}, { grade: 999 })], '2026-01-02').rows[0];
  ok(x.grade === null && x.extra.grade_value === 999, 'S4: unknown value gives grade null, grade_value 999');
  ok(mapDay([withClimb({}, { grade: 617 })], '2026-01-02').rows[0].extra.grade_value === 617, 'grade_value kept');
}

// S5: colour
{
  const x = mapDay([withClimb({}, { holdColor: { color: '#e60000ff', colorSecondary: '#00ff00' } })], '2026-01-02').rows[0];
  ok(J([x.colour, x.colour2]) === J(['#E60000', '#00FF00']), 'S5: colour upper case, 6 digits');
  const y = mapDay([withClimb({}, { holdColor: null })], '2026-01-02').rows[0];
  ok(J([y.colour, y.colour2]) === J([null, null]), 'no hold colour gives null');
  ok(mapDay([withClimb({}, { holdColor: { color: 'red', colorSecondary: null } })], '2026-01-02').rows[0].colour === 'RED', 'another form is upper-cased');
}

// S6: boulders are rows of kind boulder
{
  const b = withClimb({ climbType: 'boulder', climbedAtDate: '2026-08-13' }, { climbType: 'boulder', grade: 550 });
  const d = mapDay([b], '2026-08-13');
  ok(d.rows.length === 1 && d.rows[0].kind === 'boulder' && d.rows[0].grade === '5b+' && d.rows[0].source === 'toplogger', 'S6: a boulder is a row of kind boulder');
  const bl = mapDay([{ ...b, lead: true }, { ...b, lead: false, tryIndex: 1 }], '2026-08-13').rows[0];
  ok(bl.rope === null, 'S6: a boulder has rope null');
  ok(mapDay([log()], '2026-01-02').rows[0].rope === 'top_rope' && mapDay([log()], '2026-01-02').rows[0].kind === 'route', 'S6: a route keeps its rope and kind');
}

// S7: the comment stays raw
{
  const m = c => mapDay([log({ comments: c })], '2026-01-02').rows[0];
  ok(m('Warmup: free').comment === 'Warmup: free', 'S7: a Warmup: comment stays raw');
  ok(m('   ').comment === null && m('  nice , x ').comment === '  nice , x ', 'the comment is not trimmed or changed, blank is null');
  ok(!('exercise' in m('Ex: x')), 'no exercise field');
}

// Fake TopLogger: fetch and storage
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sig-TOKEN-1';
const USER = 'USERID-9z8y7x';
const DAYS = [
  { date: '2026-12-14', gym: { id: 'gF', name: 'Future' } },
  { date: '2026-12-13', gym: { id: 'gT', name: 'Today' } },
  { date: '2026-12-11', gym: { id: '31xcxtshxmhjvigewfuc3', name: 'Neoliet Heerlen' } },
  { date: '2026-08-20', gym: { id: 'g2', name: 'National Climbing Center' } },
  { date: '2026-08-18', gym: { id: 'g3', name: 'Neoliet Utrecht' } },
  { date: '2026-08-13', gym: { id: 'g4', name: 'Beest Boulders' } },
  { date: '2026-08-12', gym: { id: 'g5', name: 'Climbing Center Amsterdam' } },
];
const logsFor = (gymId, date, type) => {
  if (date === '2026-12-11') return type === 'route' ? fixture.logs : [];
  if (gymId === 'g4') return type === 'boulder' ? [withClimb({ climbType: 'boulder', climbedAtDate: date }, { climbType: 'boulder', gym: { id: gymId, name: 'B' } })] : [];
  return type === 'route' ? [log({ climbedAtDate: date, climb: { ...log().climb, gym: { id: gymId, name: 'G' } } })] : [];
};
function makeFake({ status = 200, auth = true, errors = null, perPage = 3 } = {}) {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (status !== 200) return { ok: false, status, json: async () => ({}) };
    const ops = JSON.parse(init.body);
    const res = ops.map(op => {
      if (errors) return { errors };
      if (op.operationName === 'userMe') return { data: { userMe: { id: USER } } };
      if (op.operationName === 'climbDays') {
        const p = op.variables.pagination;
        const pp = Math.min(p.perPage, perPage);   // the server caps the page size
        const data = DAYS.slice((p.page - 1) * pp, p.page * pp).map((d, i) => ({ id: 'd' + i, statsAtDate: d.date + 'T00:00:00.000Z', gym: d.gym }));
        return { data: { climbDaysPaginated: { pagination: { total: DAYS.length, page: p.page, perPage: pp }, data } } };
      }
      if (op.operationName === 'climbLogs') {
        const v = op.variables;
        const data = logsFor(v.gymId, v.climbedAtDate, v.climbType);
        return { data: { climbLogs: { pagination: { total: data.length, page: 1, perPage: 300 }, data } } };
      }
      return { errors: [{ message: 'unknown ' + op.operationName }] };
    });
    return { ok: true, status: 200, json: async () => res };
  };
  const store = auth ? { 'tl-auth': JSON.stringify({ access: { token: TOKEN }, refresh: { token: 'REFRESH' } }) } : {};
  const storage = { getItem: k => (k in store ? store[k] : null) };
  const out = { copied: null, alerts: [], prompts: [] };
  const env = (answer) => ({
    fetch: fakeFetch, storage, today: () => '2026-12-13',
    ask: (q, def) => { out.prompts.push([q, def]); return answer; },
    copy: async t => { out.copied = t; }, alert: m => out.alerts.push(m), showOutput: t => { out.copied = t; },
  });
  return { calls, env, out };
}

// One date
{
  const f = makeFake();
  await main(f.env(' 2026-12-11 '));
  const o = JSON.parse(f.out.copied);
  ok(o.source === 'toplogger' && o.date === '2026-12-11' && o.rows.length === 5, 'one date: day data of 11 Dec');
  ok(f.out.alerts[0] === '5 climbs of 2026-12-11 copied; 0 without result.', 'one date: message');
  ok(f.out.prompts[0][1] === '2026-12-13', 'the date prompt shows today');
  const g = makeFake();
  await main(g.env('2026-12-14'));
  ok(JSON.parse(g.out.copied).rows.length === 1, 'a date after today runs too (one day, one row)');
  const h = makeFake();
  await main(h.env('2026-07-01'));
  ok(JSON.parse(h.out.copied).rows.length === 0 && h.out.alerts[0] === '0 climbs of 2026-07-01 copied; 0 without result.', 'a date without a day gives no rows');
  const c = makeFake();
  await main(c.env(null));
  ok(c.out.copied === null && c.out.alerts.length === 0 && c.calls.length === 0, 'cancel: nothing copied, nothing fetched');
  const b = makeFake();
  await main(b.env('yesterday'));
  ok(b.out.copied === null && b.out.alerts[0] === 'Not a date: yesterday' && b.calls.length === 0, 'not a date: message, nothing fetched');
}

// Request shape
{
  const f = makeFake();
  await main(f.env('2026-12-11'));
  ok(f.calls.every(c => c.url === '/graphql' && c.init.method === 'POST' && Array.isArray(JSON.parse(c.init.body)) && c.init.headers.authorization === 'Bearer ' + TOKEN), 'requests: POST /graphql, array body, Bearer token');
  const names = f.calls.map(c => JSON.parse(c.init.body)[0].operationName);
  ok(names[0] === 'userMe' && names.includes('climbDays') && names.filter(n => n === 'climbLogs').length === 2, 'requests: userMe, climbDays, climbLogs for route and boulder');
  const types = f.calls.map(c => JSON.parse(c.init.body)[0]).filter(o => o.operationName === 'climbLogs').map(o => o.variables.climbType).sort();
  ok(J(types) === J(['boulder', 'route']), 'requests: both climb types');
}

// S9: no token and no user id in the output
{
  const g = makeFake();
  await main(g.env('2026-12-11'));
  const text = g.out.copied + g.out.alerts.join();
  ok(!text.includes(TOKEN) && !text.includes('sig-TOKEN') && !text.includes('REFRESH') && !text.includes(USER) && !/userId|Bearer|eyJ/.test(text), 'S9: output holds no token and no user id');
}

// S10: expired token
{
  const f = makeFake({ status: 401 });
  await main(f.env('2026-12-11'));
  ok(f.out.copied === null && f.out.alerts.length === 1 && f.out.alerts[0] === 'Sign in to TopLogger again, then retry.', 'S10: HTTP 401 gives the sign-in message, copies nothing');
  const g = makeFake({ errors: [{ message: 'no', extensions: { code: 'UNAUTHENTICATED' } }] });
  await main(g.env('2026-12-11'));
  ok(g.out.copied === null && g.out.alerts[0] === 'Sign in to TopLogger again, then retry.', 'S10: UNAUTHENTICATED error gives the sign-in message');
  const h = makeFake({ auth: false });
  await main(h.env('2026-12-11'));
  ok(h.out.copied === null && h.out.alerts[0] === 'Sign in to TopLogger again, then retry.' && h.calls.length === 0, 'S10: no stored login gives the sign-in message, no request');
  const i = makeFake({ status: 500 });
  await main(i.env('2026-12-11'));
  ok(i.out.copied === null && i.out.alerts[0] === 'TopLogger fetch failed: HTTP 500', 'other failure: message with the status');
  const j = makeFake({ errors: [{ message: 'boom' }] });
  await main(j.env('2026-12-11'));
  ok(j.out.copied === null && j.out.alerts[0] === 'TopLogger fetch failed: boom', 'GraphQL error: message with the text');
}

// Days paging: three per page still finds the day on the last page
{
  const f = makeFake();
  await main(f.env('2026-08-12'));
  const pages = f.calls.map(c => JSON.parse(c.init.body)[0]).filter(o => o.operationName === 'climbDays').map(o => o.variables.pagination.page);
  ok(J(pages) === J([1, 2, 3]) && JSON.parse(f.out.copied).rows.length === 1, 'days are read page by page until the total is reached (3 per page, 7 days)');
}

// The file does not start by itself outside a browser
ok(typeof main === 'function', 'main exists');
ok(!/includeProjects|8a\.nu/.test(src), 'no 8a.nu code in the script');
ok(!/'all'|before:/.test(src), 'no all-days mode');

if (failures) { console.log(failures + ' check(s) failed'); process.exit(1); }
console.log('all checks passed');
