// 8a-day: copy the gym route ascents of one day from 8a.nu as compact JSON.
// Run it in the DevTools console of a signed-in www.8a.nu tab, or as a bookmarklet.
// The login lives in the tab, so the fetch is same-origin with credentials.
const USER_SLUG = 'stefan-van-raaphorst';

// Pure: map the API ascents to the route fields of the app.
// Keeps the API order and only the ascents whose date part equals `date`.
function mapDay(ascents, date) {
  const routes = [];
  for (const a of ascents) {
    if (String(a.date).slice(0, 10) !== date) continue;
    const rope = a.type === 'tr' ? 'TR' : 'lead';
    let result = null;
    if (a.type === 'os') result = 'OS';
    else if (a.type === 'f') result = 'FL';
    else if (a.type === 'rp') result = 'RP';
    else if (a.type === 'tr' && a.repeat) result = 'RP';
    if (a.project === true) result = 'attempt';
    const comment = (a.comment && String(a.comment).trim()) || null;
    const m = comment && /^(warm-?up|ex)\s*:\s*([\s\S]*)$/i.exec(comment);
    routes.push({
      ascentId: a.ascentId,
      grade: String(a.difficulty).toLowerCase(),
      rope,
      result,
      repeat: !!a.repeat,
      name: a.zlaggableName,
      wall: a.wall_name,
      colour: a.color_1,
      tries: a.tries,
      comment,
      gym: a.cragName,
      sector: a.gym_sector_name,
      colour2: a.color_2,
      setAt: a.set_at,
      rating: a.rating,
      recommended: !!a.recommended,
      project: a.project === true,
      kind: m ? (m[1].toLowerCase() === 'ex' ? 'ex' : 'warmup') : null,
      exercise: m ? (m[2].trim() || null) : null,
      wallId: a.wall_id,
    });
  }
  return { source: '8a.nu', date, routes };
}

async function run() {
  const t = new Date();
  const today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  // PROVISIONAL: date prompt prefilled with today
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
  const open = out.routes.filter(r => r.result === null).length;
  try { await navigator.clipboard.writeText(json); }
  catch (e) { window.prompt('Copy the JSON:', json); return; }
  window.alert(out.routes.length + ' routes of ' + day + ' copied; ' + open + ' top-rope without result.');
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') run();
