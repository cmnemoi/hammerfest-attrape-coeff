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
/** Nobody counts what happens to the first of two enemies: bombs, landings and letters can roll that many times. */
const SPARE_OF_AN_UNCOUNTED_FIGHT = 16;
/** No letter falls between that fight and the death. */
const SPARE_OF_AN_UNCOUNTED_FIGHT_BEFORE_A_DEATH = 8;
/** A letter must fall between the two fights. */
const SECONDS_BETWEEN_TWO_FIGHTS = 10;
const SECONDS_BETWEEN_LEVELS = 4;

/** With 3 lives or fewer. Each other one makes it come 5 % faster, so after 52 seconds with 6. */
const SECONDS_BEFORE_THE_FIREBALL = 60;
const LIVES_BEFORE_IT_COMES_FASTER = 3;
const SPEED_PER_LIFE = 0.05;
const MOST_LIVES = 6;
/** Nobody plays exactly as quickly as we think. */
const SECONDS_TO_SPARE = 3;

/** Igor does not survive the fireball here: he can throw bombs until it reaches him. */
const SECONDS_BEFORE_A_DEATH = 58;
export const SECONDS_OF_A_LIFE = 60;
const LETTERS_IN_A_LIFE = 6;
/** Igor comes back, then two letters at most tell where the dice are. */
const SECONDS_TO_FIND_THE_DICE_AGAIN = 20;
const LETTERS_TO_FIND_THE_DICE_AGAIN = 2;
/** Nobody knows exactly how many bombs exploded before a death: the last ones make up for it. */
const SPARE_AFTER_A_DEATH = 12;

/** The fewest bombs that a route with deaths can have: otherwise the object could be behind us before the last ones. */
export function spareOfTheDeaths(enemies) {
  return SPARE_AFTER_A_DEATH + Math.max(0, enemies - 1) * SPARE_OF_AN_UNCOUNTED_FIGHT_BEFORE_A_DEATH;
}

/** How many of the `bombs` explode before the first death: enough must be left for each time that we lose the count. */
export function bombsBeforeTheFirstDeath({ bombs, deaths, enemies }, { bombsNow }) {
  const spare = spareOfTheDeaths(enemies) + (deaths - 1) * SPARE_AFTER_A_DEATH;
  return Math.max(0, Math.min(bombsNow, bombs - spare));
}

function secondsToClear(enemies) {
  return enemies * SECONDS_TO_KILL + Math.max(0, enemies - 1) * SECONDS_BETWEEN_TWO_FIGHTS;
}

function spareOfTheFights(enemies) {
  return enemies * SPARE_PER_ENEMY + spareOfTheUncountedFights(enemies);
}

/** Every enemy but the last one dies without any count. */
function spareOfTheUncountedFights(enemies) {
  return Math.max(0, enemies - 1) * SPARE_OF_AN_UNCOUNTED_FIGHT;
}

/**
 * Where the dice are when the enemies of this level are dead, once its stars are over. When something was not counted,
 * the object cannot be right after this level, unless a death corrects the count.
 */
export function clearingNow({ state, level, enemies, secondsOfThisLife, isCounted = true }, game) {
  return {
    state: advanceBy(state, enemies * ROLLS_TO_KILL),
    rolls: enemies * ROLLS_TO_KILL,
    spare: spareOfTheFights(enemies),
    rollsNotCounted: spareOfTheUncountedFights(enemies),
    seconds: secondsToClear(enemies),
    isCounted,
    isCalm: true,
    isVerified: true,
    stages: [],
    stage: { level, pace: "now" },
    calmBombs: bombsBeforeTheFireball(secondsOfThisLife + secondsToClear(enemies), game),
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
    isCounted: true,
    stages: [...clearing.stages, { ...clearing.stage, bombs }],
  };
  return clearingsOf({ level, enemies: game.levels[level].enemies }, enter(level, exit.state, game), exit, game);
}

/**
 * What some deaths change in a level. Only one enemy is left alive before the first one. Igor can stay there when the fireball kills him: it then starts its minute again.
 * `rolls` of the dice without any bomb and without the fights, `bombsNow` before the first death, and `mostBombs` in all.
 */
export function livesSpentIn({ deaths, fallen, enemies, secondsOfThisLife }, { secondsPerBomb, secondsPerBombAfterADeath, mostBombsToCount, lives = MOST_LIVES }) {
  const afterADeath = { secondsPerBomb: secondsPerBombAfterADeath };
  const bombsNow = bombsUntil(SECONDS_BEFORE_A_DEATH, secondsOfThisLife + Math.max(0, enemies - 1) * SECONDS_TO_KILL, { secondsPerBomb });
  const bombsOfALife = bombsUntil(SECONDS_BEFORE_A_DEATH, SECONDS_TO_FIND_THE_DICE_AGAIN, afterADeath);
  const lastBombs = Math.min(mostBombsToCount, bombsBeforeTheFireball(SECONDS_TO_FIND_THE_DICE_AGAIN + SECONDS_TO_KILL, { ...afterADeath, lives: lives - deaths }));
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
    const seconds = PACES[pace].seconds + secondsToClear(enemies);
    const state = advanceBy(stateAfterTheWait(afterTheEntry, pace), enemies * ROLLS_TO_KILL);
    return {
      ...exit,
      state,
      rolls: exit.rolls + rollsBetween(exit.state, state),
      spare: PACES[pace].spare + spareOfTheFights(enemies),
      rollsNotCounted: spareOfTheUncountedFights(enemies),
      seconds: exit.seconds + seconds,
      isVerified: pace === "stars",
      stage: { level, pace },
      calmBombs: bombsBeforeTheFireball(seconds, game),
    };
  });
}

export function bombsBeforeTheFireball(secondsInTheLevel, game) {
  return bombsUntil(secondsBeforeTheFireball(game) - SECONDS_TO_SPARE, secondsInTheLevel, game);
}

function secondsBeforeTheFireball({ lives = MOST_LIVES }) {
  return SECONDS_BEFORE_THE_FIREBALL / (1 + SPEED_PER_LIFE * Math.max(0, lives - LIVES_BEFORE_IT_COMES_FASTER));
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
