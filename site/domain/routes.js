import { ROLLS_TO_KILL, secondsPerBomb } from "./costs.js";
import { advance, advanceBy, faceShown } from "./dice.js";
import { livesAtTheStart } from "./quests.js";
import { LAST_LEVEL, SECONDS_OF_A_LIFE, bombsBeforeTheFirstDeath, clearingNow, clearingsAfter, clearingsOf, livesSpentIn, spareOfTheDeaths } from "./stages.js";

const BOMB_CHOICES = 3;

/** Farther, nobody is sure of the count, and no letter falls to correct it once the enemies are dead. */
const MOST_BOMBS_TO_COUNT = 20;

/** The fireball gets faster every 4 seconds. Until then, Igor is much faster, and after 58 seconds he is not any more. */
const SECONDS_TO_DODGE = 25;

/** Each one is a minute in the same level. In simulated games, a fifth one almost never gave another object. */
const MOST_DEATHS_IN_A_LEVEL = 4;
/** Farther, it would take a quarter of an hour. */
const FARTHEST_ROLL = 6000;

/** Where the objects are drawn, from the first roll of an entry. */
const ROLLS_UNTIL_DRAWN = { effects: 3, points: 5 };

/** The numbers of rolls after which entering a level gives a wanted object. `objects` are wanted whatever their rarity. */
export function findRareEntries(state, farthest, stock, { kinds, rarities, objects = [] }) {
  const searched = kinds.map((kind) => ({
    draw: stock[kind],
    winners: winnersOf(stock[kind], ({ id, rarity }) => rarities.includes(rarity) || objects.includes(id)),
    reached: advanceBy(state, ROLLS_UNTIL_DRAWN[kind]),
  }));
  const entries = [];
  for (let rolls = 0; rolls < farthest; rolls++) {
    for (const search of searched) {
      const place = faceShown(search.reached, search.draw.total);
      const winner = search.winners.find(({ start, end }) => start <= place && place < end);
      if (winner) entries.push({ rolls, object: winner.object });
      search.reached = advance(search.reached);
    }
  }
  return entries;
}

/**
 * The ways to a wanted object. Each has the stages in the levels: how long to stay, then how many bombs to explode
 * once the enemies are dead. The ones that wait for the fireball more than once are last. Before them, the ones that need
 * the fewest levels are first: a long series of bombs is better than levels that can go wrong. Then come the calm ones,
 * where no bomb explodes after the fireball has come, and those that have to dodge it for the shortest time.
 *
 * `state` is the one after the entry when we have just arrived. Otherwise the stars are already over.
 */
export function planRoutes(situation, { levels, stock, wanted, missingQuests = [] }) {
  const { state, level, enemies, secondsInTheLevel = 0, lastDeath = { seconds: 0 }, livesLost = 0, hasJustArrived = false, canHurry = false } = situation;
  const secondsOfThisLife = secondsInTheLevel - lastDeath.seconds;
  if (level > LAST_LEVEL) return [];
  const bombSeconds = secondsPerBomb(missingQuests);
  const bombsToDodge = Math.floor(SECONDS_TO_DODGE / bombSeconds);
  const game = { levels, stock, bombsToDodge, mostBombsToCount: MOST_BOMBS_TO_COUNT, secondsPerBomb: bombSeconds, secondsPerBombAfterADeath: bombSeconds, lives: livesAtTheStart(missingQuests) - livesLost, entries: findRareEntries(state, FARTHEST_ROLL, stock, wanted) };
  const start = { state, rolls: 0, seconds: 0, isCalm: true, isVerified: canHurry, isCounted: true, stages: [] };
  const clearings = hasJustArrived
    ? clearingsOf({ level, enemies }, state, start, game)
    : [clearingNow({ ...situation, secondsOfThisLife }, game)];
  const deaths = hasJustArrived ? [] : routesThroughDeaths({ ...situation, secondsOfThisLife }, game);
  return [...clearings.flatMap((clearing) => routesFrom(clearing, game)), ...deaths]
    .sort(
      (one, other) =>
        deathsTooMany(one) - deathsTooMany(other) ||
        one.stages.length - other.stages.length ||
        one.deaths - other.deaths ||
        one.secondsWithTheFireball - other.secondsWithTheFireball ||
        one.seconds - other.seconds,
    );
}

/** One death is better than another level, but the next ones are a long wait. */
function deathsTooMany({ deaths }) {
  return Math.max(0, deaths - 1);
}

/** From a level that is clear: we look for the object in the next one, or go on through it. */
function routesFrom(clearing, game) {
  return [...(clearing.isCounted ? routesThatEndIn(clearing, game) : []), ...routesThroughTheNextLevel(clearing, game)];
}

/** An enemy must be alive, since the letters only fall with one, and a letter tells where the dice are after the death. */
function routesThroughDeaths({ level, enemies, falls = [], secondsOfThisLife, deathsHere = 0, livesToLose = 0 }, game) {
  if (enemies === 0) return [];
  const mostDeaths = Math.max(0, Math.min(livesToLose, MOST_DEATHS_IN_A_LEVEL - deathsHere));
  return Array.from({ length: mostDeaths }, (_, index) => index + 1).flatMap((deaths) => {
    const lives = livesSpentIn({ deaths, fallen: falls.length, enemies, secondsOfThisLife }, game);
    const rolls = lives.rolls + enemies * ROLLS_TO_KILL;
    const target = game.entries.find((entry) => entry.rolls >= rolls + spareOfTheDeaths(enemies));
    const bombs = target ? target.rolls - rolls : Infinity;
    if (bombs > lives.mostBombs) return [];
    return [
      {
        stages: [{ level, pace: "now", bombs: bombsBeforeTheFirstDeath({ bombs, deaths, enemies }, lives) }],
        object: target.object,
        deaths,
        isCalm: true,
        secondsWithTheFireball: 0,
        seconds: deaths * SECONDS_OF_A_LIFE + bombs * game.secondsPerBomb,
      },
    ];
  });
}

function routesThatEndIn({ stage, stages, rolls, spare, rollsNotCounted, seconds, isCalm, calmBombs }, { entries, secondsPerBomb, bombsToDodge }) {
  const target = entries.find((entry) => entry.rolls >= rolls + spare);
  const bombs = target ? target.rolls - rolls : Infinity;
  if (bombs > Math.min(MOST_BOMBS_TO_COUNT + rollsNotCounted, calmBombs + bombsToDodge)) return [];
  return [
    {
      stages: [...stages, { ...stage, bombs }],
      object: target.object,
      deaths: 0,
      seconds: seconds + bombs * secondsPerBomb,
      isCalm: isCalm && bombs <= calmBombs,
      secondsWithTheFireball: Math.max(0, bombs - calmBombs) * secondsPerBomb,
    },
  ];
}

function routesThroughTheNextLevel(clearing, game) {
  if (clearing.stage.level >= LAST_LEVEL) return [];
  const tries = bombsToTry(Math.min(MOST_BOMBS_TO_COUNT, clearing.calmBombs));
  return tries.flatMap((bombs) => clearingsAfter(clearing, bombs, game)).flatMap((next) => routesFrom(next, game));
}

/** Each bomb before we leave moves the whole rest of the route, until an object comes within reach. */
function bombsToTry(most) {
  const tries = Array.from({ length: BOMB_CHOICES + 1 }, (_, choice) => Math.round((choice * most) / BOMB_CHOICES));
  return [...new Set(tries)];
}

function winnersOf(draw, isWanted) {
  return draw.candidates
    .filter(isWanted)
    .map((object) => ({ ...draw.placesOf(object.id), object }));
}
