/** The objects that the player can aim at in the advanced mode: before the game, then those that are within reach. */
import { groupsOfObjects } from "../domain/hunt.js";
import { MEDIUM, act, hint, make } from "./elements.js";
import { nameOf } from "./objects.js";
import { pictureOf } from "./pictures.js";
import { distanceInWords, effortInWords } from "./words.js";

/** The chances come from simulated games of a player with 6 lives, who finished every quest and makes no mistake. */
const GROUPS = {
  sixes: { heading: "Coeff 6", chance: "possible dans environ 1 partie sur 11" },
  effects: { heading: "Coeff 5 à effet", chance: "possible dans environ 3 parties sur 4" },
  points: { heading: "Coeff 5 à points", chance: "possible dans environ 2 parties sur 5" },
};

/** Each object that the quests allow. `choose` receives its number. */
export function everyTarget(stock, wanted, choose) {
  return groupsOfObjects(stock)
    .filter(({ objects }) => objects.length > 0)
    .map(({ name, objects }) => {
      const { heading, chance } = GROUPS[name];
      const choices = make("div", { className: "wishes" });
      choices.append(...objects.map((object) => wish(object, object.id === wanted, choose)));
      const group = groupNamed(heading);
      group.append(hint(chance), choices);
      return group;
    });
}

function wish(object, isChosen, choose) {
  const input = make("input", { type: "radio", name: "wanted-object", id: `wanted-${object.id}`, checked: isChosen });
  input.addEventListener("change", () => choose(object.id));
  const label = make("label", { className: "wish" });
  label.append(input, pictureOf(object, MEDIUM), nameOf(object));
  return label;
}

export function targetsWithinReach(groups, guide) {
  return groups.map(({ name, offers }) => {
    const group = groupNamed(GROUPS[name].heading);
    group.append(...(offers.length > 0 ? offers.map((offer) => targetButton(offer, guide)) : [hint("Aucun à portée.")]));
    return group;
  });
}

function groupNamed(heading) {
  const group = make("section", { className: "targets" });
  group.append(make("h3", { textContent: heading }));
  return group;
}

function targetButton({ object, rolls, route }, guide) {
  const button = act("", () => guide.answer(`objectif ${nameOf(object)}`, { type: "target", object: object.id }), "target");
  const text = make("span");
  text.append(make("strong", { textContent: nameOf(object) }), effortInWords(route), make("small", { textContent: distanceInWords(rolls) }));
  button.append(pictureOf(object, MEDIUM), text);
  return button;
}
