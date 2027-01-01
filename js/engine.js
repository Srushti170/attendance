// Pure attendance maths. No DOM, no storage, so it can be tested on its own.
import { BATCHES, SUBJECTS, TIMETABLE, TERM, CHECKPOINTS, CALENDAR } from './data.js';

export const OVERALL = 'Overall';

/* ---------- dates: plain 'YYYY-MM-DD' strings, so they sort and compare safely ---------- */

const utc = (d) => new Date(d + 'T00:00:00Z');
export const addDays = (d, n) => new Date(utc(d).getTime() + n * 86400000).toISOString().slice(0, 10);
export const weekday = (d) => utc(d).getUTCDay();
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export function localNow(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`,
    time: `${p(date.getHours())}:${p(date.getMinutes())}`,
  };
}

/* ---------- state ---------- */

export const THEMES = ['castle', 'cats', 'plain'];

export function defaultState() {
  return {
    version: 1,
    ready: false,
    theme: 'castle',
    batch: BATCHES[0],
    separateLabs: false, // true: each lab needs its own 75%
    labWeight: 1, // how many lectures one 2-hour block counts as
    min: 75,
    target: 80,
    ignored: [], // subjects that do not count
    missed: {}, // lecture id -> true
    cancelled: {}, // lecture id -> true
    days: {}, // date -> true (classes held) | false (no classes)
    extras: [], // { id, date, start, end, subject, kind }
  };
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(utc(s).getTime());
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isId = (s) => /^(\d{4}-\d\d-\d\d\|\d\d:\d\d|x[a-z0-9]+)$/.test(s);

/** Rebuilds a state from untrusted JSON (old versions, backup files), dropping anything malformed. */
export function cleanState(raw) {
  const s = defaultState();
  if (!raw || typeof raw !== 'object') return s;
  s.ready = raw.ready === true;
  if (BATCHES.includes(raw.batch)) s.batch = raw.batch;
  if (THEMES.includes(raw.theme)) s.theme = raw.theme;
  s.separateLabs = raw.separateLabs === true;
  if (raw.labWeight === 2) s.labWeight = 2;
  const pct = (v, fallback) => (Number.isInteger(v) && v >= 1 && v <= 99 ? v : fallback);
  s.min = pct(raw.min, 75);
  s.target = Math.max(s.min, pct(raw.target, 80));
  if (Array.isArray(raw.ignored)) s.ignored = SUBJECTS.filter((x) => raw.ignored.includes(x));
  for (const field of ['missed', 'cancelled'])
    for (const id of Object.keys(raw[field] || {})) if (isId(id) && raw[field][id] === true) s[field][id] = true;
  for (const d of Object.keys(raw.days || {})) if (isDate(d) && typeof raw.days[d] === 'boolean') s.days[d] = raw.days[d];
  if (Array.isArray(raw.extras))
    s.extras = raw.extras
      .filter((x) => x && /^x[a-z0-9]+$/.test(x.id) && isDate(x.date) && isTime(x.start) && isTime(x.end) && SUBJECTS.includes(x.subject))
      .map((x) => ({ id: x.id, date: x.date, start: x.start, end: x.end, subject: x.subject, kind: x.kind === 'lab' ? 'lab' : 'lecture' }));
  return s;
}

/* ---------- building the list of lectures ---------- */

export function eventsOn(date) {
  return CALENDAR.filter((e) => date >= e.from && date <= (e.to || e.from));
}

/** Does the regular timetable run on this date, before and after the student's own changes? */
export function dayPlan(date, state) {
  const events = eventsOn(date);
  const inTerm = date >= TERM.start && date <= TERM.end;
  const slots = inTerm ? TIMETABLE[weekday(date)] || [] : [];
  const planned = slots.length > 0 && events.every((e) => e.classes);
  const changed = slots.length > 0 && date in state.days && state.days[date] !== planned;
  return { events, hasSlots: slots.length > 0, planned, held: changed ? !planned : planned, changed, slots };
}

export function buildLectures(state) {
  const out = [];
  const add = (l) => {
    if (state.ignored.includes(l.subject)) return;
    const status = state.cancelled[l.id] ? 'cancelled' : state.missed[l.id] ? 'missed' : 'present';
    out.push({
      ...l,
      key: l.kind === 'lab' && state.separateLabs ? `${l.subject} Lab` : l.subject,
      weight: l.kind === 'lecture' ? 1 : state.labWeight,
      status,
    });
  };
  for (let d = TERM.start; d <= TERM.end; d = addDays(d, 1)) {
    const plan = dayPlan(d, state);
    if (!plan.held) continue;
    for (const slot of plan.slots) {
      const who = slot.batches ? slot.batches[state.batch] : slot;
      add({ id: `${d}|${slot.start}`, date: d, start: slot.start, end: slot.end, kind: slot.kind, subject: who.subject, room: who.room, extra: false });
    }
  }
  for (const x of state.extras) add({ ...x, room: '', extra: true });
  return out.sort(byTime);
}

const byTime = (a, b) => cmp(a.date, b.date) || cmp(a.start, b.start) || cmp(a.id, b.id);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Subject order for display: timetable order, each lab right after its subject. */
export function keysOf(lectures) {
  const present = new Set(lectures.map((l) => l.key));
  return SUBJECTS.flatMap((s) => [s, `${s} Lab`]).filter((k) => present.has(k));
}

/* ---------- counting ---------- */

/** Counts held and attended lectures. Cancelled ones are in neither number. */
export function tally(lectures, key = OVERALL) {
  let held = 0;
  let attended = 0;
  for (const l of lectures) {
    if (l.status === 'cancelled' || (key !== OVERALL && l.key !== key)) continue;
    held += l.weight;
    if (l.status === 'present') attended += l.weight;
  }
  return { held, attended, missed: held - attended };
}

// Whole-number comparison, so exactly 75% always passes.
export const meets = (t, pct) => t.attended * 100 >= pct * t.held;

/** Percentage to one decimal, rounded down so 74.96 never reads as 75. Null when nothing was held. */
export const percent = (t) => (t.held === 0 ? null : Math.floor((t.attended * 1000) / t.held) / 10);

export function band(t, state) {
  if (t.held === 0) return 'none';
  return !meets(t, state.min) ? 'low' : !meets(t, state.target) ? 'mid' : 'ok';
}

export const upTo = (lectures, lastDay) => lectures.filter((l) => l.date <= lastDay);
export const finished = (lectures, now) => lectures.filter((l) => l.date < now.date || (l.date === now.date && l.end <= now.time));

export const nextCheckpoint = (date) => CHECKPOINTS.find((c) => date <= c.lastDay) || CHECKPOINTS.at(-1);

/**
 * How many more whole lectures or labs can be missed before lastDay and still finish at or above pct.
 * Negative: already short. A 2-hour lab is never split, so spare hours that don't cover one are not offered.
 */
export function skipsLeft(lectures, key, lastDay, pct, now) {
  const scope = upTo(lectures, lastDay);
  const t = tally(scope, key);
  const spare = Math.floor((t.held * (100 - pct)) / 100) - t.missed;
  if (spare < 0) return spare;
  const done = new Set(finished(scope, now).map((l) => l.id));
  const ahead = scope
    .filter((l) => !done.has(l.id) && l.status === 'present' && (key === OVERALL || l.key === key))
    .map((l) => l.weight)
    .sort((a, b) => a - b);
  let used = 0;
  let count = 0;
  for (const w of ahead) {
    if (used + w > spare) break;
    used += w;
    count++;
  }
  return count;
}

/** Whole extra lectures (or labs, where a subject only has labs) to attend, beyond the timetable, to climb back to pct by lastDay. */
export function shortBy(lectures, key, lastDay, pct) {
  const scope = upTo(lectures, lastDay).filter((l) => l.status !== 'cancelled' && (key === OVERALL || l.key === key));
  const t = tally(scope, key);
  const unit = Math.min(...scope.map((l) => l.weight), 2);
  return Math.max(0, Math.ceil((pct * t.held - 100 * t.attended) / (100 - pct) / unit));
}

/* ---------- "what if I miss this?" ---------- */

/**
 * Compares attending with missing the given lectures, leaving every other mark as it is.
 * Each row is a subject (plus Overall) and each point is a moment:
 *   'after'     counted from the first day up to and including the last of these lectures
 *   checkpoint  counted up to the test, if everything not marked missed is attended
 *
 * level: 'danger'  under the minimum by a test
 *        'dip'     under the minimum right after, but back above it by the test
 *        'caution' at or above the minimum but under the target
 *        'safe'
 */
export function impact(lectures, ids, state) {
  const chosen = new Set(ids);
  const targets = lectures.filter((l) => chosen.has(l.id) && l.status !== 'cancelled');
  if (!targets.length) return null;
  const mark = (status) => lectures.map((l) => (chosen.has(l.id) && l.status !== 'cancelled' ? { ...l, status } : l));
  const attend = mark('present');
  const skip = mark('missed');
  const last = targets.at(-1);
  const points = [
    { id: 'after', label: 'Right after', cut: (list) => list.filter((l) => byTime(l, last) <= 0) },
    ...CHECKPOINTS.filter((c) => c.lastDay >= last.date)
      .slice(0, 2)
      .map((c) => ({ id: c.id, label: c.label, cut: (list) => upTo(list, c.lastDay) })),
  ];
  const targetKeys = new Set(targets.map((l) => l.key));
  const rows = [...keysOf(lectures).filter((k) => targetKeys.has(k)), OVERALL].map((key) => ({
    key,
    cells: points.map((p) => {
      const t = tally(p.cut(skip), key);
      return { point: p.id, label: p.label, before: percent(tally(p.cut(attend), key)), after: percent(t), band: band(t, state) };
    }),
    recovers: recoversOn(skip, key, last, state.min),
  }));
  const has = (test, bandName) => rows.some((r) => r.cells.some((c) => test(c) && c.band === bandName));
  const later = (c) => c.point !== 'after';
  const level = has(later, 'low') ? 'danger' : has(() => true, 'low') ? 'dip' : has(() => true, 'mid') ? 'caution' : 'safe';
  return { level, rows, points: points.map(({ id, label }) => ({ id, label })), count: targets.length };
}

/** First date after `from` when the running figure is back at pct, attending everything not marked missed. */
function recoversOn(lectures, key, from, pct) {
  const t = tally(lectures.filter((l) => byTime(l, from) <= 0), key);
  if (meets(t, pct)) return null;
  for (const l of lectures) {
    if (byTime(l, from) <= 0 || l.status === 'cancelled' || (key !== OVERALL && l.key !== key)) continue;
    t.held += l.weight;
    if (l.status === 'present') t.attended += l.weight;
    if (meets(t, pct)) return l.date;
  }
  return null;
}
