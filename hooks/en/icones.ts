// Les petits dessins du tableau de bord : icônes au trait, pastilles d'étape, vignettes. Gris partout ; une couleur dit un état.
// Un dessin vit dans une image : il suit le jour et la nuit tout seul, et ne connaît ni les polices ni les teintes de l'application.
import { ecrire, esquisse, n2, photoDans, svg } from './dessin'
import type { Sorte } from './dessin'
import type { EtatSegment } from './regle'

// Ce que dit une couleur, et rien d'autre.
export type Ton = 'bien' | 'mal' | 'toi' | 'encours' | 'autre' | 'calme'

// Des teintes adoucies : elles informent sans tirer l'œil, et restent lisibles sur la plaque.
const JOUR: Record<Ton, string> = { bien: '#2F8A58', mal: '#C0504F', toi: '#B4761B', encours: '#4474C9', autre: '#7B66C9', calme: '#8A8A8A' }
const NUIT: Record<Ton, string> = { bien: '#7BC59B', mal: '#E39A99', toi: '#DDB069', encours: '#92B4EC', autre: '#B5A6EE', calme: '#8F8F8F' }

// « --i » : le trait d'une icône ; « --p » : une piste ; « --f » : le fond d'une tuile ; « --e » : le papier ; « --x » : l'encre d'un chiffre.
const STYLE = (ton: Ton) =>
  `:root{--i:rgba(0,0,0,.6);--p:rgba(0,0,0,.14);--f:rgba(0,0,0,.035);--l:rgba(0,0,0,.1);--e:#fff;--x:rgba(0,0,0,.84);--t:${JOUR[ton]}}` +
  `@media (prefers-color-scheme:dark){:root{--i:rgba(255,255,255,.62);--p:rgba(255,255,255,.18);--f:rgba(255,255,255,.05);--l:rgba(255,255,255,.12);--e:#191919;--x:rgba(255,255,255,.92);--t:${NUIT[ton]}}}` +
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

// --- Les icônes : un carré de 16, un trait de 1,4 ---

export type Icone =
  | 'tableau'
  | 'liste'
  | 'kanban'
  | 'vitrine'
  | 'discussions'
  | 'equipe'
  | 'apercus'
  | 'voir'
  | 'plus'
  | 'reduire'
  | 'agrandir'
  | 'page'
  | 'film'
  | 'image'
  | 'document'
  | 'outil'
  | 'lien'
  | 'idee'
  | 'ecran'
  | 'credit'
  | 'versions'
  | 'reglages'
  | 'origine'
  | 'but'
  | 'fait'
  | 'attention'
  | 'suite'
  | 'note'
  | 'reste'
  | 'retour'
  | 'question'

const TRACES: Record<Icone, string> = {
  tableau: '<rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M8.5 2.5v11M8.5 7.5H14"/>',
  liste: '<path d="m2 4.4 1.2 1.2 2.1-2.3M2 10.8 3.2 12l2.1-2.3M8 4.6h6M8 11h6"/>',
  kanban: '<rect x="2" y="2.5" width="3.3" height="11" rx="1.1"/><rect x="6.35" y="2.5" width="3.3" height="6.6" rx="1.1"/><rect x="10.7" y="2.5" width="3.3" height="8.8" rx="1.1"/>',
  vitrine: '<rect x="4.7" y="2.6" width="6.6" height="10.8" rx="1.6"/><path d="M2.2 4.6v6.8M13.8 4.6v6.8"/>',
  voir: '<path d="M1.8 8S4 3.9 8 3.9 14.2 8 14.2 8 12 12.1 8 12.1 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.9"/>',
  equipe: '<circle cx="8" cy="3.6" r="1.7"/><circle cx="3.4" cy="12.3" r="1.7"/><circle cx="8" cy="12.3" r="1.7"/><circle cx="12.6" cy="12.3" r="1.7"/><path d="M8 5.3v5.3M8 8H5.2c-1.2 0-1.8.6-1.8 1.8v.8M8 8h2.8c1.2 0 1.8.6 1.8 1.8v.8"/>',
  discussions: '<circle cx="3.6" cy="8" r="1.7"/><circle cx="12.6" cy="3.8" r="1.7"/><circle cx="12.6" cy="12.2" r="1.7"/><path d="M5.3 8h1.2c1.4 0 1.6-.8 1.6-2.1s.4-2.1 1.7-2.1h1.1M6.5 8c1.4 0 1.6.8 1.6 2.1s.4 2.1 1.7 2.1h1.1"/>',
  apercus: '<rect x="2" y="2.5" width="5" height="4.6" rx="1.2"/><rect x="9" y="2.5" width="5" height="4.6" rx="1.2"/><rect x="2" y="9" width="5" height="4.6" rx="1.2"/><rect x="9" y="9" width="5" height="4.6" rx="1.2"/>',
  plus: '<path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2.2"/>',
  reduire: '<path d="M4 6.5 8 10.5 12 6.5"/>',
  agrandir: '<path d="M4 9.5 8 5.5 12 9.5"/>',
  page: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M2 6.2h12"/>',
  film: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="m7 6.2 3 1.8-3 1.8z"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="2"/><circle cx="5.7" cy="6.4" r="1"/><path d="m2.6 11.8 3.2-2.9 2.1 1.9 2.4-2.6 3.4 3.4"/>',
  document: '<path d="M4 2.5h5L12.5 6v7.5h-8.5z"/><path d="M8.8 2.7v3.5h3.5M6 9h4.2M6 11.2h2.8"/>',
  outil: '<path d="M9.8 3.2a3 3 0 0 0-3.9 3.9L2.6 10.4a1.3 1.3 0 0 0 0 1.9l1.1 1.1a1.3 1.3 0 0 0 1.9 0l3.3-3.3a3 3 0 0 0 3.9-3.9L11 8 8.9 7.1 8 5z"/>',
  lien: '<path d="M6.7 9.3a2.5 2.5 0 0 0 3.6 0l2-2a2.5 2.5 0 0 0-3.6-3.6l-.7.7M9.3 6.7a2.5 2.5 0 0 0-3.6 0l-2 2a2.5 2.5 0 0 0 3.6 3.6l.7-.7"/>',
  idee: '<path d="M8 2.2a4 4 0 0 0-2.4 7.2c.5.4.7.8.7 1.4h3.4c0-.6.2-1 .7-1.4A4 4 0 0 0 8 2.2zM6.7 13.2h2.6"/>',
  ecran: '<rect x="2" y="2.8" width="12" height="8.2" rx="1.8"/><path d="M6 13.5h4M8 11v2.5"/>',
  credit: '<path d="M2.6 11a5.6 5.6 0 1 1 10.8 0"/><path d="m8 9.4 2.4-3"/>',
  versions: '<path d="M3 8a5 5 0 1 0 1.6-3.7L3 5.8"/><path d="M3 2.9v2.9h2.9M8 5.4V8l1.9 1.2"/>',
  reglages: '<path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6"/><circle cx="10" cy="5" r="1.5"/><circle cx="6" cy="11" r="1.5"/>',
  origine: '<circle cx="4.5" cy="3.8" r="1.6"/><circle cx="11.5" cy="12.2" r="1.6"/><path d="M4.5 5.4v3.3c0 2.2 1.2 3.5 3.4 3.5h2"/>',
  but: '<path d="M4 13.8V2.6M4 3.2h7.6L9.9 5.9l1.7 2.7H4"/>',
  fait: '<path d="m3.5 8.4 3 3 6-6.6"/>',
  attention: '<path d="M8 3.5v5.2M8 11.9v.01" stroke-width="1.8"/>',
  suite: '<path d="M3 8h9.5M9 4.5 12.5 8 9 11.5"/>',
  note: '<circle cx="8" cy="8" r="1.3" fill="var(--t)" stroke="none"/>',
  reste: '<path d="M5 8h6"/>',
  retour: '<path d="M6.5 4 3 7.5 6.5 11M3.2 7.5H10a3 3 0 0 1 3 3v1.3"/>',
  question: '<path d="M5.9 6.1a2.2 2.2 0 1 1 3.3 1.9c-.8.5-1.2.9-1.2 1.8"/><path d="M8 12.3h.01" stroke-width="2.2"/>',
}

// Sans ton, l'icône reste grise ; avec, sa couleur dit un état.
export const icone = (nom: Icone, ton: Ton | null = null, cote = 16) =>
  svg(
    cote,
    cote,
    `<g transform="scale(${cote / 16})" fill="none" stroke="var(${ton ? '--t' : '--i'})" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${TRACES[nom]}</g>`,
    STYLE(ton ?? 'calme'),
  )

// --- Les pastilles d'étape : cochée, en cours avec sa part faite, à venir, bloquée ---

export type EtatEtape = 'fait' | 'pret' | 'ici' | 'avenir' | 'bloque'
export const COTE_PASTILLE = 14

export const pastilleEtape = (etat: EtatEtape, pct = 0, ton: Ton = 'encours') => {
  const r = 5.5
  const tour = 2 * Math.PI * r
  const anneau = (couleur: string, largeur = 1.5) => `<circle cx="7" cy="7" r="${r}" fill="none" stroke="${couleur}" stroke-width="${largeur}"/>`
  if (etat === 'fait' || etat === 'pret') {
    // Prête et à la personne : la coche reste, la couleur dit que c'est à elle.
    const couleur: Ton = etat === 'fait' ? 'bien' : ton === 'toi' ? 'toi' : 'autre'
    const corps = '<circle cx="7" cy="7" r="6.2" fill="var(--t)"/><path class="c" d="m4.2 7.2 2 2 3.7-4" fill="none" stroke="var(--e)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
    return svg(14, 14, corps, `${STYLE(couleur)}.c{stroke-dasharray:9;animation:c .45s .1s cubic-bezier(.2,.8,.2,1) backwards}@keyframes c{from{stroke-dashoffset:9}}`)
  }
  if (etat === 'bloque') return svg(14, 14, `${anneau('var(--t)')}<path d="M7 4.3v3.2M7 9.6v.01" stroke="var(--t)" stroke-width="1.5" stroke-linecap="round"/>`, STYLE('mal'))
  if (etat === 'avenir') return ton === 'toi' ? svg(14, 14, anneau('var(--t)'), STYLE('toi')) : svg(14, 14, anneau('var(--p)'), STYLE('calme'))
  const part = Math.max(0, Math.min(100, pct))
  const plein = (tour * part) / 100
  const arc = part > 0 ? `<circle class="a" cx="7" cy="7" r="${r}" fill="none" stroke="var(--t)" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="${plein.toFixed(1)} ${tour.toFixed(1)}" transform="rotate(-90 7 7)"/>` : ''
  return svg(
    14,
    14,
    `${part > 0 ? anneau('var(--p)') : anneau('var(--t)')}${arc}<circle cx="7" cy="7" r="2.2" fill="var(--t)"/>`,
    `${STYLE(ton)}.a{animation:a .5s cubic-bezier(.2,.8,.2,1) backwards}@keyframes a{from{stroke-dasharray:0 ${tour.toFixed(1)}}}`,
  )
}

// Les étapes que la ligne ne nomme pas : un point chacune, plein si elle est faite. Au-delà de six, on a compris.
const PAS = 7
const POINTS_VUS = 6
export const largeurDesPoints = (n: number) => (n > 0 ? Math.min(n, POINTS_VUS) * PAS - 3 : 0)
export const pointsDEtapes = (n: number, sontFaites: boolean) =>
  svg(
    largeurDesPoints(n),
    COTE_PASTILLE,
    Array.from({ length: Math.min(n, POINTS_VUS) }, (_, i) => `<circle cx="${2 + i * PAS}" cy="7" r="${sontFaites ? 2 : 1.5}" ${sontFaites ? 'fill="var(--t)"' : 'fill="none" stroke="var(--p)" stroke-width="1"'}/>`).join(''),
    STYLE(sontFaites ? 'bien' : 'calme'),
  )

// --- Les vignettes : une photo à bord fin, ou une tuile neutre qui dit de quoi il s'agit ---

const apparait = '.v{animation:v .3s ease-out backwards}@keyframes v{from{opacity:0}}'
// La nuit, un voile léger : une page blanche n'éblouit plus au milieu d'un bandeau sombre.
const VOILE = ':root{--v:rgba(0,0,0,0)}@media (prefers-color-scheme:dark){:root{--v:rgba(0,0,0,.16)}}'

const SORTES: Partial<Record<Icone, Sorte>> = { page: 'page', film: 'film', image: 'image', document: 'document', outil: 'outil' }
export const sorteDe = (nom: Icone): Sorte => SORTES[nom] ?? 'outil'

// Sans image, un autre ton que le gris teinte la case : on voit où en est la chose sans lire.
export const vignette = (photo: string | null, l: number, h: number, nom: Icone, rayon = 8, ton: Ton = 'calme') => {
  const bord = `<rect x=".5" y=".5" width="${l - 1}" height="${h - 1}" rx="${rayon - 0.5}" fill="none" stroke="var(--l)"/>`
  if (photo) return svg(l, h, `<g class="v">${photoDans(photo, 0, 0, l, h, 'p', rayon)}<rect width="${l}" height="${h}" rx="${rayon}" fill="var(--v)"/></g>${bord}`, STYLE('calme') + apparait + VOILE)
  const [fond, trait] = ton === 'calme' ? ['fill="var(--f)"', 'var(--i)'] : ['fill="var(--t)" fill-opacity=".1"', 'var(--t)']
  const sorte = SORTES[nom]
  if (sorte && h >= 40) return svg(l, h, `<rect width="${l}" height="${h}" rx="${rayon}" ${fond}/>${esquisse(sorte, l / 2, h / 2, Math.min(72, h * 0.6), trait)}${bord}`, STYLE(ton))
  const cote = Math.min(22, Math.round(h * 0.42))
  const trace = `<g transform="translate(${(l - cote) / 2} ${(h - cote) / 2}) scale(${cote / 16})" fill="none" stroke="${trait}" stroke-opacity="${ton === 'calme' ? '.7' : '.9'}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${TRACES[nom]}</g>`
  return svg(l, h, `<rect width="${l}" height="${h}" rx="${rayon}" ${fond}/>${trace}${bord}`, STYLE(ton))
}

// --- La plaque : une vitre neutre, un reflet en haut, un bord d'un cheveu ---
// Même teinte qu'avant, un peu moins d'opacité : ce qui est derrière se devine, le texte posé dessus se lit toujours.

export const plaque = (l: number, h: number) =>
  svg(
    l,
    h,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--a)"/><stop offset="1" stop-color="var(--b)"/></linearGradient></defs><rect width="${l}" height="${h}" fill="url(#g)"/><path d="M0 .5H${l}" stroke="var(--r)"/>`,
    ':root{--a:rgba(255,255,255,.8);--b:rgba(248,248,247,.72);--r:#FFFFFF}@media (prefers-color-scheme:dark){:root{--a:rgba(36,36,35,.8);--b:rgba(29,29,28,.72);--r:rgba(255,255,255,.06)}}',
  )

// --- Ce qui doit ressortir : une icône sur un carré plein, un anneau avec son chiffre, une barre dont la matière parle ---

// La même teinte, un peu plus claire en haut : un carré plein prend du relief sans ombre ni éclat.
const PLEIN: Record<Ton, [string, string]> = {
  bien: ['#74C79B', '#4FA578'],
  mal: ['#E58F90', '#D06E70'],
  toi: ['#E9B56C', '#CB8A3C'],
  encours: ['#8FB1EE', '#6690DC'],
  autre: ['#B5A5EC', '#9480D6'],
  calme: ['#B5B5B2', '#979794'],
}
// Un plein laisse passer un peu de la plaque : plus clair le jour, plus éteint la nuit, donc plus doux dans les deux.
const DOUCEUR = 0.92
const degrade = (ton: Ton, id = 'g') =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PLEIN[ton][0]}"/><stop offset="1" stop-color="${PLEIN[ton][1]}"/></linearGradient>`

export const tuileIcone = (nom: Icone, ton: Ton, cote = 24) => {
  const trait = cote * 0.6
  const d = n2((cote - trait) / 2)
  const r = Math.round(cote * 0.3)
  return svg(
    cote,
    cote,
    `<defs>${degrade(ton)}</defs><rect width="${cote}" height="${cote}" rx="${r}" fill="url(#g)" fill-opacity="${DOUCEUR}"/><path d="M${r} .5H${cote - r}" stroke="#fff" stroke-opacity=".28"/>` +
      `<g transform="translate(${d} ${d}) scale(${n2(trait / 16)})" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TRACES[nom]}</g>`,
    ':root{--t:#fff}',
  )
}

// La part faite, en grand : un tour, et son chiffre au milieu. Fini, il porte la coche.
export const anneau = (pct: number, ton: Ton, cote = 44) => {
  const part = Math.max(0, Math.min(100, Math.round(pct)))
  const trait = cote >= 36 ? 4.5 : 3
  const c = cote / 2
  const r = n2(c - trait / 2)
  const tour = 2 * Math.PI * r
  const plein = n2((tour * part) / 100)
  const arc = part > 0 ? `<circle class="a" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#g)" stroke-opacity="${DOUCEUR}" stroke-width="${trait}" stroke-linecap="round" stroke-dasharray="${plein} ${n2(tour)}" transform="rotate(-90 ${c} ${c})"/>` : ''
  const corps = cote * 0.32
  const dedans =
    part >= 100
      ? `<path d="m${n2(c - cote * 0.15)} ${n2(c + cote * 0.01)} ${n2(cote * 0.1)} ${n2(cote * 0.1)} ${n2(cote * 0.2)} ${n2(-cote * 0.21)}" fill="none" stroke="var(--t)" stroke-width="${n2(cote * 0.055)}" stroke-linecap="round" stroke-linejoin="round"/>`
      : ecrire(c, c + corps * 0.36, String(part), { corps, couleur: 'var(--x)', graisse: 650, ancre: 'middle' })
  return svg(
    cote,
    cote,
    `<defs>${degrade(ton)}</defs><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--p)" stroke-width="${trait}"/>${arc}${dedans}`,
    `${STYLE(ton)}.a{animation:a .6s cubic-bezier(.2,.8,.2,1) backwards}@keyframes a{from{stroke-dasharray:0 ${n2(tour)}}}`,
  )
}

export const TON_DU_SEGMENT: Record<EtatSegment, Ton> = { fait: 'bien', developpe: 'autre', 'en-cours': 'encours', bloque: 'mal', 'a-faire': 'calme' }

// La matière dit l'état, même sans la couleur : plein, c'est fait ; rayé, on y travaille ; pâle, rien n'a commencé.
export const morceau = (etat: EtatSegment, part: number, l: number, h: number, retard = 0, ton: Ton = TON_DU_SEGMENT[etat]) => {
  const estVide = etat === 'a-faire'
  const pct = estVide ? 0 : etat === 'en-cours' || etat === 'bloque' ? Math.max(0, Math.min(100, part)) : 100
  const r = n2(Math.min(h, l) / 2)
  const plein = pct > 0 ? n2(Math.max(Math.min(h, l), (l * pct) / 100)) : 0
  const fond = estVide ? 'var(--p)' : PLEIN[ton][1]
  const raye = !estVide && pct < 100 ? `<rect width="${n2(l)}" height="${h}" fill="url(#r)"/>` : ''
  return svg(
    l,
    h,
    `<defs>${degrade(ton)}<clipPath id="c"><rect width="${n2(l)}" height="${h}" rx="${r}"/></clipPath><pattern id="r" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="${fond}" fill-opacity="${estVide ? 0.4 : 0.5}"/></pattern></defs>` +
      `<g clip-path="url(#c)"><rect width="${n2(l)}" height="${h}" fill="${fond}" fill-opacity="${estVide ? 0.75 : 0.2}"/>${raye}` +
      (plein > 0 ? `<g class="m"><rect width="${plein}" height="${h}" rx="${r}" fill="url(#g)" fill-opacity="${DOUCEUR}"/><rect x="${r}" y="${n2(h * 0.16)}" width="${n2(Math.max(0, plein - 2 * r))}" height="1" rx=".5" fill="#fff" fill-opacity=".28"/></g>` : '') +
      '</g>',
    `${STYLE(ton)}.m{transform-origin:0 50%;animation:m .5s ${retard}ms cubic-bezier(.2,.8,.2,1) backwards}@keyframes m{from{transform:scaleX(0)}}`,
  )
}

// --- Une équipe d'agents : un tour en autant d'arcs, une grappe de points, et le temps de chacun ---

// Un arc par agent, à la couleur de son état. Seul, il fait le tour entier.
export const anneauParts = (tons: Ton[], cote = 44) => {
  const estGrand = cote >= 36
  const trait = estGrand ? 4.5 : 3
  const c = cote / 2
  const r = n2(c - trait / 2)
  const tour = 2 * Math.PI * r
  const part = tour / Math.max(1, tons.length)
  const vide = tons.length > 1 ? Math.min(estGrand ? 3.5 : 2, part * 0.3) : 0
  const arcs = tons
    .map((ton, i) => `<circle class="a" style="animation-delay:${Math.min(i, 8) * 50}ms" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${PLEIN[ton][1]}" stroke-opacity="${DOUCEUR}" stroke-width="${trait}" stroke-dasharray="${n2(part - vide)} ${n2(tour - part + vide)}" transform="rotate(${n2(-90 + (360 * i) / tons.length)} ${c} ${c})"/>`)
    .join('')
  const corps = cote * 0.32
  const nombre = estGrand ? ecrire(c, c + corps * 0.36, String(tons.length), { corps, couleur: 'var(--x)', graisse: 650, ancre: 'middle' }) : ''
  return svg(cote, cote, arcs + nombre, `${STYLE('calme')}.a{animation:a .4s ease-out backwards}@keyframes a{from{opacity:0}}`)
}

// Une équipe en tout petit : un point par agent, neuf au plus.
export const grappe = (tons: Ton[], cote = 16) => {
  const vus = tons.slice(0, 9)
  const deFront = vus.length <= 4 ? 2 : 3
  const [pas, r] = deFront === 2 ? [6.6, 2.4] : [5.2, 1.9]
  const lignes = Math.ceil(vus.length / deFront)
  const y0 = (cote - (lignes - 1) * pas) / 2
  const points = vus.map((ton, i) => {
    const ligne = Math.floor(i / deFront)
    const siens = Math.min(deFront, vus.length - ligne * deFront) // la dernière, incomplète, reste au milieu
    const x = (cote - (siens - 1) * pas) / 2 + (i % deFront) * pas
    return `<circle cx="${n2(x)}" cy="${n2(y0 + ligne * pas)}" r="${r}" fill="${PLEIN[ton][1]}"/>`
  })
  return svg(cote, cote, points.join(''), STYLE('calme'))
}

// Le temps de l'un, posé sur l'heure de tous. Rayé, il travaille encore.
export const piste = (l: number, h: number, de: number, a: number, ton: Ton, estEnCours: boolean) => {
  const x = n2(Math.min(l - h, Math.max(0, de) * l))
  const w = n2(Math.max(h, Math.min(l, a * l) - x))
  const forme = `x="${x}" width="${w}" height="${h}" rx="${h / 2}"`
  const motif = estEnCours ? `<pattern id="r" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="${PLEIN[ton][1]}" fill-opacity=".6"/></pattern>` : ''
  const barre = estEnCours ? `<rect ${forme} fill="${PLEIN[ton][1]}" fill-opacity=".28"/><rect ${forme} fill="url(#r)"/>` : `<rect ${forme} fill="url(#g)" fill-opacity="${DOUCEUR}"/>`
  return svg(
    l,
    h,
    `<defs>${degrade(ton)}${motif}</defs><rect width="${l}" height="${h}" rx="${h / 2}" fill="var(--p)" fill-opacity=".45"/><g class="m">${barre}</g>`,
    `${STYLE(ton)}.m{transform-origin:${x}px 50%;animation:m .5s cubic-bezier(.2,.8,.2,1) backwards}@keyframes m{from{transform:scaleX(0)}}`,
  )
}
