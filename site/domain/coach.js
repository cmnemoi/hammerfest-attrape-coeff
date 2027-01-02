import { BLACK_LAMP } from "./costs.js";
import { flightTo, groupsOfOffers, rollsUntil, routeTo } from "./hunt.js";
import { SURE, isBlind } from "./journey.js";
import { planRoutes } from "./routes.js";

const LAST_LEVEL = 6;
/** The first letter falls among the stars, and the second one tells where they led. */
const LETTERS_OF_A_LEVEL = 2;
/** Nobody likes to wait for more. In the last level, it is better than to give up. */
const MOST_LETTERS = 3;
const MOST_LETTERS_OF_THE_LAST_LEVEL = 5;
/** Then the enemies still have to die, and Igor to climb, before the fireball. */
const LETTERS_BEFORE_A_TAKEOFF = 3;
/** With the real search, six letters found the dice in 30 games out of 32, and five in 11. The fireball comes with the sixth one. */
const MOST_LETTERS_OF_A_SEARCH = 6;
/** In simulated games, most of the flights that missed their object took off with more doubt than that. */
const CERTAINTY_FOR_A_FLIGHT = 0.6;
/** Where the player has the time to show more letters. */
const STEPS_WITH_MORE_LETTERS = ["plan", "kill", "die"];
/** One more letter makes the right state about 20 times more likely than the others. */
const LEAST_CERTAINTY_FOR_A_LETTER = 0.05;

/**
 * The only thing that the player has to do or to tell now. Its `kind` is one of:
 *
 * - `effect`, `letter` with its number, `letterName`, `points`: tell what appears, in the order of the game
 * - `kill` the `enemies`. `isHurried` when it must be before the stars, `isAfterTheStars` when the second letter must
 *   fall first, `isTheFirst` when another enemy must stay alive. `counts` what the player has to count: "everything" when
 *   the object or the lamp is in the next level, "nothing" when something else will tell where the dice are, or else the "bombs"
 * - `dieToLoseTheBlueBombs`: the blue bombs of level 6 do not roll the dice, and a death gives the white ones back
 * - `die`: explode about some `bombs` far from the enemies, then let the fireball kill Igor, who gets one more minute here
 * - `leave` after some `bombs`, to follow the `route`, if there is one
 * - `promise`: the `object` must appear now. Then `won`
 * - when `game.wantedObject` is the number of the only object that the player wants: `plan` tells the whole `route` to this
 *   `object`, or how many `rolls` away it is without any, with the `groups` of the others. `choose` another one of the `groups`. `take` the black lamp. `fly`
 *   above the screen until some `bombs` exploded, then let the fireball kill Igor
 * - `canWatchLetters` when the player can show more letters than the tool needs. Each one is a `letter` that `isOptional`,
 *   and that `isTheNext` to fall, whatever its number
 * - `wait` for the search, or `over` when no object can appear any more
 */
export function nextStep(situation, game) {
  const step = neededStep(situation, game);
  const canWatchLetters = STEPS_WITH_MORE_LETTERS.includes(step.kind) && canFollowLetters(situation);
  if (!canWatchLetters) return step;
  return situation.isWatchingLetters ? { kind: "letter", number: situation.falls.length + 1, isOptional: true, isTheNext: true, route: null } : { ...step, canWatchLetters };
}

/** The letters stop with the last enemy. During a search, they count as soon as it ends. */
function canFollowLetters(situation) {
  const { enemies, falls, phase } = situation;
  return enemies > 0 && falls.length >= LETTERS_OF_A_LEVEL && (phase === "following" || isSearching(situation));
}

function neededStep(situation, game) {
  const { stock, wanted, asksForPlaces } = game;
  const { level, enemies } = situation;
  if (situation.promise === "kept") return { kind: "won" };
  const object = isBlind(situation) ? null : promisedBy(situation, game);
  if (object) return { kind: "promise", object };
  if (level > LAST_LEVEL) return questionAboutAMiss(situation) ?? { kind: "over" };
  if (game.wantedObject && mustTakeTheLamp(situation)) return { kind: "take", object: stock.effects.candidates.find(({ id }) => id === BLACK_LAMP) };

  const route = situation.isSure || isOnlyUncounted(situation) ? routeToFollow(situation, game) : flightDespiteTheDoubt(situation, game);
  const isHurried = enemies > 0 && canHurry(situation) && route?.stages[0].pace === "fast";
  const question = enemies === 0 || isHurried || willDieAfterTheFirstFight(situation, route) ? null : nextQuestion(situation, asksForPlaces, route);
  if (question) return { ...question, route };
  if (mustWaitForTheSearch(situation)) return { kind: "wait" };
  if (game.wantedObject && canPlan(situation)) {
    if (situation.isBrowsing) return { kind: "choose", groups: groupsOfOffers(situation, game) };
    if (!route || !situation.hasAgreed) return planToShow(route, situation, game);
  }
  if (isHopeless(situation, route)) return { kind: "over" };
  if (situation.hasBlueBombs && !isReadyToLeave(situation, route)) return livesLeft(situation, game) > 0 ? { kind: "dieToLoseTheBlueBombs" } : { kind: "over" };
  if (enemies === 0 && route?.stages[0].isAFlight) return { kind: "fly", bombs: route.stages[0].bombs, route };
  if (mustSpareAnEnemy(situation, route)) return { kind: "kill", enemies: 1, isHurried: false, isAfterTheStars: false, isTheFirst: true, counts: "nothing", route };
  if (route?.deaths > 0) return { kind: "die", bombs: route.stages[0].bombs, enemies, route };
  if (enemies === 0) return { kind: "leave", bombs: route?.stages[0].bombs ?? 0, route };
  const isAfterTheStars = !isHurried && situation.falls.length < LETTERS_OF_A_LEVEL;
  return { kind: "kill", enemies, isHurried, isAfterTheStars, counts: whatToCount(situation, route), route };
}

function whatToCount(situation, route) {
  if (isBlind(situation)) return "bombs";
  return situation.isSure && needsAnExactCount(situation, route) ? "everything" : "nothing";
}

/** The next level tells where the dice are, unless the object or the black lamp must already be there. */
function needsAnExactCount({ level }, route) {
  if (level === LAST_LEVEL) return true;
  if (!route || route.stages[0].isAFlight) return false;
  const [, next] = route.stages;
  return !next || Boolean(next.takesTheLamp);
}

/** Nobody can count a fight with two enemies. The letters only fall with one alive, and the next one corrects us. */
function mustSpareAnEnemy(situation, route) {
  return situation.isSure && situation.enemies > 1 && needsAnExactCount(situation, route);
}

/** We knew the dice before the last fight, and about how many times it rolled them. */
function isOnlyUncounted({ enemies, isCounted, phase, dice, falls, lastDeath, lettersUntilTheUncountedFight }) {
  const isJustAfterTheFight = falls.length === lettersUntilTheUncountedFight && falls.length > lastDeath.falls;
  return !isCounted && phase === "following" && dice.certainty >= SURE && (enemies === 0 || isJustAfterTheFight);
}

/** No letter is needed before the death: the ones after it correct the count of the fight too. */
function willDieAfterTheFirstFight(situation, route) {
  return isOnlyUncounted(situation) && route?.deaths > 0;
}

function isReadyToLeave({ enemies }, route) {
  return enemies === 0 && route?.stages[0].bombs === 0;
}

function livesLeft({ livesLost }, { livesToLose }) {
  return (livesToLose ?? 0) - livesLost;
}

/** What the player tells after a fight, all at once: without `bombs`, they counted nothing. The letters roll the dice too. */
export function afterAFight({ bombs = null, landings = null, letters = 0, deaths }) {
  const times = (count, event) => Array(count).fill(event);
  if (bombs === null) return times(deaths, [{ type: "uncountedFight" }, { type: "death" }]).flat();
  return [
    ...times(bombs, { type: "bomb" }),
    ...(landings === null ? times(deaths, { type: "someLandings" }) : times(landings, { type: "landing" })),
    ...times(letters, { type: "fall", cell: null }),
    ...times(deaths, { type: "death" }),
  ];
}

/** What the player tells when one bomb killed both enemies, often because the frozen one took the other one away. */
export function afterADoubleKill(fight = {}) {
  return [...afterAFight({ ...fight, deaths: 2 }), { type: "doubleKill" }];
}

/** What the player tells when the fireball killed Igor, and the enemies are still alive. The next letter corrects the count. */
export function afterADeath({ bombs }) {
  return [{ type: "aboutBombs", count: bombs }, { type: "deathWithTheFireball" }];
}

/** What the player tells when the fireball killed Igor because of his blue bombs, after some white ones. */
export function afterTheBlueBombs({ bombs }) {
  return [...Array(bombs).fill({ type: "bomb" }), { type: "deathWithTheFireball" }];
}

/** What the player tells when they flew above the screen in a level that is clear, until the fireball killed Igor. */
export function afterAFlight({ bombs }) {
  return [{ type: "flight", count: bombs }, { type: "deathWithTheFireball" }];
}

/** What the player tells about a letter, even when nobody asked about the ones before. */
export function afterALetter(number, cell, { falls }) {
  const unseen = Math.max(0, number - falls.length - 1);
  return [...Array(unseen).fill(null), cell].map((seen) => ({ type: "fall", cell: seen }));
}

export function isSearching({ request, phase }) {
  return phase === "searching" && request !== null;
}

/** The player goes on during a search, unless the last level is clear: only the search can tell if they must leave it. */
function mustWaitForTheSearch(situation) {
  const isLeavingTheLastLevel = situation.level === LAST_LEVEL && situation.enemies === 0;
  return isSearching(situation) && (situation.level > situation.request.level || isLeavingTheLastLevel);
}

/**
 * The next level is only worth it when an object is sure to be there: its apples roll the dice all the time. In simulated
 * games, the last fight still brought one within reach 1 time out of 8.
 */
function isHopeless(situation, route) {
  const { level, enemies, isSure } = situation;
  const canStillFightForAnObject = enemies > 0 && isSure;
  return level === LAST_LEVEL && !route && !canStillFightForAnObject && !isSearching(situation);
}

function promisedBy(situation, { stock, wanted, wantedObject }) {
  const { phase, promise, expected, isSure, falls } = situation;
  if (phase !== "arrived" || promise !== "open" || !isSure || falls.length > 0) return null;
  const drawn = wanted.kinds.map((kind) => stock[kind].candidates.find(({ id }) => id === expected[kind === "effects" ? "effect" : "points"]));
  const isWanted = wantedObject ? ({ id }) => id === wantedNow(situation, { wantedObject }) : ({ rarity }) => wanted.rarities.includes(rarity);
  return drawn.find(isWanted) ?? null;
}

function mustTakeTheLamp({ level, phase, isSure, falls, expected, promise, effectObject, hasTheLamp }) {
  const isHere = phase === "arrived" && isSure && falls.length === 0 && promise !== "broken" && expected.effect === BLACK_LAMP;
  return isHere && effectObject === "untouched" && !hasTheLamp && level < LAST_LEVEL;
}

/**
 * Igor took the lamp at any time among the stars: three letters leave several states of the dice, close to each other. To
 * wait for more would bring the fireball before the flight, which only needs to know them roughly.
 */
function flightDespiteTheDoubt(situation, game) {
  const canTakeOff = game.wantedObject && situation.hasTheLamp && situation.effectObject === "taken" && situation.phase === "following";
  return canTakeOff ? flightTo(wantedNow(situation, game), situation, game) : null;
}

function planToShow(route, situation, game) {
  const object = wantedNow(situation, game);
  if (route) return { kind: "plan", object, route, rolls: null };
  return { kind: "plan", object, route, rolls: rollsUntil(object, situation, game), isLost: situation.hasAgreed, groups: groupsOfOffers(situation, game) };
}

function wantedNow({ target }, { wantedObject }) {
  return target ?? wantedObject;
}

/** Before the stars are over, nobody knows how far the objects are. */
function canPlan({ isSure, isCounted, phase, enemies }) {
  return isSure && isCounted && (phase === "following" || enemies === 0);
}

function routeToFollow(situation, game) {
  if (game.wantedObject) return canPlan(situation) || isOnlyUncounted(situation) ? routeTo(wantedNow(situation, game), situation, game) : null;
  const [best] = planRoutes({ ...situation, hasJustArrived: situation.phase === "arrived" && situation.enemies > 0, canHurry: canHurry(situation), livesToLose: livesLeft(situation, game) }, game);
  return best ?? null;
}

function canHurry({ phase, isLate, isUnverified }) {
  return phase === "arrived" && !isLate && !isUnverified;
}

function nextQuestion(situation, asksForPlaces, route) {
  if (situation.phase === "lost") return null;
  if (isAboutToFly(situation, route)) return questionBeforeATakeoff(situation);
  if (isBlind(situation) && !asksForPlaces) return questionWithoutPlaces(situation);
  const isSearchingHere = situation.request?.level === situation.level;
  const hasDiedSince = situation.lastDeath.seconds > 0;
  if (isSearchingHere || (situation.isJustFound && !hasDiedSince)) return questionUntilTheDiceAreFound(situation);
  return isBlind(situation) ? questionOfASearch(situation) : questionToConfirm(situation);
}

function questionBeforeATakeoff({ falls, certainty }) {
  const isInDoubt = falls.length >= LETTERS_BEFORE_A_TAKEOFF && certainty < CERTAINTY_FOR_A_FLIGHT;
  return questionAboutTheLettersUntil(LETTERS_BEFORE_A_TAKEOFF + (isInDoubt ? 1 : 0), falls);
}

function isAboutToFly({ isSure }, route) {
  return !isSure && route !== null;
}

/** The letters go on falling during the search, and they leave few of the states that it finds. */
function questionUntilTheDiceAreFound({ falls, isSure, hasEnoughLetters }) {
  return isSure || hasEnoughLetters || falls.length >= MOST_LETTERS_OF_A_SEARCH ? null : { kind: "letter", number: falls.length + 1, isOptional: true };
}

/** The place of a letter only helps once the objects of two levels left few states. */
function questionWithoutPlaces({ level, falls, asked, sighting, request }) {
  if (request !== null) return request.level === level ? questionAboutTheLettersUntil(LETTERS_OF_A_LEVEL, falls) : null;
  return asked.includes("effect") && sighting.effect === null ? null : questionAboutTheEntry(asked);
}

/** The game is over, but the player can know why: what came instead tells where the dice were. */
function questionAboutAMiss({ phase, promise, slip, asked }) {
  if (phase !== "arrived" || promise !== "broken" || slip !== null) return null;
  if (!asked.includes("effect")) return { kind: "effect" };
  return asked.includes("points") ? null : { kind: "points" };
}

function questionAboutTheEntry(asked) {
  if (!asked.includes("effect")) return { kind: "effect" };
  if (!asked.includes("letter")) return { kind: "letterName" };
  if (!asked.includes("points")) return { kind: "points" };
  return null;
}

/** The first letter falls among the stars: alone, it tells nothing. */
function questionAboutTheLettersUntil(last, falls) {
  return falls.length < last ? { kind: "letter", number: Math.max(LETTERS_OF_A_LEVEL, falls.length + 1) } : null;
}

/** To find the places, the search needs everything. Without the effect object, the next level is a better place to start. */
function questionOfASearch({ falls, asked, sighting, request }) {
  if (!asked.includes("effect")) return falls.length === 0 ? { kind: "effect" } : null;
  if (sighting.effect === null) return null;
  if (falls.length === 0) return { kind: "letter", number: 1 };
  if (falls.length < LETTERS_OF_A_LEVEL && !asked.includes("letter")) return { kind: "letterName" };
  if (falls.length < LETTERS_OF_A_LEVEL && !asked.includes("points")) return { kind: "points" };
  const lettersNeeded = request === null ? MOST_LETTERS : LETTERS_OF_A_LEVEL;
  return falls.length < lettersNeeded ? { kind: "letter", number: falls.length + 1 } : null;
}

/** An object is easier to tell than a place: we ask for the places last. */
function questionToConfirm({ level, falls, lastDeath, lettersUntilTheUncountedFight, asked, isSure, isUnverified, certainty }) {
  if ((!isSure || isUnverified) && falls.length === 0) {
    const question = questionAboutTheEntry(asked);
    if (question) return question;
  }
  const question = questionAboutTheLettersUntil(LETTERS_OF_A_LEVEL, falls);
  if (question) return question;
  const isWorthALetter = !isSure && certainty >= LEAST_CERTAINTY_FOR_A_LETTER && falls.length - Math.max(lastDeath.falls, lettersUntilTheUncountedFight) < (level === LAST_LEVEL ? MOST_LETTERS_OF_THE_LAST_LEVEL : MOST_LETTERS);
  const isAfterAFight = falls.length === lettersUntilTheUncountedFight;
  return isWorthALetter ? { kind: "letter", number: falls.length + 1, isAfterAFight } : null;
}
