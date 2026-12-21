export type RGB = [number, number, number];

export interface Family { id: string; label: string; hex: string }
export const FAMILIES: Family[] = [
  { id: 'noir', label: 'Noir', hex: '#2f2b33' },
  { id: 'gris', label: 'Gris', hex: '#9aa1ab' },
  { id: 'blanc', label: 'Blanc', hex: '#f6f2ec' },
  { id: 'roux', label: 'Roux', hex: '#e48a3a' },
  { id: 'creme', label: 'Crème', hex: '#efd6a8' },
  { id: 'brun', label: 'Brun', hex: '#8b5a3c' },
  { id: 'fantaisie', label: 'Fantaisie', hex: '#b78be0' },
];
export const familyById = (id: string): Family => FAMILIES.find((f) => f.id === id) ?? FAMILIES[6];

export const hexToRgb = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgbToHex = ([r, g, b]: RGB): string =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, t: number): string => {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
};
export const lum = (h: string): number => {
  const [r, g, b] = hexToRgb(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  const d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}

/** Classe une couleur de pelage dans une famille. */
export function familyOf(rgb: RGB): string {
  const [h, s, l] = rgbToHsl(rgb);
  if (l < 0.17) return 'noir';
  if (l > 0.86 && s < 0.4) return 'blanc';
  if (s < 0.13) return l < 0.28 ? 'noir' : l > 0.8 ? 'blanc' : 'gris';
  const warm = h >= 8 && h <= 55;
  if (warm) {
    if (l < 0.36) return 'brun';
    if (s < 0.22) return l > 0.72 ? 'creme' : 'gris';
    if (l > 0.72) return 'creme';
    if (s > 0.5) return 'roux';
    return l < 0.5 ? 'brun' : 'creme';
  }
  // un poil blanc ou gris sous un ciel ou une ombre bleutée reste un poil blanc ou gris : seuls les vrais violets, roses ou verts vifs sont « fantaisie »
  if (h >= 180 && h <= 270 && s < 0.55) return l > 0.78 ? 'blanc' : l < 0.25 ? 'noir' : 'gris';
  return s < 0.25 ? 'gris' : 'fantaisie';
}

export async function toBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = (e) => { URL.revokeObjectURL(url); rej(e); };
      img.src = url;
    });
  }
}

export interface Sample { hex: string; family: string; thumb: Blob }

/** Couleur majoritaire d'une zone (centre fx,fy en fraction de l'image, demi-côté = part de la largeur). */
function dominant(bmp: ImageBitmap | HTMLImageElement, W: number, H: number, fx: number, fy: number, half: number, bg?: Set<number>): { hex: string; family: string } {
  const cw = Math.max(8, Math.round(W * half * 2)), ch = Math.max(8, Math.round(H * half * 2 * (W / H)));
  const sx = Math.min(W - 1, Math.max(0, Math.round(W * fx - cw / 2))), sy = Math.min(H - 1, Math.max(0, Math.round(H * fy - ch / 2)));
  const sk = Math.min(1, 140 / Math.max(cw, ch));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(cw * sk)); c.height = Math.max(1, Math.round(ch * sk));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, sx, sy, Math.min(cw, W - sx), Math.min(ch, H - sy), 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  // pixels du fond (ciel, mur, sol…) ignorés, sauf s'il ne reste presque rien
  const coarse = (r: number, g: number, b: number) => (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
  let keep = data.length / 4;
  if (bg?.size) { keep = 0; for (let i = 0; i < data.length; i += 4) if (!bg.has(coarse(data[i], data[i + 1], data[i + 2]))) keep++; }
  const skipBg = !!bg?.size && keep > (data.length / 4) * 0.06;
  const counts = new Map<number, number>();
  const sums = new Map<number, [number, number, number]>();
  for (let i = 0; i < data.length; i += 4) {
    if (skipBg && bg!.has(coarse(data[i], data[i + 1], data[i + 2]))) continue;
    const key = Math.floor(data[i] / 43) * 36 + Math.floor(data[i + 1] / 43) * 6 + Math.floor(data[i + 2] / 43);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const s = sums.get(key) ?? [0, 0, 0];
    s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2];
    sums.set(key, s);
  }
  let best = 0, bestN = -1;
  counts.forEach((n, key) => { if (n > bestN) { best = key; bestN = n; } });
  const s0 = sums.get(best)!;
  const m: RGB = [s0[0] / bestN, s0[1] / bestN, s0[2] / bestN];

  // affinage : moyenne de tous les pixels proches de la couleur dominante
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (skipBg && bg!.has(coarse(data[i], data[i + 1], data[i + 2]))) continue;
    const d = Math.hypot(data[i] - m[0], data[i + 1] - m[1], data[i + 2] - m[2]);
    if (d < 55) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  }
  const rgb: RGB = n ? [r / n, g / n, b / n] : m;
  const family = familyOf(rgb);
  // noir, blanc et gris n'ont pas de teinte : on retire la dominante bleutée du ciel ou de l'ombre
  const grey = Math.round(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
  const hex = family === 'noir' || family === 'blanc' ? FAMILIES.find((f) => f.id === family)!.hex : family === 'gris' ? rgbToHex([grey, grey, grey]) : rgbToHex(rgb);
  return { hex, family };
}

/** Couleurs du fond : celles qui occupent une bonne part du pourtour de la photo (ciel, mur, sol). Un chat touche rarement tous les bords. */
function borderColors(bmp: ImageBitmap | HTMLImageElement, W: number, H: number): Set<number> {
  const n = 64, c = document.createElement('canvas'); c.width = n; c.height = Math.max(8, Math.round((n * H) / W));
  const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data, m = Math.max(2, Math.round(c.width * 0.12));
  const cnt = new Map<number, number>(); let tot = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (x >= m && x < c.width - m && y >= m && y < c.height - m) continue;
    const i = (y * c.width + x) * 4, k = (d[i] >> 6) * 16 + (d[i + 1] >> 6) * 4 + (d[i + 2] >> 6);
    cnt.set(k, (cnt.get(k) ?? 0) + 1); tot++;
  }
  const bg = new Set<number>(); cnt.forEach((v, k) => { if (v / tot > 0.1) bg.add(k); });
  return bg;
}

/** Couleur du pelage à l'endroit touché sur la photo (fx, fy en fraction de l'image). */
export async function sampleAt(blob: Blob, fx: number, fy: number): Promise<{ hex: string; family: string }> {
  const bmp = await toBitmap(blob);
  return dominant(bmp, 'width' in bmp ? bmp.width : 1, 'height' in bmp ? bmp.height : 1, fx, fy, 0.06);
}

/**
 * Couleur majoritaire de la zone centrale (50 % de la largeur et de la hauteur).
 * Pas d'IA : quantification en 6 niveaux par canal, on prend le seau le plus peuplé,
 * puis on moyenne tous les pixels proches de cette couleur.
 */
export async function sampleImage(blob: Blob): Promise<Sample> {
  const bmp = await toBitmap(blob);
  const W = 'width' in bmp ? bmp.width : 1, H = 'height' in bmp ? bmp.height : 1;

  // miniature pour la sauvegarde (côté max 480)
  const k = Math.min(1, 480 / Math.max(W, H));
  const tc = document.createElement('canvas');
  tc.width = Math.max(1, Math.round(W * k)); tc.height = Math.max(1, Math.round(H * k));
  tc.getContext('2d')!.drawImage(bmp, 0, 0, tc.width, tc.height);
  const thumb: Blob = await new Promise((res) => tc.toBlob((b) => res(b!), 'image/jpeg', 0.82));

  const { hex, family } = dominant(bmp, W, H, 0.5, 0.5, 0.25, borderColors(bmp, W, H));
  return { hex, family, thumb };
}
