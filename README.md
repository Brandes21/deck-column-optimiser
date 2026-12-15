# Deck column optimiser

Interactive tool for a three-column continuous concrete bridge deck. The middle column sits at L/2; the two outer columns move to find the cantilever lengths a₁, a₂ that balance hogging and sagging moments under self-weight and Eurocode LM1.

Open `index.html` in a browser. No install or server needed. With GitHub Pages (Settings → Pages → branch `main`, folder `/ (root)`) it runs online.

## Model
- 2D frame finite-element model (deck + 3 columns), Euler–Bernoulli beam elements of about 0.25 m, linear elastic, uncracked. Concrete C30/37, E_cm = 33 GPa (only affects deflections; moments depend on relative stiffness). Diagram labels: current curve in blue, envelope max/min in grey. Hover the diagram for PT alone / loads without PT / combined, at the traffic position and as envelope..
- Support layouts:
  1. Rigid column–deck joints, fixed column bases (default)
  2. Outer columns hinged at top and bottom, middle column fixed at base and rigidly joined to the deck
  3. Rigid column–deck joints, pinned column bases
- Loads: self-weight G (deck width × depth × concrete weight), LM1 tandem (300/200/100 kN axles in lanes 1–3, 1.2 m apart) and LM1 UDL (9 kN/m² in lane 1, 2.5 kN/m² elsewhere) on 3 m lanes, lumped into one line beam. Each load can be switched off and factored (γ_G, γ_Q).
- Envelope from influence lines: the tandem is moved over every position (including partly off the deck); the UDL is placed only on the adverse parts of each influence line.
- Post-tensioning (optional): tendon of parabolic segments through anchors (deck ends), high points over the columns and low points in the spans (port of the GhPython tendon component). Force P = σ_cp × deck area (default 5 MPa). Equivalent loads (segment loads w = 2aP, anchor forces V and P, anchor end moments P·e) are applied to the same frame model, giving primary + secondary PT moments. The tendon follows the columns, so the optimiser includes PT.
- The diagram shows one load state (tandem at the slider position, UDL on the whole deck) with the envelope dashed; optional deflected shape.
- M_hog,i is the largest hogging moment just left or right of column i; M_sag is the largest sagging moment in either span.

## Project files
"Save project" downloads all settings (geometry, loads, factors, post-tensioning, layout, objective) as a `.json` file, plus a summary of the current result. "Open project" loads such a file back.

## Objectives (i = A, B, C)
| Objective | Formula |
|---|---|
| Largest gap (default) | min max_i \| \|M_hog,i\| − M_sag \| |
| RMS gap | min √( ⅓ Σ_i (\|M_hog,i\| − M_sag)² ) |
| Mean gap | min ⅓ Σ_i \| \|M_hog,i\| − M_sag \| |
| Smallest max \|M\| | min max( \|M_hog,A\|, \|M_hog,B\|, \|M_hog,C\|, M_sag ) |

Optimiser: 25 × 25 grid search over the a₁, a₂ ranges (diagonal only when "symmetric" is on, the default), then pattern search to 0.01 m.

## Files
- `index.html` – the built page (open this)
- `src/solver.js` – FE solver, also usable in Node: `require('./src/solver.js')`
- `src/ui.js`, `src/head.html`, `src/body.html` – page sources; run `./build.sh` to rebuild `index.html`
- `tests/verify_solver.js` – hand formulas, joint equilibrium, mesh convergence, brute-force envelope (`cd tests && node verify_solver.js`; writes `cases.json` for the next script)
- `tests/compare_opensees.py` – random layouts vs OpenSees (`pip install openseespy`)
- `tests/layouts/` – the three support layouts vs OpenSees, and a shear-deformation (Timoshenko) check
- `tests/post_tensioning/` – tendon port vs the Python reference (`pt_test.js` runs `pt_py_ref.py`), determinate checks (cantilever M = P·e, linear secondary moments), PT load case vs OpenSees (`pt_os.py` after `pt_test.js`), free-end moment check (`endchk.js`)
- `tests/edge_cases/` – independent QA suite: OpenSees comparisons (`gen_cases.js` then `os_compare.py` / `os_exact.py`), envelope brute force (`env_check.js`), robustness (`robust.js`), mesh convergence (`mesh_conv.js`), optimiser vs brute force (`brute_opt.js`), page tests with Playwright (`page_test.py`). Run from inside the folder.

## Known limitations
- Mesh points closer than 1e-6·L are merged; extreme inputs below that are not validated further.
- PT: one tendon, constant force P (no friction or long-term losses), γ_P = 1.0.
- Inputs are not validated (e.g. column range beyond L/2, empty fields).
- Lane count is not capped by deck width (EN 1991-2 allows floor(w/3)).
- Uncracked sections, no creep, temperature, shrinkage or settlement; no transverse distribution between lanes.
