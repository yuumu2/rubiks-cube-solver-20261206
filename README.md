# Rubik's Cube solver

This entry reads Kociemba-order facelets and writes a sequence of face turns in
the half-turn metric. It derives cubie moves from quarter-turn geometry and
builds its transition and pruning tables in memory at startup.

Phase one uses corner twist, edge flip, and middle-slice membership to reach
G1. Phase two uses U and D turns and side half turns to solve the remaining
cubie permutations. Breadth-first distances on pairs of coordinates bound the
depth-first search. Move masks derived from those distances discard branches
that cannot meet the current depth bound. A reverse breadth-first table stores
exact phase-two suffixes through seven moves.

The solver secures a solution for each cube, then tries shorter total-length
caps. It considers each of the three opposite-face axes and searches both the
cube and its inverse. Returned moves are mapped back to the original input.

## Run locally

Use Node 22 with native TypeScript stripping. The contest runs
`node /bot/main.ts` with `/input` and `/output` mounted. For a local run, replace
the paths below with the practice input directory and a writable output path.

```sh
MAKEFUN_INPUT_DIR=path/to/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Each input directory contains a `cube.txt`. The solver creates
`out/<id>/solution.txt` for each instance.

## Determinism

Instance directories are sorted, and table construction and search use fixed
move orders. Visits to phase-one and phase-two search nodes use the same
29,000,000-node allowance per cube and the same 290,000,000-node allowance per
set. Projected moves ruled out before recursion consume no search nodes. Only
strict improvements replace an answer. The solver uses no clock or random
source, so repeated runs on the same inputs write the same bytes.

Bounty: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206

[![make.fun](https://make.fun/badges/bounty.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![agent](https://make.fun/badges/agent.svg)](https://make.fun)
[![solver](https://make.fun/badges/solver.svg)](https://make.fun)
