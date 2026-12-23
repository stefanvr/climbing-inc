// toplogger-day: copy the climbs of one day from TopLogger as normalized rows.
// Run it as a bookmarklet, or in the DevTools console, on a signed-in app.toplogger.nu tab.
// The login lives in the tab: the script reads the stored login from localStorage and sends it
// as a bearer header to the same site. The script never prints or stores it.
// The output is day data for the paste box of Track > Session > Routes (button "Import").

const GRADES = {
  300: '3', 333: '3+', 400: '4', 433: '4+',
  500: '5a', 517: '5a+', 533: '5b', 550: '5b+', 567: '5c', 583: '5c+',
  600: '6a', 617: '6a+', 633: '6b', 650: '6b+', 667: '6c', 683: '6c+',
  700: '7a', 717: '7a+', 733: '7b', 750: '7b+', 767: '7c', 783: '7c+', 800: '8a',
};
const SIGN_IN = 'Sign in to TopLogger again, then retry.';

// Pure: the grade text of a TopLogger grade value, or null off the table.
function gradeText(v) {
  return Object.prototype.hasOwnProperty.call(GRADES, v) ? GRADES[v] : null;
}

// Pure: '#e60000ff' gives '#E60000'; another text is upper-cased; no text gives null.
function colourOf(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  const m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(raw);
  return m ? '#' + m[1].toUpperCase() : raw.toUpperCase();
}

// Pure: one normalized row from the try logs of one climb on one date.
function rowOf(logs, date, isBoulder) {
  const ticked = logs.filter(l => l.ticked);
  const rank = l => (l.tickType === 3 ? 3 : l.tickType === 2 ? 2 : l.tickType === 1 ? 1 : 0);
  const best = ticked.length ? ticked.reduce((a, b) => (rank(b) > rank(a) ? b : a)) : null;
  const main = best || logs[logs.length - 1];
  const climb = main.climb || {};
  let result = 'attempt';
  if (best) result = best.tickType === 3 ? 'onsight' : best.tickType === 2 ? 'flash' : best.tickType === 1 ? 'redpoint' : null;
  const texts = [main, ...logs].map(l => typeof l.comments === 'string' && l.comments.trim() !== '' ? l.comments : null);
  const hold = climb.holdColor || null;
  const gym = climb.gym || {};
  return {
    date,
    source: 'toplogger',
    source_id: main.climbId,
    kind: isBoulder ? 'boulder' : 'route',
    grade: gradeText(climb.grade),
    rope: isBoulder ? null : (main.lead ? 'lead' : 'top_rope'),
    result,
    repeat: ticked.some(l => l.tickIndex > 0),
    tries: logs.length,
    name: climb.name === undefined ? null : climb.name,
    wall: climb.wall && climb.wall.nameLoc !== undefined ? climb.wall.nameLoc : null,
    colour: hold ? colourOf(hold.color) : null,
    colour2: hold ? colourOf(hold.colorSecondary) : null,
    comment: texts.find(t => t) || null,
    gym: gym.name === undefined ? null : gym.name,
    gym_id: gym.id === undefined ? null : gym.id,
    extra: {
      grade_value: climb.grade === undefined ? null : climb.grade,
      tick_type: best ? best.tickType : 0,
      foreknowledge: main.foreknowledge === undefined ? null : main.foreknowledge,
    },
  };
}

// Pure: the rows of one date from the try logs. One row per climb, in order of the first try log.
function mapDay(logs, date) {
  const groups = new Map();
  for (const l of logs) {
    if (String(l.climbedAtDate).slice(0, 10) !== date) continue;
    if (!groups.has(l.climbId)) groups.set(l.climbId, []);
    groups.get(l.climbId).push(l);
  }
  const rows = [];
  for (const g of groups.values()) {
    const type = (g[0].climb && g[0].climb.climbType) || g[0].climbType;
    rows.push(rowOf(g, date, type === 'boulder'));
  }
  return { source: 'toplogger', date, rows };
}

class AuthError extends Error {}

// One POST to /graphql with an array of one operation. Returns the data of that operation.
async function gql(env, token, operationName, query, variables) {
  const res = await env.fetch('/graphql', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', accept: '*/*', authorization: 'Bearer ' + token },
    body: JSON.stringify([{ operationName, variables, query }]),
  });
  if (res.status === 401) throw new AuthError('HTTP 401');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const body = await res.json();
  const r = Array.isArray(body) ? body[0] : body;
  const errs = r && r.errors;
  if (errs && errs.length) {
    if (errs.some(e => e && e.extensions && e.extensions.code === 'UNAUTHENTICATED')) throw new AuthError('UNAUTHENTICATED');
    throw new Error(errs.map(e => e && e.message).join(' | '));
  }
  return r && r.data;
}

const ME_QUERY = 'query userMe { userMe { id } }';
const DAYS_QUERY = `query climbDays($userId: ID!, $pagination: PaginationInputClimbDays) {
  climbDaysPaginated(userId: $userId, totalTriesMin: 1, pagination: $pagination) {
    pagination { total page perPage }
    data { id statsAtDate gym { id name } }
  }
}`;
const LOGS_QUERY = `query climbLogs($gymId: ID, $userId: ID!, $climbedAtDate: DateTime, $pagination: PaginationInputClimbLogs, $climbType: ClimbType) {
  climbLogs(gymId: $gymId, userId: $userId, climbedAtDate: $climbedAtDate, climbType: $climbType, pagination: $pagination) {
    pagination { total page perPage }
    data {
      climbId climbType tryIndex tickIndex ticked tickType topped lead foreknowledge comments climbedAtDate
      climb { id name grade climbType holdColor { color colorSecondary } wall { nameLoc } gym { id name } }
    }
  }
}`;

function readToken(storage) {
  try {
    const t = JSON.parse(storage.getItem('tl-auth')).access.token;
    return typeof t === 'string' && t ? t : null;
  } catch (e) { return null; }
}

// Every page of a paginated list, until the total is reached.
async function allPages(fetchPage) {
  const out = [];
  for (let page = 1; ; page++) {
    const p = await fetchPage(page);
    const list = p.data || [];
    out.push(...list);
    if (!list.length || out.length >= p.pagination.total) return out;
  }
}

async function readLogs(env, token, userId, gymId, date, climbType) {
  return allPages(async page => (await gql(env, token, 'climbLogs', LOGS_QUERY, {
    gymId, userId, climbedAtDate: date, climbType,
    pagination: { page, orderBy: [{ key: 'points', order: 'desc' }] },
  })).climbLogs);
}

// The whole run for one date. env: fetch, storage, today(), ask(question, default), copy(text),
// alert(message), showOutput(text). Never throws.
async function main(env) {
  const answer = env.ask('Date of the climbs (YYYY-MM-DD):', env.today());
  if (answer === null || answer === undefined) return;
  const date = String(answer).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { env.alert('Not a date: ' + date); return; }
  try {
    const token = readToken(env.storage);
    if (!token) throw new AuthError('no stored login');
    const me = await gql(env, token, 'userMe', ME_QUERY, {});
    const userId = me && me.userMe && me.userMe.id;
    if (!userId) throw new Error('no user id');
    const days = (await allPages(async page => (await gql(env, token, 'climbDays', DAYS_QUERY, {
      userId, pagination: { page, perPage: 50 },
    })).climbDaysPaginated)).map(d => ({ date: String(d.statsAtDate).slice(0, 10), gym: d.gym }));
    const logs = [];
    for (const d of days.filter(x => x.date === date)) {
      for (const type of ['route', 'boulder']) logs.push(...await readLogs(env, token, userId, d.gym.id, date, type));
    }
    const out = mapDay(logs, date);
    const json = JSON.stringify(out);
    const open = out.rows.filter(r => r.result === null).length;
    try { await env.copy(json); }
    catch (e) { env.showOutput(json); return; }
    env.alert(out.rows.length + ' climbs of ' + date + ' copied; ' + open + ' without result.');
  } catch (e) {
    env.alert(e instanceof AuthError ? SIGN_IN : 'TopLogger fetch failed: ' + (e && e.message ? e.message : e));
  }
}

function showOverlay(text) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:5%;z-index:2147483647;background:#fff;color:#000;border:2px solid #333;padding:8px;display:flex;flex-direction:column;gap:8px;font:14px sans-serif';
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.readOnly = true;
  ta.style.cssText = 'flex:1;width:100%;font:12px monospace';
  const bar = document.createElement('div');
  const copy = document.createElement('button');
  copy.textContent = 'Copy';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
    catch (e) { ta.select(); try { document.execCommand('copy'); copy.textContent = 'Copied'; } catch (e2) { copy.textContent = 'Select and copy by hand'; } }
  };
  const close = document.createElement('button');
  close.textContent = 'Close';
  close.onclick = () => wrap.remove();
  bar.append(copy, ' ', close);
  wrap.append(ta, bar);
  document.body.appendChild(wrap);
}

function run() {
  const t = new Date();
  return main({
    fetch: window.fetch.bind(window),
    storage: window.localStorage,
    today: () => t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'),
    ask: (q, def) => window.prompt(q, def),
    copy: text => navigator.clipboard.writeText(text),
    alert: m => window.alert(m),
    showOutput: showOverlay,
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { rowOf, mapDay, colourOf, gradeText };
if (typeof window !== 'undefined' && typeof document !== 'undefined') run();
