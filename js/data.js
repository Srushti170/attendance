// Everything specific to this class and semester lives in this file.
// Sources: "Time table for the academic term: Jan-May 2027", T.Y. BTech I3, Sem VI
//          "Updated Department Academic Calendar", Even Sem 2026-27

export const BATCHES = ['I3-1', 'I3-2'];

export const SUBJECTS = ['SE', 'CC', 'ML', 'IS', 'CNS', 'MLOPS', 'EVS', 'ARC', 'IPD'];

// Only names printed on the timetable are spelled out.
export const SUBJECT_NOTES = {
  ARC: 'Generative Deep Learning with TensorFlow',
  IPD: 'Innovative Product Development, Research/Project Work',
};

const lec = (start, subject, room) => ({ start, end: plus(start, 1), subject, room, kind: 'lecture' });
const lab = (start, one, two) => ({
  start,
  end: plus(start, 2),
  kind: 'lab',
  batches: { 'I3-1': { subject: one[0], room: one[1] }, 'I3-2': { subject: two[0], room: two[1] } },
});
function plus(time, hours) {
  return String(Number(time.slice(0, 2)) + hours).padStart(2, '0') + ':00';
}

// Keys are weekdays, 1 = Monday. Saturday has no fixed lectures.
export const TIMETABLE = {
  1: [
    lec('08:00', 'SE', '66'),
    lec('09:00', 'CC', '66'),
    lab('10:00', ['ML', 'L6'], ['IS', 'L3']),
    lec('13:00', 'CNS', '27'),
    lec('14:00', 'ML', '27'),
    lec('15:00', 'MLOPS', '27'),
  ],
  2: [
    lec('08:00', 'IS', '66'),
    lec('09:00', 'CNS', '66'),
    lec('10:00', 'ML', '66'),
    lab('12:00', ['CNS', 'L3'], ['MLOPS', 'L6']),
    { start: '14:00', end: '16:00', subject: 'IPD', room: '', kind: 'project' },
  ],
  3: [
    lec('11:00', 'SE', '66'),
    lab('12:00', ['CC', 'L3'], ['SE', 'L6']),
    lec('15:00', 'CNS', '66'),
    lec('16:00', 'MLOPS', '66'),
    lec('17:00', 'MLOPS', '66'),
  ],
  4: [
    lec('08:00', 'CC', '65'),
    lec('09:00', 'IS', '65'),
    lec('10:00', 'SE', '65'),
    lab('12:00', ['IS', 'L1'], ['ML', 'L2']),
    lab('14:00', ['SE', 'L6'], ['CC', 'L3']),
  ],
  5: [
    lab('10:00', ['MLOPS', 'L1'], ['CNS', 'L2']),
    lec('12:00', 'ML', '64'),
    lec('14:00', 'EVS', '66'),
    lec('15:00', 'IS', '66'),
    lec('16:00', 'CC', '66'),
    lec('17:00', 'ARC', '66'),
  ],
};

export const TERM = { start: '2027-01-01', end: '2027-04-24' };

// Attendance is always counted from the first day of term up to lastDay.
export const CHECKPOINTS = [
  { id: 'tt1', label: 'TT1', name: 'Term Test 1', starts: '2027-02-16', lastDay: '2027-02-15' },
  { id: 'tt2', label: 'TT2', name: 'Term Test 2', starts: '2027-04-08', lastDay: '2027-04-07' },
  { id: 'final', label: 'Final list', name: 'Final Defaulter List', starts: '2027-04-23', lastDay: '2027-04-22' },
];

// classes: whether the regular timetable runs that day.
// assumed: the calendar names the event but does not say if lectures are held,
//          so the app says so and lets you switch the day.
export const CALENDAR = [
  { from: '2027-01-20', label: 'Mentor-Mentee Meeting (TY)', kind: 'event', classes: true },
  { from: '2027-01-26', label: 'Republic Day', kind: 'holiday', classes: false },
  { from: '2027-02-01', label: 'Attendance list displayed', kind: 'event', classes: true },
  { from: '2027-02-12', label: 'Sports Day', kind: 'event', classes: false, assumed: true },
  { from: '2027-02-16', to: '2027-02-18', label: 'Term Test 1', kind: 'exam', classes: false },
  { from: '2027-02-19', label: 'Shivaji Maharaj Jayanti', kind: 'holiday', classes: false },
  { from: '2027-03-01', label: 'Attendance list displayed', kind: 'event', classes: true },
  { from: '2027-03-05', to: '2027-03-06', label: 'Hackniche', kind: 'event', classes: true, assumed: true },
  { from: '2027-03-10', label: 'Ramzan Id', kind: 'holiday', classes: false },
  { from: '2027-03-17', to: '2027-03-19', label: 'Trinity', kind: 'event', classes: false, assumed: true },
  { from: '2027-03-23', label: 'Dhulivandan', kind: 'holiday', classes: false },
  { from: '2027-03-25', label: 'Annual Day', kind: 'event', classes: false, assumed: true },
  { from: '2027-03-26', label: 'Good Friday', kind: 'holiday', classes: false },
  { from: '2027-03-27', to: '2027-03-28', label: 'CodeShastra', kind: 'event', classes: true },
  { from: '2027-03-31', label: 'Mentor-Mentee Meeting (TY)', kind: 'event', classes: true },
  { from: '2027-04-01', label: 'Attendance list displayed', kind: 'event', classes: true },
  { from: '2027-04-07', label: 'Gudi Padwa', kind: 'holiday', classes: false },
  { from: '2027-04-08', to: '2027-04-10', label: 'Term Test 2', kind: 'exam', classes: false },
  { from: '2027-04-12', to: '2027-04-13', label: 'Term Test 3', kind: 'exam', classes: false, assumed: true },
  { from: '2027-04-14', label: 'Dr. Ambedkar Jayanti', kind: 'holiday', classes: false },
  { from: '2027-04-15', label: 'Ram Navmi', kind: 'holiday', classes: false },
  { from: '2027-04-16', label: 'Term Test 3', kind: 'exam', classes: false, assumed: true },
  { from: '2027-04-19', label: 'Mahavir Jayanti', kind: 'holiday', classes: false },
  { from: '2027-04-22', label: 'Term work submission, Improvement Week', kind: 'event', classes: false, assumed: true },
  { from: '2027-04-23', label: 'Term work submission, final defaulter list', kind: 'event', classes: false, assumed: true },
  { from: '2027-04-24', label: 'Term end', kind: 'event', classes: false },
];
