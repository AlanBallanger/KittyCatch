// Où le chat a été trouvé : choisi à la main dans sa fiche (modifiable à tout moment).
export type PlaceId = 'rue' | 'maison' | 'proche' | 'jardin' | 'commerce' | 'voyage';

const S = (d: string) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const PLACES: { id: PlaceId; label: string; long: string; icon: string }[] = [
  { id: 'rue', label: 'Rue', long: 'Dans la rue', icon: S('<path d="M9 21V6a3 3 0 0 1 3-3h1a3 3 0 0 1 3 3"/><path d="M14 6h4l-1 3h-2z"/><path d="M6 21h6"/>') },
  { id: 'maison', label: 'Chez moi', long: 'Chez moi', icon: S('<path d="M4 11 12 4l8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="M10 21v-5h4v5"/>') },
  { id: 'proche', label: 'Un proche', long: 'Chez un proche', icon: S('<path d="M4 11 12 4l8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="M12 18s-3.2-1.9-3.2-4a1.6 1.6 0 0 1 3.2-.6 1.6 1.6 0 0 1 3.2.6c0 2.1-3.2 4-3.2 4z"/>') },
  { id: 'jardin', label: 'Parc', long: 'Jardin ou parc', icon: S('<path d="M12 21v-6"/><path d="M12 15c-4 0-6-2.4-6-5.2C6 6.6 8.7 3 12 3s6 3.6 6 6.8c0 2.8-2 5.2-6 5.2z"/><path d="M8 21h8"/>') },
  { id: 'commerce', label: 'Boutique', long: 'Dans une boutique', icon: S('<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 12.5V20h13v-7.5"/><path d="M10 20v-4h4v4"/>') },
  { id: 'voyage', label: 'Voyage', long: 'En voyage', icon: S('<rect x="4" y="7.5" width="16" height="12" rx="2.5"/><path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2"/><path d="M4 12.5h16"/>') },
];

export const placeById = (id?: string) => PLACES.find((p) => p.id === id);
