import type { Meta } from './store';

/** Maison libre : un terrain de cases (1 m²), des murs et des portes posés par le joueur sur les bords de cases ;
 *  les pièces sont déduites des murs (cases reliées sans mur ni porte entre elles). */
export type RoomId = string;
export interface House {
  /** cases du terrain */
  land: string[];
  /** cloisons intérieures : bords entre deux cases (clé `edge`) */
  walls: string[];
  /** portes : bords de cloison laissés ouverts */
  doors: string[];
  /** revêtement de sol de chaque case (parquet par défaut) */
  floors: Record<string, string>;
  /** peinture de chaque côté de mur : clé `x,z,n|e|s|w` = le côté du mur vu depuis cette case */
  paint: Record<string, string>;
}

export const BASE_SIZE = 5;   // terrain de départ : 5 m × 5 m
/** Limites du terrain (cases). */
export const LIM = [-34, 40];

export const key = (x: number, z: number) => `${x},${z}`;
export const parse = (k: string): [number, number] => { const [x, z] = k.split(',').map(Number); return [x, z]; };
export const edge = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const edgeCells = (e: string): [string, string] => e.split('|') as [string, string];
export const SIDES = [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]] as const;

/** Revêtements : le prix est celui du déblocage (une fois acheté, on l'utilise autant qu'on veut). Parquet et crème sont offerts. */
export const FLOORS: Record<string, { label: string; price: number }> = {
  parquet: { label: 'Parquet', price: 0 }, carrelage: { label: 'Carrelage', price: 60 }, moquette: { label: 'Moquette', price: 60 },
};
/** Peintures de mur : [bas, haut] ; la faïence a un motif carrelé en bas. */
export const PAINTS: Record<string, { label: string; price: number; c: [string, string] }> = {
  creme: { label: 'Crème', price: 0, c: ['#ecdcc4', '#f8eddd'] },
  blanc: { label: 'Faïence', price: 40, c: ['#ffffff', '#f2faf8'] },
  lilas: { label: 'Lilas', price: 40, c: ['#e6d3ee', '#f8f0fa'] },
  rose: { label: 'Rose', price: 40, c: ['#f2c9d2', '#fbe6ea'] },
  menthe: { label: 'Menthe', price: 40, c: ['#c4e3d2', '#e6f5ec'] },
  ciel: { label: 'Ciel', price: 40, c: ['#c3dcf0', '#e6f1fa'] },
  jaune: { label: 'Soleil', price: 40, c: ['#f4e0a0', '#fbf1cc'] },
};
/** Revêtements utilisables : ceux qui sont offerts, ceux qu'on a achetés, et ceux déjà posés dans la maison. */
export const ownedStyles = (m: Meta): Set<string> => {
  const h = houseOf(m);
  return new Set(['parquet', 'creme', ...(m.styles ?? []), ...Object.values(h.floors), ...Object.values(h.paint)]);
};

const square = (): string[] => { const out: string[] = []; for (let x = 0; x < BASE_SIZE; x++) for (let z = 0; z < BASE_SIZE; z++) out.push(key(x, z)); return out; };

/** Ancienne sauvegarde (salon, cuisine, chambre) → maison libre. */
function migrate(m: Meta): House {
  const legacy = m as Meta & { rooms?: Partial<Record<'cuisine' | 'chambre', { cells: string[]; door: [string, string] }>> };
  const room = new Map<string, string>(), land: string[] = [];
  const put = (r: string, l: string[]) => l.forEach((k) => { if (!room.has(k)) { room.set(k, r); land.push(k); } });
  put('salon', square().concat(m.cells ?? []));
  (['cuisine', 'chambre'] as const).forEach((r) => put(r, legacy.rooms?.[r]?.cells ?? []));
  const walls: string[] = [], doors: string[] = [];
  land.forEach((k) => { const [x, z] = parse(k); ([[1, 0], [0, 1]] as const).forEach(([dx, dz]) => { const n = key(x + dx, z + dz); if (room.has(n) && room.get(n) !== room.get(k)) walls.push(edge(k, n)); }); });
  (['cuisine', 'chambre'] as const).forEach((r) => { const d = legacy.rooms?.[r]?.door; if (d) doors.push(edge(d[0], d[1])); });
  const floors: Record<string, string> = {}, paint: Record<string, string> = {};
  const fl: Record<string, string> = { salon: 'parquet', cuisine: 'carrelage', chambre: 'moquette' }, pa: Record<string, string> = { salon: 'creme', cuisine: 'blanc', chambre: 'lilas' };
  land.forEach((k) => {
    const r = room.get(k)!; floors[k] = fl[r];
    const [x, z] = parse(k);
    SIDES.forEach(([s, dx, dz]) => { const n = key(x + dx, z + dz); if (!room.has(n) || room.get(n) !== r) paint[`${k},${s}`] = pa[r]; });
  });
  return { land, walls, doors, floors, paint };
}

/** Maison d'une sauvegarde (convertie si c'est une ancienne). */
export const houseOf = (m: Meta): House => m.house ?? migrate(m);

/** Place nécessaire par chat (m²) et nombre de chats que la maison peut accueillir. */
export const CAT_SPACE = 4;
export const totalArea = (m: Meta) => houseOf(m).land.length;
export const capacity = (m: Meta) => Math.floor(totalArea(m) / CAT_SPACE);
/** Nombre de m² achetés en plus du terrain de départ (pour le prix de l'agrandissement). */
export const bought = (m: Meta) => Math.max(0, totalArea(m) - BASE_SIZE * BASE_SIZE);

/** Porte sur un bord de cases : centre, direction du passage (de la 1re à la 2e case) et couloir où aucun meuble bloquant n'est accepté. */
export function doorZone(e: string) {
  const [a, b] = edgeCells(e), [ax, az] = parse(a), [bx, bz] = parse(b);
  const nx = Math.sign(bx - ax), nz = Math.sign(bz - az);
  const cx = Math.max(ax, bx) * (nx ? 1 : 0) + (nx ? 0 : ax + 0.5), cz = Math.max(az, bz) * (nz ? 1 : 0) + (nz ? 0 : az + 0.5);
  const hx = nx ? 0.7 : 0.42, hz = nz ? 0.7 : 0.42;
  return { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, cx, cz, nx, nz, a, b };
}

/** Nombre de pièces : groupes de cases séparés par une cloison. */
export function roomCount(h: House): number {
  const land = new Set(h.land), walls = new Set(h.walls), seen = new Set<string>();
  let n = 0;
  for (const k of h.land) {
    if (seen.has(k)) continue;
    n++; seen.add(k); const q = [k];
    while (q.length) {
      const c = q.pop()!, [x, z] = parse(c);
      for (const [, dx, dz] of SIDES) { const o = key(x + dx, z + dz); if (land.has(o) && !seen.has(o) && !walls.has(edge(c, o))) { seen.add(o); q.push(o); } }
    }
  }
  return n;
}
