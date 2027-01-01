// Le bandeau au-dessus du champ : le tableau de bord de cette discussion, et ce qui s'ouvre depuis lui.
// Ici, seulement l'aiguillage : chaque vue a son fichier, et rend des rangées posées sur la même plaque.
import type { Brouillon, Contexte, Demande, Disposition, Equipe, Equipes, EtatProjet, Idee, Projet } from '../../types'
import { aDesLiens, discussions } from './arbre'
import { aToiIci } from './atoi'
import { enLignes, image, largeurUtile } from './briques'
import type { Commandes, Outils } from './briques'
import { creditIci } from './credit'
import { detail } from './detail'
import { elastique } from './dessin'
import { entete } from './entete'
import { aDesAgents, equipe } from './equipe'
import type { Poste } from './etat'
import type { Famille } from './familles'
import { ficheOuverte } from './fiche'
import type { Conso } from './gps'
import type { Higgsfield } from './higgsfield'
import { plaque } from './icones'
import { ideesIci } from './idees'
import type { Rapprochement } from './liens'
import { aRanger, kanban } from './kanban'
import { enUneLigne, essentiel } from './ligne'
import { enColonnes, vientDeSeFaire } from './lignes'
import type { Confirme } from './lignes'
import { aDesLignes, liste } from './liste'
import type { MissionVue } from './missions'
import { projetIci } from './projet'
import { PX_PAR_COLONNE, largeurPleine } from './regle'
import type { Changement, LigneAToi, Nouvelle, Onglet, Reglages, Vue } from './regle'
import { GUETTEUR, PAS, groupe, largeurGuet } from './guet'
import { reglagesIci } from './reglages'
import type { Reponse } from './retours'
import { simple } from './simple'
import { tableau } from './tableau'
import { versionsIci } from './versions'
import { aDesCreations, aDesImages, vitrine } from './vitrine'

export type Fiche = { demande: Demande; projet: Projet; vue: number | null } // null : ses vues défilent

export type EtatBandeau = {
  vue: Vue
  contexte: Contexte | null
  onglet: Onglet | null // null : celui qui convient
  filtre: EtatProjet | null
  page: number
  choix: string | null // ce que la personne a touché dans la vue : une étape, une conversation, une image
  fiche: Fiche | null
  reglages: Reglages
  montree: Disposition // la vue du moment, qui peut n'être qu'un coup d'œil
  estRegle: boolean // autrement que d'origine : on peut revenir au départ
  travaille: boolean
  ici: Demande[] // celles que cette conversation porte
  ids: string[] // ses identifiants, pour y compter le crédit
  conso: Conso | null
  higgsfield: Higgsfield | null
  famille: Famille | null // les conversations nées les unes des autres, dont celle-ci
  aToi: LigneAToi[]
  remis?: ReadonlySet<string> // « Plus tard » : ce qui ne revient pas avant son heure
  missions: MissionVue[] // ce que Skydive peut faire sans lui, pour le même projet
  lien: Rapprochement | null // un travail d'une autre discussion qui touche au même sujet
  sansQuestions: boolean // les questions des autres conversations n'ont pas encore été lues
  nouvelles: Nouvelle[] // depuis le dernier message, sur les demandes d'ici
  dernierMessage: number
  confirmation: Confirme | null
  retour: { app: string; titre: string } | null // d'où vient la personne, quand un clic l'a amené ici
  equipe: Equipes | null // les agents lancés ici
  voisines: Record<string, Equipe[]> | null // ceux des autres discussions du projet ; rien tant qu'on ne les a pas relevés
  brouillon: Brouillon | null
  reponse: Reponse | null // ce qui ressort de la dernière réponse
  dit: { texte: string; le: number | null } | null // la dernière demande, telle que tapée
  version: string | null // celle de la barre
  versionPrete: string | null // une autre, installée depuis que cette conversation est ouverte
}

export type CommandesBandeau = Commandes & {
  moins: () => unknown
  plus: () => unknown
  regler: (changement: Changement) => unknown
  voir: (disposition: Disposition) => unknown
  choisir: (choix: string | null) => unknown
  montrerImage: (choix: string) => unknown
  lancerEtape: (d: Demande, etape: string) => unknown
  suivre: (id: string | null) => unknown
  partout: () => unknown
  depart: () => unknown
  fermer: () => unknown
  tableau: (ou?: Partial<Poste>) => unknown // où ouvrir le tableau de bord
  allerA: (onglet: Onglet) => unknown
  filtrer: (etat: EtatProjet | null) => unknown
  tourner: (page: number) => unknown
  remonter: (d: Demande) => unknown
  vu: () => unknown
  mettreAJour: () => unknown
  retirer: () => unknown
  revenir: () => unknown
  prendreBrouillon: () => unknown
  jeterBrouillon: () => unknown
  recentrer: (texte: string) => unknown
  nouvelle: (texte: string) => unknown // une conversation neuve, avec cette phrase
  prendreIdee: (d: Demande, idee: Idee) => unknown
  ecarterIdee: (d: Demande, idee: Idee) => unknown
  demanderIdees: (d: Demande) => unknown
  refuser: (d: Demande, p: Projet) => unknown // il sort de toutes les vues et du pourcentage, et peut revenir
  reprendre: (d: Demande, p: Projet) => unknown
  valider: (d: Demande, p: Projet) => unknown // il passe à « Fait »
  relier: (d: Demande, autre: Demande) => unknown // le lien se garde, et la phrase qui demande de s'en servir se pose dans le champ
  nePasRelier: (d: Demande, autre: Demande) => unknown
  ameliorer: (d: Demande, p: Projet, mieux: string) => unknown // la phrase se pose dans le champ
}

// Une vue rend ses rangées, de haut en bas ; rien, quand elle n'a rien à dire.
export type Rangees = JSX.Element[] | null
export type VueDuBandeau = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => Rangees

// --- Où l'on est ---

// Y a-t-il quelque chose de cette discussion à montrer ?
export const aIciDe = (vue: Vue, contexte: Contexte | null) => vue.tete !== null || vue.plan !== null || (contexte?.apercus.length ?? 0) > 0

// Cette discussion a toujours son tableau de bord, même vide. Seul le réglage « tous mes projets » part d'ailleurs.
const ongletDe = (e: EtatBandeau): Onglet => {
  const { portee, blocs } = e.reglages
  const depart: Onglet = portee === 'tous' && !e.reponse && !aIciDe(e.vue, e.contexte) ? 'dossier' : 'ici'
  if (e.onglet === null || e.onglet === 'tout') return depart
  if (e.onglet === 'dossier' && portee === 'conversation') return depart
  if (e.onglet === 'atoi' && !blocs.atoi) return depart
  return e.onglet
}

// Six façons de regarder ; une ancienne se lit comme le tableau.
export const vueLue = (d: Disposition): Exclude<Disposition, 'parcours'> => (d === 'parcours' ? 'retour' : d)

const PANNEAUX: Partial<Record<Onglet, VueDuBandeau>> = { atoi: aToiIci, credit: creditIci, idees: ideesIci, versions: versionsIci, reglages: reglagesIci }

// Une vue vide n'aide personne : chaque discussion ne propose que celles qui ont quelque chose à montrer. Le tableau sait toujours quoi dire.
const vuesOffertes = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): ReadonlySet<Disposition> =>
  new Set<Disposition>([
    'retour',
    ...(aDesLignes(e, estProjet) ? ['liste' as const] : []),
    ...(aRanger(o, e, c, estProjet) ? ['kanban' as const] : []),
    // Demandée par « Tout voir », elle s'ouvre même sans image : un clic ne tombe jamais dans le vide.
    ...(aDesImages(o, e, estProjet) || (e.montree === 'galerie' && aDesCreations(o, e, estProjet)) ? ['galerie' as const] : []),
    ...(aDesLiens(o, e, estProjet) ? ['carte' as const] : []),
    ...(aDesAgents(o, e, estProjet) ? ['equipe' as const] : []),
  ])

const vueDe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, onglet: Onglet): Rangees => {
  const estProjet = onglet === 'dossier'
  if (e.montree === 'carte') return discussions(o, e, c, estProjet)
  if (e.montree === 'equipe') return equipe(o, e, c, estProjet)
  if (e.montree === 'galerie') return vitrine(o, e, c, estProjet)
  if (e.montree === 'liste') return liste(o, e, c, estProjet)
  if (e.montree === 'kanban') return kanban(o, e, c, estProjet)
  if (estProjet) return projetIci(o, e, c)
  if (e.reglages.niveau === 'essentiel') return essentiel(o, e, c)
  return e.reglages.niveau === 'detail' ? detail(o, e, c) : tableau(o, e, c)
}

// --- La plaque : du verre à peine teinté, à la place du gris de l'application ---

const PLUS_HAUTE = 348 // la carte ne va jamais au-delà
const DETAILLEE = 1200 // sauf en détail : l'application la fait alors défiler
const BORD = { x: 12, y: 14 } // le blanc que l'application laisse autour, que la plaque recouvre
const ENTRE = 12 // pixels entre deux rangées
const ENTRE_ETROIT = 8

// La ligne témoin de guet.ts, coupée à zéro : elle ne prend ni place ni clic. À appeler une fois tout le reste dessiné.
const temoin = (o: Outils) => {
  if (!o.guet || !('Client' in o.el)) return null
  const { Box, Client } = o.el
  const { ancres, montree, relance } = o.guet
  return (
    <Box position="absolute" left={0} top={0} width={0} height={0} overflow="hidden" flexDirection="row">
      <Box flexDirection="row" width={largeurGuet(ancres.length)} height={1 + relance} flexShrink={0}>
        <Client key={GUETTEUR} module="./guetteur.tsx" width={0} flexGrow={1} height={1} props={{ cles: ancres, montree }} />
        {ancres.map((_, i) => (
          <Box display="none" width={PAS * (i + 1)} height={1} flexShrink={0} hover={{ display: 'flex', scope: groupe(i + 1) }} />
        ))}
      </Box>
    </Box>
  )
}

export const surVerre = (o: Outils, contenu: (JSX.Element | false | null)[], haute = PLUS_HAUTE) => {
  const { Box } = o.el
  const [x, y] = [-BORD.x / PX_PAR_COLONNE, -enLignes(BORD.y)]
  const l = largeurPleine(o.colonnes) + 2 * BORD.x
  return (
    <Box flexDirection="column">
      <Box key="verre" position="absolute" left={x} right={x} top={y} bottom={y} borderStyle="round" borderColor="#80808033" overflow="hidden">
        <Box position="absolute" left={0} right={0} top={0}>
          {image(o, elastique(plaque(l, haute)), '', l, haute)}
        </Box>
      </Box>
      <Box flexDirection="column" rowGap={enLignes(largeurUtile(o) < 560 ? ENTRE_ETROIT : ENTRE)}>
        <Box position="absolute" left={0} top={0} width={0} height={0} />
        {temoin(o)}
        {contenu.filter(Boolean)}
      </Box>
    </Box>
  )
}

// --- La feuille derrière ---

// L'application peint son propre gris sous la barre, et une extension ne peut pas l'enlever. Une seconde feuille, translucide,
// dépasse donc en haut, derrière elle : la discussion s'y devine. Ce qui passe sous la barre est coupé par l'application.
const DERRIERE = { retrait: 14, visible: 16, cachee: 12 } // pixels
export const feuilleDerriere = ({ Box }: Pick<Outils['el'], 'Box'>, colonnes: number) => {
  const retrait = enColonnes(DERRIERE.retrait)
  return (
    <Box width={0} height={0}>
      <Box
        position="absolute"
        anchor="above"
        right={retrait}
        bottom={-enLignes(DERRIERE.cachee)}
        width={enColonnes(largeurPleine(colonnes) + 2 * BORD.x) - 2 * retrait}
        height={enLignes(DERRIERE.visible + DERRIERE.cachee)}
        borderStyle="round"
        borderColor="#80808033"
        backgroundColor="#8080801F"
      />
    </Box>
  )
}

// --- Le bandeau ---

export const bandeau = (o: Outils, etat: EtatBandeau, c: CommandesBandeau) => {
  if (!o.aCartes) return simple(o, etat, c)
  const choisie: EtatBandeau = { ...etat, montree: vueLue(etat.montree) }
  // Une fiche ou un onglet ouvert depuis la ligne se montre en entier, puis la ligne revient.
  if (choisie.reglages.niveau === 'ligne' && choisie.fiche === null && choisie.onglet === null) return surVerre(o, [enUneLigne(o, choisie, c)])
  const onglet = ongletDe(choisie)
  const offertes = vuesOffertes(o, choisie, c, onglet === 'dossier')
  // Celle qu'elle a choisie revient d'elle-même dès qu'il y a de quoi la remplir.
  const e: EtatBandeau = offertes.has(choisie.montree) ? choisie : { ...choisie, montree: 'retour' }
  const aUneVue = e.fiche === null && (onglet === 'ici' || onglet === 'dossier')
  const rangees = e.fiche ? ficheOuverte(o, e, c, e.fiche) : (PANNEAUX[onglet]?.(o, e, c) ?? vueDe(o, e, c, onglet))
  return surVerre(o, [entete(o, e, c, onglet, aUneVue ? e.montree : null, offertes), vientDeSeFaire(o, e, c), ...(rangees ?? [])], aUneVue && e.reglages.niveau === 'detail' ? DETAILLEE : PLUS_HAUTE)
}
