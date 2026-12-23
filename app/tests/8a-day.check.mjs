// I52 (scenarios/import.md). Check for tools/8a-day.js: mapDay rows and filter, and the single-page read.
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
const { mapDay, rowOf } = vm.runInContext('({mapDay, rowOf})', ctx);

const fixture = JSON.parse(fs.readFileSync(path.join(root, 'app/tests/fixtures/day/8a-ascents-sample.json'), 'utf8'));
const ascents = fixture.ascents;
const synthetic = fixture.synthetic;
const on = d => ascents.filter(a => a.date.slice(0, 10) === d);

// Output shape and order, 2026-12-11: the rows hold the newest ascent id first
const day = mapDay(ascents, '2026-12-11');
ok(J(Object.keys(day)) === J(['source', 'date', 'rows']), 'shape: source, date, rows');
ok(day.source === '8a.nu' && day.date === '2026-12-11', 'shape: source and date');
ok(J(Object.keys(day.rows[0])) === J(['date', 'source', 'source_id', 'kind', 'grade', 'rope', 'result', 'repeat', 'tries', 'name', 'wall', 'colour', 'colour2', 'comment', 'gym', 'gym_id', 'extra']), 'shape: row keys in order');
ok(J(Object.keys(day.rows[0].extra)) === J(['sector', 'set_at', 'rating', 'recommended', 'project', 'wall_id', 'zlaggable_id']), 'shape: extra keys in order');
ok(day.rows.length === 3 && day.rows.every(r => r.date === '2026-12-11' && r.source === '8a.nu' && r.kind === 'route'), 'three route rows on 2026-12-11');
ok(J(day.rows.map(r => r.source_id)) === J(on('2026-12-11').map(a => String(a.ascentId)).sort((a, b) => Number(b) - Number(a))), 'date filter keeps only that date, newest ascent id first');
ok(day.rows.every(r => typeof r.source_id === 'string'), 'source_id is a string');

// Mapping per type
const one = (type, repeat, more = {}) => rowOf({ ascentId: 1, date: '2026-01-02T12:00:00+00:00', difficulty: '6A+', type, repeat, tries: 2, zlaggableName: 'N ', wall_name: 'W', color_1: '#fff', ...more });
ok(J([one('os', false).rope, one('os', false).result]) === J(['lead', 'onsight']), 'os -> lead, onsight');
ok(J([one('f', false).rope, one('f', false).result]) === J(['lead', 'flash']), 'f -> lead, flash');
ok(J([one('rp', true).rope, one('rp', true).result]) === J(['lead', 'redpoint']), 'rp -> lead, redpoint');
ok(J([one('go', false).rope, one('go', false).result]) === J(['lead', 'attempt']), 'go -> lead, attempt');
ok(J([one('tr', true).rope, one('tr', true).result]) === J(['top_rope', 'redpoint']), 'tr repeat -> top_rope, redpoint');
ok(J([one('tr', false).rope, one('tr', false).result]) === J(['top_rope', null]), 'tr first -> top_rope, result null');
const r = one('os', false);
ok(r.grade === '6a+', 'grade lower-case');
ok(J([r.source_id, r.repeat, r.name, r.wall, r.colour, r.tries]) === J(['1', false, 'N ', 'W', '#FFF', 2]), 'raw values kept, colour upper-case');
ok(one('os', false, { tries: undefined }).tries === null, 'no tries -> null');

// The name, the gym id and the extra values
{
  const x = one('os', false, { zlaggableName: 'Gym', cragName: 'Gym', cragSlug: 'gym-slug', gym_sector_name: 'Lead', set_at: '2026-01-01', rating: 3, recommended: 1, wall_id: 2196, zlaggableId: 77, color_2: '#abc', comment: '  Nice one , x  ' });
  ok(x.name === null, 'a name that equals the gym name -> null');
  ok(J([x.gym, x.gym_id, x.colour2, x.comment]) === J(['Gym', 'gym-slug', '#ABC', '  Nice one , x  ']), 'gym, gym_id (the crag slug), colour2 upper-case, comment as the site gives it');
  ok(J(x.extra) === J({ sector: 'Lead', set_at: '2026-01-01', rating: 3, recommended: true, project: false, wall_id: 2196, zlaggable_id: 77 }), 'extra: raw values, recommended boolean');
  ok(one('os', false, { comment: '   ' }).comment === null && one('os', false, { comment: '' }).comment === null, 'a blank comment -> null');
  ok(one('os', false).gym_id === null && one('os', false).extra.wall_id === null, 'a missing value -> null');
  ok(mapDay(ascents, '2026-12-11').rows.every(r => r.comment === null && r.gym === 'Neoliet Heerlen'), 'fixture: empty comments are null, gym from cragName');
}

// Fixture rows
const d10 = mapDay(ascents, '2026-12-10').rows;
ok(d10.length === 5 && d10.every(x => x.rope === 'top_rope'), '2026-12-10: five top-rope rows');
ok(d10.filter(x => x.result === null).length === 2 && d10.filter(x => x.result === 'redpoint').length === 3, '2026-12-10: two without result, three redpoint');
ok(mapDay(ascents, '2026-12-09').rows.length === 0, 'date without ascents: empty rows');

// Project ascents; the comment stays raw
{
  const m = id => mapDay(synthetic, '2026-12-12').rows.find(x => x.source_id === String(900000 + id));
  ok(J([m(1).rope, m(1).result, m(1).extra.project]) === J(['top_rope', 'attempt', true]), 'project tr -> top_rope, attempt');
  ok(J([m(2).rope, m(2).result, m(2).extra.project]) === J(['lead', 'attempt', true]), 'project lead -> lead, attempt');
  ok(J([m(3).rope, m(3).result, m(3).repeat]) === J(['top_rope', 'attempt', true]), 'repeat project stays attempt');
  ok(m(4).extra.project === false, 'project false by default');
  ok(m(4).comment === 'Warmup: drill text' && m(8).comment === '  WARMUP:   Drill  Text  ', 'a Warmup: or Ex: comment stays raw (the app reads it)');
  ok(!('exercise' in m(4)), 'no exercise field');
  ok(src.includes('includeProjects=true') && !src.includes('includeProjects=false'), 'the URL asks for includeProjects=true');
}

// The user slug is in the file; the page address is not read
ok(/const USER_SLUG = '[a-z0-9-]+';/.test(src) && src.includes("'/ascents'") && !/location\.pathname/.test(src), 'the user slug is a constant of the file');

// No paging: the script reads the newest page only.
ok(!/collectDay|MAX_PAGES/.test(src), 'no paging code in the script');
ok(src.includes('pageIndex=0') && src.includes('pageSize=50'), 'the URL asks for pageIndex=0 and pageSize=50');
ok(!/pageIndex=' *\+/.test(src), 'pageIndex is not built from a counter');

if (failures) { console.log(failures + ' check(s) failed'); process.exit(1); }
console.log('all checks passed');
