// I52 (scenarios/import.md). Check for tools/8a-day.js: mapDay mapping and filter, and the single-page read.
// Run with node; exits 1 on failure.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failures++; console.log('FAIL ' + msg); } };
const J = o => JSON.stringify(o);

const src = fs.readFileSync(path.join(root, 'tools/8a-day.js'), 'utf8');
const ctx = vm.createContext({ console });   // no window: the file must not start the run
vm.runInContext(src, ctx);
const { mapDay } = vm.runInContext('({mapDay})', ctx);

const fixture = JSON.parse(fs.readFileSync(path.join(root, 'app/tests/fixtures/day/8a-ascents-sample.json'), 'utf8'));
const ascents = fixture.ascents;
const synthetic = fixture.synthetic;
const on = d => ascents.filter(a => a.date.slice(0, 10) === d);

// Output shape and order, 2026-12-11
const day = mapDay(ascents, '2026-12-11');
ok(day.source === '8a.nu' && day.date === '2026-12-11' && Array.isArray(day.routes), 'shape: source, date, routes');
ok(J(Object.keys(day)) === J(['source', 'date', 'routes']), 'shape: top-level keys in order');
ok(J(Object.keys(day.routes[0])) === J(['ascentId', 'grade', 'rope', 'result', 'repeat', 'name', 'wall', 'colour', 'tries', 'comment', 'gym', 'sector', 'colour2', 'setAt', 'rating', 'recommended', 'project', 'kind', 'exercise', 'wallId']), 'shape: route keys in order');
ok(J(day.routes.map(r => r.ascentId)) === J(on('2026-12-11').map(a => a.ascentId)), 'date filter keeps only that date, in API order');
ok(day.routes.length === 3, 'three ascents on 2026-12-11');

// Mapping per type
const one = (type, repeat) => mapDay([{ ascentId: 1, date: '2026-01-02T12:00:00+00:00', difficulty: '6A+', type, repeat, tries: 2, zlaggableName: 'N ', wall_name: 'W', color_1: '#fff' }], '2026-01-02').routes[0];
ok(J([one('os', false).rope, one('os', false).result]) === J(['lead', 'OS']), 'os -> lead, OS');
ok(J([one('f', false).rope, one('f', false).result]) === J(['lead', 'FL']), 'f -> lead, FL');
ok(J([one('rp', true).rope, one('rp', true).result]) === J(['lead', 'RP']), 'rp -> lead, RP');
ok(J([one('tr', true).rope, one('tr', true).result]) === J(['TR', 'RP']), 'tr repeat -> TR, RP');
ok(J([one('tr', false).rope, one('tr', false).result]) === J(['TR', null]), 'tr first -> TR, result null');
const r = one('os', false);
ok(r.grade === '6a+', 'grade lower-case');
ok(J([r.ascentId, r.repeat, r.name, r.wall, r.colour, r.tries]) === J([1, false, 'N ', 'W', '#fff', 2]), 'raw extras kept unchanged');

// wallId: the raw wall_id, so readers find the wall in the 8a map
{
  const w = mapDay([{ ascentId: 3, date: '2026-01-02T12:00:00+00:00', difficulty: '5a', type: 'os', repeat: false, wall_id: 2196 }], '2026-01-02').routes[0];
  ok(w.wallId === 2196, 'wallId is the raw wall_id');
  ok(mapDay(ascents, '2026-12-11').routes.every(r => 'wallId' in r), 'fixture: every route has the key wallId');
}

// Fixture rows
const d10 = mapDay(ascents, '2026-12-10').routes;
ok(d10.length === 5 && d10.every(x => x.rope === 'TR'), '2026-12-10: five top-rope routes');
ok(d10.filter(x => x.result === null).length === 2 && d10.filter(x => x.result === 'RP').length === 3, '2026-12-10: two without result, three RP');
ok(mapDay(ascents, '2026-12-09').routes.length === 0, 'date without ascents: empty routes');

// Extra fields (Change 2)
{
  const raw = { ascentId: 2, date: '2026-01-02T12:00:00+00:00', difficulty: '5a', type: 'os', repeat: false, tries: 1, zlaggableName: 'N', wall_name: 'W', color_1: '#111', comment: '  Nice one  ', cragName: 'Gym', gym_sector_name: 'Lead', color_2: '#222', set_at: '2026-01-01', rating: 3, recommended: 1 };
  const x = mapDay([raw], '2026-01-02').routes[0];
  ok(J([x.comment, x.gym, x.sector, x.colour2, x.setAt, x.rating, x.recommended]) === J(['Nice one', 'Gym', 'Lead', '#222', '2026-01-01', 3, true]), 'extra fields mapped, comment trimmed, recommended boolean');
  ok(mapDay([{ ...raw, comment: '   ' }], '2026-01-02').routes[0].comment === null, 'blank comment -> null');
  ok(mapDay([{ ...raw, comment: '' }], '2026-01-02').routes[0].comment === null, 'empty comment -> null');
  ok(mapDay([{ ...raw, recommended: undefined }], '2026-01-02').routes[0].recommended === false, 'missing recommended -> false');
  const all = mapDay(ascents, '2026-10-20').routes;
  ok(all.some(r => typeof r.comment === 'string' && r.comment.length > 0), 'fixture: a route with a comment');
  ok(mapDay(ascents, '2026-11-29').routes.some(r => r.colour2 !== null && r.colour2 !== undefined), 'fixture: a route with colour2');
  ok(mapDay(ascents, '2026-12-11').routes.every(r => r.comment === null && r.gym === 'Neoliet Heerlen'), 'fixture: empty comments are null, gym from cragName');
}

// Change 3: project ascents, warm-up and exercise comments
{
  const m = id => mapDay(synthetic, '2026-12-12').routes.find(r => r.ascentId === 900000 + id);
  ok(J([m(1).rope, m(1).result, m(1).project]) === J(['TR', 'attempt', true]), 'project tr -> TR, attempt');
  ok(J([m(2).rope, m(2).result, m(2).project]) === J(['lead', 'attempt', true]), 'project lead -> lead, attempt');
  ok(J([m(3).rope, m(3).result, m(3).repeat]) === J(['TR', 'attempt', true]), 'repeat project stays attempt');
  ok(m(4).project === false, 'project false by default');
  ok(J([m(4).kind, m(4).exercise, m(4).comment]) === J(['warmup', 'drill text', 'Warmup: drill text']), 'Warmup: prefix -> kind warmup, exercise, comment raw');
  ok(J([m(5).kind, m(5).exercise]) === J(['warmup', 'drill text']), 'warm-up : prefix with spaces');
  ok(J([m(6).kind, m(6).exercise]) === J(['ex', 'drill text']), 'Ex: prefix -> kind ex');
  ok(J([m(7).kind, m(7).exercise]) === J(['warmup', null]), 'Warmup: with no text -> exercise null');
  ok(J([m(8).kind, m(8).exercise]) === J(['warmup', 'Drill  Text']), 'case-insensitive prefix, exercise trimmed, text kept as is');
  ok(J([m(9).kind, m(9).exercise]) === J([null, null]), 'plain comment -> kind null, exercise null');
  ok(J([m(10).kind, m(10).exercise]) === J([null, null]), 'Exercise word without colon right after Ex is no prefix');
  ok(mapDay(ascents, '2026-12-11').routes.every(r => r.project === false && r.kind === null && r.exercise === null), 'fixture: HAR rows have project false, no kind');
  ok(src.includes('includeProjects=true') && !src.includes('includeProjects=false'), 'the URL asks for includeProjects=true');
}

// No paging: the script reads the newest page only.
ok(!/collectDay|MAX_PAGES/.test(src), 'no paging code in the script');
ok(src.includes('pageIndex=0') && src.includes('pageSize=50'), 'the URL asks for pageIndex=0 and pageSize=50');
ok(!/pageIndex=' *\+/.test(src), 'pageIndex is not built from a counter');

if (failures) { console.log(failures + ' check(s) failed'); process.exit(1); }
console.log('all checks passed');
