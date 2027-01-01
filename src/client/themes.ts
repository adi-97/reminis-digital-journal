import { KINDS } from '../shared/goals'
import { MAIN_JOURNAL, type Journal } from '../shared/types'

export type PaperStyle = 'ruled' | 'dots' | 'grid' | 'plain' | 'music'

/** The shape of the whole book, styled in looks.css. Themes without one are classic. */
export type Look = 'classic' | 'cartoon' | 'retro' | 'notebook' | 'planner'

/** Where the panels and navigation go, arranged in layout.css. */
export type Layout = 'book' | 'page' | 'cards' | 'windows' | 'planner'

export const LAYOUTS: Record<Layout, string> = {
  book: 'Open book',
  page: 'Full page',
  cards: 'Cards',
  windows: 'Windows',
  planner: 'Planner'
}

/** Lora and Caveat come with the app. The rest are on most computers, with a close stand-in where they are not. */
export const FONTS = {
  lora: { name: 'Lora', css: "'Lora', Georgia, serif" },
  georgia: { name: 'Georgia', css: "Georgia, 'Times New Roman', serif" },
  palatino: { name: 'Palatino', css: "'Palatino Linotype', Palatino, 'Book Antiqua', serif" },
  sans: { name: 'Clean sans', css: "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif" },
  candara: { name: 'Candara', css: "Candara, Optima, 'Gill Sans', sans-serif" },
  trebuchet: { name: 'Trebuchet', css: "'Trebuchet MS', 'Lucida Grande', sans-serif" },
  tahoma: { name: 'Tahoma', css: 'Tahoma, Verdana, Geneva, sans-serif' },
  narrow: { name: 'Road sign', css: "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', sans-serif" },
  poster: { name: 'Poster', css: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" },
  caveat: { name: 'Caveat', css: "'Caveat', cursive" },
  ink: { name: 'Felt pen', css: "'Ink Free', 'Bradley Hand', 'Marker Felt', 'Caveat', cursive" },
  print: { name: 'Neat hand', css: "'Segoe Print', 'Chalkboard SE', 'Comic Sans MS', cursive", wide: true },
  script: { name: 'Joined-up', css: "'Segoe Script', 'Snell Roundhand', 'Brush Script MT', cursive", wide: true },
  gabriola: { name: 'Storybook', css: "Gabriola, 'Apple Chancery', 'Palatino Linotype', cursive" },
  comic: { name: 'Comic', css: "'Comic Sans MS', 'Chalkboard SE', cursive" },
  typed: { name: 'Typewriter', css: "'Courier New', Courier, monospace", wide: true },
  mono: { name: 'Terminal', css: "'Cascadia Code', Consolas, 'Courier New', monospace", wide: true }
} satisfies Record<string, { name: string; css: string; wide?: boolean }>
export type FontId = keyof typeof FONTS

export interface Theme {
  id: string
  name: string
  mood: string
  look?: Look
  layout: Layout
  dark?: boolean
  desk: [string, string]
  /** Extra CSS background layers drawn over the desk colours. */
  scene?: string
  paper: string
  ink: string
  heading: string
  cover: string
  /** Lettering on the cover. */
  foil: string
  accent: string
  style: PaperStyle
  /** Small things that drift across the desk. The first is also the cover emblem. */
  motifs: string[]
  drift: 'fall' | 'rise' | 'twinkle'
  /** Lettering for dates and headings, and for everything else. */
  hand: FontId
  body: FontId
}

const glow = (at: string, color: string, size = '45%'): string => `radial-gradient(circle at ${at}, ${color}, transparent ${size})`

export const THEMES: Theme[] = [
  { id: 'rose', name: 'Dried Roses', mood: 'Pressed flowers and quiet afternoons', desk: ['#dfd3c5', '#c9b8a5'], scene: glow('20% 15%', 'rgba(255,250,240,.55)', '55%'), paper: '#faf4ea', ink: '#2f2622', heading: '#5d3640', cover: '#5d3640', foil: '#d9bf9c', accent: '#c79a9a', style: 'ruled', motifs: ['🥀', '🍃'], drift: 'fall', layout: 'book', hand: 'caveat', body: 'lora' },
  { id: 'midnight', name: 'Midnight Observatory', mood: 'Notes written between the stars', dark: true, desk: ['#0b1030', '#1b1440'], scene: [glow('15% 20%', '#fff 0 1px', '2px'), glow('75% 12%', '#fff 0 1px', '2px'), glow('88% 60%', '#cfe0ff 0 1px', '2px'), glow('75% 25%', 'rgba(120,100,220,.45)'), glow('20% 85%', 'rgba(40,110,190,.4)')].join(','), paper: '#171b38', ink: '#e8e9fb', heading: '#c9c4ff', cover: '#252a63', foil: '#f3d98b', accent: '#8f8be0', style: 'dots', motifs: ['🌙', '✨', '⭐'], drift: 'twinkle', layout: 'book', hand: 'script', body: 'palatino' },
  { id: 'sakura', name: 'Sakura Rain', mood: 'Petals on a slow train home', desk: ['#fde3ea', '#f3bfd0'], scene: glow('80% 10%', 'rgba(255,255,255,.8)'), paper: '#fff8fa', ink: '#40262f', heading: '#96324f', cover: '#96324f', foil: '#ffe3ea', accent: '#e796ae', style: 'plain', motifs: ['🌸', '🌸', '🎀'], drift: 'fall', layout: 'page', hand: 'ink', body: 'candara' },
  { id: 'ocean', name: 'Deep Sea Log', mood: 'A captain’s book, far below the waves', dark: true, desk: ['#0e5a78', '#04182c'], scene: 'repeating-linear-gradient(100deg, rgba(190,240,255,.07) 0 40px, transparent 40px 130px)', paper: '#0d2b3d', ink: '#e0f4f7', heading: '#8fe0e0', cover: '#0b4a5e', foil: '#ffd9a0', accent: '#45a9b5', style: 'ruled', motifs: ['🐙', '🫧', '🐠', '🫧'], drift: 'rise', layout: 'book', hand: 'gabriola', body: 'georgia' },
  { id: 'forest', name: 'Mossy Cabin', mood: 'Rain on the roof, tea on the stove', desk: ['#8ba17c', '#4d6348'], scene: glow('25% 10%', 'rgba(255,246,196,.5)', '50%'), paper: '#f6f4e6', ink: '#26301f', heading: '#35502f', cover: '#2f4a2c', foil: '#e6d39a', accent: '#8fac74', style: 'ruled', motifs: ['🍄', '🌿', '🍃'], drift: 'fall', layout: 'book', hand: 'print', body: 'lora' },
  { id: 'autumn', name: 'Maple Letters', mood: 'Woodsmoke, wool and falling leaves', desk: ['#e9b872', '#a8532d'], scene: glow('70% 15%', 'rgba(255,233,170,.65)', '50%'), paper: '#fdf3e1', ink: '#38220f', heading: '#8a3a16', cover: '#7c3216', foil: '#ffd897', accent: '#dc8f54', style: 'ruled', motifs: ['🍁', '🍂', '🌰'], drift: 'fall', layout: 'book', hand: 'caveat', body: 'palatino' },
  { id: 'aurora', name: 'Northern Lights', mood: 'Green fire over a frozen lake', dark: true, desk: ['#061a26', '#0e2c3c'], scene: 'linear-gradient(115deg, transparent 20%, rgba(70,240,170,.38) 38%, transparent 52%), linear-gradient(100deg, transparent 45%, rgba(165,100,240,.38) 64%, transparent 80%)', paper: '#10262d', ink: '#e2f6ee', heading: '#8df0c4', cover: '#14504e', foil: '#c9ffe4', accent: '#52b996', style: 'dots', motifs: ['❄️', '✨', '❄️'], drift: 'fall', layout: 'page', hand: 'narrow', body: 'sans' },
  { id: 'arcade', name: 'Neon Arcade', mood: 'Insert coin to continue the day', dark: true, desk: ['#1a0633', '#090214'], scene: 'repeating-linear-gradient(0deg, rgba(255,60,200,.16) 0 1px, transparent 1px 44px), repeating-linear-gradient(90deg, rgba(60,220,255,.16) 0 1px, transparent 1px 44px)', paper: '#160c28', ink: '#eee6ff', heading: '#ff8be0', cover: '#4b1178', foil: '#6ff5ff', accent: '#c44fd8', style: 'grid', motifs: ['👾', '🕹️', '💎'], drift: 'twinkle', layout: 'windows', hand: 'mono', body: 'mono' },
  { id: 'treasure', name: 'Treasure Map', mood: 'Every page is an island', desk: ['#3d7f86', '#1f4c57'], scene: 'repeating-radial-gradient(ellipse at 50% 120%, rgba(255,255,255,.1) 0 2px, transparent 2px 46px)', paper: '#f0ddb2', ink: '#301f0b', heading: '#6d3713', cover: '#5b3314', foil: '#f2cd76', accent: '#c48a45', style: 'plain', motifs: ['🧭', '🦜', '⚓'], drift: 'rise', layout: 'book', hand: 'gabriola', body: 'palatino' },
  { id: 'blueprint', name: 'Inventor’s Blueprint', mood: 'Draft the day, then build it', dark: true, desk: ['#123a78', '#0a2452'], scene: 'repeating-linear-gradient(0deg, rgba(255,255,255,.09) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, rgba(255,255,255,.09) 0 1px, transparent 1px 28px)', paper: '#133d7c', ink: '#f0f6ff', heading: '#d3e5ff', cover: '#0c2a5c', foil: '#ffffff', accent: '#78a6e6', style: 'grid', motifs: ['⚙️', '📐', '💡'], drift: 'twinkle', layout: 'cards', hand: 'mono', body: 'mono' },
  { id: 'candy', name: 'Candy Shop', mood: 'Sprinkles on everything', desk: ['#ffd6ec', '#bfe8ff'], scene: 'repeating-linear-gradient(45deg, rgba(255,255,255,.5) 0 22px, transparent 22px 44px)', paper: '#fffafd', ink: '#3a2447', heading: '#a62a78', cover: '#a62a78', foil: '#fff3b8', accent: '#f08fc4', style: 'dots', motifs: ['🍭', '🍬', '🧁'], drift: 'fall', layout: 'cards', hand: 'comic', body: 'trebuchet' },
  { id: 'matcha', name: 'Matcha Café', mood: 'One warm cup, one honest page', desk: ['#dfe5c8', '#b4c193'], paper: '#fbfaf0', ink: '#2c321f', heading: '#4c5f2a', cover: '#4a5c2b', foil: '#f2ecc9', accent: '#a7ba79', style: 'dots', motifs: ['🍵', '🍡', '🌱'], drift: 'rise', layout: 'page', hand: 'ink', body: 'lora' },
  { id: 'noir', name: 'Detective Noir', mood: 'The rain hadn’t stopped since Tuesday', dark: true, desk: ['#2b2b2e', '#0d0d0f'], scene: 'repeating-linear-gradient(8deg, rgba(0,0,0,.45) 0 26px, rgba(255,235,190,.1) 26px 40px)', paper: '#1e1e20', ink: '#ece8df', heading: '#e8c987', cover: '#33201f', foil: '#e8c987', accent: '#9a7c5a', style: 'ruled', motifs: ['🕵️', '🌧️', '🔍'], drift: 'fall', layout: 'page', hand: 'typed', body: 'typed' },
  { id: 'lavender', name: 'Lavender Field', mood: 'Bees, dusk and a deep breath', desk: ['#e3d8f5', '#a995d1'], scene: glow('50% 0%', 'rgba(255,225,200,.75)', '55%'), paper: '#fbf8ff', ink: '#2e2640', heading: '#57408a', cover: '#54407f', foil: '#eee0ff', accent: '#b29ade', style: 'ruled', motifs: ['🪻', '🐝', '🦋'], drift: 'rise', layout: 'book', hand: 'script', body: 'georgia' },
  { id: 'sunset', name: 'Desert Sunset', mood: 'Long shadows, warm stones', desk: ['#f7a072', '#8e3f78'], scene: glow('50% 78%', 'rgba(255,232,150,.9) 0 9%, rgba(255,190,110,.4) 10%', '46%'), paper: '#fff4ea', ink: '#3c1f2b', heading: '#96354a', cover: '#7b2a4f', foil: '#ffd59a', accent: '#ef9a7d', style: 'plain', motifs: ['🌵', '🌞', '🦎'], drift: 'twinkle', layout: 'cards', hand: 'narrow', body: 'candara' },
  { id: 'cosmos', name: 'Space Station', mood: 'Mission log, day unknown', dark: true, desk: ['#12081f', '#000006'], scene: [glow('78% 24%', 'rgba(255,120,90,.55) 0 8%, rgba(160,50,110,.3) 9%', '32%'), glow('18% 70%', 'rgba(60,90,220,.4)')].join(','), paper: '#15141f', ink: '#ececf5', heading: '#ffb59a', cover: '#3b1d4e', foil: '#ffc9a8', accent: '#a0658f', style: 'grid', motifs: ['🚀', '🪐', '⭐', '🛸'], drift: 'twinkle', layout: 'windows', hand: 'narrow', body: 'sans' },
  { id: 'gingham', name: 'Strawberry Picnic', mood: 'Jam, sunshine and grass stains', desk: ['#fff5f2', '#ffe3de'], scene: 'repeating-linear-gradient(0deg, rgba(214,60,70,.28) 0 30px, transparent 30px 60px), repeating-linear-gradient(90deg, rgba(214,60,70,.28) 0 30px, transparent 30px 60px)', paper: '#fffaf3', ink: '#3b2020', heading: '#a3262f', cover: '#a3262f', foil: '#fff0c9', accent: '#e98a88', style: 'ruled', motifs: ['🍓', '🧺', '🌼'], drift: 'fall', layout: 'cards', hand: 'print', body: 'georgia' },
  { id: 'wizard', name: 'Wizard’s Grimoire', mood: 'Spells, slip-ups and small wonders', dark: true, desk: ['#2b1b3d', '#120a1d'], scene: [glow('22% 30%', 'rgba(255,170,60,.38)', '30%'), glow('82% 65%', 'rgba(255,150,50,.3)', '28%')].join(','), paper: '#2a2030', ink: '#f3e8d6', heading: '#f0c674', cover: '#45205a', foil: '#f0c674', accent: '#9c6bb5', style: 'plain', motifs: ['🔮', '🕯️', '📜', '✨'], drift: 'rise', layout: 'book', hand: 'gabriola', body: 'palatino' },
  { id: 'music', name: 'Jazz Notebook', mood: 'Improvise. Nobody is grading this', desk: ['#a46a3c', '#4c2716'], scene: 'repeating-linear-gradient(92deg, rgba(0,0,0,.14) 0 3px, transparent 3px 19px)', paper: '#fbf3df', ink: '#2b1d14', heading: '#6f2f1b', cover: '#26211f', foil: '#e9b65a', accent: '#cf9355', style: 'music', motifs: ['🎷', '🎵', '🎶'], drift: 'rise', layout: 'page', hand: 'script', body: 'palatino' },
  { id: 'winter', name: 'Snow Globe', mood: 'Shake gently, then write', desk: ['#e3eef7', '#a9c4da'], scene: glow('50% 100%', 'rgba(255,255,255,.95)', '45%'), paper: '#fafdff', ink: '#1f2e3d', heading: '#2a557a', cover: '#274f73', foil: '#eaf6ff', accent: '#8fb6d4', style: 'dots', motifs: ['⛄', '❄️', '❄️'], drift: 'fall', layout: 'cards', hand: 'ink', body: 'sans' },

  // Cartoon look: thick outlines, hard offset shadows, big rounded corners
  { id: 'sunday-comic', name: 'Sunday Comic', mood: 'Pow, bam and a sunny afternoon', look: 'cartoon', desk: ['#ffe156', '#72d5ff'], scene: 'radial-gradient(rgba(40,20,10,.14) 1.5px, transparent 1.6px) 0 0 / 16px 16px', paper: '#fffdf2', ink: '#1c1816', heading: '#b31b1b', cover: '#b31b1b', foil: '#fff3a1', accent: '#f5b800', style: 'dots', motifs: ['💥', '⭐', '💬'], drift: 'twinkle', layout: 'cards', hand: 'comic', body: 'comic' },
  { id: 'bubblegum-monster', name: 'Bubblegum Monster', mood: 'Gooey giggles and silly doodles', look: 'cartoon', desk: ['#ffb3dc', '#c3b1ff'], scene: 'radial-gradient(rgba(90,20,90,.12) 2px, transparent 2.1px) 0 0 / 20px 20px', paper: '#fff9fc', ink: '#2b1636', heading: '#6e2196', cover: '#6e2196', foil: '#d7ffea', accent: '#f062b0', style: 'plain', motifs: ['👾', '🫧', '💖'], drift: 'rise', layout: 'cards', hand: 'print', body: 'trebuchet' },
  { id: 'doodle-ink', name: 'Ink Doodle', mood: 'A chunky black marker and big ideas', look: 'cartoon', desk: ['#f4f4f2', '#e0e0dc'], scene: 'radial-gradient(rgba(20,20,20,.14) 1.4px, transparent 1.5px) 0 0 / 18px 18px', paper: '#ffffff', ink: '#141414', heading: '#141414', cover: '#1c1c1c', foil: '#ffffff', accent: '#757575', style: 'plain', motifs: ['✏️', '⚡', '⭐'], drift: 'twinkle', layout: 'page', hand: 'ink', body: 'comic' },
  { id: 'saturday-cartoons', name: 'Saturday Cartoons', mood: 'Cereal bowls and bright mornings', look: 'cartoon', desk: ['#9be7c4', '#85c8ff'], scene: 'radial-gradient(rgba(15,45,70,.1) 1.8px, transparent 1.9px) 0 0 / 22px 22px', paper: '#fffef7', ink: '#14263b', heading: '#0d5e66', cover: '#0d5e66', foil: '#fff3ad', accent: '#ff9b42', style: 'ruled', motifs: ['🌞', '🥣', '🎈'], drift: 'rise', layout: 'cards', hand: 'comic', body: 'trebuchet' },

  // Retro look: each theme is a different era
  { id: 'retro-90s', name: '90s Desktop', mood: 'Bevelled windows and dial-up hum', look: 'retro', desk: ['#008080', '#005c5c'], paper: '#f2f2f2', ink: '#111111', heading: '#000080', cover: '#000080', foil: '#ffffff', accent: '#808080', style: 'plain', motifs: [], drift: 'twinkle', layout: 'windows', hand: 'tahoma', body: 'tahoma' },
  { id: 'retro-70s', name: '70s Poster', mood: 'Warm stripes, corduroy and big curves', look: 'retro', desk: ['#e3a73b', '#c25b2a'], scene: 'repeating-linear-gradient(125deg, rgba(255,240,200,.22) 0 28px, rgba(160,55,20,.12) 28px 56px)', paper: '#fdf4e3', ink: '#2e1c12', heading: '#8a3314', cover: '#7d2e12', foil: '#ffebc2', accent: '#d98c2b', style: 'ruled', motifs: [], drift: 'twinkle', layout: 'cards', hand: 'poster', body: 'georgia' },
  { id: 'retro-terminal', name: 'Amber Terminal', mood: 'Glowing phosphor and late-night logs', look: 'retro', dark: true, desk: ['#0d0a04', '#050402'], scene: 'repeating-linear-gradient(0deg, rgba(255,180,50,.06) 0 1px, transparent 1px 4px)', paper: '#141008', ink: '#ffc257', heading: '#ffd68a', cover: '#332204', foil: '#ffd68a', accent: '#d48d24', style: 'plain', motifs: [], drift: 'twinkle', layout: 'page', hand: 'mono', body: 'mono' },
  { id: 'retro-cassette', name: '80s Cassette', mood: 'Mixtapes, chrome and side B memories', look: 'retro', desk: ['#2d2b4e', '#1a1930'], scene: 'repeating-linear-gradient(-45deg, rgba(255,120,170,.12) 0 16px, transparent 16px 32px)', paper: '#f7f5f0', ink: '#1d1c29', heading: '#7a205c', cover: '#3b204d', foil: '#ffd4ec', accent: '#e0538b', style: 'ruled', motifs: [], drift: 'twinkle', layout: 'windows', hand: 'narrow', body: 'sans' },

  // Notebook look: calm, everyday spiral/punched notebook, no floating emoji
  { id: 'nb-exercise', name: 'Exercise Book', mood: 'Ruled pages and a tidy margin', look: 'notebook', desk: ['#d8d1c7', '#c4bbb0'], paper: '#fcfcfb', ink: '#1e2530', heading: '#1f456e', cover: '#1f456e', foil: '#f4f7fb', accent: '#6d94ba', style: 'ruled', motifs: [], drift: 'twinkle', layout: 'page', hand: 'ink', body: 'sans' },
  { id: 'nb-legal', name: 'Yellow Legal Pad', mood: 'Quick lists and rough first drafts', look: 'notebook', desk: ['#cfc4b4', '#b8ab9a'], paper: '#fff7c2', ink: '#26231a', heading: '#4f3a14', cover: '#3d3324', foil: '#fff4cf', accent: '#b89f54', style: 'ruled', motifs: [], drift: 'twinkle', layout: 'page', hand: 'print', body: 'georgia' },
  { id: 'nb-kraft', name: 'Kraft Sketchbook', mood: 'Unbleached paper, calm and sturdy', look: 'notebook', desk: ['#cfc6bb', '#bab0a4'], paper: '#eee0c9', ink: '#2c2118', heading: '#543822', cover: '#523823', foil: '#f5e8d3', accent: '#a88764', style: 'plain', motifs: [], drift: 'twinkle', layout: 'page', hand: 'typed', body: 'typed' },
  { id: 'nb-dotted', name: 'Dotted Journal', mood: 'Quiet dots and clean layouts', look: 'notebook', desk: ['#d2d4d6', '#bfc2c6'], paper: '#f9f9f7', ink: '#1f2124', heading: '#2f3237', cover: '#232528', foil: '#f0f0ed', accent: '#7e848c', style: 'dots', motifs: [], drift: 'twinkle', layout: 'page', hand: 'caveat', body: 'sans' },

  // Planner look: one page per day with weekday accent header
  { id: 'pl-rose', name: 'Blush Planner', mood: 'Pressed blooms and tidy days', look: 'planner', desk: ['#e8d8d6', '#d6c1be'], paper: '#fffaf7', ink: '#2d2224', heading: '#6e3843', cover: '#6e3843', foil: '#fae9e6', accent: '#c98f96', style: 'ruled', motifs: ['🌸'], drift: 'fall', layout: 'planner', hand: 'script', body: 'georgia' },
  { id: 'pl-aqua', name: 'Aqua Weekly', mood: 'Fresh mornings and clear checklists', look: 'planner', desk: ['#cfe3e1', '#b2cecb'], paper: '#fbfefe', ink: '#1b2d2e', heading: '#1c595e', cover: '#1c595e', foil: '#e4f7f5', accent: '#5aa6ad', style: 'dots', motifs: ['🍃'], drift: 'rise', layout: 'planner', hand: 'ink', body: 'candara' },
  { id: 'pl-navy', name: 'Navy Agenda', mood: 'Sharp tabs and steady weeks', look: 'planner', desk: ['#d1d6df', '#b8c1cf'], paper: '#fcfcfa', ink: '#1c2330', heading: '#1d3254', cover: '#1d3254', foil: '#f2dfb3', accent: '#5d77a1', style: 'grid', motifs: ['✨'], drift: 'twinkle', layout: 'planner', hand: 'narrow', body: 'sans' },
  { id: 'pl-sage', name: 'Sage Deskpad', mood: 'Quiet plans and warm green tea', look: 'planner', desk: ['#d3dccf', '#b9c6b4'], paper: '#fafbf7', ink: '#222b23', heading: '#2f4f38', cover: '#2f4f38', foil: '#eaf2e6', accent: '#759c7d', style: 'ruled', motifs: ['🌿'], drift: 'fall', layout: 'planner', hand: 'caveat', body: 'lora' }
]

export const findTheme = (id: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0]

/** What the writer changed in one theme. Anything left out stays as the theme has it. */
export type Changes = Partial<Pick<Theme, 'layout' | 'hand' | 'style' | 'cover' | 'paper' | 'accent'>> & {
  /** Only the writing. The buttons keep the theme's own lettering. */
  writing?: FontId
  desk?: string
}

export const SIZES = { small: 26, medium: 30, large: 35, huge: 41 }

export interface Personal {
  themeId: string
  /** Kept for each theme, so trying another one loses nothing. */
  changes: Record<string, Changes>
  size: keyof typeof SIZES
  drifting: boolean
}

const KEY = 'journal-theme'
const PERSONAL_KEY = 'journal-style'
const PLAIN: Personal = { themeId: THEMES[0].id, changes: {}, size: 'medium', drifting: true }
export const JOURNAL_NAME = 'Reminis'

/** What a journal is called on its cover. */
export const titleOf = ({ id, name, kind }: Journal): string =>
  name.trim() || (id === MAIN_JOURNAL ? JOURNAL_NAME : KINDS[kind].name)

type Kept = Partial<Personal> & { name?: string; emblem?: string }
const styleKey = (journal: string): string => (journal === MAIN_JOURNAL ? PERSONAL_KEY : `${PERSONAL_KEY}:${journal}`)
const readStyle = (journal: string): Kept => {
  try {
    return (JSON.parse(localStorage.getItem(styleKey(journal)) ?? '{}') ?? {}) as Kept
  } catch {
    return {}
  }
}

const KIND_THEMES = { fitness: 'sunday-comic', diet: 'gingham', study: 'nb-exercise', goals: 'pl-sage' }
/** A new journal looks different from the others before anyone has chosen a theme for it. */
function firstTheme({ id, kind }: Journal): string | null {
  if (id === MAIN_JOURNAL) return localStorage.getItem(KEY)
  if (kind !== 'diary') return KIND_THEMES[kind]
  const classics = THEMES.filter((t) => !t.look)
  return classics[1 + ([...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % (classics.length - 1))].id
}

/** The style chosen for a journal in this browser. */
export function storedPersonal(journal: Journal): Personal {
  const { name: _name, emblem: _emblem, ...saved } = readStyle(journal.id)
  const all = { ...PLAIN, ...saved, themeId: findTheme(saved.themeId ?? firstTheme(journal)).id }
  return all.size in SIZES ? all : { ...all, size: 'medium' }
}

/** The name and cover picture, from when they were kept with the style in the browser. */
export function oldTitle(): { name: string; emblem: string } | null {
  const { name = '', emblem = '' } = readStyle(MAIN_JOURNAL)
  return name.trim() || emblem ? { name, emblem } : null
}
export function forgetOldTitle(): void {
  const { name: _name, emblem: _emblem, ...rest } = readStyle(MAIN_JOURNAL)
  localStorage.setItem(PERSONAL_KEY, JSON.stringify(rest))
}

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb
}
const mix = (a: string, share: number, b: string): string => {
  const [from, to] = [rgb(a), rgb(b)]
  return '#' + from.map((v, i) => Math.round(v * share + to[i] * (1 - share)).toString(16).padStart(2, '0')).join('')
}
const light = (hex: string): number => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
/** The nearest shade of a colour that can be read on this background. */
function readable(color: string, on: string): string {
  const end = contrast('#000000', on) > contrast('#ffffff', on) ? '#000000' : '#ffffff'
  for (let share = 1; share > 0; share -= 0.05) {
    const shade = mix(color, share, end)
    if (contrast(shade, on) >= 4.6) return shade
  }
  return end
}

export type Dressed = Theme & { writing: FontId; onCover: string }

/** A theme with the writer's changes. Chosen colours are nudged where words would be hard to read. */
export function dress(theme: Theme, changes: Changes = {}): Dressed {
  const next: Dressed = {
    ...theme,
    layout: changes.layout ?? theme.layout,
    hand: changes.hand ?? theme.hand,
    style: changes.style ?? theme.style,
    accent: changes.accent ?? theme.accent,
    writing: changes.writing ?? theme.body,
    onCover: '#fffaf2'
  }
  if (changes.desk) {
    next.desk = [mix(changes.desk, 0.86, '#ffffff'), mix(changes.desk, 0.86, '#000000')]
    next.scene = undefined
  }
  if (changes.paper) {
    const dark = contrast('#ffffff', changes.paper) > contrast('#000000', changes.paper)
    next.dark = dark
    next.ink = dark === Boolean(theme.dark) ? theme.ink : dark ? '#f4f1ea' : '#241f1c'
    next.paper = changes.paper
    // Mid-tone paper leaves no room for the fainter words, so it moves towards black or white.
    for (let i = 0; i < 40 && contrast(mix(next.ink, 0.68, next.paper), next.paper) < 4.6; i++) {
      next.paper = mix(next.paper, 0.93, dark ? '#000000' : '#ffffff')
    }
  }
  if (changes.cover) {
    next.cover = changes.cover
    next.onCover = readable('#fffaf2', next.cover)
    next.foil = readable(theme.foil, next.cover)
  }
  if (changes.cover || changes.paper) next.heading = readable(changes.cover ?? theme.heading, next.paper)
  return next
}

const row = (times: number, less = 0): string => `calc(var(--rule-height) * ${times} - ${less}px)`
const LINES: Record<PaperStyle, [image: string, size: string]> = {
  ruled: [`linear-gradient(to bottom, transparent ${row(1, 1)}, var(--rule-line) ${row(1, 1)})`, `100% ${row(1)}`],
  dots: [`radial-gradient(circle at 50% ${row(1, 1)}, var(--rule-line) 1.3px, transparent 1.8px)`, `20px ${row(1)}`],
  grid: [
    ['bottom', 'right'].map((to) => `linear-gradient(to ${to}, transparent ${row(1, 1)}, var(--rule-line) ${row(1, 1)})`).join(', '),
    `${row(1)} ${row(1)}`
  ],
  plain: ['none', 'auto'],
  // Five lines of a stave, then a gap, over four rows of writing.
  music: [
    `linear-gradient(to bottom, ${[6, 7, 8, 9, 10].map((n) => `transparent ${row(n / 3, 1)}, var(--rule-line) ${row(n / 3, 1)} ${row(n / 3)}, transparent ${row(n / 3)}`).join(', ')})`,
    `100% ${row(4)}`
  ]
}

/** The desk behind everything, as a CSS background. */
export const deskOf = (theme: Theme): string => `${theme.scene ? `${theme.scene}, ` : ''}linear-gradient(155deg, ${theme.desk[0]}, ${theme.desk[1]})`

/** Puts a style on the whole page, and keeps it for a journal if one is named. styles.css works out the rest. */
export function applyPersonal(personal: Personal, keepFor?: string): void {
  const theme = dress(findTheme(personal.themeId), personal.changes[personal.themeId])
  const root = document.documentElement
  const set = (name: string, value: string): void => root.style.setProperty(`--${name}`, value)
  const hand: { css: string; wide?: boolean } = FONTS[theme.hand] ?? FONTS.caveat
  root.dataset.theme = theme.id
  root.dataset.look = theme.look ?? 'classic'
  root.dataset.layout = theme.layout
  root.dataset.lettering = hand.wide ? 'wide' : 'hand'
  root.dataset.tone = theme.dark ? 'dark' : 'light'
  set('desk', deskOf(theme))
  set('paper', theme.paper)
  set('ink', theme.ink)
  set('heading', theme.heading)
  set('cover', theme.cover)
  set('cover-accent', theme.foil)
  set('on-cover', theme.onCover)
  set('rose', theme.accent)
  set('paper-lines', LINES[theme.style][0])
  set('paper-lines-size', LINES[theme.style][1])
  set('font-hand', hand.css)
  set('font-body', FONTS[theme.body].css)
  set('font-write', (FONTS[theme.writing] ?? FONTS[theme.body]).css)
  set('rule-height', `${SIZES[personal.size]}px`)
  if (!keepFor) return
  try {
    localStorage.setItem(styleKey(keepFor), JSON.stringify(personal))
  } catch {
    // The style still applies until the page is closed.
  }
}
