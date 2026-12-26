// Les pièces communes aux pages du tableau de bord : titres, lignes à cliquer, murs d'images, demandes à déplier.
// Structure relevée sur Lovable (grandes images, recherche, filtre d'état), Airtable (galerie), Jobber (à faire, activité).
import type { MissionVue } from './missions'
import type { Commun, Demande, EtatProjet, Question, Releve } from '../../types'
import type { CommandesAtelier } from './atelier'
import type { Fiche } from './bandeau'
import {
  AMBRE,
  COULEUR_ETAT,
  GRIS,
  PISTE,
  SANS_BORD,
  ajuste,
  barreDemande,
  bouton,
  carteProjet,
  chiffreDe,
  cliquable,
  compteEtapes,
  dire,
  enLignes,
  fixe,
  image,
  largeurUtile,
  listeEtapes,
  signe,
  souple,
} from './briques'
import type { Commandes, Outils } from './briques'
import { tuile, vide } from './dessin'
import type { OngletPoste, Poste } from './etat'
import { abreger, gesteDemande, lienDe, verbeOuvrir } from './phrases'
import { LIGNE, RANG, enBarre, enRang, paquets } from './rangees'
import {
  LIBELLES,
  PX_PAR_COLONNE,
  attendToi,
  estArretee,
  estConversation,
  estFinie,
  etapeCourante,
  familleDe,
  familleDuProjet,
  ilYa,
  nomFamille,
  largeurPleine,
  ordonnerProjets,
  pourcent,
  pourcentProjet,
  quandProjet,
  segmentsEtapes,
} from './regle'
import type { Avancee, LigneAToi, VueDossier } from './regle'
import type { Confirme } from './lignes'

// À côté de la conversation, dans toute la fenêtre, ou réduit à une vignette.
export type Place = 'cote' | 'plein' | 'petit'

export type EtatPoste = {
  poste: Poste
  demandes: Demande[]
  illisible: boolean
  dossiers: VueDossier[]
  aToi: LigneAToi[]
  missions: MissionVue[]
  aRelire: Question[]
  commun: Commun | null
  visiteAvant: number
  fiche: Fiche | null
  confirmation: Confirme | null
  releve: Releve | null
  releveEnCours: boolean
}

export type CommandesPoste = Commandes &
  CommandesAtelier & {
    retirer: () => unknown
    allerA: (onglet: OngletPoste) => unknown
    montrer: (ou: Partial<Poste>) => unknown // la page « Projets », sur ce filtre
    chercher: (texte: string) => unknown
    effacer: () => unknown
    filtrer: (etat: EtatProjet | null) => unknown
    choisirDossier: (cle: string | null) => unknown
    ranger: (parDemande: boolean) => unknown
    tourner: (page: number) => unknown
    deplier: (cle: string) => unknown
    agrandir: () => unknown
  }

export type Contenu = (JSX.Element | false | null)[]

// --- Les mesures ---

export const GOUTTIERE = 12
export const LARGE = 900 // au-delà, la page tient sur deux colonnes
export const largeurDe = largeurUtile
const enColonne = (o: Outils, largeur: number): Outils => ({ ...o, colonnes: largeur / PX_PAR_COLONNE })
export const placesPour = (largeur: number) => (largeur < 330 ? 1 : largeur < 700 ? 2 : largeur < 1000 ? 3 : 4)

// --- La mise en page ---

export const pile = (o: Outils, contenu: Contenu, ecart = 1) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" rowGap={ecart}>
      {contenu}
    </Box>
  )
}

// Deux colonnes, en parts : chacune sait la largeur qu'elle aura, sans jamais dépasser la page.
const ENTRE_COLONNES = 28
export const enDeux = (o: Outils, part: number, gauche: (o: Outils) => Contenu, droite: (o: Outils) => Contenu, ecart: number) => {
  const { Box } = o.el
  const place = largeurDe(o) - ENTRE_COLONNES
  const colonne = (p: number, contenu: (o: Outils) => Contenu) => (
    <Box flexDirection="column" flexGrow={p} flexShrink={1} width={0} minWidth={0} rowGap={ecart}>
      {contenu(enColonne(o, (place * p) / 100))}
    </Box>
  )
  return (
    <Box flexDirection="row" columnGap="lg" alignItems="flex-start">
      {colonne(part, gauche)}
      {colonne(100 - part, droite)}
    </Box>
  )
}

export const boutons = (o: Outils, contenu: Contenu) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" columnGap="xs" rowGap={0.4} flexWrap="wrap" alignItems="center">
      {contenu}
    </Box>
  )
}

export const carton = (o: Outils, contenu: Contenu) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={PISTE} padding={0} paddingX={1.3} paddingY={1} rowGap={0.8}>
      {contenu}
    </Box>
  )
}

export const titre = (o: Outils, nom: string, detail: string | JSX.Element = '', fin: JSX.Element | null = null) =>
  enRang(o, [fixe(o, dire(o, nom, { taille: 'body', graisse: 'semibold' })), souple(o, typeof detail === 'string' ? dire(o, detail, { couleur: GRIS }) : detail), fin && fixe(o, fin)], 1, 24)

export const lien = (o: Outils, cle: string, texte: string, presser: () => unknown) => cliquable(o, cle, texte, presser, enRang(o, [dire(o, `${texte} →`, { couleur: GRIS })]))

// Une ligne entière à cliquer, qui se teinte sous la souris.
export const rang = (o: Outils, cle: string, label: string, presser: () => unknown, contenu: Contenu, hauteur = RANG) => {
  const { Box } = o.el
  return cliquable(
    o,
    cle,
    label,
    presser,
    <Box
      key={`${cle}-fond`}
      flexDirection="row"
      alignItems="center"
      columnGap={1}
      height={enLignes(hauteur)}
      borderStyle="round"
      borderColor={SANS_BORD}
      padding={0}
      paddingX={0.7}
      hover={{ backgroundColor: PISTE }}
    >
      {contenu}
    </Box>,
  )
}

export const aDroite = (o: Outils, contenu: JSX.Element, largeur: number) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" width={largeur} flexShrink={0} justifyContent="flex-end">
      {contenu}
    </Box>
  )
}

export const deuxLignes = (o: Outils, dessus: string, dessous: string, couleur: string = GRIS) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexGrow={1} width={0} minWidth={0}>
      {dire(o, dessus, { graisse: 'medium' })}
      {dire(o, dessous, { taille: 'caption', couleur })}
    </Box>
  )
}

// Une partie qui s'ouvre et se referme. « deplies » retient ce que la personne a changé, pas ce qui est ouvert d'office.
export const repli = (o: Outils, e: EtatPoste, c: CommandesPoste, cle: string, nom: string, n: number, contenu: () => Contenu, estOuvertDOffice = false) => {
  if (n === 0) return null
  const estOuvert = e.poste.deplies.includes(cle) !== estOuvertDOffice
  return pile(o, [
    rang(o, `repli-${cle}`, `${nom}, ${n}`, () => c.deplier(cle), [
      fixe(o, dire(o, estOuvert ? '▾' : '▸', { couleur: GRIS })),
      souple(o, dire(o, nom, { graisse: 'medium' })),
      fixe(o, dire(o, String(n), { couleur: GRIS })),
    ]),
    ...(estOuvert ? contenu() : []),
  ])
}

// --- Les sous-projets, en images puis en lignes ---

// Le projet d'une ligne, en petit ; sans place, le nom de la chose passe d'abord.
export const deQuelProjet = (o: Outils, a: { demande: Avancee['demande']; projet?: Avancee['projet'] | undefined }) =>
  largeurDe(o) >= 420 &&
  fixe(o, dire(o, nomFamille(a.projet ? familleDuProjet({ demande: a.demande, projet: a.projet }) : familleDe(a.demande)), { taille: 'caption', couleur: GRIS }))

export const mur = (o: Outils, c: Commandes, cle: string, avancees: Avancee[], places: number, estNeuf: (a: Avancee) => boolean = () => false): Contenu => {
  const { Box } = o.el
  const largeur = Math.floor((largeurPleine(o.colonnes) - GOUTTIERE * (places - 1)) / places)
  const hauteur = Math.round((largeur * 5) / 8)
  const trous = (places - (avancees.length % places)) % places
  const cases = [
    ...avancees.map((a, i) => carteProjet(o, c, `${cle}-${i}`, a.demande, a.projet, 'grande', { largeur, hauteur, estNeuf: estNeuf(a) })),
    ...Array.from({ length: trous }, () => ajuste(o, image(o, vide(largeur, hauteur), '', largeur, hauteur))),
  ]
  return paquets(cases, places).map(ligne => (
    <Box flexDirection="row" columnGap="sm" justifyContent="space-between">
      {ligne}
    </Box>
  ))
}

// Là où plusieurs projets se mêlent, chaque ligne dit le sien.
export const rangProjet = (o: Outils, c: Commandes, cle: string, { demande: d, projet: p }: Avancee, estMele = false) =>
  rang(o, cle, `${p.nom}, ${LIBELLES[p.etat]}`, () => c.ouvrirFiche(d, p), [
    fixe(o, signe(o, p.etat)),
    souple(o, dire(o, p.nom)),
    estMele && deQuelProjet(o, { demande: d, projet: p }),
    attendToi(p) && fixe(o, dire(o, 'À toi', { taille: 'caption', couleur: AMBRE, graisse: 'semibold' })),
    fixe(o, dire(o, [LIBELLES[p.etat], chiffreDe(p)].filter(Boolean).join(' · '), { couleur: COULEUR_ETAT[p.etat] })),
    largeurDe(o) >= 420 && aDroite(o, dire(o, quandProjet(p) > 0 ? ilYa(quandProjet(p), o.maintenant) : '', { taille: 'caption', couleur: GRIS }), 11),
  ])

// Les mêmes, l'un sous l'autre ; sur deux colonnes quand la page est large, pour que l'œil n'ait pas à la traverser.
export const rangsProjets = (o: Outils, c: Commandes, cle: string, avancees: Avancee[], estMele = false) => {
  const rangs = (x: Outils, garder: (i: number) => boolean = () => true) =>
    [pile(x, avancees.map((a, i) => (garder(i) ? rangProjet(x, c, `${cle}-${i}`, a, estMele) : null)), 0)]
  return largeurDe(o) >= LARGE && avancees.length > 1 ? enDeux(o, 50, g => rangs(g, i => i % 2 === 0), d => rangs(d, i => i % 2 === 1), 0) : rangs(o)[0]!
}

// --- Une demande : sa barre, sa prochaine étape, ses sous-projets en petit ; dépliée, tout son détail ---

const TUILE = { l: 64, h: 40 }
const ETAPES_MAX = 14

const detail = (o: Outils, c: Commandes, cle: string, d: Demande, projets: Demande['projets'] & object): Contenu => {
  const app = estConversation(d.app) && d.app !== o.app ? d.app : null
  const adresse = lienDe({ ...(d.lien ? { lien: d.lien } : {}), ...(d.note ? { note: d.note } : {}) })
  return [
    (d.etapes?.length ?? 0) > 0 && listeEtapes(o, segmentsEtapes(d.etapes!, estFinie(d)), ETAPES_MAX),
    projets.length > 0 && pile(o, projets.map((projet, i) => rangProjet(o, c, `${cle}-ligne-${i}`, { demande: d, projet })), 0),
    d.note ? dire(o, abreger(d.note, 420), { couleur: GRIS, lignes: 6 }) : null,
    boutons(o, [
      adresse !== null && bouton(o, `${cle}-ouvrir`, verbeOuvrir(adresse), () => c.ouvrir(adresse), true),
      bouton(o, `${cle}-geste`, gesteDemande(d).verbe, () => c.gesteDemande(d)),
      app !== null && bouton(o, `${cle}-aller`, 'Aller à la conversation', () => c.aller(app, d.titre)),
    ]),
  ]
}

export const blocDemande = (o: Outils, e: EtatPoste, c: CommandesPoste, cle: string, d: Demande, estOuvertDOffice = false) => {
  const marque = `demande:${d.id}`
  const estOuvert = e.poste.deplies.includes(marque) !== estOuvertDOffice
  const projets = ordonnerProjets(d.projets ?? [], o.maintenant)
  const places = Math.max(1, Math.floor((largeurDe(o) - 40 - 30) / (TUILE.l + 6)))
  const visibles = projets.slice(0, places)
  const suivante = etapeCourante(d)
  return carton(o, [
    cliquable(
      o,
      cle,
      `${d.titre}, ${pourcent(d)} %`,
      () => c.deplier(marque),
      pile(
        o,
        [
          enRang(o, [
            souple(o, dire(o, d.titre, { taille: 'body', graisse: 'semibold', lignes: 2 })),
            fixe(o, dire(o, compteEtapes(d), { taille: 'caption', couleur: GRIS })),
            !estArretee(d) && fixe(o, dire(o, `${pourcent(d)} %`, { graisse: 'semibold' })),
            fixe(o, dire(o, estOuvert ? '▾' : '▸', { couleur: GRIS })),
          ]),
          enBarre(o, barreDemande(o, d)),
        ],
        0.4,
      ),
    ),
    !estOuvert && suivante !== undefined && dire(o, `Prochaine étape : ${suivante}`, { couleur: GRIS }),
    !estOuvert &&
      visibles.length > 0 &&
      enRang(
        o,
        [
          ...visibles.map((p, i) => {
            const label = `${p.nom}, ${LIBELLES[p.etat]}`
            const dessin = tuile({ photo: o.photos.timbre(p.apercu), etat: p.etat, pct: pourcentProjet(p) }, TUILE.l, TUILE.h)
            return fixe(o, cliquable(o, `${cle}-${i}`, label, () => c.ouvrirFiche(d, p), image(o, dessin, label, TUILE.l, TUILE.h)))
          }),
          projets.length > visibles.length && fixe(o, dire(o, `+${projets.length - visibles.length}`, { taille: 'caption', couleur: GRIS })),
        ],
        0.8,
      ),
    ...(estOuvert ? detail(o, c, cle, d, projets) : []),
  ])
}

export const rien = (o: Outils, texte: string) => enRang(o, [dire(o, texte, { couleur: GRIS })], 1, LIGNE)
