/** What the player chooses before the game. */
import { addressOfTheProfile } from "../application/profile.js";
import { FIRST_LEVEL } from "../application/guide.js";
import catalogue from "../domain/catalogue.js";
import { MEDIUM, SMALL, hint, labelled, list, main, make, quiet, stepper, title, warning } from "./elements.js";
import { pictureOf } from "./pictures.js";
import { drawingOf } from "./scenery.js";
import { everyTarget } from "./targets.js";
import { livesInWords, missingInWords } from "./words.js";

const GOALS = [
  ["everything", "N'importe quel objet", "environ 1 partie sur 2"],
  ["effects", "Un objet à effet", "environ 1 partie sur 4"],
  ["precise", "Mode avancé : un objet précis", "tu le choisis maintenant, et je te dis tout ce qu'il faut faire pour l'avoir"],
];
/** Some of the objects of coefficient 5 or 6 that the player can find. */
const EXAMPLES = { everything: [1076, 17, 1002, 112], effects: [112, 34, 97, 106], precise: [] };

export function startCard(guide, reader) {
  return [
    title("Je te dis quoi faire, une étape à la fois"),
    list(
      "Dans les options du jeu, coupe les détails et les tremblements.",
      "Vérifie avec la touche F que le jeu tourne à 40 images par seconde.",
      "Pour me répondre, mets le jeu en pause avec la touche P. Rien ne presse.",
    ),
    questsOfThePlayer(guide, reader),
    choiceOfTheObject(guide),
    choiceOfTheTarget(guide),
    ...(guide.knowsTheQuests ? [choiceOfTheLives(guide)] : []),
    choiceOfThePlaces(guide),
    wayToStart(guide),
  ];
}

function choiceOfTheObject(guide) {
  const choice = make("fieldset");
  choice.append(make("legend", { textContent: "Je cherche un coeff 5 ou 6" }));
  for (const [kinds, label, chance] of GOALS) {
    const input = make("input", { type: "radio", name: "kinds", id: `kinds-${kinds}`, checked: guide.kinds === kinds });
    input.addEventListener("change", () => {
      guide.choose({ kinds });
      drawTheTargetAgain(guide);
    });
    const text = make("span", { textContent: label });
    text.append(make("small", { textContent: chance }));
    const examples = make("span", { className: "examples" });
    examples.append(...EXAMPLES[kinds].map((id) => pictureOf({ id }, MEDIUM)));
    const goal = labelled(input, text);
    goal.classList.add("goal");
    goal.append(examples);
    choice.append(goal);
  }
  return choice;
}

/** Only in the advanced mode. */
function choiceOfTheTarget(guide) {
  const choice = make("fieldset", { id: "target", hidden: !guide.picksTheObject });
  if (!guide.picksTheObject) return choice;
  const choose = (wantedObject) => {
    guide.choose({ wantedObject });
    drawTheStartAgain(guide);
  };
  choice.append(
    make("legend", { textContent: "Quel objet veux-tu ?" }),
    hint("Je lis d'abord les dés aux niveaux 2 et 3. Dès que je les ai, je te donne le plan complet, ou je te dis que c'est impossible dans cette partie."),
    ...everyTarget(guide.stock, guide.wantedObject, choose),
    choiceOfTheFlight(guide),
  );
  return choice;
}

function choiceOfTheFlight(guide) {
  const input = make("input", { type: "checkbox", id: "can-fly", checked: guide.canFly });
  input.addEventListener("change", () => guide.choose({ canFly: input.checked }));
  const text = make("span", { textContent: "Encore plus hardcore : voler avec la lampe noire" });
  text.append(make("small", { textContent: "Au-dessus de l'écran, la boule de feu ne touche pas Igor : tu peux faire exploser des milliers de bombes. Décoche si tu ne veux pas, tu auras environ deux fois moins de chances." }));
  return labelled(input, text);
}

function drawTheTargetAgain(guide) {
  document.getElementById("target").replaceWith(choiceOfTheTarget(guide));
  drawTheStartAgain(guide);
}

function drawTheStartAgain(guide) {
  document.getElementById("start").replaceWith(wayToStart(guide));
}

function choiceOfTheLives(guide) {
  const most = guide.mostLives;
  const lives = stepper("Vies que tu veux bien perdre", drawingOf("igor-falls", { height: SMALL }), guide.livesToLose, most);
  lives.whenChanged = () => guide.choose({ livesToLose: lives.count });
  const choice = make("div", { className: "lives" });
  choice.append(lives.node, hint(`D'après tes quêtes, tu commences avec ${livesInWords(most)}. Mourir te donne une minute de bombes en plus dans le même niveau. Je te le demande seulement quand un objet est à portée. Sans vie à perdre, tu as au moins trois fois moins de chances.`));
  return choice;
}

function choiceOfThePlaces(guide) {
  const input = make("input", { type: "checkbox", id: "asks-for-places", checked: guide.asksForPlaces });
  input.addEventListener("change", () => guide.choose({ asksForPlaces: input.checked }));
  const text = make("span", { textContent: "Montrer aussi où tombent les premières lettres" });
  text.append(make("small", { textContent: "un peu plus de chances, mais il faut viser à une case près. Décoche pour dire seulement le nom des lettres." }));
  return labelled(input, text);
}

function wayToStart(guide) {
  const enter = main(`J'entre au niveau ${FIRST_LEVEL}`, () => guide.start());
  enter.disabled = !guide.canStart;
  const node = make("div", { id: "start", className: "stack" });
  node.append(enter, ...(enter.disabled ? [hint(guide.knowsTheQuests ? "Choisis d'abord ton objet, plus haut." : "Donne d'abord ton profil, plus haut : sans tes quêtes, mes calculs seraient faux.")] : []));
  return node;
}

function questsOfThePlayer(guide, reader) {
  const quests = make("fieldset", { className: "quests" });
  quests.append(make("legend", { textContent: "Tes quêtes" }), ...(guide.knowsTheQuests ? missingOnes(guide, reader) : waysToTellTheQuests(reader)));
  return quests;
}

function waysToTellTheQuests(reader) {
  const field = make("label", { className: "search-field", textContent: "Colle ici ta page de profil, ou son lien" });
  const input = make("input", { type: "text", id: "profile", autocomplete: "off", inputMode: "url" });
  input.addEventListener("change", () => reader.read(input.value));
  field.append(input);
  const saved = make("label", { className: "file", textContent: "Ou choisis la page enregistrée (Ctrl + S)" });
  const file = make("input", { type: "file", id: "saved-profile", accept: ".html,.htm,.json,.txt" });
  file.addEventListener("change", async () => reader.read(await file.files[0].text()));
  saved.append(file);
  const explanation = hint("Elles décident des objets qui peuvent apparaître. Sur ton profil Eternalfest, fais Ctrl + A puis Ctrl + C, et reviens coller la page ici : je trouve tes quêtes.");
  return [reader.trouble ? troubleWith(reader.trouble) : explanation, field, saved];
}

function missingOnes(guide, reader) {
  const { missingQuests } = guide;
  const details = make("details", { id: "quests" });
  const missingFirst = catalogue.quests.toSorted((one, other) => missingQuests.includes(other.id) - missingQuests.includes(one.id));
  details.append(make("summary", { textContent: "Voir ou corriger" }), make("p", { textContent: "Coche celles que tu as finies." }), ...missingFirst.map((quest) => questBox(quest, guide)));
  return [hint(missingInWords(missingQuests.length)), details, quiet("Lire un autre profil", () => reader.forget())];
}

function questBox({ id, title: name }, guide) {
  const input = make("input", { type: "checkbox", id: `quest-${id}`, checked: !guide.missingQuests.includes(id) });
  input.addEventListener("change", () => {
    const others = guide.missingQuests.filter((missing) => missing !== id);
    guide.chooseQuests(input.checked ? others : [...others, id]);
    document.querySelector(".lives").replaceWith(choiceOfTheLives(guide));
    drawTheTargetAgain(guide);
  });
  return labelled(input, name);
}

function troubleWith({ player }) {
  if (!player) return warning("Je n'y trouve pas tes objets. Il me faut toute ta page de profil d'Eternalfest : Ctrl + A puis Ctrl + C.");
  const trouble = warning("D'ici, je n'ai pas le droit de suivre le lien. ");
  const link = make("a", { href: addressOfTheProfile(player), target: "_blank", rel: "noopener", textContent: "Ouvre ton profil" });
  trouble.append(link, ", fais Ctrl + A puis Ctrl + C, et colle la page ici.");
  return trouble;
}
