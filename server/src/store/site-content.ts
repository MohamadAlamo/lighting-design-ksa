/**
 * The parts of the main website that staff change in the admin panel: gallery, projects, collections and
 * the current collection. Imported by the API (validation, first fill) and by the website (types and a
 * built-in copy to show when the server cannot be reached).
 */
import { z } from 'zod';

export const SITE_KINDS = ['gallery', 'project', 'family', 'piece', 'text'] as const;
export type SiteKind = (typeof SITE_KINDS)[number];
export const GALLERY_CATS = ['chand', 'pendant', 'wall', 'lamp'] as const;
export const GALLERY_MATS = ['crystal', 'alab', 'brass', 'steel'] as const;
export type GalleryCat = (typeof GALLERY_CATS)[number];
export type GalleryMat = (typeof GALLERY_MATS)[number];

/** How many can show at once: the home page is drawn for these numbers. The rest wait, hidden. */
export const SITE_MAX: Record<SiteKind, number> = { gallery: 300, project: 8, family: 5, piece: 8, text: 1 };
/** These are always there: they can be changed and moved, not added, hidden or deleted. */
export const SITE_FIXED: readonly SiteKind[] = ['family', 'text'];
export const SITE_BIN_DAYS = 30;
export const MAX_PROJECT_PHOTOS = 10;

/** The main website is in English only. */
const en = (max: number, min = 0) =>
  z.string().trim().min(min, 'required').max(max, 'too_long').refine((s) => !/[\u0600-\u06FF]/.test(s), 'english');

const image = z.object({
  src: z.string().regex(/^\/(uploads\/site\/[a-f0-9]{32}\.jpg|assets\/(gallery|projects|collections|pieces)\/[\w-]+\.jpg)$/),
  w: z.number().int().min(1).max(20000),
  h: z.number().int().min(1).max(20000),
});
export type SiteImage = z.infer<typeof image>;
const focus = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) });
const one = z.array(image).length(1, 'photo');

/** Every kind has the same frame (title, photos, which point of the photo stays in view) and its own `data`. */
export const SITE_INPUT = {
  gallery: z.object({ title: en(60, 2), images: one, focus: focus.optional(), data: z.object({ cat: z.enum(GALLERY_CATS), mat: z.enum(GALLERY_MATS) }) }),
  project: z.object({
    title: en(60, 2),
    images: z.array(image).min(1, 'photo').max(MAX_PROJECT_PHOTOS, 'too_many'), // the first is the cover
    focus: focus.optional(),
    data: z.object({ type: en(40, 2), loc: en(60, 2), year: z.string().trim().regex(/^((19|20)\d{2})?$/, 'year'), scope: en(80), fin: en(80), desc: en(400) }),
  }),
  family: z.object({ title: en(30, 2), images: one, focus: focus.optional(), data: z.object({ text: en(110), cat: z.enum(GALLERY_CATS) }) }),
  piece: z.object({ title: en(30, 2), images: one, focus: focus.optional(), data: z.object({ label: en(30, 2), spec: en(60) }) }),
  text: z.object({ title: en(40), images: z.array(image).length(0), focus: focus.optional(), data: z.object({ text: en(260, 2) }) }),
} as const;
export type SiteInput<K extends SiteKind = SiteKind> = z.infer<(typeof SITE_INPUT)[K]>;

interface Base { id: string; title: string; images: SiteImage[]; focus: { x: number; y: number } }
export type SiteGallery = Base & { data: SiteInput<'gallery'>['data'] };
export type SiteProject = Base & { data: SiteInput<'project'>['data'] };
export type SiteFamily = Base & { data: SiteInput<'family'>['data'] };
export type SitePiece = Base & { data: SiteInput<'piece'>['data'] };
/** What the website reads. */
export interface SiteContent { gallery: SiteGallery[]; projects: SiteProject[]; families: SiteFamily[]; pieces: SitePiece[]; collectionsText: string }
/** What the admin panel reads. */
export type SiteItemView = Base & { kind: SiteKind; hidden: boolean; data: Record<string, string>; updatedAt?: string; updatedBy?: string; deletedAt?: string; deletedBy?: string };

// ---------- what the website showed before the admin panel could change it ----------
type Seed = { id: string; kind: SiteKind; title: string; images: SiteImage[]; focus: { x: number; y: number }; data: Record<string, string> };
const mid = { x: 50, y: 50 };
const pic = (path: string, w: number, h: number): SiteImage => ({ src: `/assets/${path}.jpg`, w, h });
const G: Record<string, [number, number]> = {
  '01': [1500, 1500], '02': [1500, 1500], '03': [1500, 1500], '04': [1280, 853], '05': [1280, 852], '06': [960, 1280], '07': [960, 1280], '08': [960, 1280], '09': [899, 1600], '10': [1019, 1280], '11': [3024, 3024],
  '12': [800, 800], '13': [1600, 1083], '14': [800, 800], '15': [901, 1600], '16': [1280, 1280], '17': [1024, 1280], '18': [1280, 852], '19': [769, 1280], '20': [1280, 960], '21': [852, 1280], '22': [1280, 1048],
};
const g = (n: string) => pic(`gallery/${n}`, ...G[n]!);
const photo = (n: string, cat: GalleryCat, mat: GalleryMat, title: string): Seed => ({ id: `gallery-${n}`, kind: 'gallery', title, images: [g(n)], focus: mid, data: { cat, mat } });
const project = (file: string, title: string, more: string[], data: SiteInput<'project'>['data'], y = 50): Seed =>
  ({ id: `project-${file}`, kind: 'project', title, images: [pic(`projects/${file}`, 1600, 900), ...more.map(g)], focus: { x: 50, y }, data });
const family = (file: string, title: string, cat: GalleryCat, text: string, img = pic(`collections/${file}`, 1280, 800)): Seed => ({ id: `family-${file}`, kind: 'family', title, images: [img], focus: mid, data: { cat, text } });
const piece = (img: SiteImage, title: string, label: string, spec: string, x = 50, y = 50): Seed => ({ id: `piece-${title.toLowerCase()}`, kind: 'piece', title, images: [img], focus: { x, y }, data: { label, spec } });

export const SITE_SEED: Seed[] = [
  photo('09', 'pendant', 'crystal', 'The bedside drop'),
  photo('04', 'pendant', 'brass', 'The gold leaf'),
  photo('06', 'wall', 'alab', 'Alabaster blade'),
  photo('13', 'chand', 'alab', 'The alabaster river'),
  photo('08', 'wall', 'crystal', 'Frosted panels'),
  photo('20', 'lamp', 'steel', 'The desk pair'),
  photo('15', 'chand', 'alab', 'The great hall ring'),
  photo('19', 'lamp', 'steel', 'The reading tree'),
  photo('05', 'pendant', 'brass', 'Leaf in gold'),
  photo('07', 'wall', 'alab', 'The entrance blade'),
  photo('22', 'lamp', 'steel', 'The study lamp'),
  photo('21', 'lamp', 'steel', 'The evening pair'),
  photo('12', 'chand', 'alab', 'Alabaster beams'),
  photo('18', 'lamp', 'steel', 'The arc'),
  photo('01', 'pendant', 'brass', 'Marasi leaves'),
  photo('14', 'chand', 'alab', 'The triple ring'),
  photo('11', 'wall', 'brass', 'The olive branch'),
  photo('02', 'pendant', 'brass', 'Marasi canopy'),
  photo('17', 'lamp', 'brass', 'The laurel lamp'),
  photo('03', 'pendant', 'crystal', 'The ice curtain'),
  photo('10', 'lamp', 'steel', 'The night ring'),
  photo('16', 'chand', 'crystal', 'The glacier'),

  project('01-marasi', 'Suspended Leaf Cluster', ['04', '13'], { type: 'Restaurant', loc: 'Marasi, Al Khobar', year: '2024', scope: 'Design, casting & installation', fin: 'Amber & clear glass, brass', desc: 'A cloud of hand-blown glass leaves suspended over the dining room — drawn around the ceiling line so the cluster reads as one continuous drift of light.' }),
  project('02-crystal-cascade', 'Crystal Cascade', ['09', '15'], { type: 'Private residence', loc: 'Riyadh', year: '2023', scope: 'Bespoke stairwell chandelier', fin: 'Cut crystal, polished steel', desc: 'A seven-metre fall of crystal drops through the stair void — each tier sized to the turn of the stair, lit from the crown so every drop carries light downward.' }),
  project('03-alabaster-lattice', 'Alabaster Lattice', ['06', '20'], { type: 'Hospitality', loc: 'Riyadh', year: '2023', scope: 'Ceiling feature & wall lights', fin: 'Honed alabaster, aged brass', desc: 'Backlit alabaster carved into an interlocking lattice — stone thin enough to glow, warming the lobby without a single visible fixture.' }),
  project('04-rings-of-light', 'Rings of Light', ['05', '18'], { type: 'Majlis', loc: 'Al Bandariyah, Al Khobar', year: '2022', scope: 'Layered ring chandelier', fin: 'Brass, frosted glass', desc: 'Concentric brass rings hung at three heights over the majlis — dimmable from full evening glow to a low, candle-warm ring for late gatherings.' }, 30),
  project('05-gallery-of-glass', 'Gallery of Glass', ['07', '17'], { type: 'Family living', loc: 'Al Khobar', year: '2024', scope: 'Living & dining suite', fin: 'Clear & smoked glass', desc: 'A family of pieces across the open plan — pendants over the table, a sculptural floor lamp by the window — one glass language holding the rooms together.' }),
  project('06-entrance-alabaster', 'Entrance in Alabaster', ['19', '21'], { type: 'Private residence', loc: 'Al Khobar', year: '2022', scope: 'Entry sconces & console piece', fin: 'Alabaster, bronze', desc: 'Paired sconces in carved alabaster flanking the entry — the first light guests meet, tuned warm so the stone glows from within.' }),

  family('chandeliers', 'Chandeliers', 'chand', 'Statement pieces for stairwells, halls, and double-height rooms.'),
  family('pendants', 'Pendants', 'pendant', 'One light or a small cluster, hung low over a table or beside a bed.', g('04')),
  family('wall-lights', 'Wall lights', 'wall', 'Sconces in alabaster and brass that wash a wall in warm light.'),
  family('floor-lamps', 'Floor lamps', 'lamp', 'Sculptural standing light for a reading corner or an entrance.'),
  family('table-lamps', 'Table lamps', 'lamp', 'Smaller pieces that carry the same hand and the same glow.'),

  piece(pic('pieces/veil', 1000, 677), 'Veil', 'Chandelier', 'Alabaster & brass · L 190 cm', 50, 40),
  piece(pic('pieces/lunar', 900, 1200), 'Lunar', 'Wall light', 'Backlit alabaster · Ø 38 cm'),
  piece(pic('pieces/halo', 1000, 666), 'Halo', 'Floor lamp', 'Blackened steel · H 205 cm', 40, 40),
  piece(pic('pieces/hearth', 900, 900), 'Hearth', 'Table lamp', 'Ceramic & brass · H 64 cm', 50, 60),
  piece(g('09'), 'Quill', 'Wall light', 'Alabaster & brass · H 61 cm', 0, 0),
  piece(pic('pieces/torch', 900, 900), 'Torch', 'Wall light', 'Aged brass & linen · H 78 cm'),
  piece(pic('pieces/duet', 900, 900), 'Duet', 'Wall light', 'Brass · black shades · H 92 cm', 50, 40),
  piece(pic('pieces/focus', 1000, 819), 'Focus', 'Desk lamp', 'Polished brass · H 42 cm', 35, 50),

  { id: 'text-collections', kind: 'text', title: 'Collections', images: [], focus: mid, data: { text: 'Five families — chandeliers, pendants, wall, floor and table. Every piece is drawn, cast and finished by hand in the Khobar atelier.' } },
];

/** These were stored as chandeliers before pendant lights had their own type. */
export const NOW_PENDANT = SITE_SEED.filter((s) => s.kind === 'gallery' && s.data.cat === 'pendant').map((s) => s.id);

export const COLLECTIONS_TEXT_BEFORE = 'Four families — chandeliers, wall, floor and table. Every piece is drawn, cast and finished by hand in the Khobar atelier.';

/** Puts a flat, ordered list of items into the shape the website reads. */
export function toContent(items: (Base & { kind: SiteKind; data: unknown })[]): SiteContent {
  const of = <T>(kind: SiteKind) => items.filter((x) => x.kind === kind).slice(0, SITE_MAX[kind]).map(({ id, title, images, focus: f, data }) => ({ id, title, images, focus: f, data })) as T[];
  return {
    gallery: of<SiteGallery>('gallery'), projects: of<SiteProject>('project'), families: of<SiteFamily>('family'), pieces: of<SitePiece>('piece'),
    collectionsText: (items.find((x) => x.kind === 'text')?.data as { text?: string } | undefined)?.text ?? '',
  };
}
export const DEFAULT_CONTENT: SiteContent = toContent(SITE_SEED);
