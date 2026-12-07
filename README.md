# Deck column optimiser

Interactive tool for a three-column continuous concrete deck. The middle column is at L/2; the two outer columns move to find the cantilever lengths a₁, a₂ that balance hogging and sagging moments under self-weight and Eurocode LM1.

Open `index.html` in a browser. No install or server needed.

## Model
- 2D frame FE (deck + 3 columns), Euler–Bernoulli beams, linear elastic. Columns fixed at the base and rigidly connected to the deck.
- Loads: self-weight G, LM1 tandem (300/200/100 kN axles, 1.2 m apart) and LM1 UDL (9 / 2.5 kN/m²) on 3 m lanes, line-beam model. Each load can be switched off and factored (γ_G, γ_Q).
- Envelope from influence lines: tandem moved over all positions, UDL on adverse parts only.
- Objectives (i = A, B, C):
  - Largest gap: min max_i | |M_hog,i| − M_sag |
  - RMS gap: min √(⅓ Σ (|M_hog,i| − M_sag)²)
  - Mean gap: min ⅓ Σ | |M_hog,i| − M_sag |
  - Smallest max |M|: min max(|M_hog,A|, |M_hog,B|, |M_hog,C|, M_sag)
- Optimiser: 25 × 25 grid search, then pattern search to 0.01 m.

## Files
- `index.html` – the built page
- `src/solver.js` – FE solver (also runs in Node: `require('./src/solver.js')`)
- `src/ui.js`, `src/head.html`, `src/body.html` – page sources; run `./build.sh` to rebuild `index.html`
- `tests/verify_solver.js` – hand-formula, equilibrium, mesh and envelope checks (`node tests/verify_solver.js`)
- `tests/compare_opensees.py` – compares against OpenSees (`pip install openseespy`; run after `verify_solver.js`, which writes `cases.json`)

## Assumptions
Column height 8 m (default), E = 34 GPa, uncracked sections, no shear deformation, no temperature, creep, shrinkage or settlement.
