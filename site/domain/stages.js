/** What happens in one level of a route: the wait, the fight, then the bombs until the fireball. */
import { COSTS, ROLLS_TO_KILL, SECONDS_TO_KILL } from "./costs.js";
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
const SPARE_PER_ENEMY = 4;
const SECONDS_BETWEEN_LEVELS = 4;

/** It takes 60 seconds with 3 lives, and 52 with 6. Nobody plays exactly as quickly as we think. */
const SECONDS_BEFORE_THE_FIREBALL = 49;

/** Igor does not survive the fireball here: he can throw bombs until it reaches him. */
const SECONDS_BEFORE_A_DEATH = 58;
export const SECONDS_OF_A_LIFE = 60;
const LETTERS_IN_A_LIFE = 6;
/** Igor comes back, then two letters at most tell where the dice are. */
const SECONDS_TO_FIND_THE_DICE_AGAIN = 20;
const LETTERS_TO_FIND_THE_DICE_AGAIN = 2;
/** Nobody knows exactly how many bombs exploded before a death: the last ones make up for it. */
export const SPARE_AFTER_A_DEATH = 12;

/** Where the dice are when the enemies of this level are dead, once its stars are over. */
export function clearingNow({ state, level, enemies, secondsOfThisLife }, game) {
  return {
    state: advanceBy(state, enemies * ROLLS_TO_KILL),
    rolls: enemies * ROLLS_TO_KILL,
    spare: enemies * SPARE_PER_ENEMY,
    seconds: enemies * SECONDS_TO_KILL,
    isCalm: true,
    isVerified: true,
    stages: [],
    stage: { level, pace: "now" },
    calmBombs: bombsBeforeTheFireball(secondsOfThisLife + enemies * SECONDS_TO_KILL, game),
  };
}

/** The same in the next level, when Igor leaves this one after some bombs. */
export function clearingsAfter(clearing, bombs, game) {
  const level = clearing.stage.level + 1;
  const exit = {
    state: advanceBy(clearing.state, bombs),
    rolls: clearing.rolls + bombs,
    seconds: clearing.seconds + bombs * game.secondsPerBomb + SECONDS_BETWEEN_LEVELS,
    isCalm: clearing.isCalm,
    isVerified: clearing.isVerified,
    stages: [...clearing.stages, { ...clearing.stage, bombs }],
  };
  return clearingsOf({ level, enemies: game.levels[level].enemies }, enter(level, exit.state, game), exit, game);
}

/**
 * What some deaths change in a level. Igor can stay there when the fireball kills him: it then starts its minute again.
 * `rolls` of the dice without any bomb and without the fights, `bombsNow` before the first death, and `mostBombs` in all.
 */
export function livesSpentIn({ deaths, fallen, enemies, secondsOfThisLife }, { secondsPerBomb, secondsPerBombAfterADeath, mostBombsToCount }) {
  const afterADeath = { secondsPerBomb: secondsPerBombAfterADeath };
  const bombsNow = bombsUntil(SECONDS_BEFORE_A_DEATH, secondsOfThisLife, { secondsPerBomb });
  const bombsOfALife = bombsUntil(SECONDS_BEFORE_A_DEATH, SECONDS_TO_FIND_THE_DICE_AGAIN, afterADeath);
  const lastBombs = Math.min(mostBombsToCount, bombsBeforeTheFireball(SECONDS_TO_FIND_THE_DICE_AGAIN + enemies * SECONDS_TO_KILL, afterADeath));
  const letters = LETTERS_IN_A_LIFE - (fallen % LETTERS_IN_A_LIFE) + (deaths - 1) * LETTERS_IN_A_LIFE + LETTERS_TO_FIND_THE_DICE_AGAIN;
  return {
    rolls: letters * ROLLS_OF_A_FALL + deaths * COSTS.deathWithTheFireball.rolls,
    bombsNow,
    mostBombs: bombsNow + (deaths - 1) * bombsOfALife + lastBombs,
  };
}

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
