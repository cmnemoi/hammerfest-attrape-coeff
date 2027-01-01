/**
 * With the black lamp, Igor throws bombs in the air to stay above the screen, where the fireball cannot touch him. He
 * can explode as many as he wants in a level that is clear. He only comes down when the fireball kills him, and the next
 * level tells where the dice are.
 */
import { Chances } from "./chances.js";
import { COSTS, ROLLS_TO_KILL, SECONDS_PER_BOMB_IN_THE_AIR } from "./costs.js";
import { advance, advanceBy } from "./dice.js";
import { LAST_LEVEL, SECONDS_OF_A_LIFE, clearingsAfter } from "./stages.js";

/** About half an hour in the air. */
export const MOST_BOMBS_OF_A_FLIGHT = 6000;
/** Fewer ones explode as well from the ground. */
const FEWEST_BOMBS = 40;
/** The level after the flight is still needed to find the dice again, and to throw the last bombs. */
const LAST_LEVEL_FOR_A_FLIGHT = LAST_LEVEL - 1;
/** From the death to the end of the next level: its stars roll the dice more or less. Then some bombs, or some deaths. */
const FEWEST_ROLLS_AFTER = 650;
const MOST_ROLLS_AFTER = 1600;
/** Igor takes the lamp among the stars, then up to five letters tell where the dice are. */
const ROLLS_IN_THE_LEVEL_OF_THE_LAMP = 300;
const USUAL_ROLLS_AFTER = 900;
const SPARE_IN_THE_LEVEL_OF_THE_LAMP = 400;
const SECONDS_IN_THE_LEVEL_OF_THE_LAMP = 70;
const SECONDS_IN_THE_LEVEL_AFTER = 60;
const LAST_BOMBS = 30;

/** How many bombs exploded when the player counted `count` of them, series after series. */
export function countedInTheAir(count) {
  const usualSlip = usualSlipOf(count);
  const largest = Math.ceil(3 * usualSlip);
  const slips = Array.from({ length: 2 * largest + 1 }, (_, index) => index - largest).filter((slip) => count + slip >= 0);
  return Chances.among(slips.map((slip) => [count + slip, chanceOfASlip(slip, usualSlip)]));
}

function usualSlipOf(count) {
  const SLIPS_PER_BOMB = 0.01;
  const MOST = 30;
  return Math.min(MOST, 1 + count * SLIPS_PER_BOMB);
}

function chanceOfASlip(slip, usualSlip) {
  return Math.exp(-((slip / usualSlip) ** 2) / 2);
}

/**
 * The flight from a level, once it is clear, that leaves the object of `entry` within reach of the next level, even
 * when the player miscounts a little, or when there is some `doubt` about the dice. `finish` gives the end of a route from the next level, or null. Null without one.
 */
export function flightFrom(clearing, entry, { game, finish, doubt }) {
  if (clearing.stage.level > LAST_LEVEL_FOR_A_FLIGHT) return null;
  const rollsLeft = entry.rolls - clearing.rolls;
  const fewest = Math.max(FEWEST_BOMBS, rollsLeft - MOST_ROLLS_AFTER);
  const most = Math.min(MOST_BOMBS_OF_A_FLIGHT, rollsLeft - FEWEST_ROLLS_AFTER);
  if (most < fewest) return null;
  const death = COSTS.deathWithTheFireball.rolls;
  const landing = { ...clearing, state: advanceBy(clearing.state, death), rolls: clearing.rolls + death, isVerified: false };
  const ends = Array.from({ length: most - fewest + 1 }, (_, index) => {
    const [next] = clearingsAfter(landing, fewest + index, game);
    return finish(next);
  });
  const best = safestOf(ends, usualSlipOf(fewest), doubt);
  if (best === null) return null;
  const bombs = fewest + best;
  const end = ends[best];
  return {
    ...end,
    stages: [{ ...clearing.stage, bombs, deaths: 1, isAFlight: true }, ...end.stages.slice(clearing.stages.length + 1)],
    deaths: 0,
    deathsInAll: end.deathsInAll + 1,
    bombsInAll: end.bombsInAll,
    seconds: clearing.seconds + bombs * SECONDS_PER_BOMB_IN_THE_AIR + SECONDS_OF_A_LIFE + (end.seconds - clearing.seconds - bombs * game.secondsPerBomb),
  };
}

/** The place among the ends that most often leaves a possible one, with the slips of the player and the doubt about the dice. */
function safestOf(ends, usualSlip, doubt) {
  const largest = Math.ceil(2 * usualSlip);
  const chances = ends.map((_, index) => {
    let chance = 0;
    for (let slip = -largest; slip <= largest; slip++) if (ends[index + slip]) chance += chanceOfASlip(slip, usualSlip);
    return chance;
  });
  let best = null;
  let bestChance = 0;
  ends.forEach((end, index) => {
    if (end === null) return;
    const chance = doubt.reduce((sum, [rolls, weight]) => sum + weight * (chances[index + rolls] ?? 0), 0);
    if (chance > bestChance) [best, bestChance] = [index, chance];
  });
  return best;
}

/** How many rolls after the likeliest state the dice can be, and how likely that is. */
export const CERTAINTY = [[0, 1]];
/** The stars of a level roll about 640 times. */
const FARTHEST_DOUBT = 700;
const MOST_STATES_IN_DOUBT = 300;

export function doubtAbout(dice) {
  const states = dice.narrowedTo(MOST_STATES_IN_DOUBT);
  const start = advanceBy(dice.likeliest, -FARTHEST_DOUBT);
  const doubt = [];
  for (let rolls = -FARTHEST_DOUBT, state = start; rolls <= FARTHEST_DOUBT; rolls++, state = advance(state)) {
    const chance = states.chanceOf(state);
    if (chance > 0) doubt.push([rolls, chance]);
  }
  return doubt;
}

/** Before Igor has the lamp, nobody knows exactly where its level will lead. This tells what to expect from there, or null. */
export function flightAfterTheLamp(wayToTheLamp, entry, { levels }) {
  const level = wayToTheLamp.stages.at(-1).level + 1;
  if (level > LAST_LEVEL_FOR_A_FLIGHT) return null;
  const enemies = levels[level].enemies + levels[level + 1].enemies;
  const rollsLeft = entry.rolls - wayToTheLamp.rolls;
  const bombs = rollsLeft - ROLLS_IN_THE_LEVEL_OF_THE_LAMP - USUAL_ROLLS_AFTER - enemies * ROLLS_TO_KILL;
  if (bombs < SPARE_IN_THE_LEVEL_OF_THE_LAMP || bombs > MOST_BOMBS_OF_A_FLIGHT) return null;
  return {
    stages: [
      { level, pace: "stars", bombs, deaths: 1, isAFlight: true, takesTheLamp: true },
      { level: level + 1, pace: "stars", bombs: LAST_BOMBS },
    ],
    seconds: SECONDS_IN_THE_LEVEL_OF_THE_LAMP + bombs * SECONDS_PER_BOMB_IN_THE_AIR + SECONDS_OF_A_LIFE + SECONDS_IN_THE_LEVEL_AFTER,
  };
}
