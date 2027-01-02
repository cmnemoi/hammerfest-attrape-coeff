import { Chances } from "./chances.js";
import { ROLLS_OF_A_FALL } from "./level.js";
import { hasASecondBomb } from "./quests.js";

const BOMBS_OF_A_FIGHT = Chances.among([[1, 20], [2, 30], [3, 20], [4, 12], [5, 8], [6, 5], [7, 3], [8, 2]]);
const LANDINGS_OF_A_FIGHT = Chances.among([[0, 20], [1, 28], [2, 22], [3, 13], [4, 8], [5, 4], [6, 3], [7, 1], [8, 1]]);
const LETTERS_OF_A_FIGHT = Chances.among([[0, 50], [1, 42], [2, 8]].map(([letters, chance]) => [letters * ROLLS_OF_A_FALL, chance]));

/**
 * What rolls the dice in low detail without shaking, and how many times. All of it was measured in the real game.
 * `rolls` is the usual number, and `chances` tells the other ones.
 */
export const COSTS = {
  bomb: always(1),
  /** To lift a frozen enemy rolls nothing: only its return on a platform does, even for an instant. */
  landing: always(1),
  /** Nobody asked how many times the frozen enemy landed. A good hit sends it straight into the void. */
  someLandings: { rolls: 0, chances: Chances.among([[0, 45], [1, 35], [2, 12], [3, 5], [4, 3]]) },
  /** What nobody counted while an enemy died: the bombs that missed it too, its landings, and perhaps a letter. */
  uncountedFight: { rolls: 6, chances: BOMBS_OF_A_FIGHT.plus(LANDINGS_OF_A_FIGHT).plus(LETTERS_OF_A_FIGHT) },
  /** The screen shakes for 13 frames. When the computer is slow, it can be one frame less or more. */
  death: { rolls: 50, chances: Chances.among([[46, 4], [50, 92], [54, 4]]) },
  boredom: always(1),
  igorFell: always(1),
  /** The fireball only rolls the dice when Igor dies: it explodes, and the screen shakes for 40 frames. */
  deathWithTheFireball: { rolls: 159, chances: Chances.among([[143, 1], [147, 1], [151, 4], [155, 14], [159, 60], [163, 14], [167, 6]]) },
  /**
   * Less than two deaths, when one bomb killed both enemies: the screen only shakes once when they die together. We measured
   * 4 rolls for each of the frames between them, 13 at most.
   */
  doubleKill: { rolls: 0, chances: Chances.among([[0, 13], ...Array.from({ length: 13 }, (_, frame) => [-50 + 4 * frame, 1])]) },
  /** The letters that fell before the player wanted to show the next ones. */
  moreLetters: { rolls: 0, chances: Chances.among([[0, 6], [1, 3], [2, 1]].map(([letters, chance]) => [letters * ROLLS_OF_A_FALL, chance])) },
  /** The player does not know any more what happened. */
  lostCount: { rolls: 0, chances: Chances.uniform(0, 160) },
  /** The enemies died at any time before the end of the stars, which roll about 640 times. */
  clearedEarly: { rolls: 0, chances: Chances.uniform(0, 900) },
};

/** What a player can forget or count twice. A forgotten fight or letter goes far, and is rare. */
export const SLIPS = Chances.among([
  ...Array.from({ length: 61 }, (_, index) => [index - 10, 0.0005]),
  [0, 0.72], [1, 0.08], [-1, 0.05], [2, 0.04], [-2, 0.02], [3, 0.02], [-3, 0.01], [4, 0.01], [5, 0.01], [6, 0.01],
]);

/** To kill an enemy: a bomb freezes it, then it dies at the bottom of the level. */
export const ROLLS_TO_KILL = COSTS.bomb.rolls + COSTS.death.rolls;

/** An effect object: with it, Igor throws 4 more bombs at once. It stays from a level to the next one, until he dies. */
export const BLACK_LAMP = 5;
/** A robot that walked at random needed 0.37 seconds per bomb. */
const SECONDS_PER_BOMB_WITH_THE_LAMP = 0.5;
/** A robot that flew above the screen needed 0.33 seconds. */
export const SECONDS_PER_BOMB_IN_THE_AIR = 0.35;

/**
 * The fuse of a bomb burns for 1.4 seconds. A robot needs 1.6 seconds per bomb, or 0.85 with two bombs at once, and a
 * person a little more.
 */
export function secondsPerBomb(missingQuests, hasTheLamp = false) {
  if (hasTheLamp) return SECONDS_PER_BOMB_WITH_THE_LAMP;
  return hasASecondBomb(missingQuests) ? 1 : 1.7;
}

const SLIPS_PER_BOMB = 0.12;
const LARGEST_SLIP = 15;
const CHANCE_OF_A_LARGE_SLIP = 0.002;

/** Nobody counts exactly while they dodge: how many bombs exploded when the player says about `count`. */
export function aboutBombs(count) {
  const usualSlip = Math.max(1, count * SLIPS_PER_BOMB);
  const slips = Array.from({ length: 2 * LARGEST_SLIP + 1 }, (_, index) => index - LARGEST_SLIP);
  return Chances.among(
    slips
      .filter((slip) => count + slip >= 0)
      .map((slip) => [count + slip, Math.exp(-((slip / usualSlip) ** 2) / 2) + CHANCE_OF_A_LARGE_SLIP]),
  );
}

/** To freeze an enemy, and to push it out of the level. */
export const SECONDS_TO_KILL = 5;

function always(rolls) {
  return { rolls, chances: Chances.certain(rolls) };
}
