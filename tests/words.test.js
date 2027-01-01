import assert from "node:assert/strict";
import { test } from "node:test";

import { COSTS } from "../site/domain/costs.js";
import catalogue from "../site/domain/catalogue.js";
import { SURPRISES, distanceInWords, effortInWords, fightInWords, letterOnTheBubble, orderToKill, orderToLeave, whenToKill, whereALetterLands, whichLetter } from "../site/page/words.js";

test("an order is short and says how many", () => {
  assert.equal(orderToKill(1), "Tue l'ennemi");
  assert.equal(orderToKill(2), "Tue les 2 ennemis, un par un");
  assert.equal(orderToLeave(0), "Sors du niveau");
  assert.equal(orderToLeave(1), "Fais exploser 1 bombe, puis sors");
  assert.equal(orderToLeave(23), "Fais exploser 23 bombes, puis sors");
});

test("a fight is repeated to the player without what did not happen", () => {
  assert.equal(fightInWords({ bombs: 3, landings: 1, letters: 0 }), "3 bombes, 1 contact avec une plateforme");
  assert.equal(fightInWords({ bombs: 1, landings: 0, letters: 2 }), "1 bombe, 2 lettres");
});

test("the player compares what each object asks for", () => {
  const stages = [{ level: 2 }, { level: 3 }];
  assert.equal(effortInWords({ bombsInAll: 31, deathsInAll: 0, stages, seconds: 36 }), "31 bombes, niveau 4, environ 1 min");
  assert.equal(effortInWords({ bombsInAll: 176, deathsInAll: 1, stages, seconds: 61 }), "176 bombes, 1 mort, niveau 4, environ 2 min");
  assert.equal(distanceInWords(82), "à 82 lancers de dés");
});

test("the tool knows the cost of each surprise", () => {
  for (const { type } of SURPRISES) assert.ok(type in COSTS || type === "doubleKill", type);
});

test("a letter has the name that the game shows, which is not English", () => {
  assert.equal(catalogue.letters.map(({ name }) => letterOnTheBubble(name)).join(""), "CRISTAL");
});

const NO_DEATH = { seconds: 0, falls: 0 };

test("a letter is counted, because nobody has a stopwatch in their head", () => {
  assert.equal(whereALetterLands(1, NO_DEATH), "Où se pose la première lettre ?");
  assert.equal(whereALetterLands(2, NO_DEATH), "Où se pose la deuxième lettre ?");
  assert.equal(whichLetter(2, NO_DEATH), "Laisse la première disparaître. Celle qui apparaît ensuite est la deuxième, même si c'est la même lettre.");
});

test("the count of the letters starts again after a death", () => {
  const death = { seconds: 60, falls: 6 };
  assert.equal(whereALetterLands(7, death), "Où se pose la première lettre après ton retour ?");
  assert.equal(whereALetterLands(8, death), "Où se pose la deuxième lettre après ton retour ?");
});

test("the order to kill says when", () => {
  assert.equal(whenToKill({ isHurried: true }, "Tue l'ennemi"), "Vite : tue l'ennemi");
  assert.equal(whenToKill({ isAfterTheStars: true }, "Tue l'ennemi"), "Attends la deuxième lettre, puis tue l'ennemi");
  assert.equal(whenToKill({}, "Tue l'ennemi"), "Tue l'ennemi");
});
