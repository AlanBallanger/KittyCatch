import type { Meta } from './store';
import { familyById } from './color';
import { unlocked } from './rooms';

/**
 * Quêtes du jour : 3 petites missions par jour (1 capture + 2 dans la maison), tirées au sort à partir de la date.
 * 2 quêtes réussies dans la journée = 1 tampon ; 7 tampons = carte complète et grosse récompense.
 */
export type QType = 'cap' | 'fam' | 'coat' | 'body' | 'pet' | 'sleep' | 'grab' | 'perch' | 'drop' | 'buy' | 'grow' | 'move' | 'rename';
export interface Quest { id: string; t: QType; arg?: string; goal: number; have: number }
export interface QuestState {
  day: string; list: Quest[];
  /** tampons sur la carte en cours (0 à 6) */
  stamps: number; stampedDay?: string;
  /** cartes complètes, quêtes réussies, journées parfaites (3/3) */
  cards: number; total: number; perfect: number;
}

export const QUEST_REWARD = 15, CARD_REWARD = 200, CARD_SIZE = 7, STAMP_AT = 2;

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Millisecondes avant minuit (nouvelles quêtes). */
export const untilReset = () => { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); return m.getTime() - n.getTime(); };

const rng = (seed: string) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
};

type Tpl = Omit<Quest, 'id' | 'have'> & { when?: (m: Meta) => boolean };
const CAPTURE: Tpl[] = [
  { t: 'cap', goal: 1 }, { t: 'cap', goal: 2 },
  ...['noir', 'gris', 'blanc', 'roux', 'creme', 'brun'].map((f): Tpl => ({ t: 'fam', arg: f, goal: 1 })),
  { t: 'coat', arg: 'long', goal: 1 }, { t: 'body', arg: 'costaud', goal: 1 }, { t: 'body', arg: 'fin', goal: 1 },
];
const HOME: Tpl[] = [
  { t: 'pet', goal: 3 }, { t: 'pet', goal: 5 }, { t: 'sleep', goal: 1 }, { t: 'grab', goal: 2 }, { t: 'perch', goal: 1 }, { t: 'perch', goal: 2 },
  { t: 'buy', goal: 1 }, { t: 'grow', goal: 2 }, { t: 'move', goal: 3 }, { t: 'rename', goal: 1 },
  { t: 'drop', arg: 'cuisine', goal: 1, when: (m) => unlocked(m, 'cuisine') },
  { t: 'drop', arg: 'chambre', goal: 1, when: (m) => unlocked(m, 'chambre') },
];
/** Les quêtes qui demandent des chats ne sortent que si on en a. */
const needsCats: QType[] = ['pet', 'sleep', 'grab', 'perch', 'drop', 'rename'];

function draw(m: Meta, day: string, hasCats: boolean): Quest[] {
  const r = rng(day), pick = <T>(l: T[]) => l[Math.floor(r() * l.length)];
  const home = HOME.filter((q) => (!q.when || q.when(m)) && (hasCats || !needsCats.includes(q.t)));
  const a = pick(CAPTURE), b = pick(home);
  let c = pick(home);
  for (let i = 0; i < 20 && c.t === b.t; i++) c = pick(home);
  return [a, b, c].map(({ when: _w, ...q }, i) => ({ ...q, id: `${day}-${i}`, have: 0 }));
}

/** État des quêtes pour aujourd'hui (nouveau tirage si on a changé de jour). Renvoie null si rien ne change. */
export function ensureToday(m: Meta, hasCats: boolean): QuestState | null {
  const q = m.quests, day = today();
  if (q?.day === day) return null;
  return { stamps: 0, cards: 0, total: 0, perfect: 0, ...(q ?? {}), day, list: draw(m, day, hasCats) };
}

const FAM_FEM: Record<string, string> = { noir: 'noir', gris: 'gris', blanc: 'blanc', roux: 'roux', creme: 'crème', brun: 'brun' };
export function questText(q: Quest): string {
  const n = q.goal, s = n > 1 ? 's' : '';
  switch (q.t) {
    case 'cap': return n > 1 ? `Attrape ${n} chats` : 'Attrape un chat';
    case 'fam': return `Attrape un chat ${FAM_FEM[q.arg!] ?? familyById(q.arg!).label.toLowerCase()}`;
    case 'coat': return 'Attrape un chat à poil long';
    case 'body': return `Attrape un chat ${q.arg}`;
    case 'pet': return `Caresse ${n} chat${s} (touche-les)`;
    case 'sleep': return 'Caresse un chat qui dort';
    case 'grab': return `Soulève ${n} chat${s} par la peau du cou`;
    case 'perch': return n > 1 ? `Pose ${n} chats sur des meubles` : 'Pose un chat sur un meuble';
    case 'drop': return `Emmène un chat dans la ${q.arg}`;
    case 'buy': return 'Achète un meuble';
    case 'grow': return `Agrandis la maison de ${n} m²`;
    case 'move': return `Déplace ${n} meubles`;
    case 'rename': return 'Renomme un de tes chats';
  }
}
export const questIcon = (q: Quest) => ({ cap: '📸', fam: '🎨', coat: '🦁', body: '🐈', pet: '🤚', sleep: '💤', grab: '✊', perch: '🛋️', drop: '🚪', buy: '🛒', grow: '📐', move: '🔀', rename: '✏️' }[q.t]);
export const isCapture = (q: Quest) => q.t === 'cap' || q.t === 'fam' || q.t === 'coat' || q.t === 'body';
export const doneCount = (s?: QuestState) => s?.list.filter((q) => q.have >= q.goal).length ?? 0;

export interface Progress { state: QuestState; done: Quest[]; coins: number; stamp: boolean; card: boolean }
/** Applique un évènement de jeu aux quêtes du jour. */
export function applyEvent(s: QuestState, t: QType, arg?: string, n = 1): Progress | null {
  let changed = false; const done: Quest[] = [];
  const list = s.list.map((q) => {
    if (q.t !== t || (q.arg && q.arg !== arg) || q.have >= q.goal) return q;
    changed = true;
    const have = Math.min(q.goal, q.have + n);
    if (have >= q.goal) done.push(q);
    return { ...q, have };
  });
  if (!changed) return null;
  let state: QuestState = { ...s, list, total: s.total + done.length };
  let coins = done.length * QUEST_REWARD, stamp = false, card = false;
  const count = doneCount(state);
  if (done.length && count >= STAMP_AT && state.stampedDay !== state.day) {
    stamp = true; state = { ...state, stampedDay: state.day, stamps: state.stamps + 1 };
    if (state.stamps >= CARD_SIZE) { card = true; coins += CARD_REWARD; state = { ...state, stamps: 0, cards: state.cards + 1 }; }
  }
  if (done.length && count === state.list.length) state = { ...state, perfect: state.perfect + 1 };
  return { state, done, coins, stamp, card };
}
