import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
const cornerNames = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const edgeNames = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
type Vector = [number, number, number];
type Cubies = { corners: Uint8Array; edges: Uint8Array };
// Each cubie is packed as piece number times the orientation base, plus orientation.
const normals: Vector[] = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const rights: Vector[] = [[1, 0, 0], [0, 0, -1], [1, 0, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
const downs: Vector[] = [[0, 0, 1], [0, -1, 0], [0, -1, 0], [0, 0, -1], [0, -1, 0], [0, -1, 0]];
const stickers = normals.flatMap((normal, face) =>
  Array.from({ length: 9 }, (_, i) => ({
    normal,
    position: normal.map((n, axis) =>
      n + (i % 3 - 1) * rights[face][axis] + (Math.floor(i / 3) - 1) * downs[face][axis]) as Vector,
  })),
);
const stickerKey = (position: Vector, normal: Vector) => position.join(',') + '/' + normal.join(',');
const stickerIndex = new Map(stickers.map(({ position, normal }, i) => [stickerKey(position, normal), i]));
const solved = [...faces].map(face => face.repeat(9)).join('');

function pieceFacelets(names: string[]) {
  return names.map(name => {
    const pieceNormals = [...name].map(face => normals[faces.indexOf(face)]);
    const position = [0, 1, 2].map(axis => pieceNormals.reduce((sum, n) => sum + n[axis], 0)) as Vector;
    return pieceNormals.map(n => stickerIndex.get(stickerKey(position, n))!);
  });
}

const cornerFacelets = pieceFacelets(cornerNames);
const edgeFacelets = pieceFacelets(edgeNames);

function pieceCodes(names: string[]) {
  const codes = new Map<string, number>();
  for (const [piece, name] of names.entries()) {
    for (let orientation = 0; orientation < name.length; orientation++) {
      const cut = name.length - orientation;
      codes.set(name.slice(cut) + name.slice(0, cut), piece * name.length + orientation);
    }
  }
  return codes;
}

const cornerCodes = pieceCodes(cornerNames);
const edgeCodes = pieceCodes(edgeNames);

function fromFacelets(facelets: string): Cubies {
  function read(positions: number[][], codes: Map<string, number>) {
    return Uint8Array.from(positions, indices => {
      const code = codes.get(indices.map(i => facelets[i]).join(''));
      if (code === undefined) throw new Error('Invalid cube facelets');
      return code;
    });
  }
  return { corners: read(cornerFacelets, cornerCodes), edges: read(edgeFacelets, edgeCodes) };
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function clockwise(vector: Vector, axis: Vector): Vector {
  const parallel = dot(vector, axis);
  const [x, y, z] = vector;
  const [a, b, c] = axis;
  return [a * parallel + y * c - z * b, b * parallel + z * a - x * c, c * parallel + x * b - y * a];
}

const moves = normals.flatMap(axis => {
  const destination = stickers.map(({ position, normal }, source) =>
    dot(position, axis) === 1
      ? stickerIndex.get(stickerKey(clockwise(position, axis), clockwise(normal, axis)))!
      : source,
  );
  let colors = [...solved];
  return Array.from({ length: 3 }, () => {
    const turned = colors.slice();
    for (let i = 0; i < 54; i++) turned[destination[i]] = colors[i];
    colors = turned;
    return fromFacelets(colors.join(''));
  });
});

const cornerSources = moves.map(move => Uint8Array.from(move.corners, code => Math.floor(code / 3)));
const edgeSources = moves.map(move => Uint8Array.from(move.edges, code => code >> 1));

const phase2Moves = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

function orientationCoordinate(pieces: Uint8Array, base: number) {
  let coordinate = 0;
  for (let i = 0; i < pieces.length - 1; i++) coordinate = coordinate * base + pieces[i] % base;
  return coordinate;
}

function orientationTransitions(size: number, base: number, key: keyof Cubies) {
  const length = moves[0][key].length;
  const table = new Uint16Array(size * 18);
  const orientations = new Uint8Array(length);
  for (let coordinate = 0; coordinate < size; coordinate++) {
    let digits = coordinate;
    let sum = 0;
    for (let i = length - 2; i >= 0; i--) {
      orientations[i] = digits % base;
      sum += orientations[i];
      digits = Math.floor(digits / base);
    }
    orientations[length - 1] = (base - sum % base) % base;
    for (let m = 0; m < 18; m++) {
      const turn = moves[m][key];
      let next = 0;
      for (let i = 0; i < length - 1; i++) {
        const source = Math.floor(turn[i] / base);
        next = next * base + (orientations[source] + turn[i]) % base;
      }
      table[coordinate * 18 + m] = next;
    }
  }
  return table;
}

const sliceMasks = [0xf00];
const sliceIndex = new Uint16Array(1 << 12);
for (let mask = 0; mask < 0xf00; mask++) {
  let count = 0;
  for (let bits = mask; bits; bits &= bits - 1) count++;
  if (count === 4) {
    sliceIndex[mask] = sliceMasks.length;
    sliceMasks.push(mask);
  }
}

function sliceCoordinate(edges: Uint8Array) {
  let mask = 0;
  for (let i = 0; i < 12; i++) if (edges[i] >= 16) mask |= 1 << i;
  return sliceIndex[mask];
}

function sliceTransitions() {
  const table = new Uint16Array(sliceMasks.length * 18);
  for (const [index, mask] of sliceMasks.entries()) {
    for (let m = 0; m < 18; m++) {
      let next = 0;
      for (let i = 0; i < 12; i++) next |= ((mask >> (moves[m].edges[i] >> 1)) & 1) << i;
      table[index * 18 + m] = sliceIndex[next];
    }
  }
  return table;
}

// Breadth-first search over a product of two projected coordinates.
function distances(a: Uint16Array, b: Uint16Array, moveCount: number) {
  const width = b.length / moveCount;
  const result = new Uint8Array(a.length / moveCount * width).fill(255);
  const queue = new Uint32Array(result.length);
  let tail = 1;
  result[0] = 0;
  for (let head = 0; head < tail; head++) {
    const state = queue[head];
    const left = Math.floor(state / width) * moveCount;
    const right = state % width * moveCount;
    const distance = result[state] + 1;
    for (let m = 0; m < moveCount; m++) {
      const next = a[left + m] * width + b[right + m];
      if (result[next] === 255) {
        result[next] = distance;
        queue[tail++] = next;
      }
    }
  }
  return result;
}

const twistMove = orientationTransitions(2187, 3, 'corners');
const flipMove = orientationTransitions(2048, 2, 'edges');
const sliceMove = sliceTransitions();
const twistSlice = distances(twistMove, sliceMove, 18);
const flipSlice = distances(flipMove, sliceMove, 18);
const twistFlip = distances(twistMove, flipMove, 18);

function descendingMasks(distance: Uint8Array, a: Uint16Array, b: Uint16Array) {
  const width = b.length / 18;
  const masks = new Uint32Array(distance.length);
  for (let state = 0; state < masks.length; state++) {
    const left = Math.floor(state / width) * 18;
    const right = state % width * 18;
    let mask = 0;
    for (let move = 0; move < 18; move++) {
      if (distance[a[left + move] * width + b[right + move]] < distance[state]) mask |= 1 << move;
    }
    masks[state] = mask;
  }
  return masks;
}

const twistSliceDown = descendingMasks(twistSlice, twistMove, sliceMove);
const flipSliceDown = descendingMasks(flipSlice, flipMove, sliceMove);
const twistFlipDown = descendingMasks(twistFlip, twistMove, flipMove);


const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function permutationRank(pieces: Uint8Array, length: number, start = 0) {
  let rank = 0;
  let seen = 0;
  for (let i = 0; i < length; i++) {
    const piece = pieces[start + i] - start;
    const lowerSeen = seen & ((1 << piece) - 1);
    rank = rank * (length - i) + piece - bitCount[lowerSeen];
    seen |= 1 << piece;
  }
  return rank;
}

const bitCount = new Uint8Array(256);
for (let i = 1; i < bitCount.length; i++) bitCount[i] = bitCount[i >> 1] + (i & 1);

function permutationTransitions(length: number, start: number, key: keyof Cubies, base: number) {
  const table = new Uint16Array(factorial[length] * phase2Moves.length);
  const permutation = new Uint8Array(length);
  const turned = new Uint8Array(length);
  for (let rank = 0; rank < factorial[length]; rank++) {
    let remaining = rank;
    let available = (1 << length) - 1;
    for (let i = 0; i < length; i++) {
      const weight = factorial[length - i - 1];
      let choices = available;
      for (let j = Math.floor(remaining / weight); j > 0; j--) choices &= choices - 1;
      const bit = choices & -choices;
      permutation[i] = 31 - Math.clz32(bit);
      available ^= bit;
      remaining %= weight;
    }
    for (const [column, move] of phase2Moves.entries()) {
      const turn = moves[move][key];
      for (let i = 0; i < length; i++) {
        turned[i] = permutation[Math.floor(turn[start + i] / base) - start];
      }
      table[rank * 10 + column] = permutationRank(turned, length);
    }
  }
  return table;
}

const cornerMove = permutationTransitions(8, 0, 'corners', 3);
const outerMove = permutationTransitions(8, 0, 'edges', 2);
const middleMove = permutationTransitions(4, 8, 'edges', 2);
const cornerMiddle = distances(cornerMove, middleMove, 10);
const outerMiddle = distances(outerMove, middleMove, 10);

// Exact phase-two distances near solved, with one move toward solved per entry.
const suffixRadius = 7;
const suffixSlots = 1 << 21;
const suffixKeys = new Uint32Array(suffixSlots);
const suffixData = new Uint16Array(suffixSlots);

function suffixSlot(key: number, middle: number) {
  const hash = Math.imul(key ^ (key >>> 16), 0x9e3779b1) ^ Math.imul(middle, 0x85ebca6b);
  let slot = (hash ^ (hash >>> 13)) & (suffixSlots - 1);
  while (suffixData[slot] && (suffixKeys[slot] !== key || (suffixData[slot] & 31) !== middle)) {
    slot = (slot + 1) & (suffixSlots - 1);
  }
  return slot;
}

function initSuffixes() {
  const inverseColumns = phase2Moves.map(move =>
    phase2Moves.indexOf(move - move % 3 + 2 - move % 3));
  const queue = new Uint32Array(suffixSlots);
  const root = suffixSlot(0, 0);
  suffixData[root] = 15 << 5;
  queue[0] = root;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const slot = queue[head];
    const data = suffixData[slot];
    const depth = data >> 9;
    if (depth === suffixRadius) break;
    const corner = Math.floor(suffixKeys[slot] / 40320);
    const outer = suffixKeys[slot] % 40320;
    const middle = data & 31;
    for (let column = 0; column < 10; column++) {
      const nextKey = cornerMove[corner * 10 + column] * 40320 + outerMove[outer * 10 + column];
      const nextMiddle = middleMove[middle * 10 + column];
      const next = suffixSlot(nextKey, nextMiddle);
      if (suffixData[next]) continue;
      suffixKeys[next] = nextKey;
      suffixData[next] = ((depth + 1) << 9) | (inverseColumns[column] << 5) | nextMiddle;
      queue[tail++] = next;
      if (tail === suffixSlots) throw new Error('Phase-two suffix table is full');
    }
  }
}

initSuffixes();

function inverse(cube: Cubies): Cubies {
  const corners = new Uint8Array(8);
  const edges = new Uint8Array(12);
  for (const [slot, code] of cube.corners.entries()) {
    corners[Math.floor(code / 3)] = slot * 3 + (3 - code % 3) % 3;
  }
  for (const [slot, code] of cube.edges.entries()) edges[code >> 1] = slot * 2 + (code & 1);
  return { corners, edges };
}

// Cyclic coordinate rotation sends R to U, U to F, and F to R.
const rotations = [(v: Vector) => v, ([x, y, z]: Vector): Vector => [z, x, y],
  ([x, y, z]: Vector): Vector => [y, z, x]];
const frames = rotations.map(rotate => ({
  stickerMap: stickers.map(({ position, normal }) => stickerIndex.get(stickerKey(rotate(position), rotate(normal)))!),
  faceMap: normals.map(normal => normals.findIndex(other => dot(other, rotate(normal)) === 1)),
}));

function variants(facelets: string) {
  return frames.flatMap(({ stickerMap, faceMap }) => {
    const colors = new Array<string>(54);
    for (let i = 0; i < 54; i++) colors[stickerMap[i]] = faces[faceMap[faces.indexOf(facelets[i])]];
    const cube = fromFacelets(colors.join(''));
    return [cube, inverse(cube)].map((state, index) => ({
      state,
      twist: orientationCoordinate(state.corners, 3),
      flip: orientationCoordinate(state.edges, 2),
      slice: sliceCoordinate(state.edges),
      restore(path: number[]) {
        if (index) path.reverse();
        return path.map(move => {
          const power = move % 3;
          return faceMap.indexOf((move / 3) | 0) * 3 + (index ? 2 - power : power);
        });
      },
    }));
  });
}

function allowedColumns(columns: number[]) {
  return Array.from({ length: 7 }, (_, slot) => {
    const previous = slot - 1;
    return columns.map((move, column) => ({ face: (move / 3) | 0, column }))
      .filter(({ face }) => face !== previous && face !== previous - 3)
      .map(({ column }) => column);
  });
}

const phase1Allowed = allowedColumns(Array.from({ length: 18 }, (_, move) => move));
const phase2Allowed = allowedColumns(phase2Moves);
const phase1Masks = phase1Allowed.map(columns => columns.reduce((mask, column) => mask | (1 << column), 0));
const moveFaces = Array.from({ length: 18 }, (_, move) => (move / 3) | 0);

function phase1Distance(twist: number, flip: number, slice: number) {
  return Math.max(twistSlice[twist * 495 + slice], flipSlice[flip * 495 + slice], twistFlip[twist * 2048 + flip]);
}

const instanceLimit = 29_000_000;
const globalLimit = 10 * instanceLimit;
const globalBudget = { remaining: globalLimit };

class Search {
  remaining = instanceLimit;
  path = new Int8Array(32);
  cornerStack = Array.from({ length: 32 }, () => new Uint8Array(8));
  edgeStack = Array.from({ length: 32 }, () => new Uint8Array(12));
  stopAt = 0;
  solutionLength = 0;
  maxLength = 0;
  phase1Length = 0;

  phase2(corner: number, outer: number, middle: number, left: number, depth: number, previous: number): boolean {
    if (this.remaining <= this.stopAt) return false;
    this.remaining--;
    if (cornerMiddle[corner * 24 + middle] > left || outerMiddle[outer * 24 + middle] > left) return false;
    if ((corner | outer | middle) === 0) {
      this.solutionLength = depth;
      return true;
    }
    if (left <= suffixRadius) {
      const entry = suffixData[suffixSlot(corner * 40320 + outer, middle)];
      if (entry === 0 || (entry >> 9) > left) return false;
      // The suffix is valid even if its first turn can merge with the prefix.
      const end = depth + (entry >> 9);
      while (depth < end) {
        const data = suffixData[suffixSlot(corner * 40320 + outer, middle)];
        const column = (data >> 5) & 15;
        this.path[depth++] = phase2Moves[column];
        corner = cornerMove[corner * 10 + column];
        outer = outerMove[outer * 10 + column];
        middle = middleMove[middle * 10 + column];
      }
      this.solutionLength = end;
      return true;
    }
    for (const column of phase2Allowed[previous + 1]) {
      const move = phase2Moves[column];
      this.path[depth] = move;
      if (this.phase2(cornerMove[corner * 10 + column], outerMove[outer * 10 + column],
        middleMove[middle * 10 + column], left - 1, depth + 1, moveFaces[move])) return true;
      if (this.remaining <= this.stopAt) break;
    }
    return false;
  }

  // Replay the prefix only when a leaf reaches G1. Shared prefixes stay cached.
  cachedPrefix = 0;

  finish(previous: number) {
    for (let depth = this.cachedPrefix; depth < this.phase1Length; depth++) {
      const move = this.path[depth];
      const beforeCorners = this.cornerStack[depth];
      const beforeEdges = this.edgeStack[depth];
      const corners = this.cornerStack[depth + 1];
      const edges = this.edgeStack[depth + 1];
      const cornerSource = cornerSources[move];
      const edgeSource = edgeSources[move];
      for (let i = 0; i < 8; i++) corners[i] = beforeCorners[cornerSource[i]];
      for (let i = 0; i < 12; i++) edges[i] = beforeEdges[edgeSource[i]];
    }
    this.cachedPrefix = this.phase1Length;
    const edges = this.edgeStack[this.phase1Length];
    const corner = permutationRank(this.cornerStack[this.phase1Length], 8);
    const outer = permutationRank(edges, 8);
    const middle = permutationRank(edges, 4, 8);
    const limit = this.maxLength - this.phase1Length;
    const lower = Math.max(cornerMiddle[corner * 24 + middle], outerMiddle[outer * 24 + middle]);
    // One exact-table probe covers every bound through its radius.
    if (lower <= Math.min(suffixRadius, limit) &&
      this.phase2(corner, outer, middle, Math.min(suffixRadius, limit), this.phase1Length, previous)) return true;
    for (let length = Math.max(lower, suffixRadius + 1); length <= limit && this.remaining > this.stopAt; length++) {
      if (this.phase2(corner, outer, middle, length, this.phase1Length, previous)) return true;
    }
    return false;
  }

  phase1(twist: number, flip: number, slice: number, left: number, depth: number, previous: number): boolean {
    if (this.remaining <= this.stopAt) return false;
    this.remaining--;
    const twistSliceIndex = twist * 495 + slice;
    const flipSliceIndex = flip * 495 + slice;
    const twistDistance = twistSlice[twistSliceIndex];
    const flipDistance = flipSlice[flipSliceIndex];
    const twistFlipIndex = twist * 2048 + flip;
    const orientationDistance = twistFlip[twistFlipIndex];
    if (twistDistance > left || flipDistance > left || orientationDistance > left) return false;
    if (left === 0) return this.finish(previous);

    let candidates = phase1Masks[previous + 1];
    if (left === 1) {
      // A trailing G1 move can be moved across the phase boundary.
      candidates &= twistGoalMoves[twist] & flipGoalMoves[flip] & sliceGoalMoves[slice] & ~phase2MoveMask;
    } else {
      if (twistDistance === left) candidates &= twistSliceDown[twistSliceIndex];
      if (flipDistance === left) candidates &= flipSliceDown[flipSliceIndex];
      if (orientationDistance === left) candidates &= twistFlipDown[twistFlipIndex];
    }
    while (candidates) {
      const bit = candidates & -candidates;
      candidates ^= bit;
      const move = 31 - Math.clz32(bit);
      this.path[depth] = move;
      if (this.cachedPrefix > depth) this.cachedPrefix = depth;
      if (this.phase1(twistMove[twist * 18 + move], flipMove[flip * 18 + move],
        sliceMove[slice * 18 + move], left - 1, depth + 1, moveFaces[move])) return true;
      if (this.remaining <= this.stopAt) break;
    }
    return false;
  }

  attempt(variant: ReturnType<typeof variants>[number], depth: number, cap: number) {
    const before = this.remaining;
    this.stopAt = before - Math.min(before, globalBudget.remaining);
    this.maxLength = cap;
    this.phase1Length = depth;
    this.cachedPrefix = 0;
    this.cornerStack[0].set(Uint8Array.from(variant.state.corners, code => Math.floor(code / 3)));
    this.edgeStack[0].set(Uint8Array.from(variant.state.edges, code => code >> 1));
    const found = depth <= cap && this.phase1(variant.twist, variant.flip, variant.slice, depth, 0, -1);
    globalBudget.remaining -= before - this.remaining;
    if (!found) return undefined;
    const reduced: number[] = [];
    for (let depth = 0; depth < this.solutionLength; depth++) {
      const move = this.path[depth];
      const last = reduced[reduced.length - 1];
      if (moveFaces[move] !== moveFaces[last]) {
        reduced.push(move);
      } else {
        reduced.pop();
        const power = (last % 3 + move % 3 + 2) % 4;
        if (power) reduced.push(moveFaces[move] * 3 + power - 1);
      }
    }
    return variant.restore(reduced);
  }
}

function goalMoves(table: Uint16Array) {
  return Uint32Array.from({ length: table.length / 18 }, (_, coordinate) => {
    let mask = 0;
    for (let move = 0; move < 18; move++) {
      if (table[coordinate * 18 + move] === 0) mask |= 1 << move;
    }
    return mask;
  });
}

const twistGoalMoves = goalMoves(twistMove);
const flipGoalMoves = goalMoves(flipMove);
const sliceGoalMoves = goalMoves(sliceMove);
const phase2MoveMask = phase2Moves.reduce((mask, move) => mask | (1 << move), 0);

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const jobs = readdirSync(input).sort().map(id => ({
  id,
  search: new Search(),
  variants: variants(readFileSync(join(input, id, 'cube.txt'), 'utf8').trim()),
  best: [] as number[],
}));

// A cap of 30 leaves room for a short phase-one prefix and a phase-two solution.
for (const job of jobs) {
  const variant = job.variants[0];
  const lower = phase1Distance(variant.twist, variant.flip, variant.slice);
  let solution: number[] | undefined;
  for (let depth = lower; depth <= 12 && solution === undefined; depth++) {
    solution = job.search.attempt(variant, depth, 30);
  }
  if (solution === undefined) throw new Error('Could not secure a solution for ' + job.id);
  job.best = solution;
}

for (const job of jobs) {
  // Visit shallow phase-one splits first, alternating axis and search direction.
  for (let depth = 0; depth < job.best.length && job.search.remaining && globalBudget.remaining; depth++) {
    for (const variant of job.variants) {
      while (depth < job.best.length && job.search.remaining && globalBudget.remaining) {
        if (phase1Distance(variant.twist, variant.flip, variant.slice) > depth) break;
        const solution = job.search.attempt(variant, depth, job.best.length - 1);
        if (solution === undefined) break;
        job.best = solution;
      }
    }
  }
}

for (const { id, best } of jobs) {
  mkdirSync(join(output, id), { recursive: true });
  const tokens = best.map(move => faces[moveFaces[move]] + ['', '2', "'"][move % 3]);
  writeFileSync(join(output, id, 'solution.txt'), tokens.join(' ') + '\n');
}
