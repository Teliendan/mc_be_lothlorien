# Dev scripts (not shipped)

In-game helper scripts kept out of `lothlorien_bp/scripts/` so they do not ship in the pack.
They are not wired up: to use one, copy it into `lothlorien_bp/scripts/`, import it from `main.js`
(call its handler from `onScriptEvent`), and take it out again before committing.

| File | Command |
|---|---|
| `showcase.js` | `/scriptevent tel_lothlorien:showcase [variant] [n] [rot]` lays out giant Mallorn structures |
| `ladder_speed.js` | `tel_lothlorien:ladder_speed` toggles a readout of real climb speeds on a ladder and on the Elven rope (by input) |

Kept in the pack on purpose: `tel_lothlorien:depth` (depth estimate), `tel_lothlorien:debug` (actionbar, depth-change chat and
content-log lines), `tel_lothlorien:harmony [value]` (shows or sets Harmony, -60..+10; needed by the deer test plan) and `tel_lothlorien:renown`.
