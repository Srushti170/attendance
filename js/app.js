import { BATCHES, SUBJECTS, SUBJECT_NOTES, TERM, CHECKPOINTS } from './data.js';
import * as E from './engine.js';
import { ART } from './themes.js';

const STORE = 'attendance-v1';
const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const toastBox = document.getElementById('toast');

/* ---------- saved state ---------- */

let canSave = true;
let state = load();
let lectures = E.buildLectures(state);
let now = E.localNow();

const ui = {
  tab: 'day',
  date: clampToTerm(now.date),
  month: clampToTerm(now.date).slice(0, 7),
  checkpoint: E.nextCheckpoint(now.date).id,
};

function load() {
  try {
    return E.cleanState(JSON.parse(localStorage.getItem(STORE)));
  } catch {
    return E.defaultState();
  }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
    canSave = true;
  } catch {
    canSave = false;
  }
}

/** Every change goes through here: edit a copy, save it, redraw. Returns a function that undoes it. */
function change(edit) {
  const before = state;
  const next = structuredClone(state);
  edit(next);
  state = next;
  commit();
  return () => {
    state = before;
    commit();
  };
}

function commit() {
  save();
  lectures = E.buildLectures(state);
  render();
}

function clampToTerm(d) {
  return d < TERM.start ? TERM.start : d > TERM.end ? TERM.end : d;
}

/* ---------- wording ---------- */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayNum = (d) => Number(d.slice(8));
const monthName = (d) => MONTHS[Number(d.slice(5, 7)) - 1];
const shortDate = (d) => `${DAYS[E.weekday(d)].slice(0, 3)} ${dayNum(d)} ${monthName(d).slice(0, 3)}`;
const longDate = (d) => `${DAYS[E.weekday(d)]}, ${dayNum(d)} ${monthName(d)}`;
const pct = (v) => (v === null ? '–' : `${v}%`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const clock = (t) => {
  const h = Number(t.slice(0, 2));
  return `${h % 12 || 12}:${t.slice(3)}`;
};
const ampm = (t) => (Number(t.slice(0, 2)) < 12 ? 'am' : 'pm');
const kindWord = (l) => (l.kind === 'lab' ? 'Lab' : l.kind === 'project' ? 'Project' : 'Lecture');
const by = (label) => (label === 'Right after' ? 'right after' : label === 'Final list' ? 'by the final list' : `by ${label}`);

/* ---------- themes ---------- */

const art = () => ART[state.theme];
const pic = (name, cls = '') => `<img class="${cls}" src="themes/${state.theme}/${name}.webp" alt="" draggable="false">`;

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  document.querySelector('meta[name="theme-color"]').content = art()?.bar || '#17503a';
}

/** Plays a one-off CSS animation on an element. */
function play(el, name) {
  if (!el) return;
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
  el.addEventListener('animationend', () => el.classList.remove(name), { once: true });
}

/* ---------- drawing ---------- */

const ICONS = {
  day: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  subjects: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  settings: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

function render() {
  now = E.localNow();
  applyTheme();
  const focused = document.activeElement?.dataset?.k;
  if (!state.ready) {
    app.innerHTML = setupView();
    return;
  }
  const views = { day: dayView, subjects: subjectsView, calendar: calendarView, settings: settingsView };
  app.innerHTML = `
    ${views[ui.tab]()}
    <nav aria-label="Main">
      ${[['day', 'Lectures'], ['subjects', 'Subjects'], ['calendar', 'Calendar'], ['settings', 'Settings']]
        .map(([id, label]) => `<button data-act="tab" data-v="${id}" data-k="tab-${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${art() ? pic(art().nav[id]) : icon(id)}<span>${label}</span></button>`)
        .join('')}
    </nav>`;
  if (focused) app.querySelector(`[data-k="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

const saveWarning = () =>
  canSave ? '' : '<p class="notice low">This browser is not letting the app save. Your marks will be lost when you close it. Private browsing is the usual cause.</p>';

/* ---------- lectures tab ---------- */

function dayView() {
  const cp = E.nextCheckpoint(now.date);
  const soFar = E.tally(E.finished(lectures, now));
  const projected = E.tally(E.upTo(lectures, cp.lastDay));
  const left = E.daysBetween(now.date, cp.starts);
  const plan = E.dayPlan(ui.date, state);
  const list = lectures.filter((l) => l.date === ui.date);
  const active = list.filter((l) => l.status !== 'cancelled');
  const allMissed = active.length > 0 && active.every((l) => l.status === 'missed');
  const monday = E.addDays(ui.date, -((E.weekday(ui.date) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => E.addDays(monday, i));

  return `
  <header>
    <h1 class="sr">Lectures</h1>
    <div class="top-row">${art() ? `<button class="hero" data-act="hero" data-k="hero" aria-label="Say hello">${pic(art().hero)}</button>` : ''}
    <dl class="figures">
      <div><dt>Overall so far</dt><dd>${pct(E.percent(soFar))}</dd></div>
      <div><dt>Overall ${by(cp.label)}</dt><dd>${pct(E.percent(projected))}</dd></div>
      <div><dt>${cp.label} ${left > 0 ? 'in' : 'is'}</dt><dd>${left > 1 ? `${left} days` : left === 1 ? '1 day' : left === 0 ? 'today' : 'over'}</dd></div>
    </dl></div>
    <div class="week">
      <button class="arrow" data-act="shift" data-v="-7" data-k="week-back" aria-label="Previous week" ${week[0] <= TERM.start ? 'disabled' : ''}>${icon('back')}</button>
      ${week.map(weekDay).join('')}
      <button class="arrow" data-act="shift" data-v="7" data-k="week-next" aria-label="Next week" ${week[6] >= TERM.end ? 'disabled' : ''}>${icon('next')}</button>
    </div>
  </header>
  <main>
    ${saveWarning()}
    ${watchList(cp)}
    <div class="dayhead">
      <h2>${longDate(ui.date)}</h2>
      ${ui.date === now.date ? '<span class="tag">Today</span>' : ''}
    </div>
    ${plan.events.map((e) => `<p class="daynote ${e.kind}">${e.label}</p>`).join('')}
    ${assumption(plan)}
    ${list.length ? `<ul class="register">${list.map(lectureRow).join('')}</ul>` : emptyDay(plan)}
    <div class="actions">
      ${active.length > 1 ? `<button class="btn" data-act="whole-day" data-k="whole-day">${allMissed ? 'Mark whole day present' : 'Miss whole day'}</button>` : ''}
      <button class="btn" data-act="extra" data-k="extra">Add extra lecture</button>
      ${plan.hasSlots ? `<button class="btn quiet" data-act="toggle-day" data-k="toggle-day">${plan.held ? 'Mark as a no-class day' : 'Mark classes as held'}</button>` : ''}
    </div>
  </main>`;
}

function weekDay(d) {
  const outside = d < TERM.start || d > TERM.end;
  const list = lectures.filter((l) => l.date === d && l.status !== 'cancelled');
  const missed = list.filter((l) => l.status === 'missed').length;
  const hint = missed ? `, ${missed} missed` : list.length ? '' : ', no lectures';
  return `<button data-act="date" data-v="${d}" data-k="week-${d}" ${outside ? 'disabled' : ''} class="${list.length ? '' : 'free'}"
    ${d === ui.date ? 'aria-current="date"' : ''} aria-label="${longDate(d)}${hint}">
    <span>${DAYS[E.weekday(d)][0]}</span><b>${dayNum(d)}</b><i class="${missed ? 'dot' : ''}"></i></button>`;
}

/** Subjects that will not make it to the next test as things stand. */
function watchList(cp) {
  const scope = E.upTo(lectures, cp.lastDay);
  const rows = [...E.keysOf(lectures), E.OVERALL].map((key) => ({ key, t: E.tally(scope, key) }));
  const list = (name) => rows.filter((r) => E.band(r.t, state) === name).map((r) => `${r.key} ${pct(E.percent(r.t))}`).join(', ');
  const low = list('low');
  const mid = list('mid');
  return `${low ? `<p class="notice low"><b>Under ${state.min}% ${by(cp.label)}:</b> ${low}</p>` : ''}
    ${mid ? `<p class="notice mid"><b>Under your ${state.target}% target ${by(cp.label)}:</b> ${mid}</p>` : ''}`;
}

function assumption(plan) {
  if (plan.changed) return `<p class="hint">You changed this day. ${plan.held ? 'Regular lectures are counted.' : 'Regular lectures are not counted.'}</p>`;
  if (!plan.hasSlots || !plan.events.some((e) => e.assumed)) return '';
  return `<p class="hint">The calendar doesn't say if lectures run today. The app assumes ${plan.held ? 'they do' : "they don't"}. Change it below if that's wrong.</p>`;
}

function emptyDay(plan) {
  const why = plan.hasSlots && !plan.held ? 'No lectures counted on this day.' : 'No lectures on the timetable.';
  return `<p class="empty">${why}</p>`;
}

const STAMP = { present: ['P', 'Present'], missed: ['A', 'Missed'], cancelled: ['–', 'Not held'] };

function lectureRow(l) {
  const [letter, word] = STAMP[l.status];
  const r = E.impact(lectures, [l.id], state);
  const detail = [kindWord(l) === 'Lecture' ? '' : kindWord(l), l.room ? `Room ${l.room}` : '', l.extra ? 'Extra' : ''].filter(Boolean).join(' · ');
  return `<li><button class="lecture ${l.status}" data-act="lecture" data-v="${l.id}" data-k="lec-${l.id}">
    <span class="time">${clock(l.start)}<small>${ampm(l.start)}</small></span>
    ${art() ? pic(art().subjects[l.subject], 'subj') : ''}
    <span class="what">
      <span class="name"><b>${l.subject}</b> ${detail}</span>
      ${r ? `<span class="verdict ${r.level}">${l.status === 'missed' ? 'Missed' : 'If missed'}: ${verdictWord(r)}</span>
             <span class="nums">${r.rows[0].cells.slice(0, 2).map((c) => `${pct(c.after)} ${by(c.label).replace('right ', '')}`).join(' · ')}</span>`
          : '<span class="nums">Not counted</span>'}
    </span>
    ${art() && l.status !== 'cancelled' ? `<span class="mark">${pic(l.status === 'missed' ? art().off : art().on)}${word}</span>` : `<span class="stamp" aria-hidden="true">${letter}</span><span class="sr">${word}</span>`}
  </button></li>`;
}

const worst = (r, name, skipFirst) => {
  for (const row of r.rows) for (const c of row.cells) if (c.band === name && !(skipFirst && c.point === 'after')) return { row, cell: c };
  return null;
};

function verdictWord(r) {
  if (r.level === 'danger') return `under ${state.min}% ${by(worst(r, 'low', true).cell.label)}`;
  if (r.level === 'dip') return `under ${state.min}% for now`;
  if (r.level === 'caution') return `under ${state.target}% target`;
  return `${state.target}% or more`;
}

/* ---------- the "what if" sheet ---------- */

function openImpact(ids, title) {
  const chosen = lectures.filter((l) => ids.includes(l.id));
  const single = chosen.length === 1 ? chosen[0] : null;
  const r = E.impact(lectures, ids, state);
  const live = chosen.filter((l) => l.status !== 'cancelled');
  const missed = live.length > 0 && live.every((l) => l.status === 'missed');
  const many = live.length > 1;
  const idList = ids.join(',');

  openSheet(`
    <p class="when">${title}</p>
    ${r ? `${advice(r, missed, many)}${impactTable(r)}` : '<h2 id="sheet-title">Not held</h2><p>This lecture is left out of your attendance.</p>'}
    <div class="sheet-actions">
      ${r ? (missed
          ? `<button class="btn primary" data-act="mark" data-v="present" data-ids="${idList}">Mark ${many ? 'all ' : ''}present</button>`
          : `<button class="btn primary ${r.level}" data-act="mark" data-v="missed" data-ids="${idList}">Mark ${many ? `${live.length} lectures ` : ''}as missed</button>`) : ''}
      <button class="btn" data-act="close">${missed || !r ? 'Close' : 'Keep present'}</button>
      ${single ? `<button class="btn quiet" data-act="cancel-class" data-v="${single.id}">${single.status === 'cancelled' ? 'This class was held' : "This class wasn't held"}</button>` : ''}
      ${single?.extra ? `<button class="btn quiet" data-act="delete-extra" data-v="${single.id}">Delete extra lecture</button>` : ''}
    </div>`, r && art()?.stage[r.level]);
}

function advice(r, missed, many) {
  const it = many ? 'these' : 'this';
  let head;
  let body;
  if (r.level === 'danger') {
    const { row, cell } = worst(r, 'low', true);
    head = missed ? `Under ${state.min}% ${by(cell.label)}` : `Don't miss ${it}`;
    body = `${row.key} ${missed ? 'will' : 'would'} be ${pct(cell.after)} ${by(cell.label)}, even if you attend all the rest.`;
  } else if (r.level === 'dip') {
    const { row, cell } = worst(r, 'low');
    head = `Drops under ${state.min}% for now`;
    body = `${row.key} ${missed ? 'is' : 'would be'} ${pct(cell.after)} right after. ${row.recovers ? `Attend everything from there and it is back to ${state.min}% on ${shortDate(row.recovers)}.` : ''}`;
  } else if (r.level === 'caution') {
    const found = worst(r, 'mid', true) || worst(r, 'mid');
    head = `Under your ${state.target}% target`;
    body = `${found.row.key} ${missed ? 'will' : 'would'} be ${pct(found.cell.after)} ${by(found.cell.label)}. That clears ${state.min}% but not your target.`;
  } else {
    head = missed ? 'Marked as missed' : `You can miss ${it}`;
    body = `You stay at ${state.target}% or more in ${many ? 'every subject' : r.rows[0].key} and overall.`;
  }
  return `<div class="advice ${r.level}"><h2 id="sheet-title">${head}</h2><p>${body}</p></div>`;
}

function impactTable(r) {
  return `<table>
    <thead><tr><th scope="col">If missed</th>${r.points.map((p) => `<th scope="col">${p.id === 'after' ? p.label : `By ${p.label === 'Final list' ? 'final list' : p.label}`}</th>`).join('')}</tr></thead>
    <tbody>${r.rows.map((row) => `<tr><th scope="row">${row.key}</th>${row.cells
      .map((c) => `<td><b class="${c.band}">${pct(c.after)}</b><small>${c.before === c.after ? 'no change' : `from ${pct(c.before)}`}</small></td>`)
      .join('')}</tr>`).join('')}</tbody>
  </table>
  <p class="hint">Test figures assume you attend everything you haven't marked as missed.</p>`;
}

/* ---------- extra lecture ---------- */

function openExtra() {
  const options = SUBJECTS.filter((s) => !state.ignored.includes(s)).map((s) => `<option>${s}</option>`).join('');
  openSheet(`
    <h2 id="sheet-title">Add extra lecture</h2>
    <form id="extra-form">
      <label>Subject<select name="subject">${options}</select></label>
      <fieldset><legend>Type</legend><div class="seg">
        <label><input type="radio" name="kind" value="lecture" checked><span>Lecture, 1 hour</span></label>
        <label><input type="radio" name="kind" value="lab"><span>Lab, 2 hours</span></label>
      </div></fieldset>
      <div class="pair">
        <label>Date<input type="date" name="date" required min="${TERM.start}" max="${TERM.end}" value="${ui.date}"></label>
        <label>Starts at<input type="time" name="start" required value="09:00"></label>
      </div>
      <p class="hint">It counts as present until you mark it missed.</p>
      <div class="sheet-actions">
        <button class="btn primary" type="submit">Add lecture</button>
        <button class="btn" type="button" data-act="close">Cancel</button>
      </div>
    </form>`);
}

function addExtra(form) {
  const f = Object.fromEntries(new FormData(form));
  const hour = Number(f.start.slice(0, 2)) + (f.kind === 'lab' ? 2 : 1);
  const end = hour > 23 ? '23:59' : `${String(hour).padStart(2, '0')}${f.start.slice(2, 5)}`;
  const id = 'x' + Date.now().toString(36);
  ui.date = f.date;
  ui.month = f.date.slice(0, 7);
  sheet.close();
  const undo = change((s) => s.extras.push({ id, date: f.date, start: f.start.slice(0, 5), end, subject: f.subject, kind: f.kind }));
  toast(`Extra ${f.subject} ${f.kind} added on ${shortDate(f.date)}`, undo);
}

/* ---------- subjects tab ---------- */

const currentCheckpoint = () => CHECKPOINTS.find((c) => c.id === ui.checkpoint);

function subjectStats(key) {
  const cp = currentCheckpoint();
  const t = E.tally(E.upTo(lectures, cp.lastDay), key);
  return {
    cp, t,
    over: now.date > cp.lastDay,
    band: E.band(t, state),
    atMin: E.skipsLeft(lectures, key, cp.lastDay, state.min, now),
    atTarget: Math.max(0, E.skipsLeft(lectures, key, cp.lastDay, state.target, now)),
    noun: key.endsWith(' Lab') ? 'lab' : 'lecture',
  };
}

function missBoxes(key) {
  const { cp, t, over, atMin, atTarget, noun } = subjectStats(key);
  if (!t.held) return '<span class="say">No lectures yet</span>';
  if (over) return `<span class="say">${cp.label} is over</span>`;
  if (atMin < 0) return `<span class="say low">Attend ${plural(E.shortBy(lectures, key, cp.lastDay, state.min), `extra ${noun}`)} to reach ${state.min}%</span>`;
  const box = (n, goal) => `<span><b class="${n ? 'ok' : 'mid'}">${n}</b> <small>for ${goal}%</small></span>`;
  return `<span class="two">${state.target === state.min ? '' : box(atTarget, state.target)}${box(atMin, state.min)}</span>`;
}

function subjectsView() {
  const cp = currentCheckpoint();
  const tile = (key) => {
    const { t, band } = subjectStats(key);
    const all = key === E.OVERALL;
    const image = art() ? pic(all ? art().hero : art().subjects[key.replace(' Lab', '')]) : '';
    return `<li class="${all ? 'all' : ''}"><button class="tile ${t.held ? band : ''}" data-act="subject" data-v="${key}" data-k="sub-${key}">
      <span class="name">${image}<span><b>${key}</b> <span class="${band}">${pct(E.percent(t))}</span></span></span>
      ${missBoxes(key)}</button></li>`;
  };
  return `
  <header>
    <h1>Subjects</h1>
    <div class="seg onhead" role="group" aria-label="Count attendance up to">
      ${CHECKPOINTS.map((c) => `<button data-act="checkpoint" data-v="${c.id}" data-k="cp-${c.id}" aria-pressed="${c.id === cp.id}">${c.label}</button>`).join('')}
    </div>
  </header>
  <main>
    ${saveWarning()}
    <ul class="tiles">${tile(E.OVERALL)}<li class="key">${now.date > cp.lastDay ? 'Tap a subject for details' : 'How many more you can miss'}</li>${E.keysOf(lectures).map(tile).join('')}</ul>
  </main>`;
}

function openSubject(key) {
  const { cp, t, over, noun } = subjectStats(key);
  const all = key === E.OVERALL;
  const soFar = E.tally(E.finished(lectures, now), key);
  const gone = lectures.filter((l) => l.status === 'missed' && (all || l.key === key));
  const mixed = state.labWeight === 2 && lectures.some((l) => (all || l.key === key) && l.weight === 2);
  const line = (label, x) => `<div><dt>${label}</dt><dd><b>${pct(E.percent(x))}</b> ${x.held ? `${x.attended} of ${x.held}${mixed ? ' hours' : ''}` : ''}</dd></div>`;
  openSheet(`
    <h2 id="sheet-title">${key}</h2>
    ${SUBJECT_NOTES[key] ? `<p class="hint">${SUBJECT_NOTES[key]}</p>` : ''}
    <dl class="facts">${line('So far', soFar)}${line(by(cp.label).replace(/^b/, 'B'), t)}</dl>
    ${over ? '' : `<p class="hint">${by(cp.label).replace(/^b/, 'B')} assumes you attend everything you haven't marked as missed.</p>`}
    ${mixed && noun === 'lecture' ? '<p class="hint">A 2-hour session counts as 2 lectures, so missing one uses up 2.</p>' : ''}
    ${all ? '' : gone.length ? `<h3>${plural(gone.length, `missed ${noun}`)}</h3><div class="chips">${gone
      .map((l) => `<button data-act="date" data-v="${l.date}">${shortDate(l.date)}, ${clock(l.start)} ${ampm(l.start)}</button>`).join('')}</div>` : '<p>Nothing missed.</p>'}
    <div class="sheet-actions"><button class="btn" data-act="close">Close</button></div>`);
}

/* ---------- calendar tab ---------- */

function calendarView() {
  const first = `${ui.month}-01`;
  const lead = (E.weekday(first) + 6) % 7;
  const days = [];
  for (let d = first; d.startsWith(ui.month); d = E.addDays(d, 1)) days.push(d);
  const events = new Map();
  for (const d of days) for (const e of E.eventsOn(d)) if (!events.has(e)) events.set(e, d);
  const months = [TERM.start.slice(0, 7), TERM.end.slice(0, 7)];
  return `
  <header>
    <h1 class="sr">Calendar</h1>
    <div class="monthnav">
      <button class="arrow" data-act="month" data-v="-1" data-k="month-back" aria-label="Previous month" ${ui.month <= months[0] ? 'disabled' : ''}>${icon('back')}</button>
      <h2>${monthName(first)} ${ui.month.slice(0, 4)}</h2>
      <button class="arrow" data-act="month" data-v="1" data-k="month-next" aria-label="Next month" ${ui.month >= months[1] ? 'disabled' : ''}>${icon('next')}</button>
    </div>
  </header>
  <main>
    <div class="grid" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="grid">${'<span></span>'.repeat(lead)}${days.map(monthDay).join('')}</div>
    <p class="legend"><span class="key exam">Test</span><span class="key holiday">Holiday</span><span class="key event">Event</span><span><i class="dot"></i> Missed lectures</span></p>
    <ul class="events">${[...events].map(([e]) => `<li><button data-act="date" data-v="${e.from}"><b>${dayNum(e.from)}${e.to ? `–${dayNum(e.to)}` : ''}</b><span>${e.label}</span></button></li>`).join('')}</ul>
  </main>`;
}

function monthDay(d) {
  const kinds = E.eventsOn(d).map((e) => e.kind);
  const kind = ['exam', 'holiday', 'event'].find((k) => kinds.includes(k)) || '';
  const list = lectures.filter((l) => l.date === d && l.status !== 'cancelled');
  const missed = list.filter((l) => l.status === 'missed').length;
  const label = [longDate(d), ...E.eventsOn(d).map((e) => e.label), list.length ? plural(list.length, 'lecture') : 'no lectures', missed ? `${missed} missed` : ''].filter(Boolean).join(', ');
  return `<button data-act="date" data-v="${d}" class="${kind} ${list.length ? '' : 'free'}" ${d > TERM.end ? 'disabled' : ''}
    ${d === now.date ? 'aria-current="date"' : ''} aria-label="${label}">${dayNum(d)}${missed ? `<i class="dot">${missed}</i>` : ''}</button>`;
}

/* ---------- settings and first run ---------- */

const radio = (name, value, label, on) =>
  `<label><input type="radio" name="${name}" value="${value}" data-set="${name}" data-k="set-${name}-${value}" ${on ? 'checked' : ''}><span>${label}</span></label>`;

const batchField = () => `<fieldset><legend>Your batch</legend><div class="seg">${BATCHES.map((b) => radio('batch', b, b, state.batch === b)).join('')}</div>
  <p class="hint">This decides which labs you see.</p></fieldset>`;

const themeField = () => `<fieldset><legend>Theme</legend><div class="seg">${[['castle', 'Castle'], ['cats', 'Cats'], ['plain', 'Plain']].map(([v, l]) => radio('theme', v, l, state.theme === v)).join('')}</div></fieldset>`;

const labFields = () => `
  <fieldset><legend>Lab attendance</legend><div class="seg">
    ${radio('separateLabs', 'no', 'With the subject', !state.separateLabs)}${radio('separateLabs', 'yes', 'On its own', state.separateLabs)}</div>
    <p class="hint">Not sure? "On its own" is stricter: each lab needs ${state.min}% too.</p></fieldset>
  <fieldset><legend>A 2-hour session counts as</legend><div class="seg">
    ${radio('labWeight', '1', '1 lecture', state.labWeight === 1)}${radio('labWeight', '2', '2 lectures', state.labWeight === 2)}</div></fieldset>`;

function setupView() {
  return `<main class="setup">
    ${art() ? pic(art().walker, 'greet') : '<img src="icons/icon-192.png" alt="" width="64" height="64">'}
    <h1>Attendance</h1>
    <p>Your Sem VI timetable and college calendar are already in. Every lecture counts as present until you mark it missed.</p>
    ${themeField()}${batchField()}${labFields()}
    <button class="btn primary" data-act="start">Start</button>
    <p class="hint">You can change these later in Settings. Your marks stay on this phone.</p>
  </main>`;
}

function settingsView() {
  return `
  <header><h1>Settings</h1></header>
  <main class="settings">
    ${saveWarning()}
    ${themeField()}${batchField()}${labFields()}
    <fieldset><legend>Limits</legend><div class="pair">
      <label>Required %<input type="number" inputmode="numeric" min="1" max="99" value="${state.min}" data-set="min" data-k="set-min"></label>
      <label>Your target %<input type="number" inputmode="numeric" min="1" max="99" value="${state.target}" data-set="target" data-k="set-target"></label>
    </div></fieldset>
    <fieldset><legend>Subjects that count</legend><div class="checks">
      ${SUBJECTS.map((s) => `<label><input type="checkbox" value="${s}" data-set="subject" data-k="set-sub-${s}" ${state.ignored.includes(s) ? '' : 'checked'}><span>${s}</span></label>`).join('')}
    </div><p class="hint">Untick one if no attendance is taken for it.</p></fieldset>
    ${installBlock()}
    <section><h2>Backup</h2>
      <p class="hint">Your marks are only on this phone. Save a copy before changing phones.</p>
      <div class="actions"><button class="btn" data-act="backup">Save backup</button>
      <label class="btn file">Restore backup<input type="file" accept="application/json,.json" data-set="restore"></label></div>
    </section>
    <section><h2>Start over</h2>
      <div class="actions"><button class="btn quiet low" data-act="reset">Clear all marks</button></div>
    </section>
  </main>`;
}

let installPrompt = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function installBlock() {
  const steps = isApple
    ? 'In Safari, tap the Share button, then "Add to Home Screen".'
    : 'In Chrome, open the ⋮ menu, then tap "Add to Home screen" or "Install app".';
  const install = installed() ? '' : `${installPrompt ? '<button class="btn primary" data-act="install">Install on this phone</button>' : `<p>${steps}</p>`}`;
  return `<section><h2>${installed() ? 'Share' : 'Install'}</h2>${install}
    <div class="actions"><button class="btn" data-act="share">Send the app to a friend</button></div>
    <p class="hint">Your friend gets their own copy. They can't see your marks.</p></section>`;
}

/* ---------- sheet and toast ---------- */

function openSheet(html, cast) {
  sheet.innerHTML = `${cast ? `<div class="stage" aria-hidden="true">${cast.map((n) => pic(n)).join('')}</div>` : ''}<div class="sheet-body">${html}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

let toastTimer;
let undoLast = null;
function toast(text, undo) {
  undoLast = undo || null;
  toastBox.innerHTML = `<span>${text}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`;
  toastBox.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() {
  toastBox.classList.remove('show');
  toastBox.innerHTML = '';
}

/* ---------- actions ---------- */

const find = (id) => lectures.find((l) => l.id === id);

const actions = {
  start: () => {
    change((s) => (s.ready = true));
    navigator.storage?.persist?.();
    scrollTo(0, 0);
  },
  tab: (v) => {
    ui.tab = v;
    if (v === 'calendar') ui.month = ui.date.slice(0, 7);
    render();
    scrollTo(0, 0);
  },
  subject: openSubject,
  date: (v) => {
    if (sheet.open) sheet.close();
    const moved = ui.tab !== 'day';
    ui.tab = 'day';
    ui.date = v;
    render();
    if (moved) scrollTo(0, 0);
  },
  shift: (v) => {
    ui.date = clampToTerm(E.addDays(ui.date, Number(v)));
    render();
  },
  month: (v) => {
    const d = new Date(`${ui.month}-15T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + Number(v));
    ui.month = d.toISOString().slice(0, 7);
    render();
  },
  checkpoint: (v) => {
    ui.checkpoint = v;
    render();
  },
  lecture: (v) => {
    const l = find(v);
    openImpact([v], `${l.subject} ${kindWord(l).toLowerCase()}, ${shortDate(l.date)}, ${clock(l.start)} ${ampm(l.start)}`);
  },
  'whole-day': () => {
    const ids = lectures.filter((l) => l.date === ui.date && l.status !== 'cancelled').map((l) => l.id);
    openImpact(ids, `Whole day, ${longDate(ui.date)}`);
  },
  mark: (v, el) => {
    const ids = el.dataset.ids.split(',').filter((id) => find(id)?.status !== 'cancelled');
    const what = ids.length === 1 ? find(ids[0]).subject : `${ids.length} lectures`;
    sheet.close();
    const undo = change((s) => {
      for (const id of ids) v === 'missed' ? (s.missed[id] = true) : delete s.missed[id];
    });
    for (const id of ids) play(app.querySelector(`[data-k="lec-${CSS.escape(id)}"] .mark img`), v === 'missed' ? 'puff' : 'pop');
    toast(`${what} marked ${v}`, undo);
  },
  'cancel-class': (v) => {
    const l = find(v);
    const held = l.status === 'cancelled';
    sheet.close();
    const undo = change((s) => {
      held ? delete s.cancelled[v] : (s.cancelled[v] = true);
      delete s.missed[v];
    });
    toast(held ? `${l.subject} is counted again` : `${l.subject} won't be counted`, undo);
  },
  'delete-extra': (v) => {
    const l = find(v);
    sheet.close();
    const undo = change((s) => {
      s.extras = s.extras.filter((x) => x.id !== v);
      delete s.missed[v];
      delete s.cancelled[v];
    });
    toast(`Extra ${l.subject} deleted`, undo);
  },
  'toggle-day': () => {
    const plan = E.dayPlan(ui.date, state);
    const undo = change((s) => {
      if (!plan.held === plan.planned) delete s.days[ui.date];
      else s.days[ui.date] = !plan.held;
    });
    toast(plan.held ? `No classes on ${shortDate(ui.date)}` : `Classes are held on ${shortDate(ui.date)}`, undo);
  },
  hero: (v, el) => {
    play(el, 'hop');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      s.style.setProperty('--a', `${i * 40}deg`);
      el.append(s);
      s.addEventListener('animationend', () => s.remove());
    }
  },
  extra: openExtra,
  close: () => sheet.close(),
  undo: () => {
    const undo = undoLast;
    hideToast();
    undo?.();
  },
  install: async () => {
    await installPrompt?.prompt();
    installPrompt = null;
    render();
  },
  share: async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: 'Attendance', url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Copy this link: ${url}`);
    }
  },
  backup: () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    link.download = `attendance-backup-${now.date}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  },
  reset: () =>
    openSheet(`<h2 id="sheet-title">Clear all marks?</h2>
      <p>This removes every missed lecture, extra lecture and changed day. Your batch and lab settings stay.</p>
      <div class="sheet-actions"><button class="btn primary danger" data-act="reset-yes">Clear all marks</button><button class="btn" data-act="close">Keep them</button></div>`),
  'reset-yes': () => {
    sheet.close();
    const undo = change((s) => Object.assign(s, { missed: {}, cancelled: {}, days: {}, extras: [] }));
    toast('All marks cleared', undo);
  },
};

const settings = {
  theme: (el) => change((s) => (s.theme = el.value)),
  batch: (el) => change((s) => (s.batch = el.value)),
  separateLabs: (el) => change((s) => (s.separateLabs = el.value === 'yes')),
  labWeight: (el) => change((s) => (s.labWeight = Number(el.value))),
  subject: (el) => change((s) => (s.ignored = SUBJECTS.filter((x) => (x === el.value ? !el.checked : s.ignored.includes(x))))),
  min: (el) => limit(el, (s, v) => { s.min = v; s.target = Math.max(v, s.target); }),
  target: (el) => limit(el, (s, v) => { s.target = Math.max(v, s.min); }),
  restore: async (el) => {
    try {
      const raw = JSON.parse(await el.files[0].text());
      if (raw?.version !== 1 || typeof raw.missed !== 'object') throw new Error('not a backup');
      const next = { ...E.cleanState(raw), ready: true };
      const undo = change((s) => Object.assign(s, next));
      toast('Backup restored', undo);
    } catch {
      toast("That file isn't an attendance backup");
      el.value = '';
    }
  },
};

function limit(el, apply) {
  const v = Math.round(Number(el.value));
  if (v >= 1 && v <= 99) change((s) => apply(s, v));
  else render();
}

document.addEventListener('click', (e) => {
  if (e.target === sheet) return sheet.close();
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act]?.(el.dataset.v, el);
});
document.addEventListener('change', (e) => settings[e.target.dataset.set]?.(e.target));
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'extra-form') return;
  e.preventDefault();
  addExtra(e.target);
});

// Coming back to the app on a new day should show the new day's figures.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || sheet.open) return;
  const before = now.date;
  now = E.localNow();
  if (now.date !== before) {
    if (ui.date === clampToTerm(before)) ui.date = clampToTerm(now.date);
    ui.checkpoint = E.nextCheckpoint(now.date).id;
  }
  if (ui.tab !== 'settings') render();
});

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (ui.tab === 'settings') render();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

render();
