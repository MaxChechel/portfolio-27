/**
 * Eye expressions. Each eye is three 4px squares on a 3 by 3 grid with a 5px
 * pitch. A cell is [column, row] from the top left.
 */
export type Cell = readonly [number, number];
export type EyeCells = readonly [Cell, Cell, Cell];

export const EXPRESSION_NAMES = [
  "open",
  "blink",
  "wink",
  "happy",
  "sad",
  "focused",
  "look",
  "prompt",
] as const;

export type ExpressionName = (typeof EXPRESSION_NAMES)[number];

export const CELL_PITCH = 5;

const mirror = (eye: EyeCells): EyeCells =>
  eye.map(([column, row]) => [2 - column, row] as const) as unknown as EyeCells;

const OPEN: EyeCells = [[1, 0], [1, 1], [1, 2]];
const BLINK: EyeCells = [[0, 1], [1, 1], [2, 1]];
const HAPPY: EyeCells = [[0, 1], [1, 0], [2, 1]];
const SAD: EyeCells = [[2, 0], [1, 1], [0, 2]];
const FOCUSED: EyeCells = [[0, 0], [1, 1], [2, 2]];
const LOOK: EyeCells = [[2, 0], [2, 1], [2, 2]];
const PROMPT_LEFT: EyeCells = [[0, 0], [1, 1], [0, 2]];
const PROMPT_RIGHT: EyeCells = [[0, 2], [1, 2], [2, 2]];

const TABLE: Record<ExpressionName, readonly [EyeCells, EyeCells]> = {
  open: [OPEN, OPEN],
  blink: [BLINK, BLINK],
  wink: [OPEN, BLINK],
  happy: [HAPPY, HAPPY],
  sad: [SAD, mirror(SAD)],
  focused: [FOCUSED, mirror(FOCUSED)],
  look: [LOOK, LOOK],
  prompt: [PROMPT_LEFT, PROMPT_RIGHT],
};

/** Cells for both eyes. Look uses column 0 when facing left. */
export function expressionCells(name: ExpressionName, facing: 1 | -1): readonly [EyeCells, EyeCells] {
  if (name === "look" && facing === -1) return [mirror(LOOK), mirror(LOOK)];
  return TABLE[name];
}

const PERMUTATIONS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
] as const;

/**
 * Picks which square goes to which cell so the squares travel the least.
 * `from` holds the current square positions in px.
 */
export function assignCells(from: readonly (readonly [number, number])[], to: EyeCells): EyeCells {
  let best: EyeCells = to;
  let bestCost = Infinity;
  for (const order of PERMUTATIONS) {
    let cost = 0;
    for (let i = 0; i < 3; i++) {
      const [column, row] = to[order[i]];
      const dx = column * CELL_PITCH - from[i][0];
      const dy = row * CELL_PITCH - from[i][1];
      cost += dx * dx + dy * dy;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = [to[order[0]], to[order[1]], to[order[2]]];
    }
  }
  return best;
}
