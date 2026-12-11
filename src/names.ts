const POOL: Record<string, string[]> = {
  roux: ['Caramel', 'Cannelle', 'Paprika', 'Mandarine', 'Abricot', 'Safran', 'Citrouille', 'Biscotte', 'Tigrou', 'Pamplemousse', 'Carotte', 'Brioche'],
  noir: ['Réglisse', 'Minuit', 'Ébène', 'Charbon', 'Corbeau', 'Panthère', 'Cacao', 'Encre', 'Suie', 'Merlin', 'Nuit', 'Truffe'],
  blanc: ['Neige', 'Nuage', 'Flocon', 'Coton', 'Perle', 'Lait', 'Meringue', 'Edelweiss', 'Guimauve', 'Plume', 'Opale', 'Banquise'],
  gris: ['Cendre', 'Fumée', 'Brume', 'Ardoise', 'Orage', 'Souris', 'Galet', 'Smoky', 'Pigeon', 'Poussière', 'Nimbus', 'Argent'],
  creme: ['Vanille', 'Chantilly', 'Nougat', 'Sablé', 'Beurre', 'Praliné', 'Madeleine', 'Miel', 'Crêpe', 'Flan', 'Chamallow', 'Croissant'],
  brun: ['Chocolat', 'Noisette', 'Café', 'Marron', 'Muscade', 'Châtaigne', 'Moka', 'Pain d’épice', 'Cookie', 'Tiramisu', 'Brownie', 'Noix'],
  fantaisie: ['Mystère', 'Kiwi', 'Bonbon', 'Arc-en-ciel', 'Pistache', 'Lavande', 'Violette', 'Mirage', 'Confetti', 'Licorne', 'Zébulon', 'Étoile'],
};

export function suggestName(family: string, taken: string[], avoid?: string): string {
  const pool = POOL[family] ?? POOL.fantaisie;
  const t = new Set(taken.map((n) => n.toLowerCase()));
  let free = pool.filter((n) => !t.has(n.toLowerCase()) && n !== avoid);
  if (!free.length) free = pool.filter((n) => n !== avoid);
  return free[Math.floor(Math.random() * free.length)];
}
