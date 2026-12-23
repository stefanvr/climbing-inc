// 8a-day: copy the gym route ascents of one day from 8a.nu as normalized rows.
// Run it in the DevTools console of a signed-in www.8a.nu tab, or as a bookmarklet.
// The login lives in the tab, so the fetch is same-origin with credentials.
// The output is day data for the paste box of Track > Session > Routes (button "Import").
const USER_SLUG = 'stefan-van-raaphorst';

const RESULT = { os: 'onsight', f: 'flash', rp: 'redpoint', go: 'attempt' };

function upper(v) {
  return typeof v === 'string' && v ? v.toUpperCase() : null;
}

// Pure: one normalized row from one API ascent. Same rules as tools/normalize.py.
function rowOf(a) {
  let result = RESULT[a.type] || null;
  if (a.type === 'tr' && a.repeat) result = 'redpoint';
  if (a.project === true) result = 'attempt';
  const text = typeof a.comment === 'string' ? a.comment.trim() : '';
  return {
    date: String(a.date).slice(0, 10),
    source: '8a.nu',
    source_id: String(a.ascentId),
    kind: 'route',
    grade: String(a.difficulty).toLowerCase(),
    rope: a.type === 'tr' ? 'top_rope' : 'lead',
    result,
    repeat: !!a.repeat,
    tries: a.tries === undefined ? null : a.tries,
    name: a.zlaggableName === a.cragName ? null : (a.zlaggableName === undefined ? null : a.zlaggableName),
    wall: a.wall_name === undefined ? null : a.wall_name,
    colour: upper(a.color_1),
    colour2: upper(a.color_2),
    comment: text || null,
    gym: a.cragName === undefined ? null : a.cragName,
    gym_id: a.cragSlug === undefined ? null : a.cragSlug,
    extra: {
      sector: a.gym_sector_name === undefined ? null : a.gym_sector_name,
      set_at: a.set_at === undefined ? null : a.set_at,
      rating: a.rating === undefined ? null : a.rating,
      recommended: !!a.recommended,
      project: a.project === true,
      wall_id: a.wall_id === undefined ? null : a.wall_id,
      zlaggable_id: a.zlaggableId === undefined ? null : a.zlaggableId,
    },
  };
}

// Pure: the rows of the ascents whose date part equals `date`, newest ascent id first.
function mapDay(ascents, date) {
  const rows = ascents.filter(a => String(a.date).slice(0, 10) === date).map(rowOf);
  rows.sort((x, y) => Number(y.source_id) - Number(x.source_id));
  return { source: '8a.nu', date, rows };
}

async function run() {
  const t = new Date();
  const today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  const date = window.prompt('Date of the ascents (YYYY-MM-DD):', today);
  if (date === null) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) { window.alert('Not a date: ' + date); return; }
  const day = date.trim();
  const base = '/api/unification/ascent/v1/web/users/' + USER_SLUG + '/ascents';
  // Only the newest 50 ascents are read: no paging.
  const url = base + '?category=gymroute&pageIndex=0&pageSize=50' +
    '&sortField=date_desc&timeFilter=0&gradeFilter=0&typeFilter&includeProjects=true&searchQuery&showRepeats=true&showDuplicates=true';
  let ascents;
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    ascents = (await res.json()).ascents || [];
  } catch (e) { window.alert('8a.nu fetch failed: ' + e.message); return; }
  const out = mapDay(ascents, day);
  const json = JSON.stringify(out);
  const open = out.rows.filter(r => r.result === null).length;
  try { await navigator.clipboard.writeText(json); }
  catch (e) { window.prompt('Copy the JSON:', json); return; }
  window.alert(out.rows.length + ' routes of ' + day + ' copied; ' + open + ' without result.');
}

if (typeof module !== 'undefined' && module.exports) module.exports = { rowOf, mapDay };
if (typeof window !== 'undefined' && typeof document !== 'undefined') run();
