// Lecture de la robe d'un chat sur une photo, sans IA : couleurs regroupées (k-means), fond écarté par ses couleurs de bord,
// zone du chat = morceau connexe qui contient le point visé, puis quelques règles simples pour reconnaître le motif.
import { rgbToHex, toBitmap } from './color';

export type Pattern = 'unie' | 'bicolore' | 'tigre' | 'ecaille' | 'taches';
export const PATTERNS: Pattern[] = ['unie', 'bicolore', 'tigre', 'ecaille', 'taches'];
export const PATTERN_LABEL: Record<Pattern, string> = { unie: 'Unie', bicolore: 'Bicolore', tigre: 'Tigrée', ecaille: 'Écaille', taches: 'Tachetée' };
/** Robe enregistrée avec le chat : couleurs (la plus présente d'abord), leurs parts, et le motif. */
export interface Pelage { colors: string[]; shares: number[]; kind: Pattern }
export interface CoatOpts { k: number; tol: number }
export const DEFAULT_OPTS: CoatOpts = { k: 4, tol: 16 };
export interface CoatResult {
  pelage: Pelage; w: number; h: number; mask: Uint8Array; maskShare: number; fallback: boolean;
  scores: { couleurs: number; blanc: number; rayures: number; plaques: number; dominante: number };
  /** photo réduite, avec le contour de la zone retenue et le reste assombri (pour le mode analyse) */
  overlay: HTMLCanvasElement;
}

type Lab = [number, number, number];
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function toLab(r: number, g: number, b: number): Lab {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const dE = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** k-means déterministe (centres choisis par éloignement), renvoie centres et affectations. */
function kmeans(pts: Lab[], k: number, iters = 12): { c: Lab[]; lab: Int16Array } {
  const n = pts.length, c: Lab[] = [pts[Math.floor(n / 2)]];
  while (c.length < Math.min(k, n)) {
    let best = -1, bd = -1;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 600))) { const d = Math.min(...c.map((q) => dE(pts[i], q))); if (d > bd) { bd = d; best = i; } }
    c.push(pts[best]);
  }
  const lab = new Int16Array(n);
  for (let it = 0; it < iters; it++) {
    const sum = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < c.length; j++) { const d = dE(pts[i], c[j]); if (d < bd) { bd = d; bj = j; } }
      lab[i] = bj; const s = sum[bj]; s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; s[3]++;
    }
    c.forEach((q, j) => { const s = sum[j]; if (s[3]) { q[0] = s[0] / s[3]; q[1] = s[1] / s[3]; q[2] = s[2] / s[3]; } });
  }
  return { c, lab };
}

function components(w: number, h: number, on: (i: number) => boolean): { id: Int32Array; sizes: number[] } {
  const id = new Int32Array(w * h).fill(-1), sizes: number[] = [], st: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (id[s] >= 0 || !on(s)) continue;
    const cid = sizes.length; let size = 0; st.push(s); id[s] = cid;
    while (st.length) {
      const p = st.pop()!; size++; const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && id[q] < 0 && on(q)) { id[q] = cid; st.push(q); }
    }
    sizes.push(size);
  }
  return { id, sizes };
}

/** Analyse d'une photo. seed : point visé (fraction de l'image), au centre par défaut. */
export async function analyzeCoat(blob: Blob, seed = { fx: 0.5, fy: 0.5 }, opts: CoatOpts = DEFAULT_OPTS, region?: { fx: number; fy: number }[]): Promise<CoatResult> {
  const bmp = await toBitmap(blob), W0 = 'width' in bmp ? bmp.width : 1, H0 = 'height' in bmp ? bmp.height : 1;
  const w = 96, h = Math.max(24, Math.round((96 * H0) / W0)), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true })!; cx.drawImage(bmp, 0, 0, w, h);
  const px = cx.getImageData(0, 0, w, h).data, N = w * h;
  // flou léger : efface la texture du poil, qui casserait la zone et multiplierait les « couleurs »
  const blur = (r: number) => {
    const o = new Float32Array(N * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let R = 0, G = 0, B = 0, n = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const i = (yy * w + xx) * 4; R += px[i]; G += px[i + 1]; B += px[i + 2]; n++; }
      o[(y * w + x) * 3] = R / n; o[(y * w + x) * 3 + 1] = G / n; o[(y * w + x) * 3 + 2] = B / n;
    }
    return o;
  };
  const b2 = blur(2), b1 = blur(1);
  const lab: Lab[] = new Array(N), labS: Lab[] = new Array(N);
  for (let i = 0; i < N; i++) { lab[i] = toLab(b2[i * 3], b2[i * 3 + 1], b2[i * 3 + 2]); labS[i] = toLab(b1[i * 3], b1[i * 3 + 1], b1[i * 3 + 2]); }

  // 1-2. zone du chat : deux modèles de couleurs (chat = ellipse autour du point visé, fond = pourtour), affinés 3 fois.
  // En cas d'égalité (chat blanc sur fond blanc), la position tranche : près du centre = chat.
  const sx = Math.min(w - 1, Math.max(0, Math.round(seed.fx * w))), sy = Math.min(h - 1, Math.max(0, Math.round(seed.fy * h)));
  const rad = (x: number, y: number) => Math.hypot((x - sx) / (w * 0.42), (y - sy) / (h * 0.46));   // 1 = bord de l'ellipse
  const m = Math.max(2, Math.round(w * 0.08));
  const onBorder = (x: number, y: number) => x < m || x >= w - m || y < m || y >= h - m;
  let mask = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rad(x, y) < 0.55) mask[y * w + x] = 1;
  for (let it = 0; it < 3; it++) {
    const fgp: Lab[] = [], bgp: Lab[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask[i] && rad(x, y) < 0.9) fgp.push(lab[i]); else if (!mask[i] && (onBorder(x, y) || rad(x, y) > 1.15)) bgp.push(lab[i]); }
    if (fgp.length < 20 || bgp.length < 20) break;
    const fgk = kmeans(fgp, 4), bgk = kmeans(bgp, 4);
    const next = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dF = Math.min(...fgk.c.map((q) => dE(lab[i], q))), dB = Math.min(...bgk.c.map((q) => dE(lab[i], q)));
      // tol : plus il est grand, plus on garde de pixels dans le chat
      next[i] = dF - dB + 9 * (rad(x, y) - 0.75) < opts.tol - 16 + 2 ? 1 : 0;
    }
    // morceau connexe le plus proche du point visé
    const cc = components(w, h, (i) => !!next[i]);
    let pick = -1, bd = Infinity;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (cc.id[i] < 0) continue; const d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; pick = cc.id[i]; } }
    mask = new Uint8Array(N); if (pick >= 0) for (let i = 0; i < N; i++) if (cc.id[i] === pick) mask[i] = 1;
  }
  // fond resté collé à la zone (chat peu contrasté) : depuis l'extérieur, on grignote les pixels qui ont la couleur
  // des bords de la photo et pas celle du point visé ; l'intérieur du chat n'est jamais atteint
  const edgePx: Lab[] = [], near: Lab[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i] && onBorder(x, y)) edgePx.push(lab[i]); if (Math.hypot(x - sx, y - sy) <= 4) near.push(lab[i]); }
  if (edgePx.length >= 20) {
    const bg = kmeans(edgePx, 4).c, median = (k: 0 | 1 | 2) => near.map((q) => q[k]).sort((a, b) => a - b)[near.length >> 1];
    const core: Lab = [median(0), median(1), median(2)];
    const looksBg = (i: number) => dE(lab[i], core) > 12 && Math.min(...bg.map((q) => dE(lab[i], q))) < 9;
    const out = components(w, h, (i) => !mask[i] || looksBg(i)), outside = new Set<number>();
    for (let i = 0; i < N; i++) if (!mask[i] && out.id[i] >= 0) outside.add(out.id[i]);
    const next = mask.slice(); let left = 0;
    for (let i = 0; i < N; i++) { if (next[i] && outside.has(out.id[i])) next[i] = 0; left += next[i]; }
    if (left >= N * 0.04) mask = next;
  }
  const close = (src: Uint8Array, grow: boolean) => {
    const o = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; const s2 = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx]; if (grow ? s2 : !s2) { v = grow ? 1 : 0; } }
      o[y * w + x] = v;
    }
    return o;
  };
  mask = close(close(close(mask, true), true), false); mask = close(mask, false);
  const out = components(w, h, (i) => !mask[i]);   // trous : morceaux de « non-chat » qui ne touchent pas le bord
  const touches = new Set<number>(); for (let x = 0; x < w; x++) { touches.add(out.id[x]); touches.add(out.id[(h - 1) * w + x]); } for (let y = 0; y < h; y++) { touches.add(out.id[y * w]); touches.add(out.id[y * w + w - 1]); }
  for (let i = 0; i < N; i++) if (!mask[i] && out.id[i] >= 0 && !touches.has(out.id[i])) mask[i] = 1;
  let count = 0; for (let i = 0; i < N; i++) count += mask[i];
  let fallback = false;
  if (count < N * 0.04) {   // rien trouvé : on prend l'ellipse centrale
    fallback = true; mask = new Uint8Array(N); count = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rad(x, y) <= 0.7) { mask[y * w + x] = 1; count++; }
  }

  // zone entourée au doigt : c'est elle qui fait foi, quel que soit le fond
  if (region && region.length > 2) {
    const pc = document.createElement('canvas'); pc.width = w; pc.height = h; const pg = pc.getContext('2d')!;
    pg.fillStyle = '#fff'; pg.beginPath(); region.forEach((q, i) => (i ? pg.lineTo(q.fx * w, q.fy * h) : pg.moveTo(q.fx * w, q.fy * h))); pg.closePath(); pg.fill();
    const d = pg.getImageData(0, 0, w, h).data; let n2 = 0; mask = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (d[i * 4 + 3] > 127) { mask[i] = 1; n2++; }
    if (n2 >= N * 0.02) { count = n2; fallback = false; }
  }

  // 3. palette : k-means sur le chat, couleurs trop proches fusionnées, parts minuscules absorbées
  // les pixels du bord de la zone mélangent chat et fond : on ne garde que l'intérieur
  let inner = mask; for (let k = 0; k < 2; k++) inner = close(inner, false);
  let innerN = 0; for (let i = 0; i < N; i++) innerN += inner[i];
  if (innerN < count * 0.3) inner = mask;
  const idx: number[] = []; for (let i = 0; i < N; i++) if (inner[i]) idx.push(i);
  const pts = idx.map((i) => labS[i]), km = kmeans(pts, Math.max(1, Math.min(6, opts.k)));
  let cl = km.c.map((c, j) => ({ c, n: 0, j, to: j })); km.lab.forEach((l) => cl[l].n++);
  const root = (j: number): number => (cl[j].to === j ? j : root(cl[j].to));
  for (let a = 0; a < cl.length; a++) for (let b = a + 1; b < cl.length; b++) if (root(a) !== root(b) && dE(cl[a].c, cl[b].c) < 17) cl[root(b)].to = root(a);   // teintes trop proches : une seule couleur
  const total = pts.length, groupN = new Map<number, number>(); cl.forEach((q) => groupN.set(root(q.j), (groupN.get(root(q.j)) ?? 0) + q.n));
  let groups = [...groupN.entries()].filter(([, n]) => n / total >= 0.04).sort((a, b) => b[1] - a[1]);
  if (!groups.length) groups = [[0, total]];
  const gcol: Lab[] = groups.map(([j]) => cl[j].c);
  // affectation finale : couleur de palette la plus proche
  const labelOf = new Int8Array(N).fill(-1);
  idx.forEach((i) => { let bj = 0, bdd = Infinity; gcol.forEach((q, j) => { const d = dE(labS[i], q); if (d < bdd) { bdd = d; bj = j; } }); labelOf[i] = bj; });
  const shares = gcol.map((_, j) => idx.filter((i) => labelOf[i] === j).length / total);
  // couleur affichée : moyenne RVB des pixels de chaque groupe
  const colors = gcol.map((_, j) => { let r = 0, g = 0, b = 0, n = 0; idx.forEach((i) => { if (labelOf[i] === j) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; n++; } }); return rgbToHex([r / (n || 1), g / (n || 1), b / (n || 1)]); });

  // 4. mesures pour les règles : blanc, rayures (changements de couleur le long des lignes), plaques (morceaux de couleur)
  let white = 0; idx.forEach((i) => { if (lab[i][0] > 78 && Math.hypot(lab[i][1], lab[i][2]) < 14) white++; });
  let trans = 0, rowPx = 0;
  for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) { const a = y * w + x - 1, b = a + 1; if (inner[a] && inner[b]) { rowPx++; if (labelOf[a] !== labelOf[b]) trans++; } }
  const rayures = rowPx ? (trans / rowPx) * 100 : 0;
  let plaques = 0;
  for (let j = 1; j < gcol.length; j++) { const cc = components(w, h, (i) => labelOf[i] === j); plaques += cc.sizes.filter((s) => s > total * 0.01).length; }
  const dominante = shares[0] ?? 1, scores = { couleurs: colors.length, blanc: white / total, rayures, plaques, dominante };

  // 5. règles : on regarde la nature des couleurs (blanc, noir, teinte) plus que leur nombre
  const chroma = (c: Lab) => Math.hypot(c[1], c[2]), hueOf = (c: Lab) => (Math.atan2(c[2], c[1]) * 180) / Math.PI;
  const isWhite = (c: Lab) => c[0] > 74 && chroma(c) < 16, isDarkGrey = (c: Lab) => c[0] < 36 && chroma(c) < 13, isChroma = (c: Lab) => chroma(c) >= 13;
  const whiteShare = gcol.reduce((n, c, j) => n + (isWhite(c) ? shares[j] : 0), 0);
  const darkShare = gcol.reduce((n, c, j) => n + (isDarkGrey(c) ? shares[j] : 0), 0);
  const hues = gcol.filter(isChroma).map(hueOf);
  const hueSpread = hues.length ? Math.max(...hues.map((a) => Math.max(...hues.map((b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; })))) : 0;
  const oneTint = hues.length > 0 && hueSpread < 40;
  const lumGap = gcol.length > 1 ? Math.abs(gcol[0][0] - gcol[1][0]) : 0;
  let kind: Pattern;
  if (colors.length === 1 || (dominante > 0.78 && rayures < 8 && !(oneTint && lumGap >= 22 && shares[1] >= 0.1)) || dominante > 0.95) kind = 'unie';
  else if (whiteShare > 0.15 && whiteShare < 0.8) kind = plaques >= 6 && rayures > 12 ? 'taches' : plaques >= 5 && colors.length === 2 && !oneTint ? 'taches' : darkShare > 0.1 && hues.length ? 'ecaille' : 'bicolore';
  else if (hues.length && darkShare > 0.12 && (whiteShare > 0.05 || rayures < 10)) kind = 'ecaille';
  else if ((rayures > 8 || (oneTint && lumGap >= 22 && shares[1] >= 0.1)) && colors.length >= 2) kind = 'tigre';
  else if (plaques >= 5) kind = 'taches';
  else kind = 'bicolore';

  // aperçu : contour de la zone, reste assombri
  const ov = document.createElement('canvas'); ov.width = w * 3; ov.height = h * 3; const o = ov.getContext('2d')!;
  o.imageSmoothingEnabled = false; o.drawImage(cv, 0, 0, ov.width, ov.height);
  o.fillStyle = 'rgba(20,10,30,.55)'; o.strokeStyle = '#ff4d6d'; o.lineWidth = 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (mask[i]) continue; o.fillRect(x * 3, y * 3, 3, 3);
  }
  o.beginPath();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) continue;
    if (x === 0 || !mask[i - 1]) { o.moveTo(x * 3, y * 3); o.lineTo(x * 3, y * 3 + 3); }
    if (x === w - 1 || !mask[i + 1]) { o.moveTo(x * 3 + 3, y * 3); o.lineTo(x * 3 + 3, y * 3 + 3); }
    if (y === 0 || !mask[i - w]) { o.moveTo(x * 3, y * 3); o.lineTo(x * 3 + 3, y * 3); }
    if (y === h - 1 || !mask[i + w]) { o.moveTo(x * 3, y * 3 + 3); o.lineTo(x * 3 + 3, y * 3 + 3); }
  }
  o.stroke();
  if (kind === 'bicolore') {   // la 2e couleur (ventre, museau, pattes) est le blanc s'il y en a ; sinon la moins présente
    const wi = gcol.findIndex(isWhite);
    if (wi >= 0) { const o = colors.map((_, j) => j).filter((j) => j !== wi); o.push(wi); const oc = o.map((j) => colors[j]), os = o.map((j) => shares[j]); colors.splice(0, colors.length, ...oc); shares.splice(0, shares.length, ...os); }
  }
  return { pelage: { colors, shares, kind }, w, h, mask, maskShare: count / N, fallback, scores, overlay: ov };
}
