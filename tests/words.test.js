import assert from "node:assert/strict";
import { test } from "node:test";

import { COSTS } from "../site/domain/costs.js";
import catalogue from "../site/domain/catalogue.js";
import { SURPRISES, distanceInWords, effortInWords, fightInWords, letterOnTheBubble, missInWords, orderToFly, orderToKill, orderToLeave, outOfReachInWords, planInWords, seedInWords, whenToKill, whereALetterLands, whichLetter, whomToKillFirst } from "../site/page/words.js";

test("an order is short and says how many", () => {
  assert.equal(orderToKill(1), "Tue l'ennemi");
  assert.equal(orderToKill(2), "Tue les 2 ennemis, un par un");
  assert.equal(whomToKillFirst(1), "");
  assert.match(whomToKillFirst(2), /celui du bas/);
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

test("the whole plan has a line for each level, until the object", () => {
  const stages = [
    { level: 3, bombs: 4, bombsInTheLevel: 4, deaths: 0 },
    { level: 4, bombs: 20, bombsInTheLevel: 120, deaths: 3 },
    { level: 5, bombs: 1958, deaths: 1, isAFlight: true, takesTheLamp: true },
    { level: 6, bombs: 0 },
  ];
  assert.deepEqual(planInWords({ stages }, "As de coeur"), [
    "Niveau 3 : tue tous les ennemis, fais exploser 4 bombes, puis sors.",
    "Niveau 4 : laisse la boule de feu te tuer 3 fois, tue tous les ennemis, fais exploser 120 bombes en tout, puis sors.",
    `Niveau 5 : prends la lampe noire, tue tous les ennemis, puis vole au-dessus de l'écran et fais exploser environ ${(1958).toLocaleString("fr-FR")} bombes. Après ça, la boule de feu te tue.`,
    "Niveau 6 : tue tous les ennemis, puis sors.",
    "Niveau 7 : As de coeur apparaît.",
  ]);
});

test("an object that cannot come says why, and what would help", () => {
  assert.match(outOfReachInWords({ rolls: 23_000, canFly: true, livesToLose: 6 }), /23\s000 lancers/);
  assert.match(outOfReachInWords({ rolls: 23_000, canFly: false, livesToLose: 6 }), /lampe noire/);
  assert.match(outOfReachInWords({ rolls: null, canFly: true, livesToLose: 0 }), /Sans vie/);
});

test("the player reads the bombs of a flight in the order itself", () => {
  assert.match(orderToFly(1958), /^Vole au-dessus de l'écran et fais exploser environ 1\s958 bombes$/);
});

test("the tool knows the cost of each surprise", () => {
  for (const { type } of SURPRISES) assert.ok(type in COSTS, type);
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

test("the player always knows how close the tool is to the dice", () => {
  const following = { phase: "following", isSure: true, isCounted: true, certainty: 0.999 };
  assert.equal(seedInWords({ phase: "searching" }), "Seed inconnue, je me repère grâce à tes réponses");
  assert.equal(seedInWords({ ...following, hasFoundTheSeed: true }), "Seed trouvée, compte sûr à 99\u00a0%");
  assert.equal(seedInWords({ ...following, isSure: false, certainty: 0.42 }), "Seed presque trouvée, sûr à 42\u00a0%");
  assert.equal(seedInWords({ ...following, isSure: false, certainty: 0.01 }), "Encore 100 seeds possibles");
  assert.equal(seedInWords({ phase: "lost" }), "Seed perdue, je la cherche au prochain niveau");
});

test("a seed that was found never looks lost when only the count is in doubt", () => {
  const found = { phase: "following", isCounted: true, hasFoundTheSeed: true };
  assert.equal(seedInWords({ ...found, isSure: false, certainty: 0.33 }), "Seed trouvée, compte à recaler");
  assert.equal(seedInWords({ ...found, isSure: true, isCounted: false, certainty: 0.9 }), "Seed trouvée, compte à recaler");
});

test("a miss tells how far the count was, and what it can be", () => {
  assert.equal(missInWords(1), "Il y a eu 1 cran de plus que ton compte : une bombe de plus, ou l'ennemi gelé s'est reposé une fois de plus sur une plateforme.");
  assert.equal(missInWords(-2), "Il y a eu 2 crans de moins que ton compte : des bombes ou des contacts comptés en trop.");
  assert.match(missInWords(3), /une lettre tombée/);
  assert.match(missInWords(4), /Tu n'y es pour rien/);
  assert.match(missInWords(0), /sans le voir/);
  assert.match(missInWords(null), /pas juste/);
});
