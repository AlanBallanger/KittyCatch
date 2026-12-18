import * as THREE from 'three';
/** Style de rendu : `ac` = rendu « jeu de vie douillet » (formes arrondies, couleurs pastel, ombrage doux). Désactivé tant qu'il n'est pas validé. */
export const look = { ac: false };
export const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 170, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
