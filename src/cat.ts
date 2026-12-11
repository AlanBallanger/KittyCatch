import { mix, lum } from './color';

export const EYE_COLORS = ['#f2b632', '#7ccf6a', '#4fb0d8', '#e8943a'];
export const randomEyes = () => EYE_COLORS[Math.floor(Math.random() * EYE_COLORS.length)];

/** Chat chibi en SVG, teinté avec la couleur de pelage. Animé via CSS (.cat-*). */
export function catSVG(hex: string, eyes: string, opts: { delay?: number; size?: number; x?: number; y?: number; id?: string } = {}): string {
  const dark = lum(hex) < 0.22;
  const body = hex;
  const outline = dark ? mix(hex, '#6b5a78', 0.45) : mix(hex, '#2a1820', 0.55);
  const light = mix(hex, '#ffffff', dark ? 0.22 : 0.45);
  const inner = '#f3a0b4';
  const d = opts.delay ?? 0;
  const pos = opts.x !== undefined ? ` x="${opts.x}" y="${opts.y}"` : '';
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const idAttr = opts.id ? ` data-id="${opts.id}"` : '';
  return `<svg class="cat"${idAttr}${pos}${size} viewBox="0 0 120 120" style="--d:${d}s" overflow="visible">
  <ellipse cx="60" cy="109" rx="30" ry="6.5" fill="#000" opacity=".16"/>
  <g class="cat-breathe">
    <g class="cat-tail">
      <path d="M80 98 C112 100 116 70 102 60" fill="none" stroke="${outline}" stroke-width="13" stroke-linecap="round"/>
      <path d="M80 98 C112 100 116 70 102 60" fill="none" stroke="${body}" stroke-width="8.5" stroke-linecap="round"/>
    </g>
    <ellipse cx="60" cy="88" rx="24" ry="20" fill="${body}" stroke="${outline}" stroke-width="3"/>
    <ellipse cx="60" cy="95" rx="13" ry="11" fill="${light}" opacity=".85"/>
    <ellipse cx="47" cy="106" rx="9" ry="5.5" fill="${body}" stroke="${outline}" stroke-width="3"/>
    <ellipse cx="73" cy="106" rx="9" ry="5.5" fill="${body}" stroke="${outline}" stroke-width="3"/>
    <g class="cat-head">
      <path d="M29 48 L30 17 L55 34 Z" fill="${body}" stroke="${outline}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M91 48 L90 17 L65 34 Z" fill="${body}" stroke="${outline}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M35 40 L35.5 25 L47 33 Z" fill="${inner}"/>
      <path d="M85 40 L84.5 25 L73 33 Z" fill="${inner}"/>
      <ellipse cx="60" cy="58" rx="35" ry="29" fill="${body}" stroke="${outline}" stroke-width="3"/>
      <ellipse cx="60" cy="40" rx="18" ry="6" fill="#fff" opacity="${dark ? 0.1 : 0.2}"/>
      <ellipse cx="60" cy="69" rx="14" ry="9" fill="${light}" opacity=".9"/>
      <circle cx="38" cy="71" r="5.5" fill="#ff8fa8" opacity=".38"/>
      <circle cx="82" cy="71" r="5.5" fill="#ff8fa8" opacity=".38"/>
      <g class="cat-eye"><ellipse cx="45" cy="60" rx="7" ry="8.5" fill="${eyes}"/><ellipse cx="45" cy="61" rx="3.4" ry="6.6" fill="#241519"/><circle cx="43" cy="57" r="2.4" fill="#fff"/></g>
      <g class="cat-eye"><ellipse cx="75" cy="60" rx="7" ry="8.5" fill="${eyes}"/><ellipse cx="75" cy="61" rx="3.4" ry="6.6" fill="#241519"/><circle cx="73" cy="57" r="2.4" fill="#fff"/></g>
      <path d="M56.5 66 L63.5 66 L60 70.5 Z" fill="#e8809a" stroke="#e8809a" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M60 70.5 Q56.5 75.5 52 72.5 M60 70.5 Q63.5 75.5 68 72.5" fill="none" stroke="#3a2229" stroke-width="1.6" stroke-linecap="round"/>
      <g stroke="${dark ? '#cbbfd6' : outline}" stroke-width="1.3" stroke-linecap="round" opacity=".7">
        <path d="M34 66 L18 63 M34 70 L19 73"/><path d="M86 66 L102 63 M86 70 L101 73"/>
      </g>
    </g>
  </g>
</svg>`;
}
