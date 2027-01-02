/** Shows one step at a time, and hears what happens around the card. */
import { itemsIn } from "../application/profile.js";
import { CARDS, whyItMissed } from "./cards.js";
import { SMALL, act, countAgain, countsOn, make } from "./elements.js";
import { nameOf } from "./objects.js";
import { pictureOf } from "./pictures.js";
import { loadEveryPose, poseIgor } from "./scenery.js";
import { startCard } from "./start_card.js";
import { CATALOGUE, SURPRISES, seedInWords } from "./words.js";

/** Before the search has its clues, a surprise spoils it: the player can only start again. */
const STEPS_WITH_SURPRISES = ["kill", "leave"];
const canHaveSurprises = ({ kind, isOptional }) => STEPS_WITH_SURPRISES.includes(kind) || Boolean(isOptional);
const COPY_THE_GAME = "Copier la partie pour signaler un problème";
const STEPS_AT_THE_END = ["won", "over"];

const element = (id) => document.getElementById(id);

export class Screen {
  #guide;
  #cards;
  #shownKind = null;

  constructor({ guide, reader }) {
    this.#guide = guide;
    this.#cards = { ...CARDS, start: () => startCard(guide, reader) };
    this.#drawWhatNeverChanges(reader);
    guide.listen({
      stepChanged: () => this.show(),
      learned: () => this.#showWithoutLosingWhatIsTyped(),
      searchMoved: (progress) => element("search-progress")?.setAttribute("value", progress),
    });
  }

  show() {
    const { step, situation } = this.#guide;
    const [heading, ...rest] = this.#cards[step.kind](step, situation, this.#guide);
    element("card").replaceChildren(heading, ...whyItMissed(step, situation), ...rest);
    poseIgor(element("igor"), step.kind);
    this.#showAroundTheCard(step, situation);
    element("surprises").hidden = !canHaveSurprises(step);
    element("surprises").open = false;
    this.#shownKind = step.kind;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }

  /**
   * The end of the search, or a surprise, must not empty what the player is typing. But the card of a fight must change: once
   * the tool knows the dice, it asks for a count that it did not need before.
   */
  #showWithoutLosingWhatIsTyped() {
    const { step, situation } = this.#guide;
    const isTheSameQuestion = this.#shownKind === step.kind;
    if (isTheSameQuestion && step.kind !== "kill" && isBeingTyped()) {
      this.#showAroundTheCard(step, situation);
      return;
    }
    const counts = isTheSameQuestion ? countsOn(element("card")) : [];
    this.show();
    countAgain(element("card"), counts);
  }

  #showAroundTheCard(step, situation) {
    const { hasStarted, lastAnswer, progress } = this.#guide;
    element("progress-line").replaceChildren(...progressOf(step, situation, progress));
    element("below-card").hidden = !hasStarted;
    element("copy-the-game").hidden = !hasStarted;
    element("copy-the-game").textContent = COPY_THE_GAME;
    element("new-game").hidden = !hasStarted || STEPS_AT_THE_END.includes(step.kind);
    element("noted").textContent = lastAnswer ? `Noté : ${lastAnswer.noted}` : "";
  }

  #drawWhatNeverChanges(reader) {
    loadEveryPose();
    element("new-game").addEventListener("click", () => this.#guide.startAgain());
    element("copy-the-game").addEventListener("click", () => this.#copyTheGame());
    element("back").addEventListener("click", () => this.#guide.goBack());
    addEventListener("paste", (event) => this.#readWhatIsPasted(event, reader));
    element("surprise-buttons").append(...SURPRISES.map((surprise) => act(surprise.label, () => this.#tellASurprise(surprise))));
    element("catalogue").append(
      ...CATALOGUE.map(({ what, rolls }) => {
        const row = make("tr");
        row.append(make("td", { textContent: what }), make("td", { textContent: rolls }));
        return row;
      }),
    );
  }

  /** With it, anyone can play the same answers again, and see what the tool saw. */
  async #copyTheGame() {
    const copied = await navigator.clipboard?.writeText(JSON.stringify(this.#guide.snapshot)).then(() => true, () => false);
    element("copy-the-game").textContent = copied ? "Copié : tes réponses et tes quêtes, sans ton nom" : "Ton navigateur refuse la copie";
  }

  #tellASurprise({ label, type }) {
    element("surprises").open = false;
    this.#guide.tellASurprise(label, { type });
  }

  #readWhatIsPasted(event, reader) {
    if (this.#guide.hasStarted || this.#guide.knowsTheQuests) return;
    event.preventDefault();
    const pasted = ["text/html", "text/plain"].map((type) => event.clipboardData.getData(type));
    reader.read(pasted.find((text) => itemsIn(text)) ?? pasted[1]);
  }
}

function isBeingTyped() {
  return [...element("card").querySelectorAll("input, .stepper")].some((field) => field.offsetParent !== null);
}

function progressOf({ kind, route }, situation, progress) {
  if (kind === "start") return [];
  const parts = [make("strong", { textContent: `Niveau ${situation.level}` })];
  if (progress !== null) {
    parts.push("Je cherche la seed, continue", make("progress", { id: "search-progress", max: 1, value: progress }));
  } else if (["promise", "won", "over"].includes(kind)) {
    return parts;
  } else {
    parts.push(make("span", { textContent: seedInWords(situation) }));
  }
  if (situation.isSure && route) {
    const aim = make("span", { className: "aim" });
    aim.append(make("span", { className: "label", textContent: "Objectif :" }), pictureOf(route.object, SMALL), `${nameOf(route.object)}, niveau ${route.stages.at(-1).level + 1}`);
    parts.push(aim);
  }
  return parts;
}
