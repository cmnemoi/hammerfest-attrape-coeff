import assert from "node:assert/strict";
import { test } from "node:test";

import { Chances } from "../site/domain/chances.js";
import { afterAFight, afterALetter } from "../site/domain/coach.js";
import { COSTS, ROLLS_TO_KILL } from "../site/domain/costs.js";
import { advanceBy } from "../site/domain/dice.js";
import { keyOf } from "../site/domain/scan.js";
import { gameAt } from "./games.js";
import { BRAVE, CLUMSY, PRECISE, Player } from "./players.js";

const LAST_LEVEL = 7;
const start = () => gameAt(2).beforeTheEntry;
const isOver = ({ step }) => ["promise", "over"].includes(step.kind);
const whoKnowsTheDice = () => new Player(start(), PRECISE).obeysUntil(({ situation }) => situation.phase === "following");

const isPromisedEarly = (start) => {
  const { step, level } = new Player(start, PRECISE).obeysUntil(isOver);
  return step.kind === "promise" && level < LAST_LEVEL;
};
const startOfAPromise = Array.from({ length: 20 }, (_, index) => (index + 1) * 1_234_567).find(isPromisedEarly);

const askedInTheFirst = (count, player) =>
  Array.from({ length: count }, () => {
    const { kind } = player.step;
    player.obeys();
    return kind;
  });

test("at level 2 the tool only asks for the objects and the name of the letter", () => {
  assert.deepEqual(askedInTheFirst(5, new Player(start())), ["effect", "letterName", "points", "kill", "leave"]);
});

test("the enemy waits for the second letter, when the stars are over", () => {
  const player = new Player(start()).obeys().obeys().obeys();
  assert.ok(player.step.isAfterTheStars);
});

test("a player can choose to show where the first letters land", () => {
  assert.deepEqual(askedInTheFirst(6, new Player(start(), PRECISE)), ["effect", "letter", "letterName", "points", "letter", "letter"]);
});

test("the letters go on during the search, until the fireball comes or the player has enough of them", () => {
  const MOST_LETTERS = 6;
  const player = new Player(start(), PRECISE).obeysUntil(({ step }) => step.isOptional);
  assert.equal(player.step.number, 3);
  assert.equal(player.tells({ type: "enoughLetters" }).step.kind, "kill");
  const patient = new Player(start(), PRECISE);
  while (patient.step.kind !== "kill") patient.obeys();
  assert.equal(patient.situation.falls.length, MOST_LETTERS);
});

test("when the search finds many states, the letters go on until one of them is left", () => {
  const STRANGERS = 2000;
  const player = new Player(start(), PRECISE);
  while (!player.situation.request) player.obeys();
  const strangers = Array.from({ length: STRANGERS }, (_, index) => [advanceBy(start(), (index + 2) * 10_007), 1]);
  player.game.findings.set(keyOf(player.situation.request), Chances.among([[player.state, 1], ...strangers]));
  player.restarts();
  assert.ok(!player.situation.isSure);
  while (player.step.kind === "letter") player.obeys();
  assert.ok(player.situation.isSure);
  assert.equal(player.situation.state, player.state);
  assert.ok(player.situation.falls.length > 3);
});

test("no more letter is needed once the search found the dice", () => {
  const player = whoKnowsTheDice();
  assert.ok(player.situation.isSure);
  assert.equal(player.step.kind, "kill");
});

test("the tool waits for its search when there is nothing else to ask", () => {
  const player = new Player(start(), PRECISE);
  for (let answers = 0; player.level === 2; answers++) player.obeys();
  for (let answers = 0; answers < 5; answers++) player.obeys();
  assert.deepEqual(player.step, { kind: "wait" });
});

test("a player who did not see the effect object kills, leaves, and starts at the next level", () => {
  const player = new Player(start()).sees({ effect: null });
  assert.equal(player.step.kind, "kill");
  player.obeys().obeys();
  assert.deepEqual([player.level, player.step.kind], [3, "effect"]);
});

test("once the dice are found, the route tells how many bombs to explode", () => {
  const player = new Player(startOfAPromise, PRECISE).obeysUntil(({ step }) => step.kind === "leave" && step.route);
  assert.equal(player.step.bombs, player.step.route.stages[0].bombs);
});

const fightsOf = (count, isInteresting) =>
  Array.from({ length: count }, (_, index) => new Player((index + 1) * 1_234_567, BRAVE).obeysUntil((player) => (player.step.kind === "kill" && isInteresting(player)) || isOver(player))).filter((player) => player.step.kind === "kill");

test("before the tool knows the dice, it only asks for the bombs and the letters of a fight", () => {
  const beforeTheSearch = new Player(start(), PRECISE).obeys().obeys().obeys().obeys().obeys().tells({ type: "enoughLetters" });
  assert.equal(beforeTheSearch.step.counts, "bombs");
});

test("nobody counts anything in a fight when the object is farther than the next level", () => {
  const players = Array.from({ length: 40 }, (_, index) => new Player((index + 1) * 1_234_567, PRECISE).obeysUntil((player) => (player.step.kind === "kill" && player.step.route?.stages.length > 1) || isOver(player))).filter(({ step }) => step.kind === "kill");
  assert.ok(players.length > 0);
  for (const { step } of players) assert.equal(step.counts, "nothing");
});

test("nobody counts anything either when the tool still hesitates: the next level will tell", () => {
  const player = whoKnowsTheDice().obeysUntil(({ level, situation }) => level > 3 && situation.phase === "following");
  player.tells({ type: "lostCount" }, ...Array(3).fill({ type: "fall", cell: null }));
  assert.ok(!player.situation.isSure);
  assert.equal(player.step.counts, "nothing");
});

test("with two enemies before the object, the first one dies without any count, then a letter corrects the tool", () => {
  const players = fightsOf(20, ({ step, situation }) => situation.enemies === 2 && situation.isSure && step.route?.stages.length === 1);
  assert.ok(players.length > 0);
  for (const player of players) {
    assert.deepEqual([player.step.enemies, player.step.isTheFirst, player.step.counts], [1, true, "nothing"]);
    const mustDie = player.step.route.deaths > 0;
    player.obeys();
    assert.equal(player.situation.enemies, 1);
    if (!mustDie) assert.deepEqual([player.step.kind, player.step.isAfterAFight], ["letter", true]);
  }
});

test("no letter is needed between a fight without any count and a death", () => {
  const players = fightsOf(20, ({ step }) => step.isTheFirst && step.route?.deaths > 0);
  assert.ok(players.length > 0);
  for (const player of players) assert.equal(player.obeys().step.kind, "die");
});

test("only the last enemy before the object needs an exact count", () => {
  const players = fightsOf(20, ({ step }) => step.counts === "everything");
  assert.ok(players.length > 0);
  for (const { situation, step } of players) assert.deepEqual([situation.enemies, step.enemies], [1, 1]);
});

const isLeavingLevel6 = ({ level, step }) => level === 6 && step.kind === "leave" && step.bombs > 0;
const whoLeavesLevel6 = () =>
  Array.from({ length: 30 }, (_, index) => new Player((index + 1) * 1_234_567, PRECISE).obeysUntil((player) => isOver(player) || isLeavingLevel6(player))).find(isLeavingLevel6);

test("blue bombs do not count: Igor only gets his white ones back when he dies", () => {
  const player = whoLeavesLevel6();
  player.game.livesToLose = 1;
  player.tells({ type: "blueBombs" });
  assert.equal(player.step.kind, "dieToLoseTheBlueBombs");
  player.obeys();
  assert.notEqual(player.step.kind, "dieToLoseTheBlueBombs");
});

test("with blue bombs and no life to lose, nothing can be done any more", () => {
  const player = whoLeavesLevel6().tells({ type: "blueBombs" });
  assert.equal(player.step.kind, "over");
});

test("when the tool knows the dice, it never asks for a letter before the second one", () => {
  const player = whoKnowsTheDice().fights().leavesAfter(0);
  if (player.step.kind === "letter") assert.equal(player.step.number, 2);
  assert.equal(player.tells({ type: "late" }).step.kind, "letter");
});

test("nobody goes to level 7 without an object to find there", () => {
  const games = Array.from({ length: 20 }, (_, index) => new Player((index + 1) * 1_234_567, BRAVE).obeysUntil(isOver));
  const failures = games.filter(({ step }) => step.kind === "over");
  assert.ok(failures.length > 0);
  for (const { level } of failures) assert.ok(level < LAST_LEVEL);
});

test("the last fight of level 6 can still bring an object within reach", () => {
  const isStuck = ({ level, situation, step }) => level === 6 && situation.isSure && !step.route && ["kill", "over"].includes(step.kind);
  const stuck = Array.from({ length: 20 }, (_, index) => new Player((index + 1) * 1_234_567, PRECISE).obeysUntil((player) => isStuck(player) || isOver(player))).filter(isStuck);
  assert.ok(stuck.length > 0);
  for (const player of stuck) {
    assert.equal(player.step.kind, "kill");
  }
  const ends = stuck.map((player) => player.obeysUntil((player) => player.step.route || isOver(player)).step);
  for (const { kind, route } of ends) assert.ok(route || ["over", "promise"].includes(kind));
});

test("whoever loses the dice in level 6 has nothing left to do there", () => {
  const isLeaving = ({ level, step }) => level === 6 && step.kind === "leave";
  const players = Array.from({ length: 20 }, (_, index) =>
    new Player((index + 1) * 1_234_567, PRECISE).obeysUntil((player) => isLeavingLevel6(player) || isOver(player)),
  );
  const leaving = players.filter(isLeavingLevel6);
  assert.ok(leaving.length > 0);
  for (const player of leaving) assert.deepEqual(player.tells({ type: "lostCount" }).step, { kind: "over" });
});

test("when the tool is not sure, it asks for the objects before the places", () => {
  const player = whoKnowsTheDice().does("death").tells({ type: "lostCount" }).leavesAfter(0);
  assert.equal(player.step.kind, "effect");
});

test("a promise that is kept is won, and a promise that is not needs to know what came", () => {
  const promised = () => new Player(startOfAPromise, PRECISE).obeysUntil(isOver);
  assert.equal(promised().step.kind, "promise");
  assert.equal(promised().tells({ type: "won" }).step.kind, "won");
  assert.notEqual(promised().tells({ type: "won" }, { type: "onward" }).step.kind, "promise");
  assert.equal(promised().tells({ type: "denied" }).step.kind, "effect");
});

for (const slip of [1, -1, 3, 40]) {
  test(`when the object does not come, what came instead tells the slip of the player (${slip})`, () => {
    const player = new Player(startOfAPromise, PRECISE).obeysUntil(({ step }) => step.kind === "leave" && step.bombs > 0 && step.route?.stages.length === 1);
    const { bombs } = player.step;
    player.state = advanceBy(player.state, slip);
    player.leavesAfter(bombs).tells({ type: "denied" });
    while (["effect", "letterName", "points"].includes(player.step.kind)) player.obeys();
    assert.equal(player.situation.slip, slip);
    assert.ok(player.situation.hasFoundTheSeed);
  });
}

test("the same after the last level, where the game is over", () => {
  const LEVEL_OF_THE_OBJECT = 7;
  const isPromisedAtTheEnd = ({ level, step }) => level === LEVEL_OF_THE_OBJECT && step.kind === "promise";
  let seed = 0;
  let player;
  do player = new Player(++seed * 1_234_567, PRECISE).obeysUntil(isOver);
  while (!isPromisedAtTheEnd(player));
  player.tells({ type: "denied" });
  assert.equal(player.step.kind, "effect");
  assert.equal(player.obeysUntil(({ step }) => step.kind !== "effect" && step.kind !== "points").step.kind, "over");
  assert.equal(player.situation.slip, 0);
});

for (const seed of [1, 2, 3, 4, 5, 6]) {
  test(`a clumsy player is never stuck (game ${seed})`, () => {
    const player = new Player(seed * 7_654_321, CLUMSY).obeysUntil(isOver);
    assert.ok(isOver(player));
  });
}

test("what a careful player is promised appears", () => {
  const promises = Array.from({ length: 20 }, (_, index) => index + 1)
    .map((seed) => new Player(seed * 1_234_567).obeysUntil(isOver))
    .filter(({ step }) => step.kind === "promise");
  assert.ok(promises.length > 0);
  for (const { step, drawn } of promises) assert.ok([drawn.effect, drawn.points].includes(step.object.id));
});

test("a fight rolls the dice for its bombs, its landings, its letters and its deaths", () => {
  const kinds = (fight) => afterAFight(fight).map(({ type }) => type);
  assert.deepEqual(kinds({ bombs: 2, landings: 1, letters: 1, deaths: 2 }), ["bomb", "bomb", "landing", "fall", "death", "death"]);
  assert.deepEqual(kinds({ bombs: 1, letters: 0, deaths: 1 }), ["bomb", "someLandings", "death"]);
  assert.deepEqual(kinds({ deaths: 2 }), ["uncountedFight", "death", "uncountedFight", "death"]);
});

test("a frozen enemy is not expected to land on a platform", () => {
  assert.equal(COSTS.someLandings.chances.likeliest, 0);
  assert.equal(ROLLS_TO_KILL, COSTS.bomb.rolls + COSTS.death.rolls);
});

test("the letters that nobody asked about were not seen", () => {
  const cells = (number, falls) => afterALetter(number, 42, { falls }).map(({ cell }) => cell);
  assert.deepEqual(cells(2, []), [null, 42]);
  assert.deepEqual(cells(2, [7]), [42]);
});
