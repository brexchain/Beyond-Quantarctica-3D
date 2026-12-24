/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type LandsBeyondGroup =
  | 'portals'
  | 'celestial'
  | 'passages'
  | 'primeval'
  | 'tartaria'
  | 'boundary';

export interface LandsBeyondLandmass {
  id: string;
  name: string;
  angleDeg: number; // 0 = -Z (top/north), 90 = +X (east), 180 = +Z (south), 270 = -X (west)
  radiusScene: number;
  angularSpanDeg: number; // half-width angular radius
  radialSpan: number; // half-width radial span
  maxHeight: number;
  biome:
    | 'hyperborea'
    | 'rupes-nigra'
    | 'tartaria'
    | 'mu'
    | 'agartha'
    | 'asgard'
    | 'yggdrasil'
    | 'hiurenk'
    | 'dyatlov'
    | 'eden'
    | 'lemuria'
    | 'ancestral'
    | 'kether'
    | 'thule'
    | 'shambhala'
    | 'eldorado';
  warpPhase: number;
  ridgeFreq?: number;
  hasCrater?: boolean;
  /** Optional cutout lagoon angle (for bays / ring atolls) */
  cutoutRadius?: number;
}

export interface LandsBeyondFeature {
  id: string;
  name: string;
  shortLabel: string;
  subtitle: string;
  group: LandsBeyondGroup;
  category: string;
  angleDeg: number;
  radiusScene: number;
  elevationY: number;
  maxElevM: number;
  accentColor: string;
  labelTier: 'major' | 'landmark' | 'boundary';
  summary: string;
  lore: string;
  camDist: number;
  camHeight: number;
  camAzOffsetDeg?: number;
  tags: string[];
  showLabel?: boolean;
}

export const OUTER_WORLD_CONFIG = {
  iceWallInnerR: 12.02,
  iceWallOuterR: 12.68,
  oceanInnerR: 12.0,
  oceanOuterR: 28.4,
  terrainInnerR: 12.9,
  terrainOuterR: 26.2,
  absoluteZeroR: 27.15,
  neshamaInnerR: 27.55,
  neshamaOuterR: 29.8,
  secondDomeR: 28.3,
  morrisStraitAngleDeg: 268,
  morrisStraitHalfDeg: 6.5,
} as const;

export const LANDS_BEYOND_GROUP_LABELS: Record<LandsBeyondGroup, string> = {
  portals: 'Portals & Axis',
  celestial: 'Asgard & Yggdrasil',
  passages: 'Straits & Anomalies',
  primeval: 'Primeval Realms',
  tartaria: 'Tartaria & Lost Lands',
  boundary: 'Crown & Outer Rim',
};

/**
 * Deterministic fantasy continents occupying the concentric annulus around Antarctica.
 * Carefully balanced across all 360° with navigable straits and bays.
 */
export const LANDS_BEYOND_LANDMASSES: LandsBeyondLandmass[] = [
  // Hyperborea crescent (North-Northeast, 4 cardinal entrance portals)
  {
    id: 'lm-hyperborea',
    name: 'Hyperborea',
    angleDeg: 44,
    radiusScene: 18.8,
    angularSpanDeg: 26,
    radialSpan: 4.5,
    maxHeight: 2.15,
    biome: 'hyperborea',
    warpPhase: 1.2,
    ridgeFreq: 1.8,
  },
  // Rupes Nigra circular magnetic caldera island (East)
  {
    id: 'lm-rupes-nigra',
    name: 'Rupes Nigra Isle',
    angleDeg: 98,
    radiusScene: 18.4,
    angularSpanDeg: 14,
    radialSpan: 3.3,
    maxHeight: 1.15,
    biome: 'rupes-nigra',
    warpPhase: 2.7,
    ridgeFreq: 2.4,
  },
  // Tartaria (Southeast expanse)
  {
    id: 'lm-tartaria',
    name: 'Greater Tartaria',
    angleDeg: 142,
    radiusScene: 20.1,
    angularSpanDeg: 23,
    radialSpan: 4.4,
    maxHeight: 2.25,
    biome: 'tartaria',
    warpPhase: 3.9,
    ridgeFreq: 1.7,
  },
  // Mu (Inner SE archipelago)
  {
    id: 'lm-mu',
    name: 'Continent of Mu',
    angleDeg: 162,
    radiusScene: 14.9,
    angularSpanDeg: 12,
    radialSpan: 1.9,
    maxHeight: 1.15,
    biome: 'mu',
    warpPhase: 5.1,
    ridgeFreq: 2.2,
  },
  // Agartha (Southern-SE cavern shelf)
  {
    id: 'lm-agartha',
    name: 'Agartha',
    angleDeg: 179,
    radiusScene: 21.8,
    angularSpanDeg: 11,
    radialSpan: 2.6,
    maxHeight: 1.85,
    biome: 'agartha',
    warpPhase: 0.4,
    ridgeFreq: 2.1,
    hasCrater: true,
  },
  // Asgard mesa plateau (South-Southwest)
  {
    id: 'lm-asgard',
    name: 'Asgard',
    angleDeg: 206,
    radiusScene: 21.0,
    angularSpanDeg: 13.5,
    radialSpan: 3.4,
    maxHeight: 1.95,
    biome: 'asgard',
    warpPhase: 4.2,
    ridgeFreq: 1.6,
  },
  // Yggdrasil sanctuary island (South-West across Bifröst strait)
  {
    id: 'lm-yggdrasil',
    name: 'Yggdrasil Isle',
    angleDeg: 238,
    radiusScene: 19.2,
    angularSpanDeg: 13.5,
    radialSpan: 3.5,
    maxHeight: 1.35,
    biome: 'yggdrasil',
    warpPhase: 6.0,
    ridgeFreq: 1.9,
  },
  // Hiurenk rocky gateway shard (West)
  {
    id: 'lm-hiurenk',
    name: 'Hiurenk',
    angleDeg: 277,
    radiusScene: 20.6,
    angularSpanDeg: 11.5,
    radialSpan: 2.9,
    maxHeight: 1.65,
    biome: 'hiurenk',
    warpPhase: 7.3,
    ridgeFreq: 2.8,
  },
  // Dyatlov alpine sector (West-Northwest)
  {
    id: 'lm-dyatlov',
    name: 'Dyatlov Pass',
    angleDeg: 294,
    radiusScene: 17.6,
    angularSpanDeg: 10.5,
    radialSpan: 2.5,
    maxHeight: 1.95,
    biome: 'dyatlov',
    warpPhase: 8.6,
    ridgeFreq: 2.6,
  },
  // Ancestral Lands outer arc (Northwest)
  {
    id: 'lm-ancestral',
    name: 'Ancestral Lands',
    angleDeg: 314,
    radiusScene: 22.8,
    angularSpanDeg: 18,
    radialSpan: 2.9,
    maxHeight: 2.0,
    biome: 'ancestral',
    warpPhase: 1.9,
    ridgeFreq: 1.8,
  },
  // Eden verdant basin (Northwest-Inner)
  {
    id: 'lm-eden',
    name: 'Garden of Eden',
    angleDeg: 316,
    radiusScene: 16.9,
    angularSpanDeg: 11.5,
    radialSpan: 2.4,
    maxHeight: 1.25,
    biome: 'eden',
    warpPhase: 2.1,
    ridgeFreq: 1.4,
  },
  // Lemuria rose-crystal crescent (NNW)
  {
    id: 'lm-lemuria',
    name: 'Lemuria',
    angleDeg: 336,
    radiusScene: 20.2,
    angularSpanDeg: 13.5,
    radialSpan: 3.1,
    maxHeight: 1.75,
    biome: 'lemuria',
    warpPhase: 3.3,
    ridgeFreq: 2.3,
  },
  // Thule (Northern frost archipelago between Lemuria and Kether)
  {
    id: 'lm-thule',
    name: 'Ultima Thule',
    angleDeg: 348,
    radiusScene: 15.6,
    angularSpanDeg: 8.5,
    radialSpan: 1.8,
    maxHeight: 1.35,
    biome: 'thule',
    warpPhase: 5.5,
    ridgeFreq: 2.5,
  },
  // El Dorado / Paititi golden island (East-NE inner lagoon)
  {
    id: 'lm-eldorado',
    name: 'El Dorado',
    angleDeg: 72,
    radiusScene: 15.1,
    angularSpanDeg: 8.5,
    radialSpan: 1.65,
    maxHeight: 1.05,
    biome: 'eldorado',
    warpPhase: 6.7,
    ridgeFreq: 1.6,
  },
  // Shambhala highland (East-SE outer)
  {
    id: 'lm-shambhala',
    name: 'Shambhala',
    angleDeg: 118,
    radiusScene: 23.0,
    angularSpanDeg: 10.5,
    radialSpan: 2.3,
    maxHeight: 2.25,
    biome: 'shambhala',
    warpPhase: 9.1,
    ridgeFreq: 2.4,
  },
  // Kether Crown Platform (True North, 0°)
  {
    id: 'lm-kether',
    name: 'Kether',
    angleDeg: 0,
    radiusScene: 22.8,
    angularSpanDeg: 11,
    radialSpan: 2.7,
    maxHeight: 1.45,
    biome: 'kether',
    warpPhase: 0.7,
    ridgeFreq: 1.4,
  },
];

export const LANDS_BEYOND_FEATURES: LandsBeyondFeature[] = [
  {
    id: 'hyperborea',
    name: 'Hyperborea & The Four Portals',
    shortLabel: 'HYPERBOREA',
    subtitle: 'Four cardinal entrance portals',
    group: 'portals',
    category: 'Second Dome · Sanctuary Continent',
    angleDeg: 44,
    radiusScene: 18.8,
    elevationY: 2.1,
    maxElevM: 8400,
    accentColor: '#34d399',
    labelTier: 'major',
    summary:
      'A sunlit sanctuary continent of eternal spring bathed in golden light and guarded by four animated magnetic entrance portals — Boreas, Euros, Notos, and Zephyrus.',
    lore:
      'Borrowed from classical Greek geography and modern concentric "Terra Infinita" lore, Hyperborea crowns the northern-eastern arc of the Second Dome. Its four rotating golden-and-azure vortex archways mark the traditional gateways connecting the inner known seas to the outer luminous realms.',
    camDist: 9.5,
    camHeight: 5.2,
    camAzOffsetDeg: -12,
    tags: ['Four Portals', 'Perennial Spring', 'Classical Myth', 'Gateway Ring'],
    showLabel: true,
  },
  {
    id: 'rupes-nigra',
    name: 'Rupes Nigra',
    shortLabel: 'RUPES NIGRA',
    subtitle: 'Black magnetic mountain / World tree',
    group: 'portals',
    category: 'Second Dome · Magnetic Axis',
    angleDeg: 98,
    radiusScene: 18.4,
    elevationY: 4.5,
    maxElevM: 12000,
    accentColor: '#67e8f9',
    labelTier: 'major',
    summary:
      'A towering black lodestone peak surrounded by four inward-draining rivers. Toggle its form at any time between the magnetic obsidian mountain and an ancient monumental tree.',
    lore:
      'Historically drawn by Gerardus Mercator on his 1569 world map as a 33-mile rock of black magnetite explaining why compasses point north. In extended-world cartography, Rupes Nigra stands as the primordial Axis Mundi — sometimes depicted as a monolithic lodestone peak, sometimes as a vast fossilized or living World Tree.',
    camDist: 9.2,
    camHeight: 4.8,
    camAzOffsetDeg: 18,
    tags: ['Mercator 1569', 'Lodestone', 'Morphable Form', 'Four Rivers'],
    showLabel: true,
  },
  {
    id: 'asgard-yggdrasil',
    name: 'Asgard & Yggdrasil',
    shortLabel: 'ASGARD',
    subtitle: 'Golden citadel of the outer seas',
    group: 'celestial',
    category: 'Second Dome · Celestial Citadel',
    angleDeg: 206,
    radiusScene: 21.0,
    elevationY: 3.8,
    maxElevM: 14500,
    accentColor: '#fbbf24',
    labelTier: 'major',
    summary:
      'A gilded alabaster citadel rising above sheer terraces on the outer southern continent, facing the towering mythic ash tree of Yggdrasil across the rainbow strait.',
    lore:
      'Alternative outer-ring maps frequently weave Norse cosmology into the southern hemisphere beyond the ice wall. Here Asgard forms a gleaming terraced stronghold anchored by Valhalla’s central domed hall, golden spires, and colonnaded watchtowers.',
    camDist: 10.2,
    camHeight: 5.4,
    camAzOffsetDeg: -22,
    tags: ['Norse Lore', 'Golden Citadel', 'Valhalla Spire', 'Second Dome'],
    showLabel: true,
  },
  {
    id: 'yggdrasil-tree',
    name: 'Yggdrasil, The World Tree',
    shortLabel: 'YGGDRASIL',
    subtitle: 'Cosmic ash linking the outer realms',
    group: 'celestial',
    category: 'Second Dome · Mythic Tree',
    angleDeg: 238,
    radiusScene: 19.2,
    elevationY: 4.4,
    maxElevM: 15200,
    accentColor: '#4ade80',
    labelTier: 'major',
    summary:
      'An immense luminous world tree whose twisting roots plunge into the strait opposite Asgard and whose soaring emerald-gold canopy shelters the southwest sea.',
    lore:
      'In Norse myth, Yggdrasil binds the nine realms together along its immense boughs and deep roots. In this concentric atlas it stands across the sapphire channel from Asgard, linked directly by the luminous arc of Bifröst.',
    camDist: 9.8,
    camHeight: 4.9,
    camAzOffsetDeg: 24,
    tags: ['World Tree', 'Nine Realms', 'Starlight Canopy', 'Root Network'],
    showLabel: true,
  },
  {
    id: 'bifrost',
    name: 'Bifröst',
    shortLabel: 'BIFRÖST',
    subtitle: 'Luminous rainbow passage',
    group: 'celestial',
    category: 'Second Dome · Rainbow Bridge',
    angleDeg: 222,
    radiusScene: 20.1,
    elevationY: 3.1,
    maxElevM: 9000,
    accentColor: '#f472b6',
    labelTier: 'landmark',
    summary:
      'A shimmering prismatic rainbow bridge arching high above the sapphire strait directly between the golden gates of Asgard and the root terraces of Yggdrasil.',
    lore:
      'Called the "trembling rainbow bridge" in the Eddas, Bifröst is rendered here as a flowing iridescent spectrum ribbon with carved twin landing pylons joining the celestial citadel to the World Tree.',
    camDist: 8.8,
    camHeight: 4.4,
    camAzOffsetDeg: 0,
    tags: ['Rainbow Bridge', 'Iridescent Shader', 'Asgard–Yggdrasil Link'],
    showLabel: true,
  },
  {
    id: 'northern-sentinel',
    name: 'The Northern Sentinel',
    shortLabel: 'NORTHERN SENTINEL',
    subtitle: 'Colossal serpent between Asgard & Yggdrasil',
    group: 'celestial',
    category: 'Second Dome · Guardian Serpent',
    angleDeg: 221,
    radiusScene: 16.5,
    elevationY: 1.5,
    maxElevM: 4000,
    accentColor: '#2dd4bf',
    labelTier: 'landmark',
    summary:
      'An immense animated horned sea serpent weaving continuously through the deep waters beneath Bifröst between Asgard and Yggdrasil.',
    lore:
      'Echoing Jörmungandr, the Midgard Serpent coiled in the outer world ocean, the Northern Sentinel patrols the narrow waters inside the Asgard–Yggdrasil channel as the living guardian of the southern passage.',
    camDist: 8.6,
    camHeight: 3.9,
    camAzOffsetDeg: 8,
    tags: ['Animated Serpent', 'Sea Guardian', 'Abyssal Channel'],
    showLabel: true,
  },
  {
    id: 'morris-strait',
    name: 'Morris Strait',
    shortLabel: 'MORRIS STRAIT',
    subtitle: 'Navigable breach in the ice wall',
    group: 'passages',
    category: 'Inner Barrier · Sea Breach',
    angleDeg: 268,
    radiusScene: 13.0,
    elevationY: 1.1,
    maxElevM: 2200,
    accentColor: '#7dd3fc',
    labelTier: 'landmark',
    summary:
      'A dramatic open channel carved straight through the towering Antarctic Ice Wall, marked by glowing channel beacons guiding vessels out into the Second Dome ocean.',
    lore:
      'A staple of modern "Lands Beyond Antarctica" fiction (including the Terra Infinita map series), Morris Strait represents the famed navigable corridor rumored to allow passage past the southern glacial barrier.',
    camDist: 7.4,
    camHeight: 3.6,
    camAzOffsetDeg: -15,
    tags: ['Ice Wall Breach', 'Navigable Channel', 'Beacons'],
    showLabel: true,
  },
  {
    id: 'hiurenk',
    name: 'Hiurenk',
    shortLabel: 'HIURENK',
    subtitle: 'Cassiopeian beacon & crystalline shard',
    group: 'passages',
    category: 'Second Dome · Outer Anomaly',
    angleDeg: 277,
    radiusScene: 20.6,
    elevationY: 2.3,
    maxElevM: 5400,
    accentColor: '#a78bfa',
    labelTier: 'landmark',
    summary:
      'An angular silver-basalt island crowned by a hovering tri-ring celestial beacon said in outer-world lore to orient travelers between interconnected domes.',
    lore:
      'In modern speculative cartography, Hiurenk is linked to enigmatic non-human navigators from Cassiopeia who maintain harmonic relay towers across the outer sea corridors.',
    camDist: 7.6,
    camHeight: 3.8,
    camAzOffsetDeg: 10,
    tags: ['Star Compass', 'Tri-Ring Spire', 'Anomaly Zone'],
    showLabel: true,
  },
  {
    id: 'dyatlov',
    name: 'Dyatlov Pass',
    shortLabel: 'DYATLOV',
    subtitle: 'Geomagnetic anomaly ridge',
    group: 'passages',
    category: 'Second Dome · High-Latitude Portal',
    angleDeg: 294,
    radiusScene: 17.6,
    elevationY: 2.2,
    maxElevM: 6100,
    accentColor: '#fb923c',
    labelTier: 'landmark',
    summary:
      'Rugged alpine ridges framing an amber-lit geomagnetic arch where compass needles spin wildly across the frost-dusted mountain pass.',
    lore:
      'Inspired by the mystique of the 1959 Ural expedition, alternative mapmakers adopt "Dyatlov’s Portal" as the northern-west threshold bridging harsh mountain ranges and the fertile primeval lands beyond.',
    camDist: 7.6,
    camHeight: 3.8,
    camAzOffsetDeg: 14,
    tags: ['Geomagnetic Ring', 'Alpine Arch', 'Expedition Lore'],
    showLabel: true,
  },
  {
    id: 'eden',
    name: 'Eden',
    shortLabel: 'EDEN',
    subtitle: 'Verdant central spring & four rivers',
    group: 'primeval',
    category: 'Second Dome · Primeval Garden',
    angleDeg: 316,
    radiusScene: 16.9,
    elevationY: 1.6,
    maxElevM: 3800,
    accentColor: '#4ade80',
    labelTier: 'major',
    summary:
      'A serene emerald valley sheltered inside the northwest arc, radiating four turquoise rivers from a golden-domed marble spring pavilion surrounded by blooming groves.',
    lore:
      'Alternative geography lore places the biblical Garden of Eden beyond the barrier walls, preserved in perpetual mild climate and feeding four great rivers diverging across the surrounding primeval continents.',
    camDist: 8.2,
    camHeight: 4.1,
    camAzOffsetDeg: -8,
    tags: ['Four Rivers', 'Spring Pavilion', 'Blooming Groves'],
    showLabel: true,
  },
  {
    id: 'lemuria',
    name: 'Lemuria',
    shortLabel: 'LEMURIA',
    subtitle: 'Rose-quartz highlands & coral lagoons',
    group: 'primeval',
    category: 'Second Dome · Lost Continent',
    angleDeg: 336,
    radiusScene: 20.2,
    elevationY: 2.1,
    maxElevM: 6900,
    accentColor: '#f9a8d4',
    labelTier: 'major',
    summary:
      'A luminous crescent continent of rose-quartz cliffs, glowing turquoise lagoons, and towering faceted crystal spires rising out of the calm northern sea.',
    lore:
      'Originally hypothesized by 19th-century zoologist Philip Sclater to explain lemur distribution between Madagascar and India, Lemuria later became a beloved lost continent of esoteric and alternative polar cartography.',
    camDist: 8.8,
    camHeight: 4.3,
    camAzOffsetDeg: 14,
    tags: ['Crystal Spires', 'Coral Lagoon', 'Lost Continent'],
    showLabel: true,
  },
  {
    id: 'ancestral-lands',
    name: 'Ancestral Lands',
    shortLabel: 'ANCESTRAL LANDS',
    subtitle: 'Primeval plateaus & megalith circles',
    group: 'primeval',
    category: 'Second Dome · Ancient Highlands',
    angleDeg: 314,
    radiusScene: 22.8,
    elevationY: 2.1,
    maxElevM: 7600,
    accentColor: '#fcd34d',
    labelTier: 'landmark',
    summary:
      'Sweeping outer terracotta mesas and weathered green valleys crowned by ancient standing-stone megalith rings overlooking the Absolute Zero horizon.',
    lore:
      'In extended-map storytelling, the Ancestral Lands represent the oldest surviving continental shelf beyond Eden and Lemuria, preserving monuments from civilizations predating the inner ice barrier.',
    camDist: 9.2,
    camHeight: 4.6,
    camAzOffsetDeg: 16,
    tags: ['Megalith Ring', 'Terracotta Mesas', 'Origin Shelf'],
    showLabel: true,
  },
  {
    id: 'tartaria',
    name: 'Greater Tartaria',
    shortLabel: 'TARTARIA',
    subtitle: 'Gilded domes & vast imperial steppes',
    group: 'tartaria',
    category: 'Second Dome · Old-World Empire',
    angleDeg: 142,
    radiusScene: 20.1,
    elevationY: 2.4,
    maxElevM: 8900,
    accentColor: '#eab308',
    labelTier: 'major',
    summary:
      'A sweeping eastern plateau of ochre steppes, jade rivers, and snow-capped ridges studded with gilded onion-domed Tartarian citadels and brass resonance spires.',
    lore:
      'Historically a European map label for vast northern and central Asia, "Tartaria" has evolved in internet folklore into a grand lost civilization celebrated for monumental domed architecture and atmospheric energy towers.',
    camDist: 10.0,
    camHeight: 5.0,
    camAzOffsetDeg: -14,
    tags: ['Tartarian Domes', 'Golden Steppes', 'Resonance Spires'],
    showLabel: true,
  },
  {
    id: 'mu-agartha',
    name: 'Mu & Agartha',
    shortLabel: 'MU · AGARTHA',
    subtitle: 'Stepped ziggurats & subterranean glow',
    group: 'tartaria',
    category: 'Second Dome · Lost Realms',
    angleDeg: 171,
    radiusScene: 18.6,
    elevationY: 2.0,
    maxElevM: 6400,
    accentColor: '#2dd4bf',
    labelTier: 'landmark',
    summary:
      'Twin southern territories pairing the stepped Pacific-myth ziggurats of Mu with the glowing emerald cavern sanctuary of Agartha recessed into outer volcanic crags.',
    lore:
      'Mu emerged in 19th-century speculative history as a sunken Pacific empire, while Agartha entered esoteric tradition as an illuminated subterranean realm accessed through polar apertures.',
    camDist: 9.2,
    camHeight: 4.5,
    camAzOffsetDeg: 8,
    tags: ['Ziggurats', 'Hollow Earth', 'Emerald Aperture'],
    showLabel: true,
  },
  {
    id: 'shambhala-eldorado',
    name: 'Shambhala & El Dorado',
    shortLabel: 'SHAMBHALA',
    subtitle: 'Outer lotus citadel & golden basin',
    group: 'tartaria',
    category: 'Second Dome · Mythic Enclaves',
    angleDeg: 118,
    radiusScene: 23.0,
    elevationY: 2.3,
    maxElevM: 8800,
    accentColor: '#fde047',
    labelTier: 'landmark',
    summary:
      'Ringed Himalayan-inspired peaks cradling the serene lotus pavilion of Shambhala in the southeast, mirrored closer to the ice wall by the sunlit golden basin of El Dorado.',
    lore:
      'Tibetan tradition speaks of Shambhala as a hidden mountain kingdom of enlightenment, seamlessly joined in outer-ring fantasy cartography with legendary cities of gold across the warm lagoons.',
    camDist: 8.6,
    camHeight: 4.4,
    camAzOffsetDeg: -10,
    tags: ['Lotus Citadel', 'High Peaks', 'Golden Basin'],
    showLabel: true,
  },
  {
    id: 'thule',
    name: 'Ultima Thule',
    shortLabel: 'THULE',
    subtitle: 'Northern frost isle & runic watch',
    group: 'primeval',
    category: 'Second Dome · Arctic Myth',
    angleDeg: 348,
    radiusScene: 15.6,
    elevationY: 1.5,
    maxElevM: 4200,
    accentColor: '#bae6fd',
    labelTier: 'landmark',
    summary:
      'A crisp glacial-blue island guarding the northern strait between Lemuria and Kether’s white towers.',
    lore:
      'Mentioned by ancient Greek explorer Pytheas as the farthest known northern land, Ultima Thule marks the frostbound threshold leading directly toward the Crown towers of Kether.',
    camDist: 7.5,
    camHeight: 3.6,
    camAzOffsetDeg: 18,
    tags: ['Northern Isle', 'Runic Beacon', 'Pytheas Lore'],
    showLabel: true,
  },
  {
    id: 'kether',
    name: 'Kether & The Twin White Towers',
    shortLabel: 'KETHER',
    subtitle: 'Two distinctive white crown towers',
    group: 'boundary',
    category: 'Second Dome · Crown Sanctuary',
    angleDeg: 0,
    radiusScene: 22.8,
    elevationY: 4.6,
    maxElevM: 15000,
    accentColor: '#f8fafc',
    labelTier: 'major',
    summary:
      'Crowning the true northern azimuth of the outer ring, two monumental fluted alabaster towers trimmed in pale gold flank a floating luminous aerial arch.',
    lore:
      'Derived from Kabbalistic mysticism where Kether ("The Crown") is the highest sephirah of divine emanation, these twin white spires act as the celestial compass point overlooking the Absolute Zero threshold.',
    camDist: 10.2,
    camHeight: 5.0,
    camAzOffsetDeg: 18,
    tags: ['Twin White Towers', 'Crown Sephirah', 'Alabaster Spires'],
    showLabel: true,
  },
  {
    id: 'absolute-zero-neshama',
    name: 'Absolute Zero Line & Neshamá Transit',
    shortLabel: 'NESHAMÁ TRANSIT',
    subtitle: 'Soul river beyond Absolute Zero',
    group: 'boundary',
    category: 'Outer Perimeter · Thermal & Soul Rim',
    angleDeg: 18,
    radiusScene: 27.6,
    elevationY: 2.0,
    maxElevM: 16000,
    accentColor: '#93c5fd',
    labelTier: 'boundary',
    summary:
      'A crystalline frost-and-plasma barrier encircling the entire Second Dome at the Absolute Zero Line, ringed by the flowing river of luminous souls of the Neshamá Transit.',
    lore:
      'Blending Kabbalistic teaching of Neshamá (the higher luminous soul) with outer-perimeter flat-world mythos, the Neshamá Transit visualizes a serene helical stream of pearlescent, gold, and glacial-blue soul-lights ascending toward the outer firmament.',
    camDist: 14.5,
    camHeight: 7.5,
    camAzOffsetDeg: 0,
    tags: ['Absolute Zero', 'Soul Journey', 'Aurora River', 'Second Dome Rim'],
    showLabel: true,
  },
];

export interface LandsBeyondLabelDef {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  tier: 'major' | 'landmark' | 'boundary';
  accentColor: string;
}

export function getLandsBeyondLabels(): LandsBeyondLabelDef[] {
  const labels: LandsBeyondLabelDef[] = [];
  for (const feat of LANDS_BEYOND_FEATURES) {
    if (!feat.showLabel) continue;
    const rad = (feat.angleDeg * Math.PI) / 180;
    labels.push({
      id: `lb-${feat.id}`,
      text: feat.shortLabel,
      x: Math.sin(rad) * feat.radiusScene,
      y: feat.elevationY,
      z: -Math.cos(rad) * feat.radiusScene,
      tier: feat.labelTier,
      accentColor: feat.accentColor,
    });
  }
  // Extra ring label for the Absolute Zero Line opposite Neshamá Transit
  const azRad = (180 * Math.PI) / 180;
  labels.push({
    id: 'lb-abs-zero-south',
    text: 'ABSOLUTE ZERO LINE',
    x: Math.sin(azRad) * OUTER_WORLD_CONFIG.absoluteZeroR,
    y: 1.45,
    z: -Math.cos(azRad) * OUTER_WORLD_CONFIG.absoluteZeroR,
    tier: 'boundary',
    accentColor: '#7dd3fc',
  });
  return labels;
}
