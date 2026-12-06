/**
 * Inline SVG data URIs so every <img> tag renders a crisp, zero-CLS luxury visual
 * with zero external network requests.
 */
export const HERO_TIE_DATA_URI =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#131720"/>
        <stop offset="100%" stop-color="#0b0d12"/>
      </linearGradient>
      <pattern id="silk" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M0 10 L10 0 L20 10 L10 20 Z" fill="none" stroke="#b8965a" stroke-width="0.7" stroke-opacity="0.28"/>
      </pattern>
    </defs>
    <rect width="800" height="1000" fill="url(#bg)"/>
    <rect x="140" y="150" width="520" height="700" fill="#181c26" stroke="#b8965a" stroke-width="1.5" stroke-opacity="0.55"/>
    <rect x="164" y="174" width="472" height="652" fill="#10141d" stroke="#b8965a" stroke-width="0.6" stroke-opacity="0.35"/>
    <polygon points="335,210 465,210 500,660 400,775 300,660" fill="#162035" stroke="#b8965a" stroke-width="1.5"/>
    <polygon points="339,214 461,214 495,656 400,768 305,656" fill="url(#silk)"/>
    <text x="400" y="885" text-anchor="middle" fill="#b8965a" font-family="Georgia, serif" font-size="15" letter-spacing="6">MAISON TIE · COMO</text>
  </svg>`);

function createTieSvgDataUri(
  bgHex: string,
  bladeHex: string,
  pattern: 'solid' | 'herringbone' | 'paisley' | 'stripe',
  accentHex = '#b8965a'
): string {
  let patternMarkup = '';
  if (pattern === 'herringbone') {
    patternMarkup = `
      <line x1="235" y1="260" x2="300" y2="220" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
      <line x1="300" y1="220" x2="365" y2="260" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
      <line x1="228" y1="360" x2="300" y2="320" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
      <line x1="300" y1="320" x2="372" y2="360" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
      <line x1="222" y1="460" x2="300" y2="420" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
      <line x1="300" y1="420" x2="378" y2="460" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.5"/>
    `;
  } else if (pattern === 'paisley') {
    patternMarkup = `
      <circle cx="300" cy="250" r="14" fill="none" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.6"/>
      <circle cx="300" cy="250" r="4" fill="${accentHex}" fill-opacity="0.55"/>
      <circle cx="275" cy="360" r="12" fill="none" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.6"/>
      <circle cx="325" cy="390" r="12" fill="none" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.6"/>
      <circle cx="300" cy="495" r="15" fill="none" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.6"/>
    `;
  } else if (pattern === 'stripe') {
    patternMarkup = `
      <line x1="240" y1="250" x2="360" y2="180" stroke="${accentHex}" stroke-width="2" stroke-opacity="0.65"/>
      <line x1="230" y1="360" x2="370" y2="280" stroke="${accentHex}" stroke-width="2" stroke-opacity="0.65"/>
      <line x1="220" y1="470" x2="380" y2="380" stroke="${accentHex}" stroke-width="2" stroke-opacity="0.65"/>
      <line x1="225" y1="555" x2="375" y2="475" stroke="${accentHex}" stroke-width="2" stroke-opacity="0.65"/>
    `;
  } else {
    patternMarkup = `
      <line x1="300" y1="535" x2="300" y2="590" stroke="${accentHex}" stroke-width="1.2" stroke-opacity="0.65"/>
      <circle cx="300" cy="535" r="3" fill="${accentHex}" fill-opacity="0.85"/>
    `;
  }

  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750" width="600" height="750">
        <rect width="600" height="750" fill="${bgHex}"/>
        <polygon points="245,110 355,110 385,530 300,635 215,530" fill="${bladeHex}" stroke="${accentHex}" stroke-width="1.5"/>
        ${patternMarkup}
      </svg>`
    )
  );
}

export interface ShopProduct {
  id: string;
  name: string;
  color: 'navy' | 'burgundy' | 'forest' | 'black' | 'ivory';
  pattern: 'solid' | 'herringbone' | 'paisley' | 'stripe';
  fabric: 'silk' | 'wool';
  price: number;
  priceFormatted: string;
  alt: string;
  btnAria: string;
  description: string;
  svgUri: string;
}

export const SHOP_PRODUCTS_DATA: ShopProduct[] = [
  {
    id: 'midnight',
    name: 'The Midnight',
    color: 'navy',
    pattern: 'solid',
    fabric: 'silk',
    price: 185,
    priceFormatted: '$185',
    alt: 'The Midnight — navy silk tie',
    btnAria: 'Add Midnight tie to cart',
    description: 'Deep midnight navy Grade 6A Como mulberry silk with hand-rolled edges and a signature bullion bar tack.',
    svgUri: createTieSvgDataUri('#111722', '#192438', 'solid')
  },
  {
    id: 'estate',
    name: 'The Estate',
    color: 'burgundy',
    pattern: 'solid',
    fabric: 'silk',
    price: 195,
    priceFormatted: '$195',
    alt: 'The Estate — burgundy silk tie',
    btnAria: 'Add Estate tie to cart',
    description: 'Rich oxblood burgundy satin-twill silk cut on a true 45-degree bias for an effortless dimple.',
    svgUri: createTieSvgDataUri('#211114', '#38191e', 'solid')
  },
  {
    id: 'meridian',
    name: 'The Meridian',
    color: 'forest',
    pattern: 'herringbone',
    fabric: 'silk',
    price: 210,
    priceFormatted: '$210',
    alt: 'The Meridian — forest herringbone silk tie',
    btnAria: 'Add Meridian tie to cart',
    description: 'Architectural forest green herringbone woven on shuttle looms in Como for subtle tonal depth.',
    svgUri: createTieSvgDataUri('#111c16', '#192b21', 'herringbone')
  },
  {
    id: 'inkwell',
    name: 'The Inkwell',
    color: 'black',
    pattern: 'solid',
    fabric: 'silk',
    price: 175,
    priceFormatted: '$175',
    alt: 'The Inkwell — black silk tie',
    btnAria: 'Add Inkwell tie to cart',
    description: 'Matte ink-black Garza Fina silk tailored for evening dress and formal chambers.',
    svgUri: createTieSvgDataUri('#121214', '#1c1c20', 'solid')
  },
  {
    id: 'regent',
    name: 'The Regent',
    color: 'navy',
    pattern: 'paisley',
    fabric: 'silk',
    price: 225,
    priceFormatted: '$225',
    alt: 'The Regent — navy paisley silk tie',
    btnAria: 'Add Regent tie to cart',
    description: 'Archival Como paisley jacquard woven with muted antique gold threads over deep navy warp.',
    svgUri: createTieSvgDataUri('#101622', '#172236', 'paisley')
  },
  {
    id: 'atelier',
    name: 'The Atelier',
    color: 'ivory',
    pattern: 'solid',
    fabric: 'silk',
    price: 185,
    priceFormatted: '$185',
    alt: 'The Atelier — ivory silk tie',
    btnAria: 'Add Atelier tie to cart',
    description: 'Warm archival ivory self-tipped silk, pressed in cedar moulds for ceremonial occasions.',
    svgUri: createTieSvgDataUri('#26231d', '#dfd6c3', 'solid', '#8a6a35')
  },
  {
    id: 'dusk',
    name: 'The Dusk',
    color: 'burgundy',
    pattern: 'paisley',
    fabric: 'silk',
    price: 240,
    priceFormatted: '$240',
    alt: 'The Dusk — burgundy paisley silk tie',
    btnAria: 'Add Dusk tie to cart',
    description: 'Seven-fold burgundy jacquard silk with woven tonal paisley motifs and hand-stitched slip thread.',
    svgUri: createTieSvgDataUri('#221115', '#3b1a21', 'paisley')
  },
  {
    id: 'ledger',
    name: 'The Ledger',
    color: 'black',
    pattern: 'herringbone',
    fabric: 'wool',
    price: 165,
    priceFormatted: '$165',
    alt: 'The Ledger — black herringbone wool tie',
    btnAria: 'Add Ledger tie to cart',
    description: 'Biella merino wool woven in a crisp charcoal-black herringbone with a soft matte drape.',
    svgUri: createTieSvgDataUri('#151517', '#222226', 'herringbone')
  },
  {
    id: 'grove',
    name: 'The Grove',
    color: 'forest',
    pattern: 'solid',
    fabric: 'silk',
    price: 190,
    priceFormatted: '$190',
    alt: 'The Grove — forest silk tie',
    btnAria: 'Add Grove tie to cart',
    description: 'Deep cypress green Mulberry silk finished by hand with a single continuous slip-stitch.',
    svgUri: createTieSvgDataUri('#101a14', '#18291f', 'solid')
  },
  {
    id: 'harbor',
    name: 'The Harbor',
    color: 'navy',
    pattern: 'stripe',
    fabric: 'silk',
    price: 200,
    priceFormatted: '$200',
    alt: 'The Harbor — navy stripe silk tie',
    btnAria: 'Add Harbor tie to cart',
    description: 'Classic regimental repp stripe in midnight navy and muted gold, woven in heavy 36oz Como silk.',
    svgUri: createTieSvgDataUri('#111824', '#182336', 'stripe')
  },
  {
    id: 'ember',
    name: 'The Ember',
    color: 'burgundy',
    pattern: 'herringbone',
    fabric: 'silk',
    price: 215,
    priceFormatted: '$215',
    alt: 'The Ember — burgundy herringbone silk tie',
    btnAria: 'Add Ember tie to cart',
    description: 'Warm claret herringbone silk with a dimensional weave that catches low evening light.',
    svgUri: createTieSvgDataUri('#241215', '#3c1b20', 'herringbone')
  },
  {
    id: 'vault',
    name: 'The Vault',
    color: 'black',
    pattern: 'paisley',
    fabric: 'silk',
    price: 250,
    priceFormatted: '$250',
    alt: 'The Vault — black paisley silk tie',
    btnAria: 'Add Vault tie to cart',
    description: 'Our flagship unlined seven-fold construction in obsidian silk jacquard with gold micro-paisley.',
    svgUri: createTieSvgDataUri('#101012', '#1a1a1f', 'paisley')
  }
];

export const TIE_CARDS_DATA = SHOP_PRODUCTS_DATA.slice(0, 4);

export interface GalleryViewItem {
  id: string;
  label: string;
  altSuffix: string;
  fullUri: string;
  thumbUri: string;
}

const COLOR_SWATCH_PALETTES: Record<
  ShopProduct['color'],
  { bg1: string; bg2: string; bg3: string; bg4: string; blade: string; accent: string }
> = {
  navy: {
    bg1: '#111722',
    bg2: '#182234',
    bg3: '#0d131d',
    bg4: '#151d2b',
    blade: '#1c2942',
    accent: '#b8965a'
  },
  burgundy: {
    bg1: '#211114',
    bg2: '#2d161b',
    bg3: '#190c0e',
    bg4: '#271317',
    blade: '#3d1b22',
    accent: '#b8965a'
  },
  forest: {
    bg1: '#111c16',
    bg2: '#17261e',
    bg3: '#0c1410',
    bg4: '#14211a',
    blade: '#1e3327',
    accent: '#b8965a'
  },
  black: {
    bg1: '#121214',
    bg2: '#1b1b1f',
    bg3: '#0c0c0e',
    bg4: '#16161a',
    blade: '#222227',
    accent: '#b8965a'
  },
  ivory: {
    bg1: '#26231d',
    bg2: '#302c25',
    bg3: '#1e1b16',
    bg4: '#2a2620',
    blade: '#dfd6c3',
    accent: '#8a6a35'
  }
};

export function getProductGalleryImages(product: ShopProduct): GalleryViewItem[] {
  const pal = COLOR_SWATCH_PALETTES[product.color] || COLOR_SWATCH_PALETTES.navy;

  const frontSvg =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
        <rect width="800" height="1000" fill="${pal.bg1}"/>
        <polygon points="325,130 475,130 515,710 400,855 285,710" fill="${pal.blade}" stroke="${pal.accent}" stroke-width="2"/>
        <line x1="400" y1="715" x2="400" y2="795" stroke="${pal.accent}" stroke-width="1.5" stroke-opacity="0.75"/>
        <circle cx="400" cy="715" r="4" fill="${pal.accent}"/>
        <text x="400" y="935" text-anchor="middle" fill="${pal.accent}" font-family="Georgia, serif" font-size="14" letter-spacing="5">01 · FRONT BLADE PROFILE</text>
      </svg>`
    );

  const weaveSvg =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
        <defs>
          <pattern id="macro" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M0 20 L20 0 L40 20 L20 40 Z" fill="none" stroke="${pal.accent}" stroke-width="1.2" stroke-opacity="0.45"/>
            <circle cx="20" cy="20" r="2.5" fill="${pal.accent}" fill-opacity="0.5"/>
          </pattern>
        </defs>
        <rect width="800" height="1000" fill="${pal.bg2}"/>
        <rect x="90" y="90" width="620" height="760" fill="${pal.blade}" stroke="${pal.accent}" stroke-width="1.5"/>
        <rect x="90" y="90" width="620" height="760" fill="url(#macro)"/>
        <text x="400" y="935" text-anchor="middle" fill="${pal.accent}" font-family="Georgia, serif" font-size="14" letter-spacing="5">02 · GRADE 6A SILK WEAVE</text>
      </svg>`
    );

  const edgeSvg =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
        <rect width="800" height="1000" fill="${pal.bg3}"/>
        <polygon points="180,220 620,220 400,760" fill="${pal.blade}" stroke="${pal.accent}" stroke-width="2"/>
        <line x1="400" y1="220" x2="400" y2="760" stroke="${pal.accent}" stroke-width="1.5" stroke-dasharray="8 8"/>
        <circle cx="400" cy="480" r="18" fill="none" stroke="${pal.accent}" stroke-width="2"/>
        <circle cx="400" cy="480" r="5" fill="${pal.accent}"/>
        <text x="400" y="935" text-anchor="middle" fill="${pal.accent}" font-family="Georgia, serif" font-size="14" letter-spacing="5">03 · HAND-ROLLED EDGE &amp; BAR TACK</text>
      </svg>`
    );

  const flatLaySvg =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
        <rect width="800" height="1000" fill="${pal.bg4}"/>
        <rect x="150" y="180" width="500" height="640" fill="none" stroke="${pal.accent}" stroke-width="1.8"/>
        <rect x="175" y="205" width="450" height="590" fill="${pal.blade}" stroke="${pal.accent}" stroke-width="0.9" stroke-opacity="0.6"/>
        <circle cx="400" cy="500" r="115" fill="${pal.bg1}" stroke="${pal.accent}" stroke-width="2"/>
        <circle cx="400" cy="500" r="72" fill="${pal.blade}" stroke="${pal.accent}" stroke-width="1.2"/>
        <text x="400" y="935" text-anchor="middle" fill="${pal.accent}" font-family="Georgia, serif" font-size="14" letter-spacing="5">04 · SIGNATURE GIFT BOX FLAT-LAY</text>
      </svg>`
    );

  const makeThumb = (bg: string, inner: string, ring = false) =>
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72">
        <rect width="72" height="72" fill="${bg}"/>
        ${
          ring
            ? `<circle cx="36" cy="36" r="18" fill="${inner}" stroke="${pal.accent}" stroke-width="1.5"/>`
            : `<rect x="16" y="16" width="40" height="40" fill="${inner}" stroke="${pal.accent}" stroke-width="1.2"/>`
        }
      </svg>`
    );

  return [
    {
      id: 'view-1',
      label: 'View image 1: Front view',
      altSuffix: 'front view',
      fullUri: frontSvg,
      thumbUri: makeThumb(pal.bg1, pal.blade, false)
    },
    {
      id: 'view-2',
      label: 'View image 2: Silk weave macro',
      altSuffix: 'silk weave close-up',
      fullUri: weaveSvg,
      thumbUri: makeThumb(pal.bg2, pal.blade, true)
    },
    {
      id: 'view-3',
      label: 'View image 3: Hand-rolled edge detail',
      altSuffix: 'hand-rolled edge detail',
      fullUri: edgeSvg,
      thumbUri: makeThumb(pal.bg3, pal.accent, false)
    },
    {
      id: 'view-4',
      label: 'View image 4: Signature gift box flat-lay',
      altSuffix: 'coiled in signature gift box',
      fullUri: flatLaySvg,
      thumbUri: makeThumb(pal.bg4, pal.blade, true)
    }
  ];
}

export const CRAFT_IMAGE_DATA_URI =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800">
    <rect width="600" height="800" fill="#1a1714"/>
    <rect x="60" y="60" width="480" height="680" fill="none" stroke="#b8965a" stroke-width="1" stroke-opacity="0.45"/>
    <path d="M140 560 Q300 240 460 560" fill="none" stroke="#b8965a" stroke-width="1.5" stroke-opacity="0.75"/>
    <line x1="180" y1="220" x2="420" y2="580" stroke="#f6f1e7" stroke-width="1.2" stroke-opacity="0.45"/>
    <circle cx="300" cy="400" r="88" fill="none" stroke="#b8965a" stroke-width="1.2" stroke-opacity="0.6"/>
    <text x="300" y="675" text-anchor="middle" fill="#b8965a" font-family="Georgia, serif" font-size="14" letter-spacing="5">COMO ATELIER · SETTE PIEGHE</text>
  </svg>`);
