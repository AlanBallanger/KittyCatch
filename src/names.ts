// Prénoms de chats courants en France : prénoms humains « à l'ancienne », diminutifs et classiques.
const COMMON = [
  'Félix', 'Gaston', 'Oscar', 'Léon', 'Hector', 'Marcel', 'Raoul', 'Basile', 'Achille', 'Ulysse', 'Hercule', 'Octave', 'Séraphin',
  'Théodore', 'Edmond', 'Gustave', 'Anatole', 'Casimir', 'Cyprien', 'Eugène', 'Fernand', 'Gédéon', 'Ignace', 'Jules', 'Léonard',
  'Maurice', 'Narcisse', 'Pacôme', 'Prosper', 'Rodolphe', 'Sylvestre', 'Timothée', 'Urbain', 'Victor', 'Zacharie', 'Albert', 'Alphonse',
  'Barnabé', 'Bastien', 'Boris', 'Célestin', 'Clovis', 'Dimitri', 'Émile', 'Ferdinand', 'Honoré', 'Isidore', 'Joseph', 'Lucien', 'Médor',
  'Mirza', 'Mistigri', 'Minou', 'Filou', 'Pacha', 'Pompon', 'Pitou', 'Titou', 'Toto', 'Gribouille', 'Moustache', 'Pantoufle', 'Chaussette',
  'Ronron', 'Papouille', 'Câlin', 'Bijou', 'Biscotte', 'Pépito', 'Tarzan', 'Zouzou', 'Loulou', 'Doudou', 'Nono', 'Lulu', 'Fripon',
  'Mimine', 'Minette', 'Poupette', 'Choupette', 'Pépette', 'Mirabelle', 'Marguerite', 'Gisèle', 'Hortense', 'Joséphine', 'Léontine',
  'Eulalie', 'Adèle', 'Colette', 'Églantine', 'Berthe', 'Odette', 'Simone', 'Suzette', 'Yvette', 'Paulette', 'Ginette', 'Lucette', 'Mauricette',
  'Capucine', 'Clémentine', 'Cunégonde', 'Désirée', 'Gabrielle', 'Hélène', 'Irène', 'Joconde', 'Lisette', 'Marcelline', 'Noisette', 'Ophélie',
  'Pénélope', 'Rosalie', 'Sidonie', 'Victorine', 'Zélie', 'Zoé', 'Pâquerette', 'Bérénice', 'Albertine', 'Augustine', 'Bernadette',
];

// Quelques prénoms qui évoquent la robe, en plus de la liste commune.
const BY_FAMILY: Record<string, string[]> = {
  roux: ['Roussette', 'Rouquin', 'Tigrou', 'Carotte', 'Rouky', 'Rousseau', 'Safran', 'Capucine'],
  noir: ['Réglisse', 'Noiraud', 'Minuit', 'Ébène', 'Corbeau', 'Sorcière', 'Mistigri', 'Zorro'],
  blanc: ['Blanchette', 'Neige', 'Flocon', 'Perle', 'Nuage', 'Coton', 'Blanche', 'Pierrot'],
  gris: ['Grisou', 'Cendrillon', 'Fumée', 'Ardoise', 'Souris', 'Pigeon', 'Gris-Gris', 'Brume'],
  creme: ['Crème', 'Chantilly', 'Vanille', 'Sablé', 'Madeleine', 'Praline', 'Beurrette', 'Nougat'],
  brun: ['Chocolat', 'Noisette', 'Marron', 'Châtaigne', 'Moka', 'Cacao', 'Brunette', 'Muscade'],
  fantaisie: ['Mirage', 'Arlequin', 'Confetti', 'Pistache', 'Lavande', 'Violette', 'Zébulon', 'Étoile'],
};

export function suggestName(family: string, taken: string[], avoid?: string): string {
  const t = new Set(taken.map((n) => n.toLowerCase()));
  const hint = BY_FAMILY[family] ?? [];
  const ok = (n: string) => !t.has(n.toLowerCase()) && n !== avoid;
  // une fois sur trois, un prénom qui évoque la couleur du pelage
  const first = Math.random() < 0.34 ? hint : COMMON;
  for (const pool of [first, COMMON, [...hint, ...COMMON]]) {
    const free = pool.filter(ok);
    if (free.length) return free[Math.floor(Math.random() * free.length)];
  }
  const all = [...hint, ...COMMON];
  return all[Math.floor(Math.random() * all.length)];
}
