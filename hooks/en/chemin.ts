// La route d'un travail et la course d'un projet : ce qui est fait, où on en est, ce qui vient, et où chaque chose se place.
// Rien ici ne dessine : des listes entrent, des positions en pixels sortent.
import type { Demande } from '../../types'
import { debloqueesPar, estFini, estFinie, etapeCourante, gardes, pourcent, pourcentEtape, pourcentProjet } from './regle'
import type { Vue } from './regle'

export type Station = { nom: string; pct: number }
// `rang` sur `sur` : la place de l'étape du moment dans sa liste d'origine. Zéro quand ce qui vient n'est pas une étape mais une création.
export type Chemin = { faites: Station[]; ici: Station | null; avenir: Station[]; rang: number; sur: number }

const nue = ({ nom, pct }: Station): Station => ({ nom, pct })

// Les étapes ne se font pas toujours dans l'ordre : la route montre d'abord ce qui est fait, puis l'étape du moment, puis la suite.
export const cheminDe = ({ tete: d, projets, plan }: Pick<Vue, 'tete' | 'projets' | 'plan'>): Chemin | null => {
  type Brute = Station & { fait: boolean; enCours?: boolean }
  const fini = d !== null && estFinie(d)
  const sous: Brute[] = gardes(projets).map(p => ({ nom: p.nom, pct: pourcentProjet(p), fait: estFini(p) }))
  const etapes: Brute[] = d
    ? (d.etapes ?? []).map(e => ({ nom: e.nom, pct: pourcentEtape(e), fait: e.fait }))
    : (plan?.etapes ?? []).map(e => ({ nom: e.nom, pct: e.etat === 'fait' ? 100 : 0, fait: e.etat === 'fait', enCours: e.etat === 'en-cours' }))
  // Sans étapes, les sous-projets font la route. Toutes les étapes faites, ceux qui restent en sont la suite.
  const toutes = etapes.length === 0 ? (d ? sous : []) : d && !fini && etapes.every(e => e.fait) ? [...etapes, ...sous.filter(p => !p.fait)] : etapes
  if (toutes.length === 0) return null
  const reste = fini ? [] : toutes.filter(e => !e.fait)
  const ici = reste.find(e => e.enCours) ?? reste[0] ?? null
  return {
    faites: toutes.filter(e => fini || e.fait).map(nue),
    ici: ici && nue(ici),
    avenir: reste.filter(e => e !== ici).map(nue),
    rang: ici ? etapes.indexOf(ici) + 1 : 0,
    sur: etapes.length,
  }
}

/** « Étape 7 sur 8 » : les mêmes mots dans toutes les vues, même quand les étapes n'ont pas été faites dans l'ordre.
    `morceaux` : ceux de la barre au-dessus. Une création bloquée s'y ajoute sans qu'une étape la nomme ; le total est alors le sien. */
export const direRang = (c: Chemin | null, morceaux = 0) => (c && c.rang > 0 && c.sur > 1 ? `Step ${c.rang} of ${Math.max(c.sur, morceaux)}` : '')

// --- La route : une ligne qui monte vers le but ---

export type Format = {
  hauteur: number
  base: number // la hauteur de la route à son départ
  amplitude: number
  depart: number
  part: number // où se tient l'étape du moment, entre le départ et le but
  serre: number // l'écart entre deux étapes faites
}
export const GRANDE: Format = { hauteur: 203, base: 141, amplitude: 7, depart: 6, part: 0.43, serre: 39 }
export const PETITE: Format = { hauteur: 92, base: 36, amplitude: 4, depart: 86, part: 0.34, serre: 26 }

const FAITES_MAX = 14
const PLACE_D_UN_NOM = 94
const POINTS_MAX = 4
const MARGE_DU_BUT = 19

export const relief = (l: number, { base, amplitude }: Pick<Format, 'base' | 'amplitude'>) => (x: number) =>
  base - (2 * amplitude * x) / l + amplitude * Math.sin((8.2 * x) / l + 0.5)

export type Pose = {
  but: number
  ici: number | null
  faites: number[]
  avenir: number[] // celles qui portent leur nom
  points: number[] // les suivantes, en petits points
  pas: number // la place d'un nom
}

// Où chaque étape se pose sur une route de « l » pixels. Les premières faites se taisent quand il y en a trop.
export const poser = (c: Chemin, l: number, f: Format): Pose => {
  const but = l - MARGE_DU_BUT
  // Peu d'étapes faites : l'étape du moment se rapproche du départ.
  const part = f.part * Math.min(1, 0.62 + 0.13 * c.faites.length)
  const ici = c.ici ? f.depart + (but - f.depart) * part : null
  const debut = f.depart + 8
  const n = Math.min(c.faites.length, FAITES_MAX)
  // Route finie : les étapes la remplissent toute. Sinon elles se serrent au départ et laissent respirer l'étape du moment.
  const place = ici === null ? (n > 0 ? (but - debut) / n : 0) : n > 1 ? Math.min(f.serre, (ici - 30 - debut) / (n - 1)) : 0
  const depuis = ici ?? but
  const nommees = Math.min(c.avenir.length, Math.max(1, Math.floor((but - depuis) / PLACE_D_UN_NOM) - 1))
  const pas = (but - depuis) / (nommees + 1)
  const points = Math.min(POINTS_MAX, c.avenir.length - nommees)
  const milieu = depuis + pas * nommees + pas / 2
  return {
    but,
    ici,
    faites: Array.from({ length: n }, (_, i) => debut + i * place),
    avenir: Array.from({ length: nommees }, (_, i) => depuis + (i + 1) * pas),
    points: Array.from({ length: points }, (_, i) => milieu + (i - (points - 1) / 2) * 13),
    pas,
  }
}

// --- La course : chaque conversation du projet, d'autant plus à droite qu'elle est près du but ---

const ENTRE_CARTES = 6

// Combien de cartes tiennent sans remplir la bande : un peu plus de la moitié de la place.
export const placesDeCourse = (l: number, largeur: number, couloirs: number) =>
  couloirs * Math.max(1, Math.floor(((l + ENTRE_CARTES) / (largeur + ENTRE_CARTES)) * 0.62))

export type Placee<T> = T & { x: number; couloir: number }

// Chacune va là où elle bouge le moins, puis les couloirs se desserrent : deux cartes ne se touchent jamais.
export const ranger = <T extends { pct: number }>(cartes: T[], l: number, largeur: number, couloirs: number): Placee<T>[] => {
  const pas = largeur + ENTRE_CARTES
  const parCouloir = Math.max(1, Math.floor((l + ENTRE_CARTES) / pas))
  const lignes: { carte: T; x: number }[][] = Array.from({ length: couloirs }, () => [])
  for (const carte of [...cartes].sort((a, b) => a.pct - b.pct)) {
    const cible = ((l - largeur) * carte.pct) / 100
    const libre = lignes
      .filter(ligne => ligne.length < parCouloir)
      .map(ligne => ({ ligne, x: Math.max(cible, (ligne[ligne.length - 1]?.x ?? -pas) + pas) }))
      .sort((a, b) => a.x - b.x || a.ligne.length - b.ligne.length)[0]
    if (libre) libre.ligne.push({ carte, x: libre.x })
  }
  return lignes.flatMap((ligne, couloir) =>
    ligne.map(({ carte, x }, i) => ({ ...carte, couloir, x: Math.min(x, l - largeur - (ligne.length - 1 - i) * pas) })),
  )
}

// --- Ce que dirait un chef d'équipe, en une phrase ---

export type Conseil = { demande: Demande; texte: string }

const PRESQUE = 80

const resteAFaire = (d: Demande) => {
  const nom = etapeCourante(d)
  return nom ? `, “${nom}” is left` : ''
}

// Dans l'ordre : ce que la personne débloque d'un mot, ce qui l'attend, ce qui touche au but, puis la suite.
export const conseilDuProjet = (ouvertes: Demande[], attendent: ReadonlySet<string>): Conseil | null => {
  const parAvance = [...ouvertes].sort((a, b) => pourcent(b) - pourcent(a))
  const enAttente = parAvance.filter(d => attendent.has(d.id))
  const cle = [...enAttente].sort((a, b) => debloqueesPar(b, ouvertes).length - debloqueesPar(a, ouvertes).length)[0]
  if (cle) {
    const n = debloqueesPar(cle, ouvertes).length
    return { demande: cle, texte: n > 0 ? `“${cle.titre}” is waiting for you, and your answer unblocks ${n === 1 ? 'another one' : `${n} others`}.` : `“${cle.titre}” is waiting for you: your answer moves it forward.` }
  }
  const [premiere] = parAvance
  if (premiere && pourcent(premiere) >= PRESQUE) return { demande: premiere, texte: `Closest to the goal: “${premiere.titre}”${resteAFaire(premiere)}` }
  const suivante = ouvertes[0]
  return suivante ? { demande: suivante, texte: `Next one to push: “${suivante.titre}”${resteAFaire(suivante)}` } : null
}
