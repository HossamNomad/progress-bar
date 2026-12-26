// Ce qui se fait ici ressemble-t-il à un travail déjà mené dans une autre conversation ? Des mots entrent, une proposition sort, ou rien.
// Un mauvais lien coûte plus cher qu'un lien manqué : dans le doute, on se tait.
import type { Demande } from '../../types'
import { nomNet } from './familles'
import { dossierDe, estArretee, gardes } from './regle'

export type Rapprochement = { demande: Demande; mots: string[]; score: number; jours: number }
type Question = { ici: Demande[]; toutes: Demande[]; titre: string; app: string | null; famille: string[]; maintenant: number }

const HEURE = 3_600_000
const MOTS_MAX = 4
// Le nom de la conversation dit son sujet ; un livrable n'en dit qu'un morceau.
const POIDS = { conversation: 3, demande: 2, livrable: 1 }
// La rareté d'un mot va de 0, dit partout, à 1. Elle se compte en conversations, à la mesure du suivi : petit ou grand, les seuils tiennent.
const RARE = 0.55
const TRES_RARE = 0.72
// Réglés sur un vrai suivi de 127 demandes, propositions relues une à une : les 18 au-dessus de 2,4 étaient justes, la suivante fausse.
// Une fois un lien accepté ou écarté, ce qui vient ensuite est faux une fois sur deux : seule une évidence se propose encore.
const SEUIL = 2.4
const SEUIL_ENSUITE = 4
// D'un projet à l'autre, un seul mot rare en commun ne suffit plus : la barre d'un projet ne parle pas des autres sans une bonne raison.
const SEUIL_AILLEURS = 3.5

// Ce qui ne dit aucun sujet : les outils de la langue, les nombres en lettres, les verbes à tout faire. Les mots de travail trop courants
// (page, site, version…) n'y sont pas : c'est leur fréquence dans le suivi qui les efface.
const VIDES = new Set(
  (
    'about after again also been before being both could does done each from have here into just like make many more most much need only other over same should some still such than that their them then there these they this those through under until very want well were what when where which while will with would your afin ainsi alors apres aucun aucune aussi autre avant avec avoir aux bien car ceci cela celle celui ces cet cette ceux chaque chez comme comment ' +
    'contre dans depuis des donc dont elle encore entre est etre eux fait hors ici ils jamais jusque les leur lors lui mais malgre meme mes mieux moi ' +
    'moins mon nos notre nous ont par parce parmi pas pendant peu plus plusieurs pour pourquoi presque puis quand que quel quelle qui quoi sans selon ' +
    'ses seul seule seulement son sont sous sur surtout tant tel telle tes toi ton toujours tous tout toute tres trop une vers vos votre vous ' +
    'deux trois quatre cinq six sept huit neuf dix onze douze quinze vingt trente cent mille premier premiere second seconde dernier derniere ' +
    'aller devoir donner faire garder mettre passer pouvoir prendre refaire remettre rendre retrouver savoir tenir trouver venir voir vouloir'
  ).split(' '),
)

// Tout le registre passe ici : des classes de signes simples, trois à quatre fois plus rapides que « \p{M} » et « \p{L} ».
const aplatir = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]+/g, '')
const SIGNE = '[a-z0-9\\u00df-\\u1fff\\u2c00-\\uffff]' // une lettre ou un chiffre
const MOT = new RegExp(`${SIGNE}{3,}`, 'g')

// « Vallées » et « vallée » ne font qu'un. Un nombre seul ne dit pas un sujet.
const cleDe = (mot: string) => {
  const cle = mot.length > 3 && /[^s]s$|[aeo]ux$/.test(mot) ? mot.slice(0, -1) : mot
  return /^\d+$/.test(cle) || VIDES.has(mot) || VIDES.has(cle) ? undefined : cle
}

type Place = [texte: string, poids: number]
const placesDe = (d: Demande): Place[] => [
  [d.titre, POIDS.demande],
  [gardes(d.projets).map(p => p.nom).join('|'), POIDS.livrable],
]
const resteDe = (d: Demande) => [d.note, d.impact, ...(d.etapes ?? []).map(e => e.nom), ...(d.projets ?? []).map(p => p.note)].join('|')
const lieuDe = (d: Demande) => d.app ?? d.session ?? d.id

// Quels mots chercher, et sous quelle clé les ranger.
type Lecture = { motif: RegExp; ranger: (mot: string) => string | undefined }

// Chaque mot retenu, au poids de sa meilleure place.
const peser = (places: Place[], { motif, ranger }: Lecture) => {
  const poids = new Map<string, number>()
  for (const [texte, p] of places) {
    for (const mot of aplatir(texte).match(motif) ?? []) {
      const cle = ranger(mot)
      if (cle) poids.set(cle, Math.max(p, poids.get(cle) ?? 0))
    }
  }
  return poids
}

// Un mot commun, tel que l'autre demande l'écrit. « suit » : juste après un autre mot commun. « estNom » : une majuscule en pleine phrase.
type Mot = { mot: string; cle: string; suit: boolean; estEnTete: boolean; estNom: boolean }
const EN_PHRASE = /[^\s:·.;!?|–—«“"(-][\s«“"(]*$/

const motsDe = (d: Demande, { motif, ranger }: Lecture) =>
  placesDe(d).flatMap(([place]) => {
    const plat = aplatir(place)
    const texte = place.length === plat.length ? place : plat // les deux se lisent signe à signe
    const lus: Mot[] = []
    let fin = -1
    for (const m of plat.matchAll(motif)) {
      const cle = ranger(m[0])
      if (!cle) continue
      const mot = texte.slice(m.index, m.index + m[0].length)
      const estEnTete = !EN_PHRASE.test(texte.slice(0, m.index))
      lus.push({ mot, cle, suit: fin >= 0 && texte.slice(fin, m.index) === ' ', estEnTete, estNom: !estEnTete && /^\p{Lu}/u.test(mot) })
      fin = m.index + m[0].length
    }
    return lus
  })

// Les plus parlants d'abord. Deux voisins restent ensemble : « New York », « verre liquide ». En tête de phrase, la majuscule ne dit rien :
// un mot écrit ailleurs sans elle la perd.
const ecrire = (mots: Mot[], valeur: (cle: string) => number, estRare: (cle: string) => boolean, toutes: Demande[]) => {
  const partout = toutes.flatMap(placesDe).map(([texte]) => texte).join('|')
  const net = ({ mot, estEnTete }: Mot) => {
    const bas = mot.toLowerCase()
    return estEnTete && new RegExp(`(?<!\\p{L})${bas}[sx]?(?!\\p{L})`, 'u').test(partout) ? bas : mot
  }
  const groupes: Mot[][] = []
  for (const m of mots) {
    if (m.suit) groupes.at(-1)!.push(m)
    else groupes.push([m])
  }
  const poids = (g: Mot[]) => g.reduce((t, m) => t + valeur(m.cle), 0)
  const dits = new Set<string>()
  const montres: string[] = []
  for (const g of groupes.sort((a, b) => poids(b) - poids(a))) {
    if (montres.length === MOTS_MAX || !g.some(m => estRare(m.cle) && !dits.has(m.cle))) continue
    for (const m of g) dits.add(m.cle)
    montres.push(g.map(net).join(' '))
  }
  return montres
}

const chercher = ({ ici, toutes, titre, app, famille, maintenant }: Question): Rapprochement | null => {
  const nom = nomNet(titre)
  const sujet = peser([[nom === nomNet('') ? '' : nom, POIDS.conversation], ...ici.filter(d => !estArretee(d)).flatMap(placesDe)], { motif: MOT, ranger: cleDe })
  if (sujet.size === 0) return null
  // Les mots d'ici, au singulier ou au pluriel, cherchés d'un seul coup : bien plus vite que de découper tout le registre en mots.
  const communs: Lecture = {
    motif: new RegExp(`(?<!${SIGNE})(?:${[...sujet.keys()].join('|')})[sx]?(?!${SIGNE})`, 'g'),
    ranger: mot => (VIDES.has(mot) ? undefined : sujet.has(mot) ? mot : mot.slice(0, -1)),
  }

  // Un seul passage sur le registre : les mots d'ici que chaque demande reprend, et ceux que chaque conversation dit, notes et étapes
  // comprises. « session » ou « message » sont rares dans les titres, pas dans le travail.
  const dits = new Map<string, Set<string>>()
  const lues = toutes.map(demande => {
    const poids = peser([...placesDe(demande), [resteDe(demande), 0]], communs)
    const lieu = dits.get(lieuDe(demande)) ?? new Set<string>()
    for (const cle of poids.keys()) lieu.add(cle)
    dits.set(lieuDe(demande), lieu)
    return { demande, poids }
  })
  const raretes = new Map(
    [...sujet.keys()].map(cle => {
      const lieux = [...dits.values()].filter(d => d.has(cle)).length
      return [cle, 1 - Math.log(Math.max(2, lieux)) / Math.log(dits.size)] as const // commun, donc dit à deux endroits au moins
    }),
  )
  const rarete = (cle: string) => raretes.get(cle) ?? 0

  const siens = new Set([...ici.map(lieuDe), ...famille, ...(app ? [app] : [])])
  const decidees = new Set(ici.flatMap(d => [...(d.lies ?? []), ...(d.nonLies ?? [])]))
  const siensDossiers = new Set(ici.map(d => dossierDe(d.front)))
  let seuil = decidees.size > 0 ? SEUIL_ENSUITE : SEUIL
  let mieux: Rapprochement | null = null
  for (const { demande, poids } of lues) {
    const jours = Math.floor((maintenant - Date.parse(demande.depuis ?? demande.maj ?? '')) / (24 * HEURE))
    if (!(jours >= 1) || estArretee(demande) || siens.has(lieuDe(demande)) || decidees.has(demande.id)) continue
    const valeur = (cle: string) => rarete(cle) * Math.sqrt((sujet.get(cle) ?? 0) * (poids.get(cle) ?? 0))
    const cles = [...poids.keys()].filter(cle => valeur(cle) > 0)
    const score = cles.reduce((t, cle) => t + valeur(cle), 0)
    if (score < seuil || (score < SEUIL_AILLEURS && !siensDossiers.has(dossierDe(demande.front)))) continue
    const mots = motsDe(demande, communs)
    const estRare = (cle: string) => rarete(cle) >= RARE
    if (cles.filter(estRare).length < 2 && !mots.some(m => m.estNom && rarete(m.cle) >= TRES_RARE)) continue
    seuil = score
    mieux = { demande, mots: ecrire(mots, valeur, estRare, toutes), score, jours }
  }
  return mieux
}

const trouves = new WeakMap<Demande[], Map<string, Rapprochement | null>>()

// La demande d'une autre conversation qui ressemble le plus à ce qui se fait ici, ou null. « toutes » est le registre tel qu'il a été lu, sans
// copie : la réponse se garde avec lui, et un dessin de plus ne recalcule rien.
export const rapprocher = (q: Question): Rapprochement | null => {
  if (q.ici.length === 0) return null
  const connus = trouves.get(q.toutes) ?? new Map<string, Rapprochement | null>()
  trouves.set(q.toutes, connus)
  const cle = JSON.stringify([q.app, q.titre, q.ici.map(d => d.id), q.famille, Math.floor(q.maintenant / HEURE)])
  if (!connus.has(cle)) connus.set(cle, chercher(q))
  return connus.get(cle) ?? null
}
