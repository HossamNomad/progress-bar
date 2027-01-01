// Les briques communes au bandeau et au tableau de bord : barres, images cliquables, fiches au survol, gestes.
// Structure relevée sur Manus (bande au-dessus du champ), Plane (barre découpée), Cursor (grande vue et petites vues dessous).
import type { MissionVue } from './missions'
import type { EngineInterface as Dollar } from 'claude-code'

import type { Demande, EtatProjet, Projet, Question } from '../../types'
import { carte, ligneCarte, petiteCarte, planche, signeSeul } from './dessin'
import type { Carte } from './dessin'
import type { Album } from './photos'
import { abreger, gesteDe, gesteDemande, lienDe, verbeOuvrir } from './phrases'
import {
  LIBELLES,
  PX_PAR_COLONNE,
  bilanProjets,
  depuis,
  direEcheance,
  direEtapes,
  dossierDe,
  estArretee,
  estConversation,
  estFilm,
  estFini,
  estFinie,
  estOuverte,
  estRefuse,
  etiquetteDe,
  nomDossier,
  nomsVues,
  pourcent,
  pourcentProjet,
  resumerEtapes,
  segmentsDemande,
  segmentsEtapes,
  segmentsProjet,
} from './regle'
import type { EtatSegment, Impact, LigneEtape, PartImpact, Segment, VueDossier } from './regle'
import { groupe } from './guet'
import type { Guet } from './guet'
import type { GesteDit, Sorte } from './reponses'

export type Elements = ReturnType<Dollar['ui']['resolve']>
type ElementsDeBureau = Extract<Elements, { Svg: unknown }>

export type Outils = {
  el: Elements
  photos: Album
  colonnes: number // largeur utile, en caractères
  maintenant: number
  app: string | null // cette conversation, « local_… »
  aCartes: boolean // seule l'application de bureau dessine un bouton qui contient une image
  sansFiches: boolean // ni téléphone ni page neuve : pas de survol, ou trop lourd
  guet?: Guet // attend que la souris s'arrête ; sans lui, une fiche s'ouvre dès qu'elle passe
  suivie?: string | null // le travail que la personne a choisi de suivre dans cette conversation
}

// Ce qu'un clic déclenche ; register.tsx le fait. Aucun n'envoie quoi que ce soit à la place de la personne.
export type Commandes = {
  ouvrir: (lien: string) => unknown
  ouvrirFiche: (d: Demande, p: Projet) => unknown
  fermerFiche: () => unknown
  choisirVue: (i: number | null) => unknown
  geste: (d: Demande, p: Projet, vue?: string, estLue?: boolean) => unknown
  gesteDemande: (d: Demande) => unknown
  aller: (app: string, titre: string) => unknown
  repondre: (q: Question, sorte: Sorte) => unknown
  plusTard: (cle: string) => unknown
  lancerMission: (m: MissionVue) => unknown // la copie et ouvre Skydive : c'est lui qui colle et envoie
  missionFaite: (m: MissionVue) => unknown
  suivre?: (id: string | null) => unknown // dans la barre seulement
}

export const VERT = 'success'
export const BLEU = 'suggestion'
export const VIOLET = 'autoAccept'
export const ROUGE = 'error'
export const AMBRE = 'warning'
export const GRIS = 'inactive'
export const PISTE = 'promptBorder'
export const SANS_BORD = '#00000000'
// Un aplat prend une teinte adoucie ; un texte garde celle du thème, qui reste lisible de jour comme de nuit.
const APLATS: Record<string, string> = { [VERT]: '#4FA578', [BLEU]: '#6690DC', [VIOLET]: '#9480D6', [ROUGE]: '#D06E70', [AMBRE]: '#D2954A', [GRIS]: '#A3A3A0' }
export const aplat = (couleur: string) => APLATS[couleur] ?? couleur
// Un verre bleuté, de jour comme de nuit : ce qui est choisi, et ce qu'on survole.
export const VERRE = { choisi: '#6A86E626', survol: '#6A86E616' }

export const COULEUR_ETAT: Record<EtatProjet, string> = {
  'a-faire': GRIS,
  'en-cours': BLEU,
  developpe: VIOLET,
  deploye: VERT,
  fait: VERT,
  bloque: ROUGE,
  refuse: GRIS,
}
const COULEUR_SEGMENT: Record<EtatSegment, string> = { fait: VERT, 'en-cours': BLEU, developpe: VIOLET, bloque: ROUGE, 'a-faire': PISTE }
const MOT_SEGMENT: Record<EtatSegment, string> = { fait: '✓ Fait', 'en-cours': 'En cours', developpe: 'Développé', bloque: 'Bloqué', 'a-faire': 'À faire' }

// Une hauteur se donne en lignes de 20 px, une largeur en caractères : le reste du dessin compte en pixels.
export const enLignes = (px: number) => px / 20
export const largeurUtile = (o: Outils) => Math.floor(o.colonnes * PX_PAR_COLONNE)

// --- Le texte ---

type Style = {
  couleur?: string
  graisse?: 'regular' | 'medium' | 'semibold'
  taille?: 'caption' | 'footnote' | 'body' | 'heading'
  lignes?: number // coupe au-delà ; 1 par défaut
}

// Un « ? » ou un « % » ne part jamais seul à la ligne.
const insecables = (t: string) => t.replace(/ ([?!:;»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0')

export const dire = (o: Outils, texte: string, { couleur, graisse, taille = 'footnote', lignes = 1 }: Style = {}) => {
  const { Text } = o.el
  return (
    <Text size={taille} tabular {...(couleur ? { color: couleur } : {})} {...(graisse ? { weight: graisse } : {})} {...(lignes > 1 ? { maxLines: lignes } : { wrap: 'truncate-end' as const })}>
      {insecables(texte)}
    </Text>
  )
}

// Ce qui garde sa largeur, et ce qui prend le reste de la ligne en se coupant.
export const fixe = (o: Outils, contenu: JSX.Element) => {
  const { Box } = o.el
  return <Box flexShrink={0}>{contenu}</Box>
}
export const souple = (o: Outils, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0} minWidth={0}>
      {contenu}
    </Box>
  )
}

// --- Les barres ---

const HAUTEUR_BARRE = 0.3

// Un trait arrondi. Sans bord visible, le bord n'est là que pour l'arrondi : l'application n'arrondit que les boîtes bordées.
const trait = (o: Outils, couleur: string, part: number, hauteur: number, bord = SANS_BORD) => {
  const { Box } = o.el
  return <Box borderStyle="round" borderColor={aplat(bord)} backgroundColor={aplat(couleur)} padding={0} height={hauteur} minWidth={0} width={0} flexGrow={part} />
}

const rangeeDeTraits = (o: Outils, ecart: number, traits: (JSX.Element | false)[]) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" flexGrow={1} width={0} minWidth={0} columnGap={ecart}>
      {traits}
    </Box>
  )
}

// Un segment : plein quand il est fait, entamé quand il est en cours, vide sinon. Toujours d'un seul tenant : une étape, un morceau.
const segment = (o: Outils, s: Segment, hauteur: number) => {
  if (s.etat === 'a-faire') return trait(o, PISTE, 1, hauteur)
  const couleur = COULEUR_SEGMENT[s.etat]
  if (s.etat === 'fait' || s.etat === 'developpe' || s.part >= 100) return trait(o, couleur, 1, hauteur)
  const { Box } = o.el
  return (
    <Box flexDirection="row" borderStyle="round" borderColor={PISTE} backgroundColor={PISTE} padding={0} height={hauteur} minWidth={0} width={0} flexGrow={1}>
      <Box borderStyle="round" borderColor={aplat(couleur)} backgroundColor={aplat(couleur)} padding={0} width={`${Math.max(s.part, 34)}%`} />
    </Box>
  )
}

export const barreContinue = (o: Outils, pct: number, couleur: string, hauteur = HAUTEUR_BARRE) =>
  rangeeDeTraits(o, 0.25, [pct > 0 && trait(o, couleur, Math.max(pct, 3), hauteur), pct < 100 && trait(o, PISTE, 100 - pct, hauteur)])

// Des parts d'un tout, chacune de sa couleur ; ce qui reste se voit à la piste.
export const barreParts = (o: Outils, parts: [number, string][], hauteur = HAUTEUR_BARRE) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" height={enLignes(8)} alignItems="center">
      {rangeeDeTraits(o, 0.25, parts.map(([part, couleur]) => part > 0 && trait(o, couleur, part, hauteur)))}
    </Box>
  )
}

const ecartDe = (segments: Segment[]) => (segments.length > 8 ? 0.25 : 0.5)
export const barreSegments = (o: Outils, segments: Segment[], hauteur = HAUTEUR_BARRE) =>
  rangeeDeTraits(
    o,
    ecartDe(segments),
    segments.map(s => segment(o, s, hauteur)),
  )

// Au-delà de huit morceaux dans une petite barre, on ne les distingue plus : une barre d'un seul tenant se lit mieux.
const MORCEAUX_LISIBLES = 8
export const barreDemande = (o: Outils, d: Demande, hauteur = HAUTEUR_BARRE) => {
  const segments = segmentsDemande(d)
  if (estArretee(d)) return barreContinue(o, pourcent(d), GRIS, hauteur)
  return segments && segments.length <= MORCEAUX_LISIBLES
    ? barreSegments(o, segments, hauteur)
    : barreContinue(o, pourcent(d), estFinie(d) ? VERT : BLEU, hauteur)
}

export const barreProjet = (o: Outils, p: Projet, hauteur = HAUTEUR_BARRE) => {
  const segments = segmentsProjet(p)
  return segments ? barreSegments(o, segments, hauteur) : barreContinue(o, pourcentProjet(p), COULEUR_ETAT[p.etat], hauteur)
}

// Vert : ce qui est fini depuis sept jours. Bleu : l'avancement de ce qui est ouvert.
export const barreDossier = (o: Outils, v: VueDossier, hauteur = HAUTEUR_BARRE) => {
  const reste = Math.max(0, 100 - v.partFinie - v.partEnCours)
  return rangeeDeTraits(o, 0.25, [
    v.partFinie > 0 && trait(o, VERT, v.partFinie, hauteur),
    v.partEnCours > 0 && trait(o, BLEU, v.partEnCours, hauteur),
    reste > 0 && trait(o, PISTE, reste, hauteur),
  ])
}

// La barre du projet, séparée entre ce qui vient d'ici (vert) et d'ailleurs (gris) : plein, c'est fait ; creux, c'est à finir.
// La part d'ici se voit toujours, même petite.
const TEINTES_IMPACT: Record<PartImpact, { fond: string; bord?: string }> = {
  faitIci: { fond: VERT },
  resteIci: { fond: PISTE, bord: VERT },
  faitAilleurs: { fond: GRIS },
  resteAilleurs: { fond: PISTE },
}
export const barreImpact = (o: Outils, i: Impact, hauteur = HAUTEUR_BARRE) =>
  rangeeDeTraits(
    o,
    0.25,
    (['faitAilleurs', 'faitIci', 'resteIci', 'resteAilleurs'] as const).map(
      part => i[part] > 0 && trait(o, TEINTES_IMPACT[part].fond, part === 'faitIci' || part === 'resteIci' ? Math.max(i[part], 3) : i[part], hauteur, TEINTES_IMPACT[part].bord),
    ),
  )
export const pastilleImpact = (o: Outils, part: PartImpact) => {
  const { Box } = o.el
  const { fond, bord = SANS_BORD } = TEINTES_IMPACT[part]
  return <Box borderStyle="round" borderColor={aplat(bord)} padding={0} width={1} height={0.4} backgroundColor={aplat(fond)} />
}

// --- Les images et ce qui se clique ---

// À n'appeler que là où `aCartes` est vrai : ailleurs l'élément n'existe pas.
export const image = (o: Outils, source: string, alt: string, largeur: number, hauteur: number) => {
  const { Svg } = o.el as ElementsDeBureau
  return <Svg source={source} alt={alt} width={largeur} height={hauteur} />
}

export const signe = (o: Outils, etat: EtatProjet, taille = 10) => image(o, signeSeul(etat, taille), LIBELLES[etat], taille, taille)

// Plein : le geste à faire. Bordé : une voie parmi d'autres, à égalité. Nu : tout le reste.
export const bouton = (o: Outils, cle: string, label: string, presser: () => unknown, style: boolean | GesteDit['style'] = false) => {
  const { Button } = o.el
  const dehors = style === 'borde' ? { variant: 'secondary' as const } : style ? { variant: 'primary' as const } : { plain: true as const }
  return <Button key={cle} label={label} {...dehors} onPress={() => presser()} />
}
export const enBoutons = (o: Outils, gestes: GesteDit[]) => gestes.map(g => bouton(o, g.cle, g.mot, g.faire, g.style))

// Un dessin entier qui se clique ; le label est ce que lisent ceux qui ne le voient pas.
// Le contenu s'étire à la largeur du bouton : une brique `souple` (largeur nulle) s'y pose dans une rangée, jamais seule.
export const cliquable = (o: Outils, cle: string, label: string, presser: () => unknown, contenu: JSX.Element) => {
  const { Button } = o.el
  return (
    <Button key={cle} plain label={label} onPress={() => presser()}>
      {contenu}
    </Button>
  )
}

// Une pastille à cliquer : onglet, filtre, compteur.
export const puce = (o: Outils, cle: string, label: string, estActive: boolean, presser: () => unknown, contenu: JSX.Element[], hauteur = 0.2, marge = 1) => {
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
      columnGap={0.7}
      borderStyle="round"
      borderColor={SANS_BORD}
      padding={0}
      paddingX={marge}
      paddingY={hauteur}
      backgroundColor={estActive ? VERRE.choisi : SANS_BORD}
      hover={{ backgroundColor: estActive ? VERRE.choisi : VERRE.survol }}
    >
      {contenu}
    </Box>,
  )
}

// L'application borne une fiche à 360 px, marges comprises : à 316, il reste un peu d'air.
export const LARGEUR_FICHE = 316
const PX_PAR_CARACTERE = 8.4

// Un élément et ce qui s'ouvre au-dessus au survol. Avec un guetteur, seule la fiche où la souris s'est arrêtée entre
// dans le dessin ; toutes sont pourtant préparées, pour que leurs images soient déjà là.
export const ancre = (o: Outils, cle: string, mesure: Record<string, unknown>, contenu: JSX.Element | null, fiche: () => JSX.Element) => {
  const { Box } = o.el
  const rang = o.guet?.ancres.push(cle)
  const dedans = fiche()
  const estLa = !o.guet || o.guet.montree === null || o.guet.montree === cle
  return (
    <Box key={cle} {...mesure} {...(rang ? { hover: { backgroundColor: SANS_BORD, scope: groupe(rang) } } : {})}>
      {contenu}
      {estLa && (
        <Box position="absolute" display="none" hover={{ display: 'flex' }}>
          {dedans}
        </Box>
      )}
    </Box>
  )
}

// Une boîte et sa fiche au survol ; on peut y cliquer.
export const avecFiche = (o: Outils, cle: string, contenu: JSX.Element, fiche: () => JSX.Element, mesure: Record<string, unknown> = {}, largeur = LARGEUR_FICHE) => {
  const { Box } = o.el
  const boite = { flexDirection: 'column' as const, minWidth: 0, ...mesure }
  if (o.sansFiches) {
    return (
      <Box key={cle} {...boite}>
        {contenu}
      </Box>
    )
  }
  return ancre(o, cle, boite, contenu, () => (
    <Box flexDirection="column" width={largeur / PX_PAR_CARACTERE} rowGap={0.8}>
      {fiche()}
    </Box>
  ))
}

export const SOUPLE = { flexGrow: 1, flexShrink: 1, width: 0 }

// Une image à la largeur pleine, qui rétrécit d'un cheveu pour tomber juste.
export const ajuste = (o: Outils, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexShrink={1} minWidth={0}>
      {contenu}
    </Box>
  )
}

// --- Les étapes ---

export const lignesEtapes = (o: Outils, lignes: LigneEtape[]) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column">
      {lignes.map(l =>
        dire(o, `${l.etat === 'fait' ? '✓' : l.etat === 'a-faire' ? '○' : '▸'} ${l.texte}`, {
          couleur: l.etat === 'a-faire' ? GRIS : l.etat === 'fait' ? 'text' : COULEUR_SEGMENT[l.etat],
          ...(l.etat === 'fait' || l.etat === 'a-faire' ? {} : { graisse: 'medium' as const }),
        }),
      )}
    </Box>
  )
}

export const listeEtapes = (o: Outils, segments: Segment[], max: number) => lignesEtapes(o, resumerEtapes(segments, max))

const ETAPES_SURVOLEES = 24

// La grande barre : chaque segment dit son nom au survol. La zone sensible déborde la barre, trop fine pour être visée.
export const barreEtapes = (o: Outils, cle: string, segments: Segment[]) => {
  const { Box } = o.el
  if (o.sansFiches || segments.length > ETAPES_SURVOLEES) {
    return (
      <Box key={cle} flexDirection="row" height={0.7} alignItems="center">
        {barreSegments(o, segments)}
      </Box>
    )
  }
  return (
    <Box key={cle} flexDirection="row" columnGap={ecartDe(segments)}>
      {segments.map((s, i) =>
        ancre(o, `${cle}-${i}`, { flexDirection: 'row', flexGrow: 1, width: 0, minWidth: 0, height: 0.7, alignItems: 'center' }, segment(o, s, HAUTEUR_BARRE), () => (
          <Box flexDirection="column">
            {dire(o, s.nom, { graisse: 'medium', lignes: 3 })}
            {dire(o, MOT_SEGMENT[s.etat], { taille: 'caption', couleur: s.etat === 'a-faire' ? GRIS : COULEUR_SEGMENT[s.etat] })}
          </Box>
        )),
      )}
    </Box>
  )
}

// --- Un sous-projet ---

export const chiffreDe = (p: Projet) => (estFini(p) || p.etat === 'a-faire' || estRefuse(p) || pourcentProjet(p) >= 100 ? '' : `${pourcentProjet(p)} %`)

const labelProjet = (p: Projet) => [p.nom, LIBELLES[p.etat], chiffreDe(p)].filter(Boolean).join(', ')

// « En ligne · il y a 3 h · Dans 2 jours ».
export const etatEnMots = (o: Outils, p: Projet) =>
  [LIBELLES[p.etat], chiffreDe(p), estFini(p) || estRefuse(p) ? '' : direEcheance(p.echeance, o.maintenant), depuis({ ...(p.etatLe ?? p.maj ? { maj: p.etatLe ?? p.maj } : {}) }, o.maintenant)]
    .filter(Boolean)
    .join(' · ')

// `photo` : déjà choisie par qui dessine une grande série, pour que chaque carte ait la sienne avant les fiches au survol.
export type Cadre = { largeur: number; hauteur: number; estNeuf?: boolean; retard?: number | null; photo?: string | null }

const dessinDe = (o: Outils, p: Projet, photo: string | null, { largeur, hauteur, estNeuf = false, retard = null }: Cadre): Carte => ({
  largeur,
  hauteur,
  photo,
  nom: p.nom,
  etat: p.etat,
  mot: LIBELLES[p.etat],
  chiffre: chiffreDe(p),
  segments: segmentsProjet(p),
  pct: pourcentProjet(p),
  note: abreger(p.note, 160),
  pastille: etiquetteDe(p, estNeuf, o.maintenant),
  film: estFilm(p),
  anime: estNeuf ? retard : null,
})

const conversationDe = (o: Outils, d: Demande) => (estConversation(d.app) && d.app !== o.app ? d.app : null)

// Ce qu'on peut faire d'un sous-projet : l'ouvrir, écrire la bonne phrase dans le champ, aller là où il se construit.
export const gestesProjet = (o: Outils, c: Commandes, cle: string, d: Demande, p: Projet, vue?: string, estLue = false) => {
  const { Box } = o.el
  const lien = lienDe(p)
  const app = conversationDe(o, d)
  return (
    <Box flexDirection="row" columnGap="xs" rowGap={0.4} flexWrap="wrap" alignItems="center">
      {lien && bouton(o, `${cle}-ouvrir`, verbeOuvrir(lien), () => c.ouvrir(lien), true)}
      {bouton(o, `${cle}-geste`, gesteDe(d, p, vue, estLue).verbe, () => c.geste(d, p, vue, estLue))}
      {app && bouton(o, `${cle}-aller`, 'Aller à la conversation', () => c.aller(app, d.titre))}
    </Box>
  )
}

// La fiche au survol d'un sous-projet : ses vues, où il en est, ce qu'on peut en faire. `estLegere` : la vignette seule.
export const ficheProjet = (o: Outils, c: Commandes, cle: string, d: Demande, p: Projet, estLegere = false) => {
  const noms = nomsVues(p)
  const petites = estLegere
    ? []
    : o.photos.petites(p.apercu, p.vues ?? 0, 2).flatMap((photo, i) => (photo ? [{ photo, nom: noms[i + 1] ?? '' }] : []))
  const grande = o.photos.vignette(p.apercu)
  const vues = grande || petites.length ? planche(grande, petites, LARGEUR_FICHE) : null
  const { Box } = o.el
  return (
    <Box flexDirection="column" rowGap={0.8}>
      {vues && image(o, vues.source, `Aperçu de ${p.nom}`, LARGEUR_FICHE, vues.hauteur)}
      <Box flexDirection="column">
        {dire(o, p.nom, { taille: 'body', graisse: 'semibold', lignes: 2 })}
        {dire(o, etatEnMots(o, p), { couleur: COULEUR_ETAT[p.etat] })}
      </Box>
      {(p.etapes?.length ?? 0) > 0 && listeEtapes(o, segmentsEtapes(p, estFini(p)), 6)}
      {p.note && dire(o, abreger(p.note, 240), { couleur: GRIS, lignes: 6 })}
      {gestesProjet(o, c, cle, d, p, undefined, (p.note ?? '').length <= 240)}
    </Box>
  )
}

export type Genre = 'grande' | 'petite' | 'ligne'
const DESSINS: Record<Genre, (c: Carte) => string> = { grande: carte, petite: petiteCarte, ligne: ligneCarte }

// Une carte à cliquer, avec sa fiche au survol. La photo demandée est à la taille où elle se voit.
export const carteProjet = (o: Outils, c: Commandes, cle: string, d: Demande, p: Projet, genre: Genre, cadre: Cadre) => {
  const { vignette, petite, timbre } = o.photos
  const photo = cadre.photo !== undefined ? cadre.photo : (genre === 'grande' ? vignette : genre === 'petite' || cadre.hauteur >= 40 ? petite : timbre)(p.apercu)
  return avecFiche(
    o,
    `zone-${cle}`,
    cliquable(o, cle, labelProjet(p), () => c.ouvrirFiche(d, p), image(o, DESSINS[genre](dessinDe(o, p, photo, cadre)), labelProjet(p), cadre.largeur, cadre.hauteur)),
    () => ficheProjet(o, c, `fiche-${cle}`, d, p, genre !== 'grande'),
    // Avec une autre police, moins de place que prévu : une carte rétrécit plutôt que de déborder.
    { flexShrink: 1 },
  )
}

// --- Une demande ---

export const compteEtapes = (d: Demande) =>
  estArretee(d) ? 'Arrêtée' : estFinie(d) ? 'Finie' : d.etapes?.length ? direEtapes(d.etapes.filter(e => e.fait).length, d.etapes.length) : ''

// La fiche complète d'une demande, au survol de son titre.
// Dans la barre d'un projet, seuls ses sous-projets à lui : une demande peut en porter pour un autre.
export const ficheDemande = (o: Outils, c: Commandes, d: Demande, projets: Projet[] = d.projets ?? []) => {
  const { Box, Text } = o.el
  const dossier = dossierDe(d.front)
  const app = conversationDe(o, d)
  const lien = lienDe({ ...(d.lien ? { lien: d.lien } : {}), ...(d.note ? { note: d.note } : {}) })
  return (
    <Box flexDirection="column" rowGap={0.8}>
      <Box flexDirection="column">
        {dire(o, d.titre, { taille: 'body', graisse: 'semibold', lignes: 3 })}
        {dire(
          o,
          [dossier ? nomDossier(dossier) : '', `${pourcent(d)} %`, compteEtapes(d).toLowerCase(), direEcheance(d.echeance, o.maintenant), depuis(d, o.maintenant)]
            .filter(Boolean)
            .join(' · '),
          { couleur: GRIS },
        )}
      </Box>
      {(d.etapes?.length ?? 0) > 0 && listeEtapes(o, segmentsEtapes(d, estFinie(d)), 8)}
      {projets.length > 0 && (
        <Box flexDirection="column">
          {dire(o, `${projets.length} ${projets.length > 1 ? 'sous-projets' : 'sous-projet'} : ${bilanProjets(projets)}`, { taille: 'caption', couleur: GRIS, lignes: 2 })}
          {projets.slice(0, 7).map(p => (
            <Text size="footnote" wrap="truncate-end">
              {p.nom}
              <Text color={COULEUR_ETAT[p.etat]}>{`  ${LIBELLES[p.etat].toLowerCase()}`}</Text>
            </Text>
          ))}
          {projets.length > 7 && dire(o, `et ${projets.length - 7} autres`, { taille: 'caption', couleur: GRIS })}
        </Box>
      )}
      {d.note && dire(o, abreger(d.note, 240), { couleur: GRIS, lignes: 4 })}
      <Box flexDirection="row" columnGap="xs" rowGap={0.4} flexWrap="wrap" alignItems="center">
        {lien && bouton(o, `demande-${d.id}-ouvrir`, verbeOuvrir(lien), () => c.ouvrir(lien), true)}
        {bouton(o, `demande-${d.id}-geste`, gesteDemande(d).verbe, () => c.gesteDemande(d))}
        {c.suivre && estOuverte(d) && bouton(o, `demande-${d.id}-suivre`, o.suivie === d.id ? 'Ne plus suivre' : 'Suivre ici', () => c.suivre?.(o.suivie === d.id ? null : d.id))}
        {app && bouton(o, `demande-${d.id}-aller`, 'Aller à la conversation', () => c.aller(app, d.titre))}
      </Box>
    </Box>
  )
}
