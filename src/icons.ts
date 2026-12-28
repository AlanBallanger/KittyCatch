// Icônes génériques : bibliothèque Lucide (seules celles utilisées sont embarquées).
import { Camera, Shirt, Palette, Shapes, Eye, Crown, Maximize2, BrickWall, DoorOpen, LayoutGrid, PaintRoller, Undo2, Redo2, Check, Trash2, RotateCw, Share2, House, Play, Pause, SkipForward, SkipBack, Shuffle, Repeat, Repeat1, Volume2, Lock, Dices, Images, Settings, X, ArrowDownWideNarrow, ArrowUpWideNarrow, WandSparkles, Pencil, ArrowLeft, ChevronsDown } from 'lucide';

type Node = [string, Record<string, string | number>][];
const LIB = { Camera, Shirt, Palette, Shapes, Eye, Crown, Maximize2, BrickWall, DoorOpen, LayoutGrid, PaintRoller, Undo2, Redo2, Check, Trash2, RotateCw, Share2, House, Play, Pause, SkipForward, SkipBack, Shuffle, Repeat, Repeat1, Volume2, Lock, Dices, Images, Settings, X, ArrowDownWideNarrow, ArrowUpWideNarrow, WandSparkles, Pencil, ArrowLeft, ChevronsDown } as unknown as Record<string, Node>;
export type IconName = keyof typeof LIB;

/** SVG d'une icône Lucide : trait de la couleur du texte, taille et épaisseur au choix. */
export function icon(name: IconName, size = 24, sw = 2.2, fill = false): string {
  const body = LIB[name].map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<svg class="lc" viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
