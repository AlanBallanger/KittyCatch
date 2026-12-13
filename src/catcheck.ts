// Vérifie sur le téléphone, sans serveur, qu'une photo montre bien un chat.
// Modèle : MobileNet v2 0.5 (ImageNet, Apache-2.0 / Google), poids réduits à 8 bits (~2 Mo), voir public/models/chat.
// tfjs n'est chargé qu'au premier contrôle (morceau séparé) puis gardé en mémoire et en cache hors ligne.

type Model = { predict(x: unknown): unknown };
let ready: Promise<{ tf: typeof import('@tensorflow/tfjs-core'); model: Model }> | null = null;

// sorties à 1001 classes (0 = fond) : chat tigré, tabby, persan, siamois, égyptien, puis puma et lynx (chats touffus ou de profil)
const CAT_IDS = [282, 283, 284, 285, 286, 287, 288];

function load() {
  if (!ready) {
    ready = (async () => {
      const tf = await import('@tensorflow/tfjs-core');
      await import('@tensorflow/tfjs-backend-cpu');
      await import('@tensorflow/tfjs-backend-webgl');
      const { loadGraphModel } = await import('@tensorflow/tfjs-converter');
      try { await tf.setBackend('webgl'); } catch { await tf.setBackend('cpu'); }
      await tf.ready();
      const model = await loadGraphModel(`${import.meta.env.BASE_URL}models/chat/model.json`) as unknown as Model;
      return { tf, model };
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

/** Précharge en arrière-plan (écran Capturer) pour que le contrôle soit instantané. */
export function warmCatCheck() { void load().catch(() => {}); }

/**
 * true = chat, false = pas de chat, null = impossible de savoir (modèle absent, trop lent, téléphone trop faible).
 * Dans le doute on laisse passer : mieux vaut accepter une photo douteuse que refuser un vrai chat.
 */
export async function isCat(blob: Blob, timeoutMs = 8000): Promise<boolean | null> {
  const work = (async () => {
    const { tf, model } = await load();
    const bmp = await createImageBitmap(blob);
    const W = bmp.width, H = bmp.height, S = Math.min(W, H);
    // plusieurs cadrages : image entière écrasée, centre, et un carré à chaque bout de la longueur.
    // Un petit chat sur un toit ou au bord du cadre n'est pas toujours au centre.
    const crops: [number, number, number, number][] = [[0, 0, W, H], [(W - S) / 2, (H - S) / 2, S, S]];
    // grille de 3 x 3 petits cadrages : un chat lointain (sur un toit, au fond d'un jardin) devient grand dans l'un d'eux
    const T = S * 0.55;
    for (const fy of [0, 0.5, 1]) for (const fx of [0, 0.5, 1]) crops.push([(W - T) * fx, (H - T) * fy, T, T]);
    const c = document.createElement('canvas');
    c.width = c.height = 224;
    const ctx = c.getContext('2d')!;
    const probs = tf.tidy(() => {
      const xs = crops.map(([x, y, w, h]) => { ctx.drawImage(bmp, x, y, w, h, 0, 0, 224, 224); return tf.div(tf.cast(tf.browser.fromPixels(c), 'float32'), 255); });
      return tf.softmax(model.predict(tf.stack(xs)) as import('@tensorflow/tfjs-core').Tensor2D);
    });
    bmp.close?.();
    const all = await probs.data(); probs.dispose();
    const N = all.length / crops.length;
    for (let k = 0; k < crops.length; k++) {
      const p = all.subarray(k * N, (k + 1) * N);
      const cat = CAT_IDS.reduce((a, i) => a + p[i], 0);
      const top5 = [...p].map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 5);
      // un chat dans le top 5, ou une probabilité cumulée raisonnable, sur au moins un cadrage
      if (cat > 0.07 || top5.some(([v, i]) => CAT_IDS.includes(i) && v > 0.025)) return true;
    }
    return false;
  })();
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));
  try { return await Promise.race([work, timeout]); } catch { return null; }
}
