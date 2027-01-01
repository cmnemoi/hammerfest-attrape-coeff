import assert from "node:assert/strict";
import { test } from "node:test";

import { BLACK_LAMP } from "../site/domain/costs.js";
import { Dice, advanceBy } from "../site/domain/dice.js";
import { enterLevel } from "../site/domain/entry.js";
import { groupsOfTargets, routeToTheTarget } from "../site/domain/hunt.js";
import { Journey } from "../site/domain/journey.js";
import { completeStock, gameAt, levels } from "./games.js";
import { PRECISE, Player } from "./players.js";

const LIVES = 6;
const rules = { levels, stock: completeStock, livesToLose: LIVES };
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
const groupsAt = (changes, game = {}) => groupsOfTargets(afterTheStars(changes), { ...rules, ...game });
const offersAt = (changes, game) => groupsAt(changes, game).flatMap(({ offers }) => offers);
const namesOf = (offers) => offers.map(({ object }) => object.id);
const starts = Array.from({ length: 12 }, (_, index) => advanceBy(gameAt(2).afterEachFall[1], index * 1000));

test("the player chooses among precise objects, and each one is offered once", () => {
  for (const state of starts) {
    const offers = offersAt({ state });
    assert.equal(new Set(namesOf(offers)).size, offers.length);
    for (const { object } of offers) assert.ok(object.rarity >= 5 || object.id === BLACK_LAMP);
  }
});

test("an offer says how far its object is", () => {
  const [state] = starts;
  for (const { object, rolls, target } of offersAt({ state })) {
    assert.equal(target.state, advanceBy(state, rolls));
    const { effect, points } = enterLevel(new Dice(target.state), levels[3], completeStock);
    assert.ok([effect, points].includes(object.id));
  }
});

test("many more objects are within reach than with twenty bombs", () => {
  const rare = starts.map((state) => offersAt({ state }).filter(({ object }) => object.rarity >= 5).length);
  assert.ok(rare.filter((count) => count >= 2).length > starts.length / 2, `${rare}`);
});

test("without a life to lose, no offer asks for a death", () => {
  for (const { route } of starts.flatMap((state) => offersAt({ state }, { livesToLose: 0 }))) assert.equal(route.deathsInAll, 0);
});

test("the lives already lost are not offered again", () => {
  for (const { route } of starts.flatMap((state) => offersAt({ state, livesLost: LIVES - 1 }))) assert.ok(route.deathsInAll <= 1);
});

test("a level that is clear keeps the objects of its last bombs, whatever their number", () => {
  const counts = starts.flatMap((state) => offersAt({ state, enemies: 0 })).filter(({ route }) => route.stages.length === 1).map(({ route }) => route.bombsInAll);
  assert.ok(Math.max(...counts) > 20, `${counts}`);
});

test("the black lamp leaves the time for more bombs", () => {
  const most = (hasTheLamp) => Math.max(...starts.flatMap((state) => offersAt({ state, enemies: 0, hasTheLamp })).filter(({ route }) => route.stages.length === 1).map(({ route }) => route.bombsInAll));
  assert.ok(most(true) > most(false));
});

test("the objects are sorted as the player wants them", () => {
  const groups = Object.fromEntries(groupsAt().map(({ name, offers }) => [name, offers.map(({ object }) => object)]));
  assert.ok(groups.sixes.every(({ rarity }) => rarity === 6));
  assert.ok([...groups.effects, ...groups.points].every(({ rarity }) => rarity === 5));
  assert.ok(groups.points.every((object) => completeStock.points.candidates.includes(object)));
});

test("without any object within reach, a group still tells how far the next one is", () => {
  for (const { offers, next } of starts.flatMap((state) => groupsAt({ state }))) assert.ok(offers.length > 0 ? next === null : next.rolls > 0);
});

test("a lamp is only worth it when a level is left to use it", () => {
  const lampsAt = (level) => starts.flatMap((state) => offersAt({ state, level, enemies: 0 })).filter(({ object }) => object.id === BLACK_LAMP);
  assert.ok(lampsAt(4).length > 0);
  assert.equal(lampsAt(5).length, 0);
});

test("nobody looks for a second lamp", () => {
  assert.ok(starts.some((state) => namesOf(offersAt({ state })).includes(BLACK_LAMP)));
  assert.ok(starts.every((state) => !namesOf(offersAt({ state, hasTheLamp: true })).includes(BLACK_LAMP)));
});

test("the route leads to the chosen object, and to no other", () => {
  for (const { target, object } of offersAt()) {
    const route = routeToTheTarget(afterTheStars({ target }), rules);
    assert.equal(route.object.id, object.id);
  }
});

test("once the level is clear, the bombs are exactly what is left until the object", () => {
  const offer = starts.flatMap((state) => offersAt({ state, enemies: 0 }).map((found) => ({ ...found, state }))).find(({ route }) => route.stages.length === 1);
  const route = routeToTheTarget(afterTheStars({ state: offer.state, enemies: 0, target: offer.target }), rules);
  assert.equal(advanceBy(offer.state, route.stages[0].bombs), offer.target.state);
});

test("no route goes back to an object that is behind", () => {
  const [{ target, rolls }] = offersAt();
  const state = advanceBy(afterTheStars().state, rolls + 1);
  assert.equal(routeToTheTarget(afterTheStars({ state, target }), rules), null);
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

test("the target stays from a level to the next one, until the object is there", () => {
  const target = { state: 12345, object: BLACK_LAMP };
  const chosen = { type: "target", target };
  assert.deepEqual(situationAfter(chosen, { type: "departure" }).target, target);
  assert.equal(situationAfter(chosen, { type: "won" }).target, null);
  assert.equal(situationAfter(chosen, { type: "target", target: null }).target, null);
});

const HUNTER = { picksTheObject: true, livesToLose: LIVES };
const isChoosing = ({ step }) => step.kind === "choose";

/** A player who found the dice, and chooses what `wants` tells. */
function hunterAt(index, habits = HUNTER) {
  const hunter = new Player(advanceBy(gameAt(2).beforeTheEntry, index * 777), { ...PRECISE, ...habits });
  return hunter.obeysUntil((player) => isChoosing(player) || ["over", "promise"].includes(player.step.kind));
}

function offersOf({ step }) {
  return step.groups.flatMap(({ offers }) => offers);
}

test("the player chooses once the dice are known, before the enemies are dead", () => {
  const { step, situation } = hunterAt(1);
  assert.equal(step.kind, "choose");
  assert.equal(situation.level, 2);
  assert.equal(situation.enemies, 1);
});

test("a player who obeys finds the very object that they chose, unless the letters leave a doubt", () => {
  let found = 0;
  for (let index = 1; index <= 8; index++) {
    const hunter = hunterAt(index);
    const [offer] = offersOf(hunter).filter(({ object, route }) => object.id !== BLACK_LAMP && route.stages.length <= 2).sort((one, other) => one.route.seconds - other.route.seconds);
    if (!offer) continue;
    hunter.tells({ type: "target", target: offer.target }).obeysUntil((player) => isChoosing(player) || ["promise", "over"].includes(player.step.kind));
    if (isChoosing(hunter)) continue;
    assert.equal(hunter.step.object?.id, offer.object.id);
    assert.ok([hunter.drawn.effect, hunter.drawn.points].includes(offer.object.id));
    found++;
  }
  assert.ok(found >= 6, `${found}`);
});

test("a player who wants none of them goes on, and chooses again in the next level", () => {
  const hunter = hunterAt(1).tells({ type: "passing" });
  assert.equal(hunter.step.kind, "kill");
  hunter.obeysUntil((player) => player.level > 2 && isChoosing(player));
  assert.equal(hunter.step.kind, "choose");
});

test("the player can change their mind", () => {
  const hunter = hunterAt(1);
  hunter.tells({ type: "target", target: offersOf(hunter)[0].target });
  assert.notEqual(hunter.step.kind, "choose");
  assert.equal(hunter.tells({ type: "target", target: null }).step.kind, "choose");
});

test("the lamp is there to be taken, then the next level tells where the dice are", () => {
  const hunters = Array.from({ length: 12 }, (_, index) => hunterAt(index + 1)).filter(isChoosing);
  const lampOf = (hunter) => offersOf(hunter).find(({ object, route }) => object.id === BLACK_LAMP && route.stages.length === 1 && route.deathsInAll === 0);
  const hunter = hunters.find(lampOf);
  hunter.tells({ type: "target", target: lampOf(hunter).target }).obeysUntil(({ step }) => step.kind === "take");
  assert.equal(hunter.drawn.effect, BLACK_LAMP);
  hunter.takesTheEffectObject().obeysUntil((player) => player.level > 3 && isChoosing(player));
  assert.equal(hunter.situation.hasTheLamp, true);
  assert.equal(hunter.situation.state, hunter.state);
});
