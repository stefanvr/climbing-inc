// toplogger-day: copy the climbs of one date (or of all days before today) from TopLogger as day data.
// Run it as a bookmarklet on a signed-in app.toplogger.nu tab.
// The login lives in the tab: the script reads the token from localStorage and sends it as a Bearer header.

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

// Pure: '#e60000ff' gives '#E60000'; another form stays as it is.
function colourOf(raw) {
  if (typeof raw !== 'string') return null;
  const m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(raw);
  return m ? '#' + m[1].toUpperCase() : raw;
}

// Pure: one row from the try logs of one climb on one date.
function mapClimb(logs) {
  const ticked = logs.filter(l => l.ticked);
  const rank = l => (l.tickType === 3 ? 3 : l.tickType === 2 ? 2 : l.tickType === 1 ? 1 : 0);
  const best = ticked.length ? ticked.reduce((a, b) => (rank(b) > rank(a) ? b : a)) : null;
  const main = best || logs[logs.length - 1];
  const climb = main.climb || {};
  let result = 'attempt';
  if (best) result = best.tickType === 3 ? 'OS' : best.tickType === 2 ? 'FL' : best.tickType === 1 ? 'RP' : null;
  const texts = [main, ...logs].map(l => (l.comments && String(l.comments).trim()) || null);
  const comment = texts.find(t => t) || null;
  const m = comment && /^(warm-?up|ex)\s*:\s*([\s\S]*)$/i.exec(comment);
  const hold = climb.holdColor || null;
  const gym = climb.gym || {};
  return {
    source: 'toplogger',
    climbId: main.climbId,
    gym: gym.name === undefined ? null : gym.name,
    gymId: gym.id === undefined ? null : gym.id,
    name: climb.name === undefined ? null : climb.name,
    grade: gradeText(climb.grade),
    gradeValue: climb.grade === undefined ? null : climb.grade,
    rope: main.lead ? 'lead' : 'TR',
    lead: !!main.lead,
    result,
    tickType: best ? best.tickType : 0,
    tries: logs.length,
    repeat: ticked.some(l => l.tickIndex > 0),
    foreknowledge: main.foreknowledge === undefined ? null : main.foreknowledge,
    wall: null,
    wall_raw: climb.wall && climb.wall.nameLoc !== undefined ? climb.wall.nameLoc : null,
    colour: hold ? colourOf(hold.color) : null,
    colour_raw: hold && hold.color !== undefined ? hold.color : null,
    colour2: hold ? colourOf(hold.colorSecondary) : null,
    colour2_raw: hold && hold.colorSecondary !== undefined ? hold.colorSecondary : null,
    comment,
    kind: m ? (m[1].toLowerCase() === 'ex' ? 'ex' : 'warmup') : null,
    exercise: m ? (m[2].trim() || null) : null,
  };
}

// Pure: map the try logs to day data of `date`.
// One row per climb, in order of the first try log. Boulders go to their own list.
function mapDay(logs, date) {
  const groups = new Map();
  for (const l of logs) {
    if (String(l.climbedAtDate).slice(0, 10) !== date) continue;
    if (!groups.has(l.climbId)) groups.set(l.climbId, []);
    groups.get(l.climbId).push(l);
  }
  const routes = [];
  const boulders = [];
  for (const g of groups.values()) {
    const row = mapClimb(g);
    const type = (g[0].climb && g[0].climb.climbType) || g[0].climbType;
    if (type === 'boulder') { row.rope = null; boulders.push(row); } else routes.push(row);
  }
  return { source: 'toplogger', date, routes, boulders };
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

// The day data of one date, from the day records of that date.
async function readDate(env, token, userId, days, date) {
  const logs = [];
  for (const d of days.filter(x => x.date === date)) {
    for (const type of ['route', 'boulder']) logs.push(...await readLogs(env, token, userId, d.gym.id, date, type));
  }
  return mapDay(logs, date);
}

// The whole run. env: fetch, storage, today(), ask(question, default), copy(text), alert(message), showOutput(text).
// Never throws.
async function main(env) {
  const today = env.today();
  // PROVISIONAL: date prompt wording; prefilled with today
  const answer = env.ask('Date of the climbs (YYYY-MM-DD), or all:', today);
  if (answer === null || answer === undefined) return;
  const text = String(answer).trim();
  const all = text.toLowerCase() === 'all';
  if (!all && !/^\d{4}-\d{2}-\d{2}$/.test(text)) { env.alert('Not a date: ' + text); return; }
  try {
    const token = readToken(env.storage);
    if (!token) throw new AuthError('no stored login');
    const me = await gql(env, token, 'userMe', ME_QUERY, {});
    const userId = me && me.userMe && me.userMe.id;
    if (!userId) throw new Error('no user id');
    const days = (await allPages(async page => (await gql(env, token, 'climbDays', DAYS_QUERY, {
      userId, pagination: { page, perPage: 50 },
    })).climbDaysPaginated)).map(d => ({ date: String(d.statsAtDate).slice(0, 10), gym: d.gym }));
    let out;
    let message;
    if (all) {
      const dates = [...new Set(days.map(d => d.date).filter(d => d < today))];
      const list = [];
      for (const date of dates) {
        const d = await readDate(env, token, userId, days, date);
        list.push({ date, routes: d.routes, boulders: d.boulders });
      }
      out = { source: 'toplogger', before: today, days: list };
      message = list.length + ' days copied.';
    } else {
      out = await readDate(env, token, userId, days, text);
      message = out.routes.length + ' routes and ' + out.boulders.length + ' boulders of ' + text + ' copied.';
    }
    const json = JSON.stringify(out);
    try { await env.copy(json); }
    catch (e) { env.showOutput(json); return; }
    env.alert(message);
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
  // PROVISIONAL: overlay wording (Copy, Copied, Close)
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

if (typeof window !== 'undefined' && typeof document !== 'undefined') run();
