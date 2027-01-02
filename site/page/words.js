/** What the page says about what the player did, and about what rolls the dice. */

export const SURPRISES = [
  { label: "Igor est resté immobile 8 secondes", type: "boredom" },
  { label: "Igor est tombé dans le vide", type: "igorFell" },
  { label: "Igor est mort avec la boule de feu à l'écran", type: "deathWithTheFireball" },
  { label: "J'ai tué deux ennemis d'un coup", type: "doubleKill" },
  { label: "J'ai perdu le compte", type: "lostCount" },
];

export const CATALOGUE = [
  { what: "Une bombe explose", rolls: "1" },
  { what: "Un ennemi gelé est soulevé par la bombe", rolls: "0" },
  { what: "Un ennemi gelé se repose sur une plateforme, même un instant", rolls: "1" },
  { what: "Un ennemi gelé cogne un mur ou le bord d'une plateforme", rolls: "0" },
  { what: "Un ennemi meurt en bas du niveau", rolls: "50" },
  { what: "Igor reste immobile 8 secondes", rolls: "1" },
  { what: "Igor tombe dans le vide", rolls: "1" },
  { what: "Igor meurt quand la boule de feu est là", rolls: "159, à peu près" },
  { what: "Entrée dans un niveau", rolls: "5, plus 2 par ennemi" },
  { what: "Une lettre tombe, toutes les 10 s", rolls: "3" },
  { what: "Étoiles de l'objet à effet, de 8 à 16 s", rolls: "environ 640" },
  { what: "Une bombe bleue, après le rayon bleu du niveau 6", rolls: "0" },
  { what: "Une bombe, avec les tremblements", rolls: "55" },
  { what: "Une bombe, avec les détails", rolls: "20 ou plus" },
];

/** The bubbles spell CRISTAL in the French game, and CRYSTAL in the catalogue. */
export function letterOnTheBubble(name) {
  return name === "Y" ? "I" : name;
}

/** The player counts the letters: nobody has a stopwatch in their head. After a death, the count starts again. */
const RANKS = ["première", "deuxième", "troisième", "quatrième", "cinquième", "sixième"];

function rankOf(number, lastDeath) {
  return number - lastDeath.falls - 1;
}

export function whereALetterLands(number, lastDeath) {
  return `Où se pose la ${RANKS[rankOf(number, lastDeath)]} lettre${lastDeath.seconds > 0 ? " après ton retour" : ""} ?`;
}

export function whichLetter(number, lastDeath) {
  const rank = rankOf(number, lastDeath);
  return rank === 0 ? "" : `Laisse la ${RANKS[rank - 1]} disparaître. Celle qui apparaît ensuite est la ${RANKS[rank]}, même si c'est la même lettre.`;
}

/** Below, a number of seeds says more than a percentage. */
const ALMOST_FOUND = 0.25;

/** How far the tool is from the dice. The players call their state the seed. */
export function seedInWords({ phase, isSure, isCounted, certainty, hasFoundTheSeed }) {
  if (phase === "lost") return "Seed perdue, je la cherche au prochain niveau";
  if (phase === "searching") return "Seed inconnue, je me repère grâce à tes réponses";
  if (hasFoundTheSeed && !(isSure && isCounted)) return "Seed trouvée, compte à recaler";
  if (hasFoundTheSeed) return `Seed trouvée, compte sûr à ${certaintyInWords(certainty)}`;
  if (certainty < ALMOST_FOUND) return `Encore ${Math.round(1 / certainty).toLocaleString("fr-FR")} seeds possibles`;
  return `Seed presque trouvée, sûr à ${certaintyInWords(certainty)}`;
}

/** Why the promised object did not come, when `slip` is how many more rolls there were than the player told. */
export function missInWords(slip) {
  if (slip === null) return "Le compte du niveau d'avant n'était pas juste.";
  if (slip === 0) return "Le compte était pourtant juste. Tu as peut-être pris ton objet sans le voir.";
  const rolls = `${Math.abs(slip)} ${Math.abs(slip) === 1 ? "cran" : "crans"} de ${slip > 0 ? "plus" : "moins"} que ton compte`;
  return `Il y a eu ${rolls} : ${likelyCauseOf(slip)}.`;
}

function likelyCauseOf(slip) {
  const ROLLS_OF_A_LETTER = 3;
  const ROLLS_OF_A_FRAME_OF_SHAKING = 4;
  if (slip === 1) return "une bombe de plus, ou l'ennemi gelé s'est reposé une fois de plus sur une plateforme";
  if (slip === -1) return "une bombe ou un contact avec une plateforme compté en trop";
  if (slip === ROLLS_OF_A_LETTER) return "sans doute une lettre tombée pendant le combat";
  if (Math.abs(slip) === ROLLS_OF_A_FRAME_OF_SHAKING) return "sans doute l'écran, qui a tremblé une image de trop ou de moins à la mort de l'ennemi. Tu n'y es pour rien";
  return slip > 0 ? "des bombes, des lettres ou des contacts oubliés" : "des bombes ou des contacts comptés en trop";
}

/** Nobody is ever completely sure. */
export function certaintyInWords(certainty) {
  const MOST = 99;
  return `${Math.max(1, Math.min(MOST, Math.round(certainty * 100)))}\u00a0%`;
}

export function countOfBombs(count) {
  return `${count.toLocaleString("fr-FR")} ${count === 1 ? "bombe" : "bombes"}`;
}

export function livesInWords(count) {
  return `${count} ${count === 1 ? "vie" : "vies"}`;
}

/** Beside the series of bombs that the player ticks. */
export function leftInWords(bombs, whatIsNext) {
  return bombs === 0 ? `C'est le compte : ${whatIsNext}.` : `Après chaque série, mets en pause et coche-la : tu n'as jamais à compter plus loin. Encore ${countOfBombs(bombs)}.`;
}

/** What the player must do to reach an object. */
export function effortInWords({ bombsInAll, deathsInAll, stages, seconds }) {
  const SECONDS_IN_A_MINUTE = 60;
  const parts = [countOfBombs(bombsInAll), ...(deathsInAll > 0 ? [`${deathsInAll} ${deathsInAll === 1 ? "mort" : "morts"}`] : []), `niveau ${stages.at(-1).level + 1}`];
  return `${parts.join(", ")}, environ ${Math.ceil(seconds / SECONDS_IN_A_MINUTE)} min`;
}

/** Everything that the player has to do until the object, a line for each level. */
export function planInWords({ stages }, objectName) {
  return [...stages.map(stageInWords), `Niveau ${stages.at(-1).level + 1} : ${objectName} apparaît.`];
}

function stageInWords({ level, bombs, bombsInTheLevel, deaths, isAFlight, takesTheLamp }) {
  const orders = [];
  if (takesTheLamp) orders.push("prends la lampe noire");
  if (!isAFlight && deaths > 0) orders.push(`laisse la boule de feu te tuer ${deaths} fois`);
  orders.push("tue tous les ennemis");
  if (isAFlight) return `Niveau ${level} : ${orders.join(", ")}, puis vole au-dessus de l'écran et fais exploser environ ${countOfBombs(bombs)}. Après ça, la boule de feu te tue.`;
  const exploded = bombsInTheLevel ?? bombs;
  if (exploded > 0) orders.push(`fais exploser ${countOfBombs(exploded)}${deaths > 0 ? " en tout" : ""}`);
  return `Niveau ${level} : ${orders.join(", ")}, puis sors.`;
}

/** Why an object cannot appear in time, in this game. */
export function outOfReachInWords({ rolls, canFly, livesToLose }) {
  const distance = rolls === null ? "Il est à des centaines de milliers de lancers de dés d'ici." : `Il est ${distanceInWords(rolls)} d'ici, et aucun chemin n'y mène avant le niveau 7.`;
  if (livesToLose === 0) return `${distance} Sans vie à perdre, c'est presque toujours le cas.`;
  return canFly ? distance : `${distance} En volant avec la lampe noire, tu aurais environ deux fois plus de chances.`;
}

export function orderToFly(bombs) {
  return `Vole au-dessus de l'écran et fais exploser environ ${countOfBombs(bombs)}`;
}

/** Players who know how the game draws its objects compare them with it. */
export function distanceInWords(rolls) {
  return `à ${rolls.toLocaleString("fr-FR")} ${rolls === 1 ? "lancer" : "lancers"} de dés`;
}

export function missingInWords(quests) {
  if (quests === 0) return "Tu as fini toutes celles qui comptent ici.";
  return quests === 1 ? "Il t'en manque une. J'en tiens compte." : `Il t'en manque ${quests}. J'en tiens compte.`;
}

/** In the other order, the one that falls takes the other one away. */
export function whomToKillFirst(enemies) {
  return enemies > 1 ? " Commence par celui du bas." : "";
}

export function orderToKill(enemies) {
  return enemies === 1 ? "Tue l'ennemi" : `Tue les ${enemies} ennemis, un par un`;
}

export function whenToKill({ isHurried, isAfterTheStars }, order) {
  const lowered = order.charAt(0).toLowerCase() + order.slice(1);
  if (isHurried) return `Vite : ${lowered}`;
  return isAfterTheStars ? `Attends la deuxième lettre, puis ${lowered}` : order;
}

export function orderToDie(bombs) {
  return bombs === 0 ? "Laisse la boule de feu te tuer" : `Fais exploser environ ${countOfBombs(bombs)}, puis laisse la boule de feu te tuer`;
}

export function orderToLeave(bombs) {
  return bombs === 0 ? "Sors du niveau" : `Fais exploser ${countOfBombs(bombs)}, puis sors`;
}

/** What was understood from a fight. */
export function fightInWords({ bombs, landings, letters }) {
  const parts = [countOfBombs(bombs)];
  if (landings > 0) parts.push(`${landings} ${landings === 1 ? "contact" : "contacts"} avec une plateforme`);
  if (letters > 0) parts.push(`${letters} ${letters === 1 ? "lettre" : "lettres"}`);
  return parts.join(", ");
}
