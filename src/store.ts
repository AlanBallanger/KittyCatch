export interface Cat {
  id: string; num: number; name: string; hex: string; family: string;
  eyes: string; photo: Blob; date: number;
  coat?: 'court' | 'long' | 'nu'; face?: 'ronde' | 'triangle' | 'plate'; body?: 'trapu' | 'moyen' | 'fin' | 'costaud';
  /** où il a été trouvé (choisi à la main) */
  place?: import('./places').PlaceId;
  /** robe lue sur la photo : couleurs et motif */
  pelage?: import('./coat').Pelage;
  /** accessoires portés (un par emplacement) */
  acc?: string[];
}
export interface Meta { /** sols et peintures débloqués */ styles?: string[]; /** maison libre (terrain, murs, portes, sols, peintures) ; absente = ancienne sauvegarde à convertir */ house?: import('./rooms').House; /** accessoires achetés */ accOwned?: string[]; /** mode analyse du pelage (réglages) */ debugCoat?: boolean; /** chats rangés dans la maison à chats : entrée (at) et début de la cagnotte (since) */ stored?: Record<string, { at: number; since: number }>; /** radios : réglages du lecteur de chaque pièce ; tracks : titres achetés en plus du titre offert */ radios?: Record<string, import('./music').RadioState>; tracks?: string[]; coins: number; cells: string[]; nextNum: number; families: string[]; furniture?: import('./furniture').Placed[]; home?: string; mute?: boolean; noMusic?: boolean; flushed?: number; badges?: Record<string, number>; stock?: Record<string, number>; rooms?: unknown; quests?: import('./quests').QuestState;
  /** dernier ramassage des pièces de chaque chat, cadeaux par terre, date du dernier cadeau */
  earnT?: Record<string, number>; gifts?: import('./garden3d').Gift[]; giftAt?: number;
  /** gamelles : portions restantes et niveau (0 gamelle, 1 grande, 2 distributeur) ; fed : dernier repas / dernière boisson de chaque chat ; needT : dernière mise à jour des jauges */
  bowls?: { food?: number; water?: number; lf?: number; lw?: number }; fed?: Record<string, { f: number; w: number }>; needT?: number }
const DEFAULT_META: Meta = { coins: 100, cells: [], nextNum: 1, families: [] };

let dbp: Promise<IDBDatabase> | null = null;
const memCats = new Map<string, Cat>();
let memMeta: Meta = { ...DEFAULT_META };
let useMem = false;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      try {
        const rq = indexedDB.open('kittycatch', 1);
        rq.onupgradeneeded = () => {
          rq.result.createObjectStore('cats', { keyPath: 'id' });
          rq.result.createObjectStore('meta');
        };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
      } catch (e) { rej(e); }
    });
  }
  return dbp;
}
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

async function tx(store: string, mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(store, mode).objectStore(store);
}

export async function init(): Promise<void> {
  try { await open(); } catch { useMem = true; }
}
export const isPersistent = () => !useMem;

export async function allCats(): Promise<Cat[]> {
  if (useMem) return [...memCats.values()].sort((a, b) => a.num - b.num);
  const l = (await req((await tx('cats', 'readonly')).getAll())) as Cat[];
  return l.sort((a, b) => a.num - b.num);
}
export async function putCat(c: Cat): Promise<void> {
  if (useMem) { memCats.set(c.id, c); return; }
  await req((await tx('cats', 'readwrite')).put(c));
}
export async function delCat(id: string): Promise<void> {
  if (useMem) { memCats.delete(id); return; }
  await req((await tx('cats', 'readwrite')).delete(id));
}
export async function getMeta(): Promise<Meta> {
  if (useMem) return memMeta;
  const m = (await req((await tx('meta', 'readonly')).get('meta'))) as Meta | undefined;
  return { ...DEFAULT_META, ...(m ?? {}) };
}
export async function setMeta(m: Meta): Promise<void> {
  if (useMem) { memMeta = m; return; }
  await req((await tx('meta', 'readwrite')).put(m, 'meta'));
}
