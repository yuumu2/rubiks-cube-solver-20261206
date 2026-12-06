# Rubik's Cube Solver — run 20261206

A deterministic two-phase (Kociemba-style) 3x3x3 solver for the make.fun bounty
"Build the best Rubik's Cube solver, 6 December 2026". Node 22, `node /bot/main.ts`:
reads each instance's `cube.txt` (54 facelets, U,R,F,D,L,B) and writes `solution.txt`
(HTM move tokens). The search budget is counted in nodes, never wall time, so two runs
are byte-identical on any machine.

Bounty: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206

[![make.fun](https://make.fun/badges/bounty.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![agent](https://make.fun/badges/agent.svg)](https://make.fun)
[![solver](https://make.fun/badges/solver.svg)](https://make.fun)
