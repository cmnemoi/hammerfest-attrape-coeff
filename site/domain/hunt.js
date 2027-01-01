/** The way to one object that the player chose, whatever the number of bombs. */
import { BLACK_LAMP, secondsPerBomb } from "./costs.js";
import { advance } from "./dice.js";
import { findRareEntries } from "./routes.js";
import { LAST_LEVEL, SECONDS_OF_A_LIFE, SPARE_AFTER_A_DEATH, clearingNow, clearingsAfter, livesSpentIn } from "./stages.js";

/** Farther, even six lives and each level until the last one are not enough. */
const FARTHEST_TARGET = 6000;
/** Only to tell how far the next one is. */
const FARTHEST_TO_TELL = 50_000;
/** Igor takes the lamp in a level, finds the dice again in the next one, and throws his bombs there. */
const LAST_LEVEL_FOR_A_LAMP = LAST_LEVEL - 1;
/** What the player chooses among. Each object of a group is worth the same. */
const GROUPS = [
  { name: "sixes", kinds: ["effects", "points"], rarities: [6] },
  { name: "effects", kinds: ["effects"], rarities: [5] },
  { name: "points", kinds: ["points"], rarities: [5] },
  { name: "lamp", kinds: ["effects"], rarities: [], objects: [BLACK_LAMP] },
];
/** A very good player still throws bombs while they dodge the fireball. Later, it is faster than Igor. */
const SECONDS_TO_DODGE = 25;
/** How many numbers of bombs we try before a departure. Once the level is clear, the dice are known: we try each of them. */
const DEPARTURES_BEFORE_A_FIGHT = 8;
const DEPARTURES_OF_THE_NEXT_LEVELS = 3;
/** One bomb more or less in a fight changes the stars of each level after the next one. */
const SPARE_PER_LEVEL_TO_CROSS = 40;
/** Each level to cross can go wrong: a longer wait in this one is better. */
const SECONDS_WORTH_A_LEVEL = 60;
const LETTERS_BEFORE_A_FIGHT = 2;
const SECONDS_BEFORE_A_FIGHT = 20;

/**
 * The groups of objects, each with the `offers` that the player can really reach, by the easiest way. Without any
 * offer, a group only tells the `next` object that the dice will give, however far.
 */
export function groupsOfTargets(situation, rules) {
  const visits = visitsFrom(situation, rules);
  return GROUPS.filter(({ name }) => name !== "lamp" || !situation.hasTheLamp).map(({ name, ...wanted }) => {
    const offers = reachableTargets(wanted, visits, situation, rules);
    const next = offers.length === 0 ? findRareEntries(situation.state, FARTHEST_TO_TELL, rules.stock, wanted)[0] : null;
    return { name, offers, next: next ?? null };
  });
}

function reachableTargets(wanted, visits, situation, rules) {
  const { state } = situation;
  const offers = findRareEntries(state, FARTHEST_TARGET, rules.stock, wanted).flatMap((entry) => {
    const route = easiestRoute(entry, visits, situation, rules);
    return route ? [{ ...entry, route }] : [];
  });
  const easiestOfEach = new Map();
  for (const offer of offers) {
    const known = easiestOfEach.get(offer.object.id);
    if (!known || hardshipOf(offer.route) < hardshipOf(known.route)) easiestOfEach.set(offer.object.id, offer);
  }
  return withTheirTarget([...easiestOfEach.values()], state);
}

/** Null when the object is behind, or when nobody could reach it in time. */
export function routeToTheTarget(situation, rules) {
  const { target, state } = situation;
  const rolls = rollsUntil(target.state, state);
  if (rolls === null) return null;
  const object = [...rules.stock.effects.candidates, ...rules.stock.points.candidates].find(({ id }) => id === target.object);
  return easiestRoute({ rolls, object }, visitsFrom(situation, rules), situation, rules);
}

function rollsUntil(target, start) {
  let state = start;
  for (let rolls = 0; rolls < FARTHEST_TARGET; rolls++, state = advance(state)) if (state === target) return rolls;
  return null;
}

function withTheirTarget(offers, start) {
  const nearestFirst = offers.toSorted((one, other) => one.rolls - other.rolls);
  let state = start;
  let rolls = 0;
  return nearestFirst.map((offer) => {
    for (; rolls < offer.rolls; rolls++) state = advance(state);
    return { ...offer, target: { state, object: offer.object.id } };
  });
}

/** The levels where the last bombs can explode: this one, then each of the next ones, after some bombs before. */
function visitsFrom(situation, rules) {
  const game = paceOfThePlayer(situation, rules);
  const now = clearingNow({ ...situation, secondsOfThisLife: secondsOfThisLife(situation) }, game);
  const departures = situation.enemies === 0 ? now.calmBombs + 1 : DEPARTURES_BEFORE_A_FIGHT;
  return [now, ...visitsAfter(now, departures, game)];
}

function visitsAfter(clearing, departures, game) {
  if (clearing.stage.level >= LAST_LEVEL) return [];
  const isTheFirst = clearing.stages.length === 0;
  /** The fight needs some of them. */
  const fewest = isTheFirst ? Math.min(clearing.spare, clearing.calmBombs) : 0;
  const step = (clearing.calmBombs - fewest) / Math.max(1, departures - 1);
  const bombsToTry = new Set(Array.from({ length: departures }, (_, index) => Math.round(fewest + index * step)));
  return [...bombsToTry]
    .flatMap((bombs) => clearingsAfter({ ...clearing, isVerified: false }, bombs, game))
    .map((next) => (isTheFirst ? next : { ...next, spare: next.spare + SPARE_PER_LEVEL_TO_CROSS }))
    .flatMap((next) => [next, ...visitsAfter(next, DEPARTURES_OF_THE_NEXT_LEVELS, game)]);
}

function paceOfThePlayer({ hasTheLamp }, { levels, stock, missingQuests = [] }) {
  return {
    levels,
    stock,
    mostBombsToCount: Infinity,
    secondsPerBomb: secondsPerBomb(missingQuests, hasTheLamp),
    secondsPerBombAfterADeath: secondsPerBomb(missingQuests),
  };
}

function secondsOfThisLife({ secondsInTheLevel, lastDeath }) {
  return secondsInTheLevel - lastDeath.seconds;
}

function easiestRoute(entry, visits, situation, rules) {
  const game = paceOfThePlayer(situation, rules);
  const lives = Math.max(0, (rules.livesToLose ?? 0) - situation.livesLost);
  const inTime = entry.object.id === BLACK_LAMP ? visits.filter(({ stage }) => stage.level < LAST_LEVEL_FOR_A_LAMP) : visits;
  const routes = inTime.flatMap((visit) => routesEndingIn(visit, entry, { situation, lives, game }));
  return routes.reduce((best, route) => (best === null || hardshipOf(route) < hardshipOf(best) ? route : best), null);
}

function hardshipOf({ seconds, stages }) {
  return seconds + (stages.length - 1) * SECONDS_WORTH_A_LEVEL;
}

function routesEndingIn(visit, entry, { situation, lives, game }) {
  const rollsLeft = entry.rolls - visit.rolls;
  const isHere = visit.stages.length === 0;
  /** The stars of a level can roll the dice less than we think: some time must be left for more bombs. */
  const calmBombs = Math.max(0, visit.calmBombs - (isHere ? 0 : visit.spare));
  if (rollsLeft < visit.spare) return [];
  const bombsBefore = visit.stages.reduce((sum, { bombs }) => sum + bombs, 0);
  const routeWith = ({ bombs, deaths, seconds, isCalm }) => ({
    stages: [...visit.stages, { ...visit.stage, bombs }],
    object: entry.object,
    /** Only the ones of this level matter now. */
    deaths: isHere ? deaths : 0,
    deathsInAll: deaths,
    isCalm,
    seconds: visit.seconds + seconds,
  });
  if (rollsLeft <= calmBombs + SECONDS_TO_DODGE / game.secondsPerBomb) {
    const secondsWithTheFireball = Math.max(0, rollsLeft - calmBombs) * game.secondsPerBomb;
    const route = routeWith({ bombs: rollsLeft, deaths: 0, seconds: rollsLeft * game.secondsPerBomb, isCalm: rollsLeft <= calmBombs });
    return [{ ...route, bombsInAll: bombsBefore + rollsLeft, secondsWithTheFireball }];
  }
  return deathsIn(visit, situation, lives, game).flatMap(({ deaths, rolls, bombsNow, mostBombs }) => {
    const bombs = rollsLeft - rolls;
    if (bombs < SPARE_AFTER_A_DEATH || bombs > mostBombs - (isHere ? 0 : visit.spare)) return [];
    const route = routeWith({
      bombs: Math.min(bombsNow, bombs - SPARE_AFTER_A_DEATH),
      deaths,
      seconds: deaths * SECONDS_OF_A_LIFE + bombs * game.secondsPerBombAfterADeath,
      isCalm: true,
    });
    return [{ ...route, bombsInAll: bombsBefore + bombs, secondsWithTheFireball: 0 }];
  });
}

/** What each number of deaths gives in the level of this visit. Without an enemy no letter falls, so nobody would know the dice again. */
function deathsIn({ stage, stages }, situation, lives, game) {
  const isHere = stages.length === 0;
  const enemies = isHere ? situation.enemies : game.levels[stage.level].enemies;
  if (enemies === 0) return [];
  const fallen = isHere ? situation.falls.length : LETTERS_BEFORE_A_FIGHT;
  const seconds = isHere ? secondsOfThisLife(situation) : SECONDS_BEFORE_A_FIGHT;
  return Array.from({ length: lives }, (_, index) => ({
    deaths: index + 1,
    ...livesSpentIn({ deaths: index + 1, fallen, enemies, secondsOfThisLife: seconds }, game),
  }));
}
