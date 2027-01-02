import assert from "node:assert/strict";
import { test } from "node:test";

import catalogue from "../site/domain/catalogue.js";
import { BLACK_LAMP } from "../site/domain/costs.js";
import { Dice, advanceBy } from "../site/domain/dice.js";
import { enterLevel } from "../site/domain/entry.js";
import { groupsOfObjects, groupsOfOffers, rollsUntil, routeTo } from "../site/domain/hunt.js";
import { Journey } from "../site/domain/journey.js";
import { ROLLS_OF_A_FALL } from "../site/domain/level.js";
import { Stock } from "../site/domain/stock.js";
import { completeStock, gameAt, levels } from "./games.js";
import { PRECISE, Player } from "./players.js";

const LIVES = 6;
const rules = { levels, stock: completeStock, livesToLose: LIVES, canFly: true };
const afterTheStars = (changes = {}) => ({
  state: gameAt(2).afterEachFall[1],
  level: 2,
  enemies: 1,
  phase: "following",
  falls: [null, null],
  secondsInTheLevel: 20,
  lastDeath: { seconds: 0, falls: 0 },
  livesLost: 0,
  hasTheLamp: false,
  ...changes,
});
const offersAt = (changes, game = {}) => groupsOfOffers(afterTheStars(changes), { ...rules, ...game }).flatMap(({ offers }) => offers);
const starts = Array.from({ length: 12 }, (_, index) => advanceBy(gameAt(2).afterEachFall[1], index * 1000));
const isInTheAir = ({ route }) => route.stages.some(({ isAFlight }) => isAFlight);
const isNextLevel = ({ route }) => route.stages.length === 1;

test("the player chooses among every object of coefficient 5 or 6", () => {
  const groups = Object.fromEntries(groupsOfObjects(completeStock).map(({ name, objects }) => [name, objects]));
  assert.ok(groups.sixes.every(({ rarity }) => rarity === 6));
  assert.ok([...groups.effects, ...groups.points].every(({ rarity }) => rarity === 5));
  assert.ok(groups.points.every((object) => completeStock.points.candidates.includes(object)));
});

test("an object that the quests forbid cannot be chosen", () => {
  const everyQuest = [...new Set(catalogue.quests.map(({ id }) => id))];
  const countOf = (stock) => groupsOfObjects(stock).flatMap(({ objects }) => objects).length;
  assert.ok(countOf(Stock.without(everyQuest)) < countOf(completeStock));
});

test("each object within reach is offered once, and its distance is right", () => {
  for (const state of starts.slice(0, 4)) {
    const offers = offersAt({ state });
    assert.equal(new Set(offers.map(({ object }) => object.id)).size, offers.length);
    for (const { object, rolls } of offers) {
      const { effect, points } = enterLevel(new Dice(advanceBy(state, rolls)), levels[3], completeStock);
      assert.ok([effect, points].includes(object.id));
    }
  }
});

test("without a life to lose, no offer asks for a death", () => {
  for (const { route } of starts.flatMap((state) => offersAt({ state }, { livesToLose: 0 }))) assert.equal(route.deathsInAll, 0);
});

test("the lives already lost are not offered again", () => {
  for (const { route } of starts.flatMap((state) => offersAt({ state, livesLost: LIVES - 1 }))) assert.ok(route.deathsInAll <= 1);
});

test("the black lamp leaves the time for more bombs, even on the ground", () => {
  const most = (hasTheLamp) => Math.max(...starts.flatMap((state) => offersAt({ state, enemies: 0, hasTheLamp }, { canFly: false })).filter(isNextLevel).map(({ route }) => route.bombsInAll));
  assert.ok(most(true) > most(false));
});

test("above the screen, a player with the lamp reaches objects that are very far", () => {
  const farthest = (canFly) => Math.max(...starts.slice(0, 4).flatMap((state) => offersAt({ state, level: 4, enemies: 0, hasTheLamp: true }, { canFly })).map(({ rolls }) => rolls));
  assert.ok(farthest(true) > 5000);
  assert.ok(farthest(false) < 4000);
});

test("without the lamp yet, the plan goes through it first", () => {
  const flights = starts.flatMap((state) => offersAt({ state })).filter(isInTheAir);
  assert.ok(flights.length > 0);
  for (const { route } of flights) {
    const [theFlight] = route.stages.filter(({ isAFlight }) => isAFlight);
    assert.ok(theFlight.takesTheLamp);
    assert.ok(route.stages.indexOf(theFlight) > 0);
  }
});

test("a player who cannot fly never has to", () => {
  const offers = starts.flatMap((state) => offersAt({ state, level: 4, enemies: 0, hasTheLamp: true }, { canFly: false }));
  assert.ok(!offers.some(isInTheAir));
});

test("a flight needs a level after it, to find the dice again", () => {
  assert.ok(!starts.flatMap((state) => offersAt({ state, level: 6, enemies: 0, hasTheLamp: true })).some(isInTheAir));
});

test("once the level is clear, the bombs are exactly what is left until the object", () => {
  const found = starts.flatMap((state) => offersAt({ state, enemies: 0 }).map((offer) => ({ ...offer, state }))).find(isNextLevel);
  const route = routeTo(found.object.id, afterTheStars({ state: found.state, enemies: 0 }), rules);
  assert.equal(route.object.id, found.object.id);
  assert.equal(route.stages[0].bombs, found.rolls);
});

test("an object out of reach still has a distance", () => {
  const [six] = groupsOfObjects(completeStock).find(({ name }) => name === "sixes").objects;
  const state = starts.find((start) => routeTo(six.id, afterTheStars({ state: start }), rules) === null);
  assert.ok(rollsUntil(six.id, { state }, rules) > 1000);
});

const LAMP_IS_TAKEN = { type: "effectTaken", object: BLACK_LAMP };
const DEATH = { type: "deathWithTheFireball" };
const situationAfter = (...events) => events.reduce((journey, event) => journey.with(event), Journey.at(2, { levels, stock: completeStock })).situation;

test("the lamp stays from a level to the next one, until a death", () => {
  assert.equal(situationAfter().hasTheLamp, false);
  assert.equal(situationAfter(LAMP_IS_TAKEN, { type: "departure" }).hasTheLamp, true);
  assert.equal(situationAfter(LAMP_IS_TAKEN, DEATH).hasTheLamp, false);
  assert.equal(situationAfter(LAMP_IS_TAKEN, DEATH, LAMP_IS_TAKEN).hasTheLamp, true);
});

test("the tool follows the object of the player until they want another one", () => {
  const other = { type: "target", object: BLACK_LAMP };
  assert.equal(situationAfter({ type: "departure" }).target, null);
  assert.equal(situationAfter(other, { type: "departure" }).target, BLACK_LAMP);
});

test("the player agrees to the plan of an object, and not to the one of the next object", () => {
  const agreed = { type: "agreed" };
  assert.equal(situationAfter(agreed, { type: "departure" }).hasAgreed, true);
  assert.equal(situationAfter(agreed, { type: "target", object: BLACK_LAMP }).hasAgreed, false);
  assert.equal(situationAfter(agreed, { type: "won" }).hasAgreed, false);
});

const isAStop = ({ step }) => ["promise", "over"].includes(step.kind) || (step.kind === "plan" && !step.route);
const isAnEnd = ({ step }) => ["plan", "over", "promise"].includes(step.kind);

/** A player who chose an object before the game, and who found the dice. */
function hunterOf(object, index, habits = {}) {
  const hunter = new Player(advanceBy(gameAt(2).beforeTheEntry, index * 777), { ...PRECISE, livesToLose: LIVES, wantedObject: object.id, ...habits });
  return hunter.obeysUntil(isAnEnd);
}

const effects = groupsOfObjects(completeStock).find(({ name }) => name === "effects").objects;
const games = effects.flatMap((object) => [1, 2, 3].map((index) => ({ object, index })));

test("the tool tells the whole plan of the object as soon as the dice are known", () => {
  const { step, situation } = games.map(({ object, index }) => hunterOf(object, index)).find(({ step: { route } }) => route);
  assert.equal(step.kind, "plan");
  assert.equal(situation.level, 2);
  assert.equal(step.route.object.id, step.object);
  assert.ok(step.route.stages.length > 0);
});

test("when nobody could have the object in this game, the plan says so and how far it is", () => {
  const { step } = games.map(({ object, index }) => hunterOf(object, index, { livesToLose: 0 })).find(({ step: { route } }) => !route);
  assert.equal(step.kind, "plan");
  assert.equal(step.route, null);
  assert.ok(step.rolls > 0);
});

test("a player who obeys gets the object that they chose before the game, or learns that it is lost", () => {
  let found = 0;
  let planned = 0;
  for (const { object, index } of games) {
    const hunter = hunterOf(object, index);
    if (!hunter.step.route || hunter.step.route.stages.length > 3) continue;
    planned++;
    hunter.obeys().obeysUntil(isAStop);
    if (hunter.step.kind !== "promise") continue;
    assert.equal(hunter.step.object.id, object.id);
    assert.ok([hunter.drawn.effect, hunter.drawn.points].includes(object.id));
    found++;
  }
  assert.ok(planned >= 4, `${planned}`);
  assert.ok(found >= planned * 0.7, `${found} of ${planned}`);
});

test("the player can aim at another object, which has its own plan", () => {
  const hunter = hunterOf(effects[0], 1).tells({ type: "browsing" });
  assert.equal(hunter.step.kind, "choose");
  const [offer] = hunter.step.groups.flatMap(({ offers }) => offers);
  hunter.tells({ type: "target", object: offer.object.id });
  assert.equal(hunter.step.kind, "plan");
  assert.equal(hunter.step.route.object.id, offer.object.id);
});

const goesThroughTheAir = ({ step: { route } }) => route?.stages.some(({ isAFlight }) => isAFlight);

const whoFollowsTheDice = (wantedObject) =>
  new Player(gameAt(2).beforeTheEntry, { ...PRECISE, livesToLose: 6, wantedObject }).obeysUntil(({ situation, step }) => situation.phase === "following" && ["plan", "kill", "die"].includes(step.kind));

test("in the advanced mode, the player shows as many letters as they want, then goes on", () => {
  const MANY = 6;
  const player = whoFollowsTheDice(games[0].object.id);
  const { kind } = player.step;
  assert.ok(player.step.canWatchLetters);
  player.tells({ type: "moreLetters" });
  for (let letters = 0; letters < MANY; letters++) {
    assert.deepEqual([player.step.kind, player.step.isOptional], ["letter", true]);
    player.obeys();
  }
  player.tells({ type: "enoughLetters" });
  assert.deepEqual([player.step.kind, player.situation.state], [kind, player.state]);
});

test("the letters that fell before the player wanted to show more do not lose the dice", () => {
  const player = whoFollowsTheDice(games[0].object.id);
  player.state = advanceBy(player.state, ROLLS_OF_A_FALL);
  player.tells({ type: "moreLetters" }).obeys().obeys().obeys();
  assert.equal(player.situation.state, player.state);
});

test("nobody can show more letters once the level is clear, nor in the simple mode", () => {
  const inTheSimpleMode = whoFollowsTheDice(null);
  assert.ok(!inTheSimpleMode.step.canWatchLetters);
  const player = whoFollowsTheDice(games[0].object.id).tells({ type: "moreLetters" });
  player.tells(...Array(player.situation.enemies).fill({ type: "death" }));
  assert.notEqual(player.step.kind, "letter");
});

test("an object that gets out of reach leaves the choice of the others", () => {
  const { step } = games.map(({ object, index }) => hunterOf(object, index, { livesToLose: 0 })).find((hunter) => !hunter.step.route);
  assert.deepEqual(step.groups.map(({ name }) => name), ["sixes", "effects", "points"]);
});

test("Igor takes off long before the fireball: a fourth letter after the lamp only comes when the dice are in doubt", () => {
  const LETTERS_BEFORE_A_TAKEOFF = 4;
  const letters = [];
  for (const flyer of games.map(({ object, index }) => hunterOf(object, index)).filter(goesThroughTheAir)) {
    flyer.obeys().obeysUntil((player) => player.step.kind === "fly" || isAStop(player));
    if (flyer.step.kind === "fly") letters.push(flyer.situation.falls.slice(1).filter((cell) => cell !== null).length + 1);
  }
  assert.ok(letters.length > 0);
  assert.ok(Math.max(...letters) <= LETTERS_BEFORE_A_TAKEOFF, `${letters}`);
});

test("a whole flight: the lamp, a thousand bombs above the screen, a death, and the object", () => {
  const flyers = games.map(({ object, index }) => hunterOf(object, index)).filter(goesThroughTheAir);
  const COUNTED_TOO_MANY = 8;
  let found = 0;
  let flown = 0;
  for (const flyer of flyers) {
    const wanted = flyer.game.wantedObject;
    let hasFlown = false;
    flyer.obeys().obeysUntil((player) => {
      if (player.step.kind === "fly" && !hasFlown) {
        hasFlown = true;
        player.fliesFor(player.step.bombs, { told: player.step.bombs + COUNTED_TOO_MANY });
      }
      return isAStop(player);
    });
    flown += hasFlown;
    if (hasFlown && flyer.step.kind === "promise") {
      assert.ok([flyer.drawn.effect, flyer.drawn.points].includes(wanted));
      found++;
    }
  }
  assert.ok(flown >= 2, `${flown} of ${flyers.length}`);
  assert.ok(found >= flown / 2, `${found} of ${flown}`);
});
