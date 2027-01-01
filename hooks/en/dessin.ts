// Les images du bandeau : des chaînes SVG, sans élément ni accès au disque. L'application les affiche comme des photos :
// rien n'y hérite de son thème, donc chaque couleur se lit sur fond clair comme sur fond sombre.
// Jamais d'heure ni de hasard ici : la même source ne rejoue pas son animation.
import type { EtatProjet } from '../../types'
import type { EtatSegment, Segment } from './regle'

const POLICE = 'Segoe UI, system-ui, sans-serif'
const CALME = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

// Sur une photo assombrie.
export const SUR_PHOTO: Record<EtatProjet, string> = {
  'a-faire': '#C9CDD3',
  'en-cours': '#A3C4F5',
  developpe: '#CBBAF7',
  deploye: '#8AD8A8',
  fait: '#8AD8A8',
  bloque: '#F1A6A0',
  refuse: '#A7ACB6',
}
const SEGMENT_SUR_PHOTO: Record<EtatSegment, string> = {
  fait: '#8AD8A8',
  'en-cours': '#A3C4F5',
  developpe: '#CBBAF7',
  bloque: '#F1A6A0',
  'a-faire': '#FFFFFF',
}
// Le fond d'une carte sans photo dit déjà son état.
export const FONDS: Record<EtatProjet, string> = {
  'a-faire': '#3C404A',
  'en-cours': '#2E3E5B',
  developpe: '#40375E',
  deploye: '#2E4838',
  fait: '#2E4838',
  bloque: '#573538',
  refuse: '#35383F',
}
// Sur le fond de l'application, clair ou sombre.
export const SUR_FOND: Record<EtatProjet, string> = {
  'a-faire': '#969BA3',
  'en-cours': '#6690DC',
  developpe: '#9480D6',
  deploye: '#4FA578',
  fait: '#4FA578',
  bloque: '#D06E70',
  refuse: '#969BA3',
}
export const ARDOISE = '#3A3F49'
export const AMBRE = '#F0C479'

export const n2 = (v: number) => Math.round(v * 100) / 100

// Un titre peut contenir n'importe quoi, même un émoji coupé en deux : l'image doit rester lisible par un analyseur XML.
export const echapper = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g, ' ')
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '')
    .replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// --- Mesurer un texte : une image ne sait pas couper une ligne trop longue ---

// Largeur de chaque signe en Segoe UI Semibold, en centièmes du corps, relevée dans le navigateur.
const CHASSES = new Map<string, number>()
for (const [largeur, signes] of [
  [24, ',.:;·'], [26, "'ijlîï’"], [28, ' |\u00a0'], [29, 'I'], [30, '!'], [33, '()[]{}'], [35, 'f'], [36, 't'], [37, 'r'], [40, '-1J'],
  [41, '/\\'], [42, '_'], [43, '*s'], [44, '"?“”'], [46, 'z'], [47, 'cç'], [49, 'L'], [50, 'Fx–'], [51, 'vy'], [52, 'EaàâäÉÈ'],
  [53, 'ekéèêë'], [54, '7S«»'], [55, 'T'], [56, '$0235689'], [58, '4PYhnuùûü'], [59, '#Z'], [60, 'Bbdgopqôö'], [61, 'K'], [62, 'CRXÇ'],
  [64, 'V'], [67, 'AÀ'], [69, '+<=>^~'], [70, 'GU'], [72, '&D'], [74, 'H'], [76, 'OQw'], [77, 'N'], [81, '…'], [84, '%'], [89, 'm'],
  [92, 'M'], [93, 'œ'], [94, 'Œ'], [96, '@'], [97, 'W'],
] as [number, string][]) {
  for (const s of signes) CHASSES.set(s, largeur)
}
const chasse = (s: string) => CHASSES.get(s) ?? (s > '\u2e7f' ? 105 : 58)

const chasses = (s: string) => {
  let t = 0
  for (const c of s) t += chasse(c)
  return t
}
export const largeurTexte = (s: string, corps: number) => (chasses(s) * corps) / 100

// Un mot qui attend la suite ne finit pas une ligne : « ce qu'elle coûte et si tu es… » s'arrête à « coûte… ».
const ATTEND =
  /^(?:(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)['’])?(?:an|the|of|to|in|for|with|and|or|by|from|is|à|a|au|aux|avec|ce|ces|cet|cette|comme|dans|de|des|donc|du|elle|elles|en|es|est|et|il|ils|je|la|le|les|leur|mais|ma|mes|mon|ne|on|ou|où|par|pas|pour|puis|que|qui|sa|sans|se|ses|si|son|sont|sous|sur|ta|tes|ton|très|tu|un|une|vers|y)$/i
const FIN = /[\s,;:·.]+$/

const raccourcir = (s: string, largeur: number, corps: number, fin = '…') => {
  if (largeurTexte(s, corps) <= largeur) return s
  // Le plus long début qui tient avec ses points de suspension ; un blanc au bout ne compte pas.
  let tient = ''
  let pris = 0
  let plein = 0
  for (const c of s) {
    pris += chasse(c)
    if (c.trim() !== '') plein = pris
    if (tient !== '' && ((plein + chasses(fin)) * corps) / 100 > largeur) break
    tient += c
  }
  const mots = tient.split(' ')
  if (s[tient.length] !== ' ' && !tient.endsWith(' ')) mots.pop()
  const entiers = mots.join(' ')
  while (mots.length > 1 && ATTEND.test(mots[mots.length - 1]!.replace(FIN, ''))) mots.pop()
  // Aux mots, tant qu'il reste de quoi comprendre ; sinon, à la lettre.
  const garde = [mots.join(' '), entiers].find(x => x.length >= tient.length * 0.45)
  return garde === undefined ? `${tient.replace(FIN, '')}…` : `${garde.replace(FIN, '')}${fin}`
}

// Coupe aux mots, sur `lignesMax` lignes au plus ; la dernière finit par « … » s'il reste du texte.
export const couper = (texte: string, largeur: number, corps: number, lignesMax: number, fin = '…'): string[] => {
  // Un signe double ne commence jamais une ligne : il reste avec le mot qui le précède.
  const mots = texte.split(/ (?![:;!?»])/).filter(Boolean)
  const lignes: string[] = []
  let i = 0
  while (i < mots.length && lignes.length < lignesMax) {
    if (lignes.length === lignesMax - 1) {
      lignes.push(raccourcir(mots.slice(i).join(' '), largeur, corps, fin))
      break
    }
    let ligne = mots[i++]!
    let pris = chasses(ligne)
    for (; i < mots.length; i++) {
      const avec = pris + chasse(' ') + chasses(mots[i]!)
      if ((avec * corps) / 100 > largeur) break
      ligne += ` ${mots[i]!}`
      pris = avec
    }
    lignes.push(raccourcir(ligne, largeur, corps, fin))
  }
  return lignes
}

// Un nom de livrable : entier s'il tient ; sinon ce qui précède ses deux-points suffit à le reconnaître.
const nomEnLignes = (nom: string, largeur: number, corps: number, lignesMax: number) => {
  const lignes = couper(nom, largeur, corps, lignesMax, '')
  const debut = nom.split(' : ')[0]!
  return debut !== nom && lignes.join(' ').length < nom.length ? couper(debut, largeur, corps, lignesMax, '') : lignes
}

// --- Les briques ---

export const svg = (l: number, h: number, contenu: string, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(l)}" height="${n2(h)}" viewBox="0 0 ${n2(l)} ${n2(h)}" font-family="${POLICE}">` +
  `${style ? `<style>${style}${CALME}</style>` : ''}${contenu}</svg>`

// Une image qui remplit toute la carte : elle se resserre d'un cheveu avec elle, sans laisser de vide au bord.
export const elastique = (source: string) => source.replace('<svg ', '<svg preserveAspectRatio="none" ')

type StyleTexte = { corps: number; couleur?: string; graisse?: number; ancre?: 'middle' | 'end'; opacite?: number }
export const ecrire = (x: number, y: number, s: string, t: StyleTexte) =>
  `<text x="${n2(x)}" y="${n2(y)}" font-size="${t.corps}" fill="${t.couleur ?? '#fff'}"` +
  `${t.graisse ? ` font-weight="${t.graisse}"` : ''}${t.ancre ? ` text-anchor="${t.ancre}"` : ''}` +
  `${t.opacite ? ` fill-opacity="${t.opacite}"` : ''}>${echapper(s)}</text>`

export const boite = (x: number, y: number, l: number, h: number, rayon: number, couleur: string, opacite = 1) =>
  `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(l)}" height="${n2(h)}" rx="${n2(rayon)}" fill="${couleur}"${opacite < 1 ? ` fill-opacity="${opacite}"` : ''}/>`

// Les signes d'état, dessinés : la police de Windows n'en a pas. Forme et couleur disent la même chose, jamais la couleur seule.
export const signe = (etat: EtatProjet, x: number, y: number, t: number, couleur: string) => {
  const r = t / 2
  const cx = n2(x + r)
  const cy = n2(y + r)
  switch (etat) {
    case 'deploye':
      return `<circle cx="${cx}" cy="${cy}" r="${n2(r - 0.4)}" fill="${couleur}"/>`
    case 'fait':
      return `<path d="M${n2(x + t * 0.08)} ${n2(y + t * 0.55)}L${n2(x + t * 0.38)} ${n2(y + t * 0.86)}L${n2(x + t * 0.94)} ${n2(y + t * 0.18)}" fill="none" stroke="${couleur}" stroke-width="${n2(t * 0.21)}" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'developpe':
      return `<path d="M${cx} ${n2(y)}L${n2(x + t)} ${cy}L${cx} ${n2(y + t)}L${n2(x)} ${cy}Z" fill="${couleur}"/>`
    case 'en-cours':
      return (
        `<circle cx="${cx}" cy="${cy}" r="${n2(r - 0.7)}" fill="none" stroke="${couleur}" stroke-width="1.4"/>` +
        `<path d="M${cx} ${n2(y + 0.7)}A${n2(r - 0.7)} ${n2(r - 0.7)} 0 0 1 ${cx} ${n2(y + t - 0.7)}Z" fill="${couleur}"/>`
      )
    case 'bloque':
      return boite(x + 0.4, y + 0.4, t - 0.8, t - 0.8, 1.6, couleur)
    case 'refuse': {
      const [a, b] = [t * 0.16, t * 0.84]
      return `<path d="M${n2(x + a)} ${n2(y + a)}L${n2(x + b)} ${n2(y + b)}M${n2(x + b)} ${n2(y + a)}L${n2(x + a)} ${n2(y + b)}" stroke="${couleur}" stroke-width="${n2(t * 0.18)}" stroke-linecap="round"/>`
    }
    default:
      return `<circle cx="${cx}" cy="${cy}" r="${n2(r - 0.8)}" fill="none" stroke="${couleur}" stroke-width="1.4"/>`
  }
}

// Le signe seul, à côté d'un mot du bandeau.
export const signeSeul = (etat: EtatProjet, t = 10) => svg(t, t, signe(etat, 0, 0, t, SUR_FOND[etat]))

const SEGMENTS_MAX = 12
export const barre = (segments: Segment[] | null, pct: number, couleur: string, x: number, y: number, l: number, h: number, anime = '') => {
  const rayon = h / 2
  const plein = (dx: number, largeur: number, c: string) =>
    anime ? `<g class="b" style="transform-origin:${n2(dx)}px 0">${boite(dx, y, largeur, h, rayon, c)}</g>` : boite(dx, y, largeur, h, rayon, c)
  if (!segments || segments.length > SEGMENTS_MAX) {
    const part = Math.max(0, Math.min(100, pct))
    return boite(x, y, l, h, rayon, '#fff', 0.25) + (part > 0 ? plein(x, Math.max(h, (l * part) / 100), couleur) : '')
  }
  const ecart = 2
  const largeur = (l - ecart * (segments.length - 1)) / segments.length
  return segments
    .map((s, i) => {
      const dx = x + i * (largeur + ecart)
      const fond = boite(dx, y, largeur, h, rayon, '#fff', 0.25)
      if (s.etat === 'a-faire') return fond
      const part = s.etat === 'fait' || s.etat === 'developpe' ? 100 : Math.max(s.part, 34)
      return fond + plein(dx, (largeur * part) / 100, SEGMENT_SUR_PHOTO[s.etat])
    })
    .join('')
}

const PASTILLES = {
  toi: { fond: AMBRE, texte: '#2B1B00' },
  ici: { fond: '#5480CF', texte: '#FFFFFF' },
  neuf: { fond: '#FFFFFF', texte: '#14161B' },
  date: { fond: '#14161B', texte: '#FFFFFF' },
}
export type Pastille = { texte: string; genre: keyof typeof PASTILLES }

export const pastille = (p: Pastille, x: number, y: number, anime: boolean) => {
  const c = PASTILLES[p.genre]
  const l = largeurTexte(p.texte, 10) + 14
  // Le filet sombre la détache d'une capture blanche.
  return (
    `<g${anime ? ' class="p"' : ''}>${boite(x - 1, y - 1, l + 2, 19, 9.5, '#000', 0.18)}${boite(x, y, l, 17, 8.5, c.fond, p.genre === 'date' ? 0.82 : 1)}` +
    `${ecrire(x + l / 2, y + 12, p.texte, { corps: 10, couleur: c.texte, graisse: 600, ancre: 'middle' })}</g>`
  )
}

// Le lien principal : un bouton blanc posé sur l'image, une flèche qui en sort.
const ouvrir = (mot: string, x: number, y: number, anime: boolean) => {
  const l = largeurTexte(mot, 11) + 33
  return (
    `<g${anime ? ' class="p"' : ''}>${boite(x - 1, y - 1, l + 2, 23, 11.5, '#000', 0.18)}${boite(x, y, l, 21, 10.5, '#FFFFFF')}` +
    `${ecrire(x + 10, y + 14.4, mot, { corps: 11, couleur: '#14161B', graisse: 600 })}` +
    `<path d="M${n2(x + l - 17)} ${n2(y + 14)}l6.5-6.5m-5 0h5v5" fill="none" stroke="#14161B" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>`
  )
}

// Un film se reconnaît avant d'être ouvert.
export const lecture = (cx: number, cy: number, r: number) =>
  `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="#000" fill-opacity=".55"/>` +
  `<path d="M${n2(cx - r * 0.3)} ${n2(cy - r * 0.45)}L${n2(cx + r * 0.5)} ${n2(cy)}L${n2(cx - r * 0.3)} ${n2(cy + r * 0.45)}Z" fill="#fff"/>`

// Celle d'un livrable refusé s'éteint : on le reconnaît encore, il n'appelle plus.
export const photoDans = (href: string, x: number, y: number, l: number, h: number, id: string, rayon: number, etat?: EtatProjet) =>
  `<clipPath id="${id}">${boite(x, y, l, h, rayon, '#000')}</clipPath>` +
  `<image${etat === 'refuse' ? ' opacity=".34"' : ''} clip-path="url(#${id})" href="${href}" x="${n2(x)}" y="${n2(y)}" width="${n2(l)}" height="${n2(h)}" preserveAspectRatio="xMidYMin slice"/>`

export const lisere = (x: number, y: number, l: number, h: number, rayon: number) =>
  `<rect x="${n2(x + 0.5)}" y="${n2(y + 0.5)}" width="${n2(l - 1)}" height="${n2(h - 1)}" rx="${n2(rayon - 0.5)}" fill="none" stroke="#808080" stroke-opacity=".28"/>`

// L'ombre qui monte du bas, déjà pleine à hauteur du texte : il s'y lit même sur la capture d'une page blanche.
export const voile = (hautDuTexte: number, rayon: number, l: number, h: number) => {
  const t = Math.max(0, hautDuTexte / h)
  return (
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="${n2(Math.max(0, t - 0.3))}" stop-opacity="0"/><stop offset="${n2(t)}" stop-opacity=".78"/><stop offset="1" stop-opacity=".9"/></linearGradient></defs>` +
    `<rect width="${n2(l)}" height="${n2(h)}" rx="${rayon}" fill="url(#g)"/>`
  )
}

// --- Sans image encore, une miniature dessinée dit de quoi il s'agit ---

export type Sorte = 'page' | 'film' | 'image' | 'document' | 'outil'

export const esquisse = (sorte: Sorte, cx: number, cy: number, t: number, couleur: string) => {
  const l = sorte === 'document' ? t * 0.78 : t * 1.55
  // Des parts de la largeur et de la hauteur : le même dessin à toutes les tailles.
  const x = (part: number) => n2(cx - l / 2 + l * part)
  const y = (part: number) => n2(cy - t / 2 + t * part)
  const trait = (de: number, a: number, h: number, opacite = 0.6) => `<path d="M${x(de)} ${y(h)}H${x(a)}" stroke="${couleur}" stroke-opacity="${opacite}" stroke-width="${n2(Math.max(1.2, t * 0.035))}" stroke-linecap="round"/>`
  const plein = (de: number, haut: number, a: number, bas: number, opacite = 0.26) => `<rect x="${x(de)}" y="${y(haut)}" width="${n2(l * (a - de))}" height="${n2(t * (bas - haut))}" rx="2" fill="${couleur}" fill-opacity="${opacite}"/>`
  const rond = (a: number, h: number, r: number, opacite = 0.6) => `<circle cx="${x(a)}" cy="${y(h)}" r="${n2(r)}" fill="${couleur}" fill-opacity="${opacite}"/>`
  const dedans: Record<Sorte, () => string> = {
    page: () => [0.07, 0.12, 0.17].map(a => rond(a, 0.1, t * 0.022)).join('') + trait(0, 1, 0.19, 0.3) + plein(0.08, 0.3, 0.56, 0.86) + trait(0.64, 0.92, 0.36) + trait(0.64, 0.84, 0.5, 0.4) + plein(0.64, 0.68, 0.84, 0.84, 0.6),
    film: () => `<path d="M${x(0.42)} ${y(0.27)}L${x(0.62)} ${y(0.45)}L${x(0.42)} ${y(0.63)}Z" fill="${couleur}" fill-opacity=".75"/>` + trait(0.09, 0.91, 0.84, 0.26) + trait(0.09, 0.42, 0.84, 0.75),
    image: () => rond(0.26, 0.3, t * 0.085) + `<path d="M${x(0.06)} ${y(0.88)}L${x(0.38)} ${y(0.5)}L${x(0.56)} ${y(0.7)}L${x(0.7)} ${y(0.54)}L${x(0.94)} ${y(0.88)}Z" fill="${couleur}" fill-opacity=".34"/>`,
    document: () => trait(0.18, 0.62, 0.2, 0.75) + [0.38, 0.52, 0.66].map(h => trait(0.18, 0.82, h, 0.4)).join('') + trait(0.18, 0.52, 0.8, 0.4),
    outil: () => [[0.26, 0.34], [0.5, 0.66], [0.74, 0.46]].map(([h, a]) => trait(0.14, 0.86, h!, 0.35) + rond(a!, h!, t * 0.07, 0.8)).join(''),
  }
  return `<rect x="${x(0)}" y="${y(0)}" width="${n2(l)}" height="${n2(t)}" rx="${n2(Math.max(3, t * 0.08))}" fill="${couleur}" fill-opacity=".08" stroke="${couleur}" stroke-opacity=".5" stroke-width="1.2"/>${dedans[sorte]()}`
}

// --- La carte d'un sous-projet ---

export type Carte = {
  largeur: number
  hauteur: number
  photo: string | null // adresse « data: »
  nom: string
  etat: EtatProjet
  mot: string // « En ligne », « Développé »…
  chiffre: string // « 65 % », vide quand l'état dit tout
  couleurChiffre?: string | undefined
  sorte?: Sorte // sans photo, la miniature à dessiner ; sinon la note prend la place
  segments: Segment[] | null
  pct: number
  note?: string | undefined
  pastille?: Pastille | null
  ouvre?: string | null // le lien principal : un clic sur la carte y mène
  film?: boolean
  anime?: number | null // retard en ms : la carte vient de changer, sa barre se remplit une fois
  monte?: boolean // elle s'ouvre : elle monte de quelques pixels en paraissant
}

const ANIMATION = (retard: number) =>
  `.b{animation:b .7s cubic-bezier(.65,0,.35,1) ${retard + 200}ms backwards}@keyframes b{from{transform:scaleX(0)}}` +
  `.p{animation:p .3s cubic-bezier(.2,.8,.2,1) ${retard + 700}ms backwards}@keyframes p{from{opacity:0;transform:translateY(5px)}}` +
  `.m{animation:m .5s cubic-bezier(.2,.8,.2,1) ${retard}ms backwards}@keyframes m{from{opacity:0;transform:translateY(7px)}}`

const quiMonte = (dessin: string, monte = true) => (monte ? `<g class="m">${dessin}</g>` : dessin)

export const carte = (c: Carte) => {
  const { largeur: l, hauteur: h } = c
  const couleur = SUR_PHOTO[c.etat]
  const utile = l - 20
  const anime = typeof c.anime === 'number'
  const noms = nomEnLignes(c.nom, utile, 12, h >= 92 ? 2 : 1)
  const hautDuNom = h - 32 - (noms.length - 1) * 14.5
  // Sans photo, la note prend la place : une carte ne reste jamais vide.
  const hautNote = c.pastille ? 40 : 23
  const lignesNote = Math.max(0, Math.floor((hautDuNom - 15 - hautNote) / 13) + 1)
  const note = c.photo || c.sorte || !c.note || lignesNote < 1 ? [] : couper(c.note, utile, 10.5, Math.min(3, lignesNote))
  const place = hautDuNom - 12
  const hautLibre = c.ouvre ? 31 : c.pastille ? 27 : 8
  const couleurDuMot = c.pastille?.genre !== 'toi' && c.mot === 'Your turn' ? AMBRE : couleur
  return svg(
    l,
    h,
    quiMonte(boite(0, 0, l, h, 10, FONDS[c.etat]) +
      (c.photo ? photoDans(c.photo, 0, 0, l, h, 'c', 10, c.etat) + voile(hautDuNom - 11, 10, l, h) : '') +
      lisere(0, 0, l, h, 10) +
      note.map((s, i) => ecrire(10, hautNote + i * 13, s, { corps: 10.5, opacite: 0.74 })).join('') +
      (!c.photo && c.sorte && place - hautLibre >= 22 ? esquisse(c.sorte, l / 2, (hautLibre + place) / 2, Math.min(52, place - hautLibre), couleur) : '') +
      (!c.photo && !c.sorte && note.length === 0 && place >= 34 ? signe(c.etat, l / 2 - 9, place / 2 - 7, 18, couleur) : '') +
      noms.map((s, i) => ecrire(10, hautDuNom + i * 14.5, s, { corps: 12, graisse: 600 })).join('') +
      signe(c.etat, 10, h - 25, 8, couleurDuMot) +
      ecrire(22, h - 17.5, c.mot, { corps: 10.5, couleur: couleurDuMot }) +
      (c.chiffre ? ecrire(l - 10, h - 17.5, c.chiffre, { corps: 10.5, graisse: 600, ancre: 'end', ...(c.couleurChiffre ? { couleur: c.couleurChiffre } : {}) }) : '') +
      barre(c.segments, c.pct, couleur, 10, h - 11, utile, 4, anime ? 'oui' : '') +
      (c.film && c.photo ? lecture(l - 18, 18, 9) : '') +
      (c.ouvre ? ouvrir(c.ouvre, 8, 8, anime) : c.pastille ? pastille(c.pastille, 8, 8, anime) : ''), c.monte === true && anime),
    anime ? ANIMATION(c.anime ?? 0) : '',
  )
}

// La même, en petit, quand on montre tout : le signe d'état en haut, le nom, la barre.
export const petiteCarte = (c: Carte) => {
  const { largeur: l, hauteur: h } = c
  const couleur = SUR_PHOTO[c.etat]
  const noms = couper(c.nom, l - 14, 10, 2)
  return svg(
    l,
    h,
    boite(0, 0, l, h, 8, FONDS[c.etat]) +
      (c.photo ? photoDans(c.photo, 0, 0, l, h, 'c', 8, c.etat) + voile(h - 24 - (noms.length - 1) * 12, 8, l, h) : '') +
      lisere(0, 0, l, h, 8) +
      noms.map((s, i) => ecrire(7, h - 15 - (noms.length - 1 - i) * 12, s, { corps: 10, graisse: 600 })).join('') +
      barre(c.segments, c.pct, couleur, 7, h - 8, l - 14, 3) +
      `<circle cx="13" cy="13" r="8" fill="#000" fill-opacity=".6"/>` +
      signe(c.etat, 9, 9, 8, couleur) +
      (c.pastille?.genre === 'toi' ? pastille({ texte: 'Your turn', genre: 'toi' }, l - 41, 5, false) : ''),
  )
}

// La même, large et basse : la photo tient toute la carte, le nom et l'état partagent une ligne.
export const carteBasse = (c: Carte) => {
  const { largeur: l, hauteur: h } = c
  const couleur = SUR_PHOTO[c.etat]
  const teinte = c.mot === 'Your turn' ? AMBRE : couleur
  const anime = typeof c.anime === 'number'
  const mot = largeurTexte(c.mot, 10)
  const [nom = ''] = nomEnLignes(c.nom, l - 40 - mot, 11.5, 1)
  const y = h - 17
  return svg(
    l,
    h,
    quiMonte(boite(0, 0, l, h, 10, FONDS[c.etat]) +
      (c.photo ? photoDans(c.photo, 0, 0, l, h, 'c', 10, c.etat) + voile(h - 31, 10, l, h) : '') +
      lisere(0, 0, l, h, 10) +
      (!c.photo && c.sorte ? esquisse(c.sorte, l / 2, (h - 27) / 2, Math.min(34, h - 36), couleur) : '') +
      ecrire(10, y, nom, { corps: 11.5, graisse: 600 }) +
      signe(c.etat, l - 22 - mot, y - 7.5, 8, teinte) +
      ecrire(l - 10, y, c.mot, { corps: 10, couleur: teinte, ancre: 'end' }) +
      barre(c.segments, c.pct, couleur, 10, h - 10, l - 20, 3.5, anime ? 'oui' : '') +
      (c.film && c.photo ? lecture(l - 16, 15, 7) : ''), c.monte === true && anime),
    anime ? ANIMATION(c.anime ?? 0) : '',
  )
}

// Une image créée dans la conversation, sans état : sa photo et son nom.
export const cliche = (photo: string | null, nom: string, l: number, h: number, film = false) => {
  const noms = couper(nom, l - 20, 12, 2)
  return svg(
    l,
    h,
    boite(0, 0, l, h, 10, ARDOISE) +
      (photo ? photoDans(photo, 0, 0, l, h, 'c', 10) + voile(h - 22 - (noms.length - 1) * 14.5, 10, l, h) : '') +
      lisere(0, 0, l, h, 10) +
      noms.map((s, i) => ecrire(10, h - 11 - (noms.length - 1 - i) * 14.5, s, { corps: 12, graisse: 600 })).join('') +
      (film ? lecture(l - 18, 18, 9) : ''),
  )
}

// La même en tout petit, sans nom.
export const miniature = (photo: string | null, l: number, h: number) =>
  svg(l, h, boite(0, 0, l, h, 6, ARDOISE) + (photo ? photoDans(photo, 0, 0, l, h, 'c', 6) : '') + lisere(0, 0, l, h, 6))

// Ce qui ne tient pas dans une rangée basse.
export const resteDe = (n: number, l: number, h: number) =>
  svg(
    l,
    h,
    boite(0, 0, l, h, 7, ARDOISE) +
      lisere(0, 0, l, h, 7) +
      ecrire(10, h / 2 + 4, `${n} ${n > 1 ? 'others' : 'other'}`, { corps: 11, graisse: 600 }) +
      ecrire(l - 10, h / 2 + 4, 'See everything', { corps: 10, ancre: 'end', opacite: 0.74 }),
  )

// Une ligne large et basse, photo à gauche : les derniers sous-projets d'une rangée.
export const ligneCarte = (c: Carte) => {
  const { largeur: l, hauteur: h } = c
  const couleur = SUR_PHOTO[c.etat]
  const lp = Math.round((h * 8) / 5)
  const x = lp + 8
  const haute = h >= 40
  const noms = couper(c.nom, l - x - (haute ? 8 : 20), 11, haute ? 2 : 1)
  const milieu = h / 2
  return svg(
    l,
    h,
    boite(0, 0, l, h, 7, ARDOISE) +
      (c.photo ? photoDans(c.photo, 0, 0, lp, h, 'c', 7, c.etat) : boite(0, 0, lp, h, 7, FONDS[c.etat]) + signe(c.etat, lp / 2 - 6, h / 2 - 6, 12, couleur)) +
      lisere(0, 0, l, h, 7) +
      (haute
        ? noms.map((s, i) => ecrire(x, 15 + i * 13, s, { corps: 11, graisse: 600 })).join('') +
          signe(c.etat, x, h - 15.5, 8, couleur) +
          ecrire(x + 12, h - 8, c.pastille?.genre === 'toi' ? 'Your turn' : c.mot, { corps: 10, couleur: c.pastille?.genre === 'toi' ? AMBRE : couleur })
        : ecrire(x, milieu + 4, noms[0] ?? '', { corps: 11, graisse: 600 }) + signe(c.etat, l - 15, milieu - 4, 8, c.pastille?.genre === 'toi' ? AMBRE : couleur)),
  )
}

// Une case vide, à la mesure exacte des autres : la dernière rangée reste alignée.
export const vide = (l: number, h: number) => svg(l, h, '')

// --- Les vignettes sans texte ---

export type Tuile = { photo: string | null; etat: EtatProjet; pct: number; sorte?: Sorte; ouvre?: string | null }

// Un petit carreau : la photo, et au pied son avancement.
export const tuile = (t: Tuile, l: number, h: number) =>
  svg(
    l,
    h,
    boite(0, 0, l, h, 5, FONDS[t.etat]) +
      (t.photo ? photoDans(t.photo, 0, 0, l, h, 'c', 5, t.etat) : t.sorte && h >= 40 ? esquisse(t.sorte, l / 2, (h - 5) / 2, (h - 5) * 0.66, SUR_PHOTO[t.etat]) : signe(t.etat, l / 2 - 5, h / 2 - 6.5, 10, SUR_PHOTO[t.etat])) +
      `<path d="M0 ${n2(h - 5)}H${n2(l)}V${n2(h - 5)}A5 5 0 0 1 ${n2(l - 5)} ${n2(h)}H5A5 5 0 0 1 0 ${n2(h - 5)}Z" fill="#000" fill-opacity=".55"/>` +
      barre(null, t.pct, SUR_PHOTO[t.etat], 3, h - 4, l - 6, 2.5) +
      lisere(0, 0, l, h, 5) +
      (t.ouvre ? ouvrir(t.ouvre, 5, 5, false) : ''),
  )

// Tout ce qui ne tient pas en grand, d'un seul coup d'œil : deux images par rang, la première en large quand le compte est impair.
export const mosaique = (tuiles: Tuile[], reste: number, l: number, h: number, retard: number | null = null) => {
  const e = 4
  const estBasse = l > 2 * h // large et basse : tout tient sur une rangée
  const visibles = tuiles.slice(0, estBasse ? 4 : 6)
  const colonnes = estBasse ? Math.max(1, visibles.length) : visibles.length <= 2 ? 1 : 2
  const estImpair = !estBasse && colonnes === 2 && visibles.length % 2 === 1
  const pied = h - (estBasse ? 9 : 11)
  const rangs = Math.max(1, Math.ceil(visibles.length / colonnes))
  const lt = (l - 16 - e * (colonnes - 1)) / colonnes
  const ht = (h - (estBasse ? 32 : 38) - e * (rangs - 1)) / rangs
  const dessinees = visibles.map((t, i) => {
    const rangEtColonne = estImpair ? (i === 0 ? 0 : i + 1) : i
    const x = 8 + (rangEtColonne % colonnes) * (lt + e)
    const y = 8 + Math.floor(rangEtColonne / colonnes) * (ht + e)
    const large = estImpair && i === 0 ? l - 16 : lt
    const seul = t.sorte && ht >= 30 ? esquisse(t.sorte, x + large / 2, y + (ht - 4) / 2, (ht - 4) * 0.7, SUR_PHOTO[t.etat]) : signe(t.etat, x + large / 2 - 4, y + ht / 2 - 6, 8, SUR_PHOTO[t.etat])
    return (
      boite(x, y, large, ht, 4, FONDS[t.etat]) +
      (t.photo ? photoDans(t.photo, x, y, large, ht, `c${i}`, 4, t.etat) : seul) +
      boite(x + 3, y + ht - 4.5, large - 6, 2.5, 1.25, '#000', 0.5) +
      boite(x + 3, y + ht - 4.5, (large - 6) * Math.max(0.08, t.pct / 100), 2.5, 1.25, SUR_PHOTO[t.etat])
    )
  })
  return svg(
    l,
    h,
    quiMonte(boite(0, 0, l, h, 10, ARDOISE) +
      dessinees.join('') +
      lisere(0, 0, l, h, 10) +
      ecrire(10, pied, `${reste} ${reste > 1 ? 'others' : 'other'}`, { corps: 12, graisse: 600 }) +
      ecrire(l - 10, pied, 'See everything', { corps: 10.5, ancre: 'end', opacite: 0.74 }), retard !== null),
    retard === null ? '' : ANIMATION(retard),
  )
}

// --- Les grandes images ---

export type Vue = { photo: string; nom: string }

const etiquette = (s: string, x: number, y: number, corps = 9.5) =>
  boite(x, y, largeurTexte(s, corps) + 12, corps + 6, (corps + 6) / 2, '#000', 0.62) +
  ecrire(x + 6, y + corps + 1.6, s, { corps, graisse: 600 })

// La planche du survol : la page en grand, ses autres vues dessous.
export const planche = (grande: string | null, petites: Vue[], l = 336, hg = Math.round((l * 5) / 8)) => {
  const vues = petites.slice(0, 3)
  const lp = (l - 12) / 3
  const hp = Math.round((lp * 5) / 8)
  const h = (grande ? hg : 0) + (vues.length ? hp + (grande ? 6 : 0) : 0)
  const yp = grande ? hg + 6 : 0
  return {
    hauteur: h,
    source: svg(
      l,
      h,
      (grande ? photoDans(grande, 0, 0, l, hg, 'c', 8) + lisere(0, 0, l, hg, 8) : '') +
        vues
          .map((v, i) => {
            const x = i * (lp + 6)
            return photoDans(v.photo, x, yp, lp, hp, `c${i}`, 6) + lisere(x, yp, lp, hp, 6) + etiquette(v.nom, x + 5, yp + hp - 20)
          })
          .join(''),
    ),
  }
}

// Le film des vues : deux tours, puis retour à la première. La première est toujours dessous, jamais d'écran noir.
const FONDUS: Record<number, string[]> = {
  2: ['0%,40%{opacity:0}50%,90%{opacity:1}100%{opacity:0}'],
  3: ['0%,26.5%{opacity:0}33.3%,66.8%{opacity:1}66.9%,100%{opacity:0}', '0%,60%{opacity:0}66.7%,93.3%{opacity:1}100%{opacity:0}'],
  4: [
    '0%,20%{opacity:0}25%,50.1%{opacity:1}50.2%,100%{opacity:0}',
    '0%,45%{opacity:0}50%,75.1%{opacity:1}75.2%,100%{opacity:0}',
    '0%,70%{opacity:0}75%,95%{opacity:1}100%{opacity:0}',
  ],
}
const SOURCE_MAX = 126_000 // l'application refuse une image de plus de 131 072 caractères

export const diaporama = (toutes: Vue[], l: number, h: number, film = false) => {
  let vues = toutes.slice(0, 4)
  while (vues.length > 1 && vues.reduce((t, v) => t + v.photo.length, 0) > SOURCE_MAX) vues = vues.slice(0, -1)
  const premiere = vues[0]
  const fondus = FONDUS[vues.length] ?? []
  const calque = (v: Vue, i: number) =>
    `<image href="${v.photo}" width="${l}" height="${h}" preserveAspectRatio="xMidYMin slice"/>` + (vues.length > 1 && v.nom ? etiquette(v.nom, 8, h - 24, 10) : '')
  return svg(
    l,
    h,
    `<clipPath id="c">${boite(0, 0, l, h, 10, '#000')}</clipPath>` +
      boite(0, 0, l, h, 10, ARDOISE) +
      (premiere
        ? `<g clip-path="url(#c)">${calque(premiere, 0)}${vues
            .slice(1)
            .map((v, i) => `<g class="v v${i}">${calque(v, i + 1)}</g>`)
            .join('')}</g>`
        : '') +
      (film ? lecture(l / 2, h / 2, 22) : '') +
      lisere(0, 0, l, h, 10),
    fondus.length
      ? `.v{opacity:0}${fondus.map((f, i) => `.v${i}{animation:v${i} ${n2(2.2 * vues.length)}s linear 2}@keyframes v${i}{${f}}`).join('')}`
      : '',
  )
}

// Une petite vue cliquable, encadrée quand c'est elle qu'on regarde.
export const petiteVue = (v: Vue, l: number, h: number, choisie: boolean) =>
  svg(
    l,
    h,
    photoDans(v.photo, 0, 0, l, h, 'c', 6) +
      etiquette(v.nom, 4, h - 18, 8.5) +
      (choisie
        ? `<rect x="1" y="1" width="${n2(l - 2)}" height="${n2(h - 2)}" rx="5" fill="none" stroke="#6690DC" stroke-width="2"/>`
        : lisere(0, 0, l, h, 6)),
  )

// --- Ce qui bouge ---

// Le battement de ce qui avance, vingt-cinq fois puis il s'arrête ; `n` change à chaque étape franchie et le relance.
export const pouls = (n: number) =>
  svg(
    14,
    14,
    `<!--${n}--><circle cx="7" cy="7" r="3" fill="#6690DC"/><circle class="o" cx="7" cy="7" r="3" fill="none" stroke="#6690DC" stroke-width="1.5"/>`,
    '.o{opacity:0;transform-origin:7px 7px;animation:o 2.4s ease-out 25}@keyframes o{0%{opacity:.9;transform:scale(1)}70%,100%{opacity:0;transform:scale(2.1)}}',
  )

export const COCHE = svg(
  14,
  14,
  '<circle cx="7" cy="7" r="6" fill="#4FA578"/><path class="c" pathLength="1" d="M4 7.3 6.2 9.5 10.2 4.9" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  '.c{stroke-dasharray:1;animation:c .32s cubic-bezier(.2,.8,.2,1) .1s backwards}@keyframes c{from{stroke-dashoffset:1}}',
)

// L'élan des derniers jours : une barre par jour, aujourd'hui en vert.
export const elan = (jours: number[], l: number, h: number) => {
  const plus = Math.max(1, ...jours)
  const e = 3
  const largeur = (l - e * (jours.length - 1)) / jours.length
  return svg(
    l,
    h,
    jours
      .map((v, i) => {
        const hauteur = v === 0 ? 2 : Math.max(4, (h * v) / plus)
        return boite(i * (largeur + e), h - hauteur, largeur, hauteur, Math.min(2, largeur / 2), i === jours.length - 1 ? '#4FA578' : '#969BA3', v === 0 ? 0.35 : 1)
      })
      .join(''),
  )
}
