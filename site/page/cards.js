/** What the player reads and answers at each step of the game. A new step only needs a new card here. */
import catalogue from "../domain/catalogue.js";
import { afterADeath, afterADoubleKill, afterAFight, afterAFlight, afterALetter, afterTheBlueBombs } from "../domain/coach.js";
import { isBlind } from "../domain/journey.js";
import { boardOf } from "./board.js";
import { seriesInTheAir, seriesOf, waysToTellTheBombs } from "./bombs.js";
import { MEDIUM, SMALL, act, hint, list, main, make, quiet, stepper, title, titleWithANumber, warning } from "./elements.js";
import { isFirstInItsLevel, nameOf, objectNumbered, objectPicker, prize } from "./objects.js";
import { bubbleOf, pictureOf } from "./pictures.js";
import { targetsWithinReach } from "./targets.js";
import { certaintyInWords, countOfBombs, effortInWords, fightInWords, letterOnTheBubble, missInWords, orderToDie, orderToFly, orderToKill, orderToLeave, outOfReachInWords, planInWords, whenToKill, whereALetterLands, whichLetter, whomToKillFirst } from "./words.js";

const LAST_LEVEL = 6;
const LEVEL_OF_THE_RAY = 6;
const LEVEL_OF_THE_TRAP = 3;
const TRAP = "Ne reste pas là où tu arrives, en haut au milieu : le deuxième objet apparaît dessus et tu le prendrais.";
/** The stars of the effect object are over when it falls. */
const LETTER_TO_WAIT_FOR = 2;
const LETTER_OF_THE_FIREBALL = 6;

const RAY = "Ne traverse pas le rayon bleu, en bas à gauche : après lui, tes bombes sont bleues et ne comptent plus.";

/** Each card receives the step, the situation and the guide that the answers go to. */
export const CARDS = {
  effect: (_, { level }, guide) => [
    title("Quel est le premier objet qui apparaît ?"),
    hint("Bouge, ne pose aucune bombe et ne prends pas l'objet. Dès que tu le vois, mets en pause et touche son image."),
    ...(level === LEVEL_OF_THE_TRAP ? [warning(TRAP)] : []),
    ...objectPicker("effects", "effect", guide),
  ],

  letter: (step, situation, guide) => {
    const { number, isOptional } = step;
    const isTheNext = step.isAfterAFight || step.isTheNext;
    const { level, enemies, expected, isSure, phase, lastDeath, falls } = situation;
    const areTheStarsOver = falls.length >= LETTER_TO_WAIT_FOR;
    const isTheFirstSinceADeath = lastDeath.seconds > 0 && number === lastDeath.falls + 1;
    const tell = (noted, cell) => guide.answer(noted, ...afterALetter(number, cell, situation));
    return [
      title(isTheNext ? "Où se pose la prochaine lettre ?" : whereALetterLands(number, lastDeath)),
      hint(`${isTheNext ? "Une lettre est déjà là ? Attends qu'elle disparaisse : je veux la suivante." : whichLetter(number, lastDeath)} ${(isBlind(situation) || situation.isJustFound) && guide.asksForPlaces ? "Clique sur la bonne case, ou juste à côté." : "Clique à peu près au bon endroit, ça suffit."} Bouge en attendant, sans poser de bombe ni prendre d'objet.`),
      ...(isTheFirstSinceADeath ? [warning("Une lettre est déjà là quand Igor revient ? Elle ne compte pas. La première apparaît juste après qu'elle a disparu.")] : []),
      ...(phase === "arrived" && isSure && expected && situation.promise === "open" ? [whatMustAppear(expected, guide)] : []),
      ...(phase === "following" && situation.hasFoundTheSeed && !isOptional ? [hint("J'ai toujours la seed. Un combat ou une mort la fait avancer sans que je sache de combien exactement : cette lettre me le dit.")] : []),
      ...(isOptional ? [hint("Chaque lettre élimine des seeds. Avec six, je trouve presque toujours la bonne.")] : []),
      ...(isOptional && number - lastDeath.falls >= LETTER_OF_THE_FIREBALL ? [warning("La boule de feu arrive à peu près en même temps. Au début elle est lente : esquive-la.")] : []),
      boardOf(level, guide.levels[level], (cell) => tell("lettre placée", cell)),
      ...(isOptional ? [(isTheNext ? main : quiet)("Ça suffit, je continue", () => guide.answer("assez de lettres", { type: "enoughLetters" }))] : []),
      quiet("Je ne l'ai pas vue", () => tell("lettre pas vue", null)),
      quiet("L'ennemi est déjà mort", () => guide.answer("ennemi mort avant la lettre", ...(areTheStarsOver ? afterAFight({ deaths: enemies }) : [{ type: "clearedEarly" }]))),
    ];
  },

  letterName: (_step, _situation, guide) => {
    const letters = make("div", { className: "letters" });
    letters.append(...catalogue.letters.map(({ name }) => letterButton(name, guide)));
    return [
      title("Quelle est la première lettre ?"),
      letters,
      quiet("Je ne sais pas", () => guide.answer("lettre inconnue", { type: "sighting", sighting: { letter: null } })),
    ];
  },

  points: (_, { level }, guide) => [
    title("Quel est le deuxième objet qui apparaît ?"),
    hint("C'est l'objet à points. Ne pose toujours aucune bombe."),
    ...(level === LEVEL_OF_THE_TRAP ? [warning(TRAP)] : []),
    ...objectPicker("points", "points", guide),
  ],

  kill: (step, situation, guide) => (step.counts === "nothing" ? fightWithoutCounting(step, situation, guide) : countedFight(step, situation, guide)),

  dieToLoseTheBlueBombs: (_step, _situation, guide) => {
    const bombs = stepper("Bombes blanches explosées depuis ta dernière réponse", "bomb");
    return [
      title("Laisse la boule de feu te tuer"),
      hint("Tes bombes bleues ne font pas avancer le hasard. En revenant, Igor retrouve ses bombes blanches et tu as une minute de plus."),
      bombs.node,
      main("C'est fait, la boule de feu m'a tué", () => guide.answer("bombes blanches retrouvées, une vie en moins", ...afterTheBlueBombs({ bombs: bombs.count }))),
    ];
  },

  plan: ({ object, route, rolls, isLost, groups, canWatchLetters }, _situation, guide) => [
    title(route ? "Voilà tout ce que tu vas faire" : isLost ? "Ton objet n'est plus à portée" : "Impossible dans cette partie"),
    prize(objectNumbered(object)),
    ...(route ? planOf(route, guide) : [hint(outOfReachInWords({ rolls, canFly: guide.canFly, livesToLose: guide.livesToLose })), ...othersWithinReach(groups, guide), main("Nouvelle partie", () => guide.startAgain())]),
    ...(route ? [quiet("Voir les objets à portée", () => guide.answer("on regarde les autres objets", { type: "browsing" }))] : []),
    ...moreLetters({ canWatchLetters }, guide),
  ],

  choose: ({ groups }, _situation, guide) => [
    title("Les objets à portée dans cette partie"),
    hint("Reste en pause et prends ton temps. Chaque ligne dit ce qu'il faut faire pour avoir l'objet."),
    ...targetsWithinReach(groups, guide),
    main("Revenir à mon objet", () => guide.goBack()),
  ],

  take: ({ object }, _situation, guide) => [
    title("Prends la lampe noire"),
    prize(object),
    hint("C'est le premier objet de ce niveau. Touche-le dès qu'il apparaît, sans poser de bombe. Ensuite, ne meurs pas avant que je te le dise : Igor perdrait la lampe."),
    main("Je l'ai prise", () => guide.answer("lampe noire prise", { type: "effectTaken", object: object.id })),
    quiet("Je l'ai ratée", () => guide.answer("lampe noire ratée", { type: "effectLeft" })),
    quiet("C'est un autre objet", () => guide.answer("un autre objet est apparu", { type: "denied" })),
  ],

  fly: ({ bombs, route }, { level }, guide) => {
    const series = seriesInTheAir(bombs, "laisse la boule de feu te tuer");
    const dead = (count) => guide.answer(`${countOfBombs(count)} en l'air, une vie en moins`, ...afterAFlight({ bombs: count }));
    return [
      titleWithANumber(orderToFly(bombs), bombs),
      list(
        "Monte sur la plus haute plateforme, saute, et pose une bombe en l'air.",
        "Va d'un côté un tiers de seconde, pose une bombe, va de l'autre côté, et recommence. Chaque bombe fait monter Igor.",
        "Une fois au-dessus de l'écran, garde ce rythme au milieu. Tu ne vois plus Igor, mais la boule de feu ne peut pas le toucher.",
        "À la fin, arrête les bombes et laisse-la te tuer.",
      ),
      hint("À quelques dizaines de bombes près, ça va : le niveau suivant me recale. La touche P met aussi le jeu en pause en plein vol."),
      series.node,
      main("C'est fait, la boule de feu m'a tué", () => dead(bombs)),
      quiet("Elle m'a tué avant la fin : compte les séries cochées", () => dead(series.exploded())),
      quiet(`C'est fait, et je suis au niveau ${level + 1} sans être mort`, () => guide.answer(`${countOfBombs(bombs)} en l'air, niveau ${level + 1}`, { type: "flight", count: bombs }, { type: "departure" })),
      ...restOfThePlan(route, guide),
    ];
  },

  die: ({ bombs, enemies, route, canWatchLetters }, situation, guide) => [
    bombs > 0 ? titleWithANumber(orderToDie(bombs), bombs) : title(orderToDie(bombs)),
    hint(`${bombs > 0 ? "À quelques bombes près, ça va : la lettre d'après me recale. " : ""}Quand Igor meurt, la boule de feu te laisse une minute de plus dans le niveau. ${enemies === 1 ? "Garde l'ennemi en vie, et pose tes bombes loin de lui." : "Garde les ennemis en vie, et pose tes bombes loin d'eux."}`),
    ...(bombs > 0 ? warningOfTheRay(situation.level) : []),
    ...seriesOf(bombs, "attends la boule de feu"),
    ...waysToTellTheBombs(bombs, "C'est fait, la boule de feu m'a tué", (count) => guide.answer(`${countOfBombs(count)} à peu près, une vie en moins`, ...afterADeath({ bombs: count })), "J'en ai fait exploser bien plus ou bien moins"),
    quiet(enemies === 1 ? "J'ai tué l'ennemi" : "J'ai tué les ennemis", () => guide.answer("ennemis morts trop tôt", { type: "aboutBombs", count: bombs }, ...afterAFight({ bombs: 0, letters: 0, deaths: enemies }))),
    ...bothAtOnce(situation, guide),
    quiet("Je ne veux plus perdre de vie", () => guide.keepTheOtherLives()),
    ...moreLetters({ canWatchLetters }, guide),
    ...restOfThePlan(route, guide),
  ],

  leave: ({ bombs, route }, { level }, guide) => {
    const leave = (count) => guide.answer(`${countOfBombs(count)}, niveau ${level + 1}`, ...Array(count).fill({ type: "bomb" }), { type: "departure" });
    return [
      bombs > 0 ? titleWithANumber(orderToLeave(bombs), bombs) : title(orderToLeave(bombs)),
      hint(bombs > 0 ? "Pas une de plus, pas une de moins. Bouge entre les bombes." : "Sans poser de bombe."),
      ...seriesOf(bombs, "sors du niveau"),
      ...(bombs > 0 ? warningOfTheRay(level) : []),
      ...(route && !route.isCalm ? [warning("La boule de feu arrivera avant la fin. Esquive-la : si Igor meurt, le compte est faux.")] : []),
      ...waysToTellTheBombs(bombs, `C'est fait, je suis au niveau ${level + 1}`, leave),
      ...(bombs > 0 ? throughTheRay(level, guide) : []),
      ...restOfThePlan(route, guide),
    ];
  },

  promise: ({ object }, { certainty }, guide) => [
    title("Regarde : ton objet arrive"),
    prize(object),
    hint(`C'est le ${isFirstInItsLevel(object) ? "premier" : "deuxième"} objet de ce niveau. J'y crois à ${certaintyInWords(certainty)} : une seule bombe mal comptée, et c'est un autre objet qui vient.`),
    main("C'est lui !", () => guide.win(object, `${nameOf(object)} est là`)),
    quiet("Non, c'est un autre objet", () => guide.answer("un autre objet est apparu", { type: "denied" })),
  ],

  won: (_, { level }, guide) => [
    title("Et voilà, coeff 5 ou plus !"),
    prize(objectNumbered(guide.lastAnswer.prize), { isFree: true }),
    ...(level <= LAST_LEVEL
      ? [main("Viser le suivant", () => guide.answer("on continue", { type: "onward" })), quiet("Nouvelle partie", () => guide.startAgain())]
      : [main("Nouvelle partie", () => guide.startAgain())]),
  ],

  wait: () => [title("Je cherche encore"), hint("Reste en pause quelques secondes.")],

  over: (_step, { promise }, guide) => [
    title("C'est raté pour cette partie"),
    hint(promise === "broken" ? "Dès le niveau 7, les pommes font avancer le hasard sans arrêt. Pas la peine de continuer." : "Je ne vois aucun objet à portée, et dès le niveau 7 les pommes font avancer le hasard sans arrêt. Pas la peine de continuer."),
    main("Nouvelle partie", () => guide.startAgain()),
  ],
};

function countedFight({ enemies, isHurried, isAfterTheStars, counts, route, canWatchLetters }, situation, guide) {
  const isBackFromADeath = situation.lastDeath.seconds > 0;
  const isTheLastOne = counts === "everything";
  const hasFoughtHere = situation.lettersUntilTheUncountedFight > 0;
  const since = isTheLastOne && situation.phase === "following" ? "depuis ta dernière réponse" : isBackFromADeath ? "depuis ta mort" : "dans ce niveau";
  const bombs = stepper(situation.level === LEVEL_OF_THE_RAY ? `Tes bombes blanches ${since}` : `Tes bombes ${since}`, "bomb");
  const landings = stepper("Fois où l'ennemi gelé s'est reposé sur une plateforme", "frozen-cherry");
  const letters = stepper(isAfterTheStars ? "Autres lettres, après la deuxième" : `Lettres apparues ${since}`, bubbleOf("C", SMALL));
  const landingsIfCounted = optional("Compter aussi les fois où il s'est reposé sur une plateforme", landings.node);
  const fight = (deaths) => ({ bombs: bombs.count, landings: isTheLastOne || landingsIfCounted.open ? landings.count : null, letters: letters.count, deaths });
  const secondLetter = isAfterTheStars ? afterALetter(LETTER_TO_WAIT_FOR, null, situation) : [];
  const isDone = () => [...secondLetter, ...afterAFight(fight(enemies))];
  const done = main("C'est fait", () => guide.answer(fightInWords(fight(enemies)), ...isDone()));
  bombs.whenChanged = () => { done.disabled = bombs.count === 0 && situation.level !== LEVEL_OF_THE_RAY; };
  bombs.whenChanged();
  const tooLate = () => guide.answer("trop tard pour finir avant le premier objet", ...afterAFight({ ...fight(0), landings: 0 }), { type: "late" });
  return [
    title(whenToKill({ isHurried, isAfterTheStars }, hasFoughtHere ? "Tue le dernier ennemi" : orderToKill(enemies))),
    hint(`${isAfterTheStars ? `${whichLetter(LETTER_TO_WAIT_FOR, situation.lastDeath)} ` : ""}${isHurried ? "Finis avant le premier objet si tu peux, puis mets en pause." : "Quand c'est fini, mets en pause et reste dans le niveau."} Compte chaque bombe, celles qui ratent et celles qui touchent.${whomToKillFirst(enemies)}`),
    ...warningOfTheRay(situation.level),
    bombs.node,
    ...(isTheLastOne ? [warning(`C'est le seul combat qui doit être compté juste : à un près, c'est un autre objet qui vient.${isHurried ? "" : " Tue juste après une lettre : la suivante ne tombe que 10 secondes plus tard."}`), landings.node, hint("Parti droit dans le vide : 0. S'il se pose dessus, même un instant avant de glisser, compte 1 à chaque fois. Un choc contre le bord ou un mur ne compte pas.")] : [landingsIfCounted]),
    ...(isHurried ? [] : [letters.node]),
    done,
    ...throughTheRay(situation.level, guide, isDone),
    ...(isAfterTheStars ? [quiet("Tout est mort avant la deuxième lettre", () => guide.answer("mort avant la deuxième lettre", { type: "clearedEarly" }))] : []),
    ...(isHurried ? [quiet("Le premier objet est là et je n'ai pas fini", tooLate)] : []),
    ...(isAfterTheStars ? [] : bothAtOnce(situation, guide, () => fight(enemies))),
    ...moreLetters({ canWatchLetters }, guide),
    ...restOfThePlan(route, guide),
  ];
}

/** Something else tells where the dice are after this fight: the next letter, or the next level. */
function fightWithoutCounting({ enemies, isHurried, isTheFirst, route, canWatchLetters }, situation, guide) {
  const isDone = () => afterAFight({ deaths: enemies });
  const tooLate = () => guide.answer("trop tard pour finir avant le premier objet", { type: "aboutBombs", count: 1 }, { type: "late" });
  return [
    title(isTheFirst ? "Tue un seul ennemi, celui du bas" : whenToKill({ isHurried, isAfterTheStars: false }, orderToKill(enemies))),
    hint(isTheFirst ? "Ne compte rien. Garde celui du haut en vie : tant qu'il est là, des lettres apparaissent et me recalent." : `Ne compte rien : je me recale tout seul après.${whomToKillFirst(enemies)}`),
    ...(isTheFirst ? warningOfTheRay(situation.level) : []),
    ...(isHurried ? [hint("Finis avant le premier objet si tu peux, puis mets en pause.")] : []),
    ...warningOfTheDoubt({ canWatchLetters }, situation),
    main("C'est fait", () => guide.answer(isTheFirst ? "un ennemi en moins" : "niveau vidé", ...isDone())),
    ...(isTheFirst ? [...throughTheRay(situation.level, guide, isDone), quiet("J'ai tué les deux, une bombe chacun", () => guide.answer("niveau vidé", ...afterAFight({ deaths: situation.enemies })))] : []),
    ...bothAtOnce(situation, guide),
    ...(isHurried ? [quiet("Le premier objet est là et je n'ai pas fini", tooLate)] : []),
    ...moreLetters({ canWatchLetters }, guide),
    countAnyway(enemies, guide),
    ...restOfThePlan(route, guide),
  ];
}

/** A frozen enemy that slides into another one kills it with the same bomb. */
function bothAtOnce({ enemies }, guide, fight = () => ({})) {
  return enemies > 1 ? [quiet("Les deux sont morts de la même bombe, ou l'un a emporté l'autre", () => guide.answer("deux ennemis d'un coup", ...afterADoubleKill(fight())))] : [];
}

/** An exact count leaves less doubt than none, for a player who wants to tell it. */
function countAnyway(enemies, guide) {
  const bombs = stepper("Tes bombes depuis ta dernière réponse", "bomb");
  const landings = stepper("Fois où un ennemi gelé s'est reposé sur une plateforme", "frozen-cherry");
  const letters = stepper("Lettres apparues depuis ta dernière réponse", bubbleOf("C", SMALL));
  const fight = () => ({ bombs: bombs.count, landings: landings.count, letters: letters.count, deaths: enemies });
  const done = main("C'est fait, avec mon compte", () => guide.answer(fightInWords(fight()), ...afterAFight(fight())));
  bombs.whenChanged = () => { done.disabled = bombs.count === 0; };
  bombs.whenChanged();
  return optional("J'ai tout compté quand même", bombs.node, landings.node, letters.node, done);
}

function optional(summary, ...parts) {
  const node = make("details");
  node.append(make("summary", { textContent: summary }), ...parts);
  return node;
}

/** Each letter makes the tool surer of the dice, as long as an enemy is alive. */
function moreLetters({ canWatchLetters }, guide) {
  return canWatchLetters ? [quiet("Montrer d'autres lettres", () => guide.answer("encore des lettres", { type: "moreLetters" }))] : [];
}

/** Before the last enemy dies, and no letter falls any more. */
function warningOfTheDoubt({ canWatchLetters }, { phase, isSure, certainty, hasFoundTheSeed }) {
  const isInDoubt = canWatchLetters && phase === "following" && !isSure;
  return isInDoubt ? [warning(`Je ne suis sûr ${hasFoundTheSeed ? "du compte" : "de la seed"} qu'à ${certaintyInWords(certainty)}. Si tu as le temps, montre d'autres lettres avant de tuer : il n'y en a plus après.`)] : [];
}

/** What the bombs can still give when the object of the player is too far. */
function othersWithinReach(groups, guide) {
  const reached = groups.filter(({ offers }) => offers.length > 0);
  return reached.length > 0 ? [hint("Mais ceux-ci le sont encore. Touche celui que tu veux pour voir son plan."), ...targetsWithinReach(reached, guide)] : [hint("Aucun autre objet n'est à portée.")];
}

function warningOfTheRay(level) {
  return level === LEVEL_OF_THE_RAY ? [warning(RAY)] : [];
}

/** What the player did before they saw that their bombs were blue counts too. */
function throughTheRay(level, guide, whatIsDone = () => []) {
  if (level !== LEVEL_OF_THE_RAY) return [];
  const label = whatIsDone().length > 0 ? "C'est fait, mais mes bombes sont bleues" : "Mes bombes sont devenues bleues";
  return [quiet(label, () => guide.answer("bombes bleues", ...whatIsDone(), { type: "blueBombs" }))];
}

function planOf(route, guide) {
  return [
    hint(`${effortInWords(route)}.`),
    list(...planInWords(route, nameOf(route.object))),
    hint("Je recalcule les nombres à chaque niveau, avec ce que tu me dis."),
    main("C'est parti", () => guide.answer("plan accepté", { type: "agreed" })),
  ];
}

/** In the advanced mode, the player can read all that is left to do, or want another object. */
function restOfThePlan(route, guide) {
  if (!guide.picksTheObject || !route) return [];
  const rest = make("details");
  rest.append(
    make("summary", { textContent: "Tout le plan" }),
    list(...planInWords(route, nameOf(route.object))),
    quiet("Voir les autres objets à portée", () => guide.answer("on regarde les autres objets", { type: "browsing" })),
  );
  return [rest];
}

/** The promised object did not come: the player must know what went wrong, and that the game goes on. */
export function whyItMissed({ kind }, { promise, slip, asked }) {
  if (promise !== "broken") return [];
  const isStillUnknown = slip === null && ["effect", "letterName", "points"].includes(kind);
  if (isStillUnknown && asked.length === 0) return [warning("Ton objet n'est pas venu : le compte n'était pas juste. Dis-moi ce qui est venu à la place, et je te dirai de combien.")];
  return isStillUnknown ? [] : [warning(missInWords(slip))];
}

/** A glance at the object is enough to know that the count is right. */
function whatMustAppear({ effect }, guide) {
  const check = make("div", { className: "check" });
  const object = objectNumbered(effect);
  check.append("Le premier objet doit être", pictureOf(object, SMALL), nameOf(object), quiet("Ce n'est pas lui", () => guide.answer("un autre objet est apparu", { type: "denied" })));
  return check;
}

function letterButton(name, guide) {
  const letter = letterOnTheBubble(name);
  const button = act("", () => guide.answer(`lettre ${letter}`, { type: "sighting", sighting: { letter: name } }));
  button.setAttribute("aria-label", letter);
  button.append(bubbleOf(name, MEDIUM));
  return button;
}
