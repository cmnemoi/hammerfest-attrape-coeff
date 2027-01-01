/** The list of the objects that the player can aim at, in the advanced mode. */
import { MEDIUM, SMALL, act, hint, make } from "./elements.js";
import { nameOf } from "./objects.js";
import { pictureOf } from "./pictures.js";
import { distanceInWords, effortInWords } from "./words.js";

const GROUPS = {
  sixes: { heading: "Coeff 6" },
  effects: { heading: "Coeff 5 à effet" },
  points: { heading: "Coeff 5 à points" },
  lamp: {
    heading: "Un détour par la lampe noire",
    advice: "Avec elle, Igor pose 4 bombes de plus à la fois, jusqu'à sa prochaine mort. C'est surtout utile si tu ne veux pas perdre de vie : tu auras ensuite deux fois plus de choix.",
  },
};

export function targetsOf(groups, guide) {
  return groups.map(({ name, offers, next }) => {
    const { heading, advice } = GROUPS[name];
    const group = make("section", { className: "targets" });
    group.append(make("h3", { textContent: heading }), ...(advice ? [hint(advice)] : []), ...offers.map((offer) => targetButton(offer, guide)));
    if (offers.length === 0) group.append(outOfReach(next));
    return group;
  });
}

function targetButton({ object, rolls, route, target }, guide) {
  const button = act("", () => guide.answer(`objectif ${nameOf(object)}`, { type: "target", target }), "target");
  const text = make("span");
  text.append(make("strong", { textContent: nameOf(object) }), effortInWords(route), make("small", { textContent: distanceInWords(rolls) }));
  button.append(pictureOf(object, MEDIUM), text);
  return button;
}

function outOfReach(next) {
  const line = hint(next ? "" : "Aucun en vue.");
  if (next) line.append("Trop loin. Le prochain : ", pictureOf(next.object, SMALL), ` ${nameOf(next.object)}, ${distanceInWords(next.rolls)}`);
  return line;
}
