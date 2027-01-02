/** The way to one object that the player chose, whatever the number of bombs. */
import { BLACK_LAMP, secondsPerBomb } from "./costs.js";
import { CERTAINTY, doubtAbout, flightAfterTheLamp, flightFrom } from "./flight.js";
import { livesAtTheStart } from "./quests.js";
import { findRareEntries } from "./routes.js";
import { LAST_LEVEL, SECONDS_OF_A_LIFE, bombsBeforeTheFirstDeath, clearingNow, clearingsAfter, livesSpentIn, spareOfTheDeaths } from "./stages.js";

/** Farther, even a flight of half an hour is not enough. */
const FARTHEST_TARGET = 10_000;
/** Only to tell how far the next one is. */
const FARTHEST_TO_TELL = 200_000;
/** What the player chooses among. Each object of a group is worth the same. */
const GROUPS = [
  { name: "sixes", kinds: ["effects", "points"], rarities: [6] },
  { name: "effects", kinds: ["effects"], rarities: [5] },
  { name: "points", kinds: ["points"], rarities: [5] },
];
const EVERY_KIND = ["effects", "points"];
/** A very good player still throws bombs while they dodge the fireball. Later, it is faster than Igor. */
const SECONDS_TO_DODGE = 25;
/** How many numbers of bombs we try before a departure. Once the level is clear, the dice are known: we try each of them. */
const DEPARTURES_BEFORE_A_FIGHT = 8;
const DEPARTURES_OF_THE_NEXT_LEVELS = 3;
/** One bomb more or less in a fight changes the stars of each level after the next one. */
const SPARE_PER_LEVEL_TO_CROSS = 40;
/** Each level to cross can go wrong: a longer wait in this one is better. */
const SECONDS_WORTH_A_LEVEL = 60;
/** One ends the flight. The next level has two enemies, and another minute there makes up for a count that went wrong. */
const LIVES_FOR_A_FLIGHT = 2;
const LETTERS_BEFORE_A_FIGHT = 2;
const SECONDS_BEFORE_A_FIGHT = 20;

/** The objects that the player can choose, in the order of the page. */
export function groupsOfObjects(stock) {
  return GROUPS.map(({ name, kinds, rarities }) => ({
    name,
    objects: kinds.flatMap((kind) => stock[kind].candidates).filter(({ rarity }) => rarities.includes(rarity)),
  }));
}

/** The same with the `offers` that the player can really reach: an object, its route, and how far it is. */
export function groupsOfOffers(situation, rules) {
  const hunt = new Hunt(situation, rules);
  return GROUPS.map(({ name, ...wanted }) => ({ name, offers: hunt.offersOf(wanted) }));
}

/** The easiest route to an object. Null when nobody could reach it in time. */
export function routeTo(object, situation, rules) {
  return new Hunt(situation, rules).offersOf({ kinds: EVERY_KIND, rarities: [], objects: [object] })[0]?.route ?? null;
}

/** The flight that leads near an object, when Igor has the lamp. Null without one. */
export function flightTo(object, situation, rules) {
  return new Hunt(situation, rules).flightTo(object);
}

/** How many rolls of the dice away the object is, or null when it is very far. */
export function rollsUntil(object, { state }, { stock }) {
  const [next] = findRareEntries(state, FARTHEST_TO_TELL, stock, { kinds: EVERY_KIND, rarities: [], objects: [object] });
  return next?.rolls ?? null;
}

/** What can be reached from a situation. The levels to come are the same for each object. */
class Hunt {
  #situation;
  #rules;
  #visits;
  #waysToTheLamp = null;

  constructor(situation, rules) {
    this.#situation = situation;
    this.#rules = rules;
    this.#visits = visitsFrom(situation, rules);
  }

  offersOf(wanted) {
    const easiestOfEach = new Map();
    for (const entry of findRareEntries(this.#situation.state, FARTHEST_TARGET, this.#rules.stock, wanted)) {
      const route = easiestOf([this.#routeOnTheGround(entry), ...this.#routesThroughTheAir(entry)]);
      if (route === null) continue;
      const known = easiestOfEach.get(entry.object.id);
      if (!known || hardshipOf(route) < hardshipOf(known.route)) easiestOfEach.set(entry.object.id, { ...entry, route });
    }
    return [...easiestOfEach.values()].sort((one, other) => hardshipOf(one.route) - hardshipOf(other.route));
  }

  flightTo(object) {
    const entries = findRareEntries(this.#situation.state, FARTHEST_TARGET, this.#rules.stock, { kinds: EVERY_KIND, rarities: [], objects: [object] });
    return easiestOf(entries.flatMap((entry) => this.#routesThroughTheAir(entry)));
  }

  #routeOnTheGround(entry) {
    return easiestRoute(entry, this.#visits, this.#situation, this.#rules);
  }

  #routesThroughTheAir(entry) {
    if (!this.#rules.canFly || livesLeft(this.#situation, this.#rules) === 0) return [];
    return this.#situation.hasTheLamp ? [this.#flightFromHere(entry)] : this.#lampThenFlight(entry);
  }

  #flightFromHere(entry) {
    const onTheGround = paceOfThePlayer({ hasTheLamp: false, livesLost: this.#situation.livesLost + 1 }, this.#rules);
    const lives = livesLeft(this.#situation, this.#rules) - 1;
    const finish = (visit) => easiestOf(routesEndingIn(visit, entry, { situation: this.#situation, lives, game: onTheGround }));
    return flightFrom(this.#visits[0], entry, { game: onTheGround, finish, doubt: this.#situation.isSure === false ? doubtAbout(this.#situation.dice) : CERTAINTY });
  }

  #lampThenFlight(entry) {
    this.#waysToTheLamp ??= findRareEntries(this.#situation.state, FARTHEST_TARGET, this.#rules.stock, { kinds: ["effects"], rarities: [], objects: [BLACK_LAMP] }).flatMap((lamp) => {
      const way = easiestRoute(lamp, this.#visits, this.#situation, this.#rules);
      return way ? [{ ...way, rolls: lamp.rolls }] : [];
    });
    const lives = livesLeft(this.#situation, this.#rules);
    return this.#waysToTheLamp.flatMap((way) => {
      const flight = way.deathsInAll + LIVES_FOR_A_FLIGHT <= lives ? flightAfterTheLamp(way, entry, this.#rules) : null;
      if (flight === null) return [];
      return [
        {
          ...way,
          object: entry.object,
          stages: [...way.stages, ...flight.stages],
          deathsInAll: way.deathsInAll + 1,
          bombsInAll: bombsOf([...way.stages, ...flight.stages]),
          seconds: way.seconds + flight.seconds,
        },
      ];
    });
  }
}

function bombsOf(stages) {
  return stages.reduce((sum, { bombs }) => sum + bombs, 0);
}

function easiestOf(routes) {
  return routes.reduce((best, route) => (route !== null && (best === null || hardshipOf(route) < hardshipOf(best)) ? route : best), null);
}

function livesLeft({ livesLost }, { livesToLose = 0 }) {
  return Math.max(0, livesToLose - livesLost);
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

function paceOfThePlayer({ hasTheLamp, livesLost = 0 }, { levels, stock, missingQuests = [] }) {
  return {
    levels,
    stock,
    mostBombsToCount: Infinity,
    lives: livesAtTheStart(missingQuests) - livesLost,
    secondsPerBomb: secondsPerBomb(missingQuests, hasTheLamp),
    secondsPerBombAfterADeath: secondsPerBomb(missingQuests),
  };
}

function secondsOfThisLife({ secondsInTheLevel, lastDeath }) {
  return secondsInTheLevel - lastDeath.seconds;
}

function easiestRoute(entry, visits, situation, rules) {
  const game = paceOfThePlayer(situation, rules);
  const lives = livesLeft(situation, rules);
  return easiestOf(visits.flatMap((visit) => routesEndingIn(visit, entry, { situation, lives, game })));
}

function hardshipOf({ seconds, stages }) {
  return seconds + (stages.length - 1) * SECONDS_WORTH_A_LEVEL;
}

function routesEndingIn(visit, entry, { situation, lives, game }) {
  const rollsLeft = entry.rolls - visit.rolls;
  const isHere = visit.stages.length === 0;
  /** The stars of a level can roll the dice less than we think: some time must be left for more bombs. */
  const bombsToAdd = isHere ? 0 : visit.spare - visit.rollsNotCounted;
  const calmBombs = Math.max(0, visit.calmBombs - bombsToAdd);
  if (rollsLeft < visit.spare) return [];
  const bombsBefore = visit.stages.reduce((sum, { bombs }) => sum + bombs, 0);
  const routeWith = ({ bombs, bombsInTheLevel = bombs, deaths, seconds, isCalm }) => ({
    stages: [...visit.stages, { ...visit.stage, bombs, bombsInTheLevel, deaths }],
    object: entry.object,
    /** Only the ones of this level matter now. */
    deaths: isHere ? deaths : 0,
    deathsInAll: deaths,
    isCalm,
    seconds: visit.seconds + seconds,
  });
  if (visit.isCounted && rollsLeft <= calmBombs + SECONDS_TO_DODGE / game.secondsPerBomb) {
    const secondsWithTheFireball = Math.max(0, rollsLeft - calmBombs) * game.secondsPerBomb;
    const route = routeWith({ bombs: rollsLeft, deaths: 0, seconds: rollsLeft * game.secondsPerBomb, isCalm: rollsLeft <= calmBombs });
    return [{ ...route, bombsInAll: bombsBefore + rollsLeft, secondsWithTheFireball }];
  }
  const enemies = enemiesIn(visit, situation, game);
  return deathsIn(visit, situation, lives, game).flatMap(({ deaths, rolls, bombsNow, mostBombs }) => {
    const bombs = rollsLeft - rolls;
    if (bombs < spareOfTheDeaths(enemies) || bombs > mostBombs - bombsToAdd) return [];
    const route = routeWith({
      bombs: bombsBeforeTheFirstDeath({ bombs, deaths, enemies }, { bombsNow }),
      bombsInTheLevel: bombs,
      deaths,
      seconds: deaths * SECONDS_OF_A_LIFE + bombs * game.secondsPerBombAfterADeath,
      isCalm: true,
    });
    return [{ ...route, bombsInAll: bombsBefore + bombs, secondsWithTheFireball: 0 }];
  });
}

/** What each number of deaths gives in the level of this visit. Without an enemy no letter falls, so nobody would know the dice again. */
function deathsIn(visit, situation, lives, game) {
  const isHere = visit.stages.length === 0;
  const enemies = enemiesIn(visit, situation, game);
  if (enemies === 0) return [];
  const fallen = isHere ? situation.falls.length : LETTERS_BEFORE_A_FIGHT;
  const seconds = isHere ? secondsOfThisLife(situation) : SECONDS_BEFORE_A_FIGHT;
  return Array.from({ length: lives }, (_, index) => ({
    deaths: index + 1,
    ...livesSpentIn({ deaths: index + 1, fallen, enemies, secondsOfThisLife: seconds }, game),
  }));
}

function enemiesIn({ stage, stages }, situation, { levels }) {
  return stages.length === 0 ? situation.enemies : levels[stage.level].enemies;
}
