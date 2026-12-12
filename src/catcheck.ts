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
    const c = document.createElement('canvas');
    // recadrage carré au centre : le chat est presque toujours au milieu du viseur
    const s = Math.min(bmp.width, bmp.height);
    c.width = c.height = 224;
    c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 224, 224);
    bmp.close?.();
    const y = tf.tidy(() => tf.softmax(model.predict(tf.expandDims(tf.div(tf.cast(tf.browser.fromPixels(c), "float32"), 255), 0)) as import('@tensorflow/tfjs-core').Tensor2D));
    const p = await y.data(); y.dispose();
    const cat = CAT_IDS.reduce((a, i) => a + p[i], 0);
    // un chat dans le top 5, ou une probabilité cumulée raisonnable
    const top5 = [...p].map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 5);
    return cat > 0.12 || top5.some(([v, i]) => CAT_IDS.includes(i) && v > 0.04);
  })();
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));
  try { return await Promise.race([work, timeout]); } catch { return null; }
}
