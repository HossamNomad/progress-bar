// Ce qui fait ressortir : des fonds teintés, des tuiles d'icône, un anneau, des barres dont la matière parle, des cases cochées.
// La couleur y dit toujours un état ; la matière le redit : plein, c'est fait ; rayé, on y travaille ; pâle, rien n'a commencé.
// Structure relevée sur Superhuman Docs et Slack (colonnes teintées par état), Programa (« 1 sur 3 » sur chaque carte), ClickUp.
import type { Demande, Projet } from '../../types'
import { GRIS, LARGEUR_FICHE, SANS_BORD, avecFiche, cliquable, dire, enLignes, fixe, image, souple } from './briques'
import type { Outils } from './briques'
import { COTE_PASTILLE, TON_DU_SEGMENT, anneau, morceau, pastilleEtape, tuileIcone } from './icones'
import type { EtatEtape, Icone, Ton } from './icones'
import { SURFACE, TEINTE, enColonnes, enEcart, feuille, legende, point, rang, trace } from './lignes'
import { attendToi, direEtapes, estAToi, estFini, estFinie, estRefuse, parAvancee, pourcentProjet, sansAccents, segmentDuProjet, segmentsDe, segmentsEtapes, segmentsPlan } from './regle'
import type { EtatSegment, Segment } from './regle'
import { LETTRE as LETTRES, dansLaPlace, lignesPour } from './lettres'

type Contenu = (JSX.Element | '' | false | null | undefined)[]

// Les teintes vivent à côté des bandeaux ; les vues les prennent ici.
export { SURFACE } from './lignes'

// Un panneau à la couleur de ce qu'il dit : un fond, un bord d'un cheveu. Rien ne s'y clique : les gestes se posent dedans.
export const panneau = (o: Outils, ton: Ton, contenu: Contenu, { marge = 12, air = 10, ecart = 8, reste = {} }: { marge?: number; air?: number; ecart?: number; reste?: Record<string, unknown> } = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" rowGap={enEcart(ecart)} borderStyle="round" borderColor={SURFACE[ton].bord} backgroundColor={SURFACE[ton].fond} padding={0} paddingX={enColonnes(marge)} paddingY={enEcart(air)} {...reste}>
      {contenu.filter(Boolean)}
    </Box>
  )
}

// Une icône blanche sur un carré plein : de quoi il s'agit, avant même de lire.
export const tuileDe = (o: Outils, nom: Icone, ton: Ton, cote = 24) => fixe(o, image(o, tuileIcone(nom, ton, cote), '', cote, cote))

export const anneauDe = (o: Outils, pct: number, ton: Ton, cote = 44) => fixe(o, image(o, anneau(pct, ton, cote), `${Math.round(pct)}%`, cote, cote))

// Un mot dans une pastille teintée. 20 pixels de haut : elle se pose au milieu d'une ligne sans la pousser.
export const puceTon = (o: Outils, ton: Ton, texte: string, nom: Icone | null = null) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" flexShrink={0} columnGap={enColonnes(4)} height={enLignes(20)} borderStyle="round" borderColor={SANS_BORD} backgroundColor={SURFACE[ton].fond} padding={0} paddingX={enColonnes(7)}>
      {nom && trace(o, nom, ton === 'calme' ? null : ton, 12)}
      {dire(o, texte, { taille: 'caption', graisse: 'medium', couleur: TEINTE[ton] })}
    </Box>
  )
}

// --- Les comptes : combien de faits, de prêts, en cours, bloqués, à faire ---

export type Compte = { etat: EtatSegment; ton: Ton; n: number; mot: string }

const MOTS_COMPTE: Record<EtatSegment, [string, string]> = { fait: ['done', 'done'], developpe: ['ready', 'ready'], 'en-cours': ['in progress', 'in progress'], bloque: ['blocked', 'blocked'], 'a-faire': ['to do', 'to do'] }
export const comptesDe = (segments: Segment[]): Compte[] => {
  const groupes = parAvancee(segments)
  // Ce qui attend la personne se compte une seule fois, prêt ou en cours, à la place du premier.
  const premier = groupes.findIndex(g => g.segments.some(estAToi))
  return groupes.flatMap(({ etat, segments: siens }, i): Compte[] => {
    const autres = siens.filter(s => !estAToi(s)).length
    return [
      ...(i === premier ? [{ etat, ton: 'toi' as const, n: segments.filter(estAToi).length, mot: 'up to you' }] : []),
      ...(autres > 0 ? [{ etat, ton: TON_DU_SEGMENT[etat], n: autres, mot: MOTS_COMPTE[etat][autres > 1 ? 1 : 0] }] : []),
    ]
  })
}

// Sans la place des mots, le chiffre et sa couleur suffisent : la fiche au survol dit le reste.
export const compteurs = (o: Outils, comptes: Compte[], avecMots = true) =>
  fixe(o, rang(o, comptes.map(({ etat, ton, n, mot }) => (avecMots ? puceTon(o, ton, `${n} ${mot}`) : rang(o, [point(o, ton, etat === 'a-faire'), legende(o, String(n), ton)], { ecart: 4 }))), { ecart: avecMots ? 4 : 10 }))

// La place que prennent ces pastilles, en pixels : ce qui se pose à leur gauche sait où s'arrêter.
const LETTRE = 6.4
export const largeurDesComptes = (comptes: Compte[], avecMots = true) => comptes.reduce((t, { n, mot }) => t + (avecMots ? `${n} ${mot}`.length * LETTRE + 16 : 11 + String(n).length * LETTRE), Math.max(0, comptes.length - 1) * (avecMots ? 4 : 10))

// --- Les barres ---

const MOT_DU_SEGMENT: Record<EtatSegment, string> = { fait: 'Done', 'en-cours': 'In progress', developpe: 'Ready', bloque: 'Blocked', 'a-faire': 'To do' }
const MORCEAUX_VUS = 24
const tonDu = (s: Segment): Ton => (estAToi(s) ? 'toi' : TON_DU_SEGMENT[s.etat])
const motDu = (s: Segment) => (estAToi(s) ? 'Your turn' : MOT_DU_SEGMENT[s.etat])

// Une étape, un morceau : son nom et son état au survol. La zone sensible déborde le trait, trop fin pour être visé.
export const barreRelief = (o: Outils, cle: string, segments: Segment[], largeur: number, haut = 8, zone = 14) => {
  const { Box } = o.el
  const vus = segments.slice(0, MORCEAUX_VUS)
  const ecart = vus.length > 12 ? 2 : 3
  const l = Math.max(4, (largeur - ecart * (vus.length - 1)) / Math.max(1, vus.length))
  return (
    <Box key={cle} flexDirection="row" columnGap={enColonnes(ecart)}>
      {vus.map((s, i) =>
        avecFiche(
          o,
          `${cle}-${i}`,
          <Box flexDirection="row" alignItems="center" height={enLignes(zone)}>
            {image(o, morceau(s.etat, s.part, l, haut, i * 40, tonDu(s)), `${s.nom}, ${motDu(s).toLowerCase()}`, l, haut)}
          </Box>,
          () => (
            <Box flexDirection="column">
              {dire(o, s.nom, { graisse: 'medium', lignes: 3 })}
              {dire(o, s.etat === 'en-cours' && s.part > 0 ? `${motDu(s)}, ${Math.round(s.part)}%` : motDu(s), { taille: 'caption', couleur: TEINTE[tonDu(s)] })}
            </Box>
          ),
          { width: enColonnes(l), flexShrink: 1 },
          200,
        ),
      )}
    </Box>
  )
}

// Un seul trait de largeur connue, à la matière de son état : sur une carte, au bout d'une ligne.
export const jaugeRelief = (o: Outils, pct: number, etat: EtatSegment, largeur: number, haut = 6, ton: Ton = TON_DU_SEGMENT[etat]) => fixe(o, image(o, morceau(etat, pct, largeur, haut, 0, ton), `${Math.round(pct)}%`, largeur, haut))

// --- Les cases : ce qui est coché, ce qui avance, ce qui reste ---

export type Case = { nom: string; etat: EtatEtape; pct: number; attend?: true }

export const caseDe = (s: Segment): Case => ({ nom: s.nom, etat: s.etat === 'developpe' ? 'pret' : s.etat === 'en-cours' ? 'ici' : s.etat === 'a-faire' ? 'avenir' : s.etat, pct: s.part, ...(estAToi(s) ? { attend: true as const } : {}) })

const lettreDe = (etat: EtatEtape, taille: 'footnote' | 'caption') => {
  const estAppuyee = etat === 'ici' || etat === 'bloque'
  return taille === 'caption' ? (estAppuyee ? 12.4 : LETTRES.point) : estAppuyee ? LETTRES.nom : LETTRES.corps
}
/** Combien de lignes il faut à ce nom, une ou deux, pour ne rien perdre dans `place`. */
export const lignesDuPoint = ({ nom, etat }: Case, place: number) => Math.min(2, lignesPour(nom, place - COTE_PASTILLE - 8, lettreDe(etat, 'footnote')))
export const hautDuPoint = (lignes: number) => 20 + (lignes - 1) * 17

// Coché se fait discret ; ce qui avance se lit en premier ; ce qui reste attend, en clair.
export const ligneACocher = (o: Outils, { nom, etat, pct, attend }: Case, droite: JSX.Element | null = null, taille: 'footnote' | 'caption' = 'footnote', place = 0, lignes = 1) => {
  // `place` : la largeur où le nom doit tenir, une fois retiré ce qui se lit à sa droite. Sans elle, l'application coupe au milieu d'un mot.
  const dit = place > 0 ? dansLaPlace(nom, place - COTE_PASTILLE - 8, lettreDe(etat, taille), lignes) : nom
  return rang(
    o,
    [
      fixe(o, image(o, pastilleEtape(etat, pct, attend ? 'toi' : 'encours'), '', COTE_PASTILLE, COTE_PASTILLE)),
      souple(o, dire(o, dit, { taille, lignes, ...(etat === 'fait' ? { couleur: GRIS } : etat === 'ici' ? { graisse: 'medium' as const } : etat === 'bloque' ? { graisse: 'medium' as const, couleur: TEINTE.mal } : {}) })),
      droite && fixe(o, droite),
    ],
    { ecart: 8, hauteur: (taille === 'caption' ? 17 : 20) + (lignes - 1) * 17 },
  )
}

// --- Les points d'une demande qu'un livrable touche ---

const VIDES = new Set(['avec', 'dans', 'pour', 'sans', 'tout', 'tous', 'toute', 'toutes', 'leur', 'leurs', 'cette', 'faire', 'mettre', 'with', 'from', 'that', 'this', 'your', 'their', 'into', 'make', 'first', 'version', 'premiere', 'nouvelle', 'nouveau'])
const motsCles = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(m => m.length > 3 && !VIDES.has(m))
    .map(m => m.replace(/(?:es|s|x)$/, ''))

/** Ses propres étapes s'il en a ; sinon celles de la demande qui le nomment. Rien n'est inventé : sans lien écrit, la liste est vide. */
export const pointsTouches = (d: Demande, p: Projet): Case[] => {
  if (p.etapes && p.etapes.length > 0) return segmentsEtapes(p, estFini(p)).map(caseDe)
  const siens = motsCles(p.nom)
  if (siens.length === 0) return []
  const plan = segmentsEtapes(d, estFinie(d)).map(s => ({ s, mots: new Set(motsCles(s.nom)) }))
  const nomme = (mots: Set<string>, nom: string[]) => nom.length > 0 && nom.every(m => mots.has(m))
  const enEntier = plan.filter(x => nomme(x.mots, siens))
  // Un mot partagé ne suffit pas quand une étape porte le nom entier d'une autre création : « Film d'ouverture » n'est pas « Lettre d'ouverture ».
  const autres = (d.projets ?? []).filter(x => x.nom !== p.nom).map(x => motsCles(x.nom))
  const partages = () => plan.filter(x => siens.some(m => x.mots.has(m)) && !autres.some(nom => nomme(x.mots, nom)))
  return (enEntier.length > 0 ? enEntier : partages()).map(x => caseDe(x.s))
}

// Ce qu'il faut lire d'abord sur une carte : ce qui bloque, ce qui avance, ce qui reste, puis ce qui est coché.
const RANG: Record<EtatEtape, number> = { bloque: 0, ici: 1, avenir: 2, pret: 3, fait: 4 }
export const pointsALire = (cases: Case[], max: number) => {
  const gardes = new Set([...cases].sort((a, b) => RANG[a.etat] - RANG[b.etat]).slice(0, max))
  return cases.filter(x => gardes.has(x))
}

/** Le segment d'un livrable : la matière de sa jauge. */
export const etatDeJauge = (p: Projet): EtatSegment => (p.etat === 'deploye' || p.etat === 'fait' ? 'fait' : p.etat === 'refuse' ? 'a-faire' : p.etat)
export const pctDeJauge = (p: Projet) => (p.etat === 'refuse' ? 0 : pourcentProjet(p))

// --- Les points d'un travail : les mêmes dans chaque vue ---

// Toutes les écritures comptent ; un nom sans lettre ni chiffre ne ressemble à aucun autre.
const nu = (s: string) => sansAccents(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const estLeMeme = (a: string, b: string) => nu(a) !== '' && nu(a) === nu(b)

// Une étape et une création du même nom sont le même travail : elle en prend le blocage, l'avancée et l'attente, jamais la coche verte.
export const pointsDe = (segments: Segment[], projets: Projet[]): Segment[] =>
  segments.map(s => {
    const p = s.etat === 'fait' ? undefined : projets.find(x => estLeMeme(x.nom, s.nom))
    if (!p || estRefuse(p)) return s
    const dite: Segment = attendToi(p) ? { ...s, attend: true } : s
    if (p.etat === 'a-faire') return dite
    if (p.etat === 'bloque' || p.etat === 'en-cours') return { ...dite, etat: p.etat, part: s.part || pourcentProjet(p) }
    // La création est prête, l'étape pas encore cochée : il reste à la relire.
    return { ...dite, etat: 'developpe', part: Math.min(99, pourcentProjet(p)) }
  })

/** Ses étapes, puis la création qui bloque sans qu'une étape la nomme ; sans étape, ses créations. Le pourcentage, lui, tient compte de tout.
    Toutes les étapes cochées, les créations qui restent en sont la suite, comme dans « Étape 9 sur 10 » : la barre ne dit pas « fini » trop tôt. */
export const pointsDuTravail = (d: Demande | null, projets: Projet[], plan?: Parameters<typeof segmentsPlan>[0] | null): Segment[] => {
  const etapes = d ? segmentsEtapes(d, estFinie(d)) : plan ? segmentsPlan(plan) : []
  if (etapes.length === 0) return d ? segmentsDe(d, projets) : []
  const toutCoche = etapes.every(s => s.etat === 'fait')
  const restent = d && estFinie(d) ? [] : projets.filter(p => !estFini(p) && !estRefuse(p))
  // Ce qui bloque se compte toujours, même quand aucune étape ne porte son nom.
  const ensuite = restent.filter(p => toutCoche || (p.etat === 'bloque' && !etapes.some(s => estLeMeme(s.nom, p.nom))))
  return [...pointsDe(etapes, projets), ...ensuite.map(p => segmentDuProjet(p))]
}

/** « 5 étapes sur 8 » : autant que de morceaux sur la barre. Toutes cochées, ce qui reste à créer y entre : jamais « 8 sur 8 » à côté de « 90 % ». */
export const direCochees = (points: Segment[]) => direEtapes(points.filter(s => s.etat === 'fait').length, points.length)

// --- Des comptes qui s'ouvrent ---

const LISTES_MAX = 8
/** Chaque compte ouvre ce qu'il compte : au survol, la liste ; d'un clic, le tableau par colonnes. */
export const compteursOuverts = (o: Outils, cle: string, segments: Segment[], ouvrir: () => unknown) =>
  fixe(
    o,
    rang(
      o,
      comptesDe(segments).map(x => {
        const estSien = x.ton === 'toi'
        const siens = segments.filter(s => (estSien ? estAToi(s) : s.etat === x.etat && !estAToi(s)))
        const dit = `${x.n} ${x.mot}`
        const sienne = `${cle}-${estSien ? 'toi' : x.etat}`
        return avecFiche(
          o,
          sienne,
          cliquable(o, `${sienne}-ouvrir`, `${dit}: view`, ouvrir, compteurs(o, [x])),
          () => feuille(o, dit, '', [...siens.slice(0, LISTES_MAX).map(s => ligneACocher(o, caseDe(s), null, 'footnote', LARGEUR_FICHE)), siens.length > LISTES_MAX ? legende(o, `+ ${siens.length - LISTES_MAX}`) : null]),
          { flexShrink: 0 },
        )
      }),
      { ecart: 4 },
    ),
  )
