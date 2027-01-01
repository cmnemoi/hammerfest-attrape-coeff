/** What happens in one level of a route: the wait, the fight, then the bombs until the fireball. */
import { ROLLS_TO_KILL, SECONDS_TO_KILL } from "./costs.js";
import { Dice, advance, advanceBy } from "./dice.js";
import { enterLevel } from "./entry.js";
import { ROLLS_OF_A_FALL } from "./level.js";
import { usualStateAfterTheStars } from "./stars.js";

export const LAST_LEVEL = 6;

/**
 * How long we stay in a level before we kill its last enemy. The number of rolls of a stage is never sure,
 * because of the frames of the stars: we keep a few bombs to spare.
 */
export const PACES = {
  /** In the level where we are, once its stars are over. */
  now: { seconds: 0, falls: 0, spare: 0 },
  /** Before the stars and before any letter: it leaves the most time for the bombs. */
  fast: { seconds: 0, falls: 0, spare: 0 },
  /** Until the second letter: the stars roll the dice for us, then the letter tells where they are. */
  stars: { seconds: 20, falls: 2, spare: 10 },
};
/** The stars begin after 8 seconds: a person who tried could not kill two enemies before. */
const MOST_ENEMIES_IN_A_HURRY = 1;
export const SPARE_PER_ENEMY = 4;
export const SECONDS_BETWEEN_LEVELS = 4;

/** It takes 60 seconds with 3 lives, and 52 with 6. Nobody plays exactly as quickly as we think. */
const SECONDS_BEFORE_THE_FIREBALL = 49;

export function enter(level, state, { levels, stock }) {
  const dice = new Dice(state);
  enterLevel(dice, levels[level], stock);
  return dice.state;
}

/**
 * Where the dice are when the enemies of a level are dead. Nobody hurries twice in a row: no letter would have verified
 * the count of two fights.
 */
export function clearingsOf({ level, enemies }, afterTheEntry, exit, game) {
  const paces = exit.isVerified && enemies <= MOST_ENEMIES_IN_A_HURRY ? ["fast", "stars"] : ["stars"];
  return paces.map((pace) => {
    const seconds = PACES[pace].seconds + enemies * SECONDS_TO_KILL;
    const state = advanceBy(stateAfterTheWait(afterTheEntry, pace), enemies * ROLLS_TO_KILL);
    return {
      ...exit,
      state,
      rolls: exit.rolls + rollsBetween(exit.state, state),
      spare: PACES[pace].spare + enemies * SPARE_PER_ENEMY,
      seconds: exit.seconds + seconds,
      isVerified: pace === "stars",
      stage: { level, pace },
      calmBombs: bombsBeforeTheFireball(seconds, game),
    };
  });
}

export function bombsBeforeTheFireball(secondsInTheLevel, game) {
  return bombsUntil(SECONDS_BEFORE_THE_FIREBALL, secondsInTheLevel, game);
}

export function bombsUntil(secondsAtTheEnd, secondsInTheLevel, { secondsPerBomb }) {
  return Math.max(0, Math.floor((secondsAtTheEnd - secondsInTheLevel) / secondsPerBomb));
}

function stateAfterTheWait(afterTheEntry, pace) {
  if (pace === "fast") return afterTheEntry;
  return advanceBy(usualStateAfterTheStars(afterTheEntry), (PACES[pace].falls - 1) * ROLLS_OF_A_FALL);
}

function rollsBetween(start, end) {
  let rolls = 0;
  for (let state = start; state !== end; state = advance(state)) rolls++;
  return rolls;
}
