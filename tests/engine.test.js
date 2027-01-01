import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { TIMETABLE, CALENDAR, CHECKPOINTS, SUBJECTS, BATCHES } from '../js/data.js';

const state = (over = {}) => ({ ...E.defaultState(), ...over });
const TT1 = '2027-02-15';
const TT2 = '2027-04-07';
const early = { date: '2026-12-31', time: '12:00' };

test('timetable: core subjects get 3 lectures and 1 lab a week in both batches', () => {
  for (const batch of BATCHES)
    for (const s of ['SE', 'CC', 'ML', 'IS', 'CNS', 'MLOPS']) {
      const slots = Object.values(TIMETABLE).flat();
      assert.equal(slots.filter((x) => x.subject === s).length, 3, `${s} lectures`);
      assert.equal(slots.filter((x) => x.batches?.[batch].subject === s).length, 1, `${s} lab ${batch}`);
    }
});

test('calendar dates fall on the weekdays printed on the calendar', () => {
  const expected = { 'Republic Day': 2, 'Sports Day': 5, 'Term Test 1': 2, 'Shivaji Maharaj Jayanti': 5, 'Ramzan Id': 3, Trinity: 3,
    Dhulivandan: 2, 'Annual Day': 4, 'Good Friday': 5, 'Gudi Padwa': 3, 'Term Test 2': 4, 'Dr. Ambedkar Jayanti': 3, 'Ram Navmi': 4, 'Mahavir Jayanti': 1, 'Term end': 6 };
  for (const [label, day] of Object.entries(expected)) assert.equal(E.weekday(CALENDAR.find((e) => e.label === label).from), day, label);
});

test('lecture totals before TT1 match a count by hand', () => {
  // Mon 7 (Jan 4 11 18 25, Feb 1 8 15), Tue 5 (Jan 26 off), Wed 6, Thu 6, Fri 6 (Feb 12 off)
  const one = E.upTo(E.buildLectures(state()), TT1);
  const two = E.upTo(E.buildLectures(state({ batch: 'I3-2' })), TT1);
  const held = (list) => Object.fromEntries(SUBJECTS.map((s) => [s, E.tally(list, s).held]));
  assert.deepEqual(held(one), { SE: 7 + 6 + 6 + 6, CC: 7 + 6 + 6 + 6, ML: 7 + 5 + 6 + 7, IS: 5 + 6 + 6 + 6, CNS: 7 + 5 + 6 + 5, MLOPS: 7 + 12 + 6, EVS: 6, ARC: 6, IPD: 5 });
  assert.deepEqual(held(two), { SE: 7 + 6 + 6 + 6, CC: 7 + 6 + 6 + 6, ML: 7 + 5 + 6 + 6, IS: 5 + 6 + 6 + 7, CNS: 7 + 5 + 6 + 6, MLOPS: 7 + 12 + 5, EVS: 6, ARC: 6, IPD: 5 });
});

test('no regular lectures on holidays, exam days, weekends or outside term', () => {
  const dates = new Set(E.buildLectures(state()).map((l) => l.date));
  for (const d of ['2027-01-26', '2027-02-16', '2027-02-17', '2027-02-18', '2027-02-19', '2027-03-10', '2027-04-07', '2027-04-08', '2027-04-14', '2027-01-02', '2027-01-03', '2027-04-26'])
    assert.ok(!dates.has(d), d);
  assert.ok(dates.has('2027-01-01') && dates.has('2027-04-21'));
});

test('everything counts as present until marked', () => {
  const t = E.tally(E.buildLectures(state()));
  assert.equal(t.missed, 0);
  assert.equal(E.percent(t), 100);
});

test('exactly 75% passes, one more miss fails, and rounding never flatters', () => {
  assert.ok(E.meets({ held: 20, attended: 15 }, 75));
  assert.ok(!E.meets({ held: 20, attended: 14 }, 75));
  assert.equal(E.percent({ held: 1351, attended: 1013 }), 74.9); // 74.98
  assert.equal(E.percent({ held: 0, attended: 0 }), null);
});

test('EVS: one miss before TT1 is fine, the second is a warning', () => {
  const s = state({ missed: { '2027-01-08|14:00': true } });
  const lectures = E.buildLectures(s);
  const first = E.impact(E.buildLectures(state()), ['2027-02-05|14:00'], state());
  assert.equal(first.rows[0].cells.find((c) => c.point === 'tt1').after, 83.3);
  assert.equal(first.level, 'safe');
  const second = E.impact(lectures, ['2027-02-05|14:00'], s);
  assert.equal(second.rows[0].key, 'EVS');
  assert.equal(second.rows[0].cells.find((c) => c.point === 'tt1').after, 66.6);
  assert.equal(second.level, 'danger');
});

test('missing the very first lecture dips now but recovers before TT1', () => {
  const s = state();
  const r = E.impact(E.buildLectures(s), ['2027-01-04|08:00'], s);
  const [after, tt1] = r.rows[0].cells;
  assert.equal(after.after, 0);
  assert.equal(tt1.after, 96);
  assert.equal(r.level, 'dip');
  // SE runs Mon, Wed, Thu lecture, Thu lab: 0/1, 1/2, 2/3, 3/4
  assert.equal(r.rows[0].recovers, '2027-01-07');
});

test('between 75 and 80 is flagged as under target', () => {
  // SE has 25 before TT1. Six misses leaves 19/25 = 76%.
  const ids = E.buildLectures(state()).filter((l) => l.key === 'SE' && l.date <= TT1).slice(-6).map((l) => l.id);
  const s = state({ missed: Object.fromEntries(ids.slice(0, 5).map((i) => [i, true])) });
  const r = E.impact(E.buildLectures(s), [ids[5]], s);
  assert.equal(r.rows[0].cells.find((c) => c.point === 'tt1').after, 76);
  assert.equal(r.level, 'caution');
});

test('missing a whole day reports every subject that day plus overall', () => {
  const s = state();
  const lectures = E.buildLectures(s);
  const ids = lectures.filter((l) => l.date === '2027-02-01').map((l) => l.id);
  const r = E.impact(lectures, ids, s);
  assert.equal(r.count, 6);
  assert.deepEqual(r.rows.map((x) => x.key), ['SE', 'CC', 'ML', 'CNS', 'MLOPS', 'Overall']);
  assert.equal(r.rows.find((x) => x.key === 'ML').cells[1].after, 92); // lab + lecture: 23/25
});

test('skips left agrees with brute force for every subject, test and batch', () => {
  for (const batch of BATCHES)
    for (const separateLabs of [false, true])
      for (const lastDay of [TT1, TT2]) {
        const s = state({ batch, separateLabs });
        const base = E.buildLectures(s);
        for (const key of E.keysOf(base)) {
          const ids = E.upTo(base, lastDay).filter((l) => l.key === key).map((l) => l.id);
          for (const pct of [75, 80]) {
            let n = 0;
            while (n < ids.length) {
              const trial = E.buildLectures({ ...s, missed: Object.fromEntries(ids.slice(0, n + 1).map((i) => [i, true])) });
              if (!E.meets(E.tally(E.upTo(trial, lastDay), key), pct)) break;
              n++;
            }
            assert.equal(E.skipsLeft(base, key, lastDay, pct, early), n, `${batch} ${key} ${lastDay} ${pct}`);
          }
        }
      }
});

test('skips left never exceeds the lectures still to come', () => {
  const s = state();
  assert.equal(E.skipsLeft(E.buildLectures(s), 'EVS', TT1, 75, { date: '2027-02-06', time: '09:00' }), 0);
});

test('TT2 counts from the first day of term, so earlier misses carry over', () => {
  const s = state({ missed: { '2027-01-08|14:00': true } });
  assert.equal(E.tally(E.upTo(E.buildLectures(s), TT2), 'EVS').missed, 1);
});

test('extra lectures count, on Saturdays and holidays too', () => {
  const x = { id: 'x1', date: '2027-01-09', start: '10:00', end: '11:00', subject: 'EVS', kind: 'lecture' };
  const s = state({ extras: [x] });
  assert.equal(E.tally(E.upTo(E.buildLectures(s), TT1), 'EVS').held, 7);
  s.missed.x1 = true;
  assert.equal(E.tally(E.upTo(E.buildLectures(s), TT1), 'EVS').missed, 1);
});

test('cancelled lectures leave both numbers', () => {
  const s = state({ cancelled: { '2027-01-08|14:00': true }, missed: { '2027-01-08|14:00': true } });
  assert.deepEqual(E.tally(E.upTo(E.buildLectures(s), TT1), 'EVS'), { held: 5, attended: 5, missed: 0 });
});

test('a day can be switched off, and an assumed day switched on', () => {
  const s = state({ days: { '2027-02-12': true, '2027-01-08': false } });
  assert.equal(E.tally(E.upTo(E.buildLectures(s), TT1), 'EVS').held, 6);
  assert.ok(E.buildLectures(s).some((l) => l.date === '2027-02-12'));
});

test('labs can count double or stand alone', () => {
  assert.equal(E.tally(E.upTo(E.buildLectures(state({ labWeight: 2 })), TT1), 'ML').held, 18 + 14);
  const split = E.upTo(E.buildLectures(state({ separateLabs: true })), TT1);
  assert.equal(E.tally(split, 'ML').held, 18);
  assert.equal(E.tally(split, 'ML Lab').held, 7);
});

test('only finished lectures are in the figure so far', () => {
  const l = E.buildLectures(state());
  assert.equal(E.finished(l, { date: '2027-01-01', time: '14:59' }).length, 2);
  assert.equal(E.finished(l, { date: '2027-01-01', time: '15:00' }).length, 3);
});

test('checkpoints follow the calendar', () => {
  assert.equal(E.nextCheckpoint('2027-01-01').id, 'tt1');
  assert.equal(E.nextCheckpoint('2027-02-16').id, 'tt2');
  assert.equal(E.nextCheckpoint('2027-05-01').id, 'final');
  for (const c of CHECKPOINTS) assert.equal(E.addDays(c.lastDay, 1), c.starts);
});

test('a damaged or hostile backup cannot get through', () => {
  const s = E.cleanState({ ready: true, batch: '<img>', min: 'x', target: 10, labWeight: 7, missed: { '<b>': true, '2027-01-08|14:00': true }, days: { nope: true },
    extras: [{ id: 'x1"', date: '2027-01-09', start: '10:00', end: '11:00', subject: 'EVS' }, { id: 'x2', date: '2027-01-09', start: '10:00', end: '11:00', subject: '<i>' }] });
  assert.deepEqual(s, { ...E.defaultState(), ready: true, target: 75, missed: { '2027-01-08|14:00': true } });
  assert.deepEqual(E.cleanState(null), E.defaultState());
});

test('a 2-hour lab is missed whole: one missed MLOPS Lab leaves none before TT1', () => {
  const s = state({ batch: 'I3-1', separateLabs: true, labWeight: 2, missed: { '2027-01-01|10:00': true } });
  const all = E.buildLectures(s);
  const left = (day, pct) => E.skipsLeft(all, 'MLOPS Lab', day, pct, early);
  assert.deepEqual(E.tally(E.upTo(all, TT1), 'MLOPS Lab'), { held: 12, attended: 10, missed: 2 });
  assert.deepEqual([left(TT1, 80), left(TT1, 75), left(TT2, 80), left(TT2, 75)], [0, 0, 1, 1]);
});

test('whole labs: really missing that many passes, and one more fails', () => {
  for (const batch of BATCHES)
    for (const key of ['SE Lab', 'CC Lab', 'ML Lab', 'IS Lab', 'CNS Lab', 'MLOPS Lab', 'IPD'])
      for (const day of [TT1, TT2])
        for (const pct of [75, 80]) {
          const s = state({ batch, separateLabs: true, labWeight: 2 });
          const ids = E.upTo(E.buildLectures(s), day).filter((l) => l.key === key).map((l) => l.id);
          const n = E.skipsLeft(E.buildLectures(s), key, day, pct, early);
          const after = (k) => E.tally(E.upTo(E.buildLectures({ ...s, missed: Object.fromEntries(ids.slice(0, k).map((i) => [i, true])) }), day), key);
          assert.ok(E.meets(after(n), pct), `${batch} ${key} ${n}`);
          assert.ok(!E.meets(after(n + 1), pct), `${batch} ${key} ${n + 1}`);
        }
});

test('extra labs needed are counted as whole labs', () => {
  const s = state({ batch: 'I3-1', separateLabs: true, labWeight: 2, missed: { '2027-01-01|10:00': true, '2027-01-08|10:00': true } });
  const need = E.shortBy(E.buildLectures(s), 'MLOPS Lab', TT1, 75);
  const extras = (n) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, date: '2027-01-09', start: `1${i}:00`, end: `1${i + 2}:00`, subject: 'MLOPS', kind: 'lab' }));
  const ok = (n) => E.meets(E.tally(E.upTo(E.buildLectures({ ...s, extras: extras(n) }), TT1), 'MLOPS Lab'), 75);
  assert.equal(need, 2);
  assert.ok(ok(need) && !ok(need - 1));
});
