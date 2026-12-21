import type { Cat, Meta } from './store';
import { totalArea, bought, houseOf, roomCount } from './rooms';

export interface Ctx { cats: Cat[]; meta: Meta; furniture: number }
export interface Badge {
  id: string; icon: string; name: string; desc: string; group: string; tier: 0 | 1 | 2 | 3;
  /** progression [actuel, objectif] */
  p: (x: Ctx) => [number, number];
}
export const GROUPS = ['Collection', 'Couleurs', 'Morphologie', 'Maison', 'Quêtes', 'Insolites'];

const n = (x: Ctx, f: (c: Cat) => boolean) => x.cats.filter(f).length;
const fam = (id: string) => (c: Cat) => c.family === id;
const count = (v: number, goal: number): [number, number] => [Math.min(v, goal), goal];
const maxSame = (x: Ctx) => { const m = new Map<string, number>(); x.cats.forEach((c) => m.set(c.family, (m.get(c.family) ?? 0) + 1)); return Math.max(0, ...m.values()); };
const day = (t: number) => new Date(t).toDateString();
const maxDay = (x: Ctx) => { const m = new Map<string, number>(); x.cats.forEach((c) => m.set(day(c.date), (m.get(day(c.date)) ?? 0) + 1)); return Math.max(0, ...m.values()); };
const initials = (x: Ctx) => new Set(x.cats.map((c) => c.name.trim().charAt(0).toUpperCase()).filter(Boolean)).size;
const hour = (c: Cat) => new Date(c.date).getHours();
const tiers = (g: string, goals: number[], names: [string, string][], icons: string[]): Badge[] =>
  goals.map((goal, i) => ({
    id: `tot${goal}`, icon: icons[i], name: names[i][0], desc: names[i][1], group: g, tier: Math.min(3, i) as 0 | 1 | 2 | 3,
    p: (x) => count(x.cats.length, goal),
  }));

export const BADGES: Badge[] = [
  ...tiers('Collection', [1, 5, 10, 25, 50], [
    ['Premier ronron', 'Attraper ton premier chat'], ['Petite bande', 'Avoir 5 chats en même temps'], ['Dizaine de moustaches', 'Avoir 10 chats'],
    ['Chatterie', 'Avoir 25 chats'], ['Refuge officiel', 'Avoir 50 chats'],
  ], ['🐾', '🧶', '🔟', '🏡', '👑']),
  { id: 'same5', icon: '🎨', name: 'Famille unie', desc: '5 chats de la même couleur', group: 'Couleurs', tier: 1, p: (x) => count(maxSame(x), 5) },
  { id: 'same10', icon: '🖌️', name: 'Monochrome', desc: '10 chats de la même couleur', group: 'Couleurs', tier: 2, p: (x) => count(maxSame(x), 10) },
  { id: 'roux3', icon: '🍊', name: 'Trio marmelade', desc: '3 chats roux', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('roux')), 3) },
  { id: 'noir3', icon: '🌑', name: 'Nuit sans lune', desc: '3 chats noirs', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('noir')), 3) },
  { id: 'blanc3', icon: '❄️', name: 'Tempête de neige', desc: '3 chats blancs', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('blanc')), 3) },
  { id: 'gris3', icon: '🌫️', name: 'Brouillard', desc: '3 chats gris', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('gris')), 3) },
  { id: 'creme3', icon: '🥛', name: 'Crème fraîche', desc: '3 chats crème', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('creme')), 3) },
  { id: 'brun3', icon: '🍫', name: 'Chocolat chaud', desc: '3 chats bruns', group: 'Couleurs', tier: 1, p: (x) => count(n(x, fam('brun')), 3) },
  { id: 'fant1', icon: '🦄', name: 'Licorne à moustaches', desc: 'Attraper un chat fantaisie', group: 'Couleurs', tier: 2, p: (x) => count(n(x, fam('fantaisie')), 1) },
  { id: 'rainbow', icon: '🌈', name: 'Arc-en-chat', desc: 'Avoir les 7 couleurs', group: 'Couleurs', tier: 3, p: (x) => count(new Set(x.cats.map((c) => c.family)).size, 7) },
  { id: 'nu1', icon: '🥚', name: 'Pas un poil de travers', desc: 'Un chat sans poil', group: 'Morphologie', tier: 0, p: (x) => count(n(x, (c) => c.coat === 'nu'), 1) },
  { id: 'long3', icon: '🦁', name: 'Crinière de star', desc: '3 chats à poil long', group: 'Morphologie', tier: 1, p: (x) => count(n(x, (c) => c.coat === 'long'), 3) },
  { id: 'costaud3', icon: '🥔', name: 'Gros doudous', desc: '3 chats costauds', group: 'Morphologie', tier: 1, p: (x) => count(n(x, (c) => c.body === 'costaud'), 3) },
  { id: 'fin3', icon: '🎋', name: 'Silhouettes de mannequin', desc: '3 chats fins', group: 'Morphologie', tier: 1, p: (x) => count(n(x, (c) => c.body === 'fin'), 3) },
  { id: 'plate2', icon: '🥞', name: 'Bouille écrasée', desc: '2 chats à tête plate', group: 'Morphologie', tier: 1, p: (x) => count(n(x, (c) => c.face === 'plate'), 2) },
  { id: 'tri2', icon: '🔺', name: 'Têtes pointues', desc: '2 chats à tête triangulaire', group: 'Morphologie', tier: 1, p: (x) => count(n(x, (c) => c.face === 'triangle'), 2) },
  { id: 'coats', icon: '🧥', name: 'Garde-robe complète', desc: 'Poil court, long et sans poil', group: 'Morphologie', tier: 2, p: (x) => count(new Set(x.cats.map((c) => c.coat ?? 'court')).size, 3) },
  { id: 'twins', icon: '👯', name: 'Presque jumeaux', desc: '2 chats de même couleur et de même morphologie', group: 'Morphologie', tier: 2,
    p: (x) => { const m = new Map<string, number>(); x.cats.forEach((c) => { const k = [c.family, c.coat, c.face, c.body].join(); m.set(k, (m.get(k) ?? 0) + 1); }); return count(Math.max(0, ...m.values()), 2); } },
  { id: 'cells10', icon: '📐', name: 'Maison agrandie', desc: 'Ajouter 10 m² à la maison', group: 'Maison', tier: 1, p: (x) => count(bought(x.meta), 10) },
  { id: 'cells30', icon: '🏰', name: 'Loft de chats', desc: 'Ajouter 30 m² à la maison', group: 'Maison', tier: 3, p: (x) => count(bought(x.meta), 30) },
  { id: 'deco', icon: '🛋️', name: 'Décorateur', desc: 'Avoir 12 meubles dans la maison', group: 'Maison', tier: 1, p: (x) => count(x.furniture, 12) },
  { id: 'rich', icon: '💰', name: 'Cagnotte de matou', desc: 'Avoir 300 Kittycoins', group: 'Maison', tier: 2, p: (x) => count(x.meta.coins, 300) },
  { id: 'room2', icon: '🚪', name: 'Cloison', desc: 'Séparer la maison en 2 pièces', group: 'Maison', tier: 1, p: (x) => count(roomCount(houseOf(x.meta)), 2) },
  { id: 'room4', icon: '🏘️', name: 'Appartement', desc: 'Avoir 4 pièces', group: 'Maison', tier: 2, p: (x) => count(roomCount(houseOf(x.meta)), 4) },
  { id: 'house120', icon: '🏠', name: 'Villa des moustaches', desc: 'Avoir 120 m² en tout', group: 'Maison', tier: 3, p: (x) => count(totalArea(x.meta), 120) },
  { id: 'home', icon: '🏷️', name: 'Chez soi', desc: 'Donner un nom à ton salon', group: 'Maison', tier: 0, p: (x) => count(x.meta.home?.trim() ? 1 : 0, 1) },
  { id: 'q1', icon: '📋', name: 'Première mission', desc: 'Réussir une quête du jour', group: 'Quêtes', tier: 0, p: (x) => count(x.meta.quests?.total ?? 0, 1) },
  { id: 'q25', icon: '🗒️', name: 'Chat de mission', desc: 'Réussir 25 quêtes', group: 'Quêtes', tier: 2, p: (x) => count(x.meta.quests?.total ?? 0, 25) },
  { id: 'q100', icon: '🕵️', name: 'Agent très spécial', desc: 'Réussir 100 quêtes', group: 'Quêtes', tier: 3, p: (x) => count(x.meta.quests?.total ?? 0, 100) },
  { id: 'perfect', icon: '🌟', name: 'Journée parfaite', desc: 'Réussir les 3 quêtes d’un même jour', group: 'Quêtes', tier: 1, p: (x) => count(x.meta.quests?.perfect ?? 0, 1) },
  { id: 'perfect5', icon: '✨', name: 'Semaine en or', desc: '5 journées parfaites', group: 'Quêtes', tier: 2, p: (x) => count(x.meta.quests?.perfect ?? 0, 5) },
  { id: 'rue5', icon: '🛣️', name: 'Arpenteur de trottoirs', desc: '5 chats trouvés dans la rue', group: 'Insolites', tier: 1, p: (x) => count(n(x, (c) => c.place === 'rue'), 5) },
  { id: 'places', icon: '🧭', name: 'Globe-trotteur', desc: 'Des chats trouvés dans les 6 types de lieux', group: 'Insolites', tier: 3, p: (x) => count(new Set(x.cats.map((c) => c.place).filter(Boolean)).size, 6) },
  { id: 'abc', icon: '🔤', name: 'Abécédaire', desc: '10 chats avec des initiales différentes', group: 'Insolites', tier: 1, p: (x) => count(initials(x), 10) },
  { id: 'day3', icon: '📸', name: 'Journée chargée', desc: '3 chats attrapés le même jour', group: 'Insolites', tier: 1, p: (x) => count(maxDay(x), 3) },
  { id: 'night', icon: '🦉', name: 'Chat de gouttière', desc: 'Attraper un chat entre minuit et 5 h', group: 'Insolites', tier: 1, p: (x) => count(n(x, (c) => hour(c) < 5), 1) },
  { id: 'fri13', icon: '🔮', name: 'Vendredi 13', desc: 'Attraper un chat noir un vendredi 13', group: 'Insolites', tier: 3,
    p: (x) => count(n(x, (c) => { const d = new Date(c.date); return c.family === 'noir' && d.getDay() === 5 && d.getDate() === 13; }), 1) },
  { id: 'flush1', icon: '🚽', name: 'Adieu, petit chat', desc: 'Dire adieu à un chat… aux toilettes', group: 'Insolites', tier: 0, p: (x) => count(x.meta.flushed ?? 0, 1) },
  { id: 'flush5', icon: '🪠', name: 'Plombier', desc: 'Tirer la chasse 5 fois', group: 'Insolites', tier: 2, p: (x) => count(x.meta.flushed ?? 0, 5) },
  { id: 'boss', icon: '🐱', name: 'Chat de compétition', desc: 'Débloquer 20 badges', group: 'Insolites', tier: 3, p: (x) => count((x.meta.badges ? Object.keys(x.meta.badges).length : 0), 20) },
];

export const BADGE_REWARD = 15;
export const done = (b: Badge, x: Ctx) => { const [a, g] = b.p(x); return a >= g; };

/** Renvoie les badges nouvellement gagnés (sans modifier meta). */
export function newlyEarned(x: Ctx): Badge[] {
  const have = x.meta.badges ?? {};
  return BADGES.filter((b) => !have[b.id] && done(b, x));
}
