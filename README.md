# Attendance

A phone app that shows what missing a lecture does to your attendance before you miss it.
T.Y. BTech I3, Sem VI, Jan-May 2027. Required 75%, target 80%, per subject and overall.

It is a plain web app with no build step. Marks are stored only on the phone that made them.

## Files

- `js/data.js`: timetable, holidays, test dates. Edit this if the college changes something.
- `js/engine.js`: attendance calculations.
- `js/app.js`, `css/style.css`, `index.html`: the screens.
- `sw.js`: keeps a copy on the phone so the app opens without internet.
- `tests/`: run with `npm test`.

## Changing the app after it is online

1. Edit the files and run `npm test`.
2. Raise `VERSION` in `sw.js` (for example `attendance-2` to `attendance-3`). Phones keep the old copy otherwise.
3. Publish again. Phones pick it up the second time the app is opened. Marks are kept.

## Themes

Castle, Cats and Plain, chosen in Settings. The pictures are original and live in `themes/`; `js/themes.js` says which picture goes where. Any new picture must also be added to `FILES` in `sw.js` so it works offline.
