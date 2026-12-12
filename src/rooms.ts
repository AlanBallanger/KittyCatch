import type { Meta } from './store';
import { footprint, type Placed, type Kind } from './furniture';

/** Pièces de la maison. Le salon est toujours là ; la cuisine (à droite) et la chambre (à gauche) se débloquent. */
export type RoomId = 'salon' | 'cuisine' | 'chambre';
export type ExtraRoom = Exclude<RoomId, 'salon'>;
/** cells : toutes les cases (1 m²) de la pièce ; door : [case du salon, case de la pièce] de part et d'autre de la porte. */
export interface RoomState { cells: string[]; door: [string, string] }
/** salon : cases ajoutées au carré de départ (meta.cells) ; les autres pièces : leur état complet. */
export interface House { salon: string[]; cuisine?: RoomState; chambre?: RoomState }

export const BASE_SIZE = 5;   // salon de départ : 5 m × 5 m
export const ROOM_SIZE = 4;   // cuisine et chambre de départ : 4 m × 4 m
export const UNLOCK_PRICE = 200;
/** Limites d'extension (cases). Le salon garde ses limites d'origine ; les autres pièces peuvent aller plus loin sur les côtés. */
export const LIM_SALON = [-9, 14], LIM_X = [-34, 40], LIM_Z = [-9, 14];

export const key = (x: number, z: number) => `${x},${z}`;
export const parse = (k: string): [number, number] => { const [x, z] = k.split(',').map(Number); return [x, z]; };

export const ROOMS: Record<RoomId, { label: string; icon: string }> = {
  salon: { label: 'Salon', icon: '🛋️' },
  cuisine: { label: 'Cuisine', icon: '🍳' },
  chambre: { label: 'Chambre', icon: '🛏️' },
};
export const EXTRA_ROOMS: ExtraRoom[] = ['cuisine', 'chambre'];

export const houseOf = (m: Meta): House => ({ salon: m.cells, cuisine: m.rooms?.cuisine, chambre: m.rooms?.chambre });
export const salonCells = (extra: string[]) => {
  const out: string[] = [];
  for (let x = 0; x < BASE_SIZE; x++) for (let z = 0; z < BASE_SIZE; z++) out.push(key(x, z));
  return out.concat(extra);
};
export const unlocked = (m: Meta, id: RoomId) => id === 'salon' || !!m.rooms?.[id];
/** Surface (m²) d'une pièce, 0 si elle n'est pas débloquée. */
export const area = (m: Meta, id: RoomId) => id === 'salon' ? BASE_SIZE * BASE_SIZE + m.cells.length : m.rooms?.[id]?.cells.length ?? 0;
/** Place nécessaire par chat (m²) et nombre de chats que la maison peut accueillir. */
export const CAT_SPACE = 4;
export const capacity = (m: Meta) => Math.floor(totalArea(m) / CAT_SPACE);
export const totalArea = (m: Meta) => (['salon', ...EXTRA_ROOMS] as RoomId[]).reduce((s, id) => s + area(m, id), 0);
/** Nombre de m² déjà achetés dans la pièce : chaque pièce a son propre compteur de prix. */
export const bought = (m: Meta, id: RoomId) => id === 'salon' ? m.cells.length : Math.max(0, (m.rooms?.[id]?.cells.length ?? 0) - ROOM_SIZE * ROOM_SIZE);

/** Conditions de déblocage : [libellé, valeur actuelle, objectif]. */
export function requirements(m: Meta, id: ExtraRoom): { label: string; have: number; need: number }[] {
  if (id === 'cuisine') return [{ label: 'Salon', have: area(m, 'salon'), need: 40 }];
  return [{ label: 'Maison', have: area(m, 'salon') + area(m, 'cuisine'), need: 100 }];   // chambre : 100 m² en tout
}
export const ready = (m: Meta, id: ExtraRoom) => !unlocked(m, id) && requirements(m, id).every((r) => r.have >= r.need);

/** Couloir de passage devant une porte : aucun meuble bloquant n'y est accepté. */
export function doorZone(door: [string, string]) {
  const [ax, az] = parse(door[0]), [bx] = parse(door[1]);
  const X = Math.max(ax, bx);
  return { x0: X - 0.7, x1: X + 0.7, z0: az + 0.08, z1: az + 0.92, X, z: az + 0.5, s: Math.sign(bx - ax) };
}

/** Aménagement de départ, en cases de 20 cm à partir du coin arrière gauche de la pièce (porte sur le côté). */
const START: Record<ExtraRoom, { k: Kind; gx: number; gz: number; rot: 0 | 1 | 2 | 3 }[]> = {
  cuisine: [
    { k: 'evier', gx: 9, gz: 2, rot: 0 },
    { k: 'cuisiniere', gx: 14, gz: 2, rot: 0 },
    { k: 'frigo', gx: 18, gz: 2, rot: 0 },
    { k: 'tablerepas', gx: 11, gz: 13, rot: 0 },
    { k: 'plante', gx: 18, gz: 17, rot: 0 },
  ],
  chambre: [
    { k: 'lit', gx: 8, gz: 5, rot: 0 },
    { k: 'chevet', gx: 3, gz: 2, rot: 0 },
    { k: 'chevet', gx: 13, gz: 2, rot: 0 },
    { k: 'armoire', gx: 17, gz: 2, rot: 0 },
    { k: 'commode', gx: 2, gz: 17, rot: 1 },
    { k: 'tapis', gx: 8, gz: 14, rot: 0 },
    { k: 'panier', gx: 16, gz: 15, rot: 0 },
  ],
};

/**
 * Place une nouvelle pièce de 4 × 4 m contre le salon (cuisine à droite, chambre à gauche), avec une porte dans la cloison.
 * On aligne de préférence le mur du fond sur celui du salon et on évite une porte bloquée par un meuble.
 */
export function placeRoom(m: Meta, id: ExtraRoom, furniture: Placed[]): { state: RoomState; furniture: Placed[] } | null {
  const salon = salonCells(m.cells), taken = new Set<string>(salon);
  EXTRA_ROOMS.forEach((r) => m.rooms?.[r]?.cells.forEach((c) => taken.add(c)));
  const pts = salon.map(parse), right = id === 'cuisine';
  const edgeX = right ? Math.max(...pts.map(([x]) => x)) : Math.min(...pts.map(([x]) => x));
  const rowsOnEdge = new Set(pts.filter(([x]) => x === edgeX).map(([, z]) => z));
  const zMin = Math.min(...pts.map(([, z]) => z)), x0 = right ? edgeX + 1 : edgeX - ROOM_SIZE;
  if (x0 < LIM_X[0] || x0 + ROOM_SIZE - 1 > LIM_X[1]) return null;
  const blocks = furniture.filter((p) => p.k !== 'fenetre').map(footprint).filter((f) => f.block);
  const doorFree = (door: [string, string]) => { const d = doorZone(door); return !blocks.some((f) => f.x0 < d.x1 && f.x1 > d.x0 && f.z0 < d.z1 && f.z1 > d.z0); };
  const z0s: number[] = [zMin];
  for (let i = 1; i < 30; i++) z0s.push(zMin + i, zMin - i);
  let best: { z0: number; door: [string, string] } | null = null;
  for (const z0 of z0s) {
    if (z0 < LIM_Z[0] || z0 + ROOM_SIZE - 1 > LIM_Z[1]) continue;
    let fits = true;
    for (let x = x0; x < x0 + ROOM_SIZE && fits; x++) for (let z = z0; z < z0 + ROOM_SIZE; z++) if (taken.has(key(x, z))) { fits = false; break; }
    if (!fits) continue;
    const doors = [z0 + 1, z0 + 2, z0, z0 + 3].filter((z) => rowsOnEdge.has(z)).map((z): [string, string] => [key(edgeX, z), key(right ? edgeX + 1 : edgeX - 1, z)]);
    if (!doors.length) continue;
    const free = doors.find(doorFree);
    if (free) { best = { z0, door: free }; break; }
    best ??= { z0, door: doors[0] };
  }
  if (!best) return null;
  const cells: string[] = [];
  for (let x = x0; x < x0 + ROOM_SIZE; x++) for (let z = best.z0; z < best.z0 + ROOM_SIZE; z++) cells.push(key(x, z));
  const stamp = Date.now().toString(36);
  const items = START[id].map((p, i): Placed => ({ id: `${id[0]}${stamp}${i}`, k: p.k, gx: x0 * 5 + p.gx, gz: best!.z0 * 5 + p.gz, rot: p.rot }));
  return { state: { cells, door: best.door }, furniture: items };
}
