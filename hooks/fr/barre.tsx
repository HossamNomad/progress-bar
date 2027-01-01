// Le branchement : quand le bandeau et le tableau de bord se dessinent, et ce qui les met à jour.
import type { EngineInterface as Dollar, Hook, MatchedHook } from 'claude-code'

import { bandeau, feuilleDerriere } from './bandeau'
import type { EtatBandeau } from './bandeau'
import { affiner, noterDemande, noterReponse } from './ecoute'
import { descendants, familleDe } from './familles'
import type { Famille } from './familles'
import { enPhotos } from './photos'
import type { Album } from './photos'
import type { Elements, Outils } from './briques'
import { atelier, enteteReleve } from './atelier'
import {
  accueil,
  agentsOntBouge,
  changerEcran,
  mesDemandes,
  mesIds,
  monApp,
  noterPassage,
  preparer,
  rafraichirContexte,
  redessiner,
  reglages,
  regler,
  relireVersion,
  retrouver,
  su,
  suivre,
  vueCourante,
  vueDuMoment,
} from './etat'
import { accueillir, commandesBandeau, commandesPoste, ouvrirTableau, remettreAuDepart } from './gestes'
import { rapprocher } from './liens'
import { peutSkydive, situer } from './lieux'
import { enOrdre, missionOuvrir } from './missions'
import type { MissionVue } from './missions'
import { declarerOutil, servirOutil } from './outil'
import { poste } from './poste'
import type { EtatPoste, Place } from './poste-pieces'
import { SEPT_JOURS, appliquerPlan, bilanDossier, direReglages, dossiersDe, estDuProjet, estOuverte, finirTour, lignesAToi, lireOrdre, nouvellesDepuis } from './regle'
import type { AppelPlan, LigneAToi } from './regle'
import { actualiser, ordonner, relu } from './releve'
import { bandeauTexte, ligneDemande } from './texte'
import type { Demande, Portee } from '../../types'

export { pourcent } from './regle'
export { dernierRapport, lireSaisie, ordonner } from './releve'

const DEUX_SECONDES = 2000
const CINQ_MINUTES = 5 * 60_000
const UN_JOUR = 24 * 3600_000

// Le poids des photos d'un dessin, en caractères. La page d'accueil d'une conversation neuve refuse un arbre de plus de 65 536.
const SANS_PHOTO = { caracteres: 0 }
const PHOTOS_BANDEAU = { caracteres: 220_000 }
const PHOTOS_ACCUEIL = { caracteres: 24_000, legeres: true }
const PHOTOS_POSTE = { caracteres: 600_000 }

// Ce que la personne a tapé lui-même, ici ou depuis son téléphone : le reste (rappels, agents, autres conversations) ne compte pas.
const DE_LA_PERSONNE = new Set(['composer', 'bridge', 'sdk', 'unclassified'])

// Les missions de ce dont parle la barre, et rien d'un autre projet ; puis celle qui va lire les conversations qui l'attendent.
const missionsPour = (aToi: LigneAToi[], ici: Demande[], portee: Portee, dossier: string | null, app: string | null, maintenant: number): MissionVue[] => {
  if (!peutSkydive()) return []
  const siennes = su.missions.filter(m => portee === 'tous' || ici.some(d => d.id === m.demande?.id) || (portee === 'projet' && dossier !== null && m.dossier === dossier))
  const lecture = missionOuvrir(aToi.flatMap(l => (l.genre === 'question' ? [l.question] : [])), app, portee === 'tous' ? '' : (dossier ?? app ?? ''), su.pas, maintenant)
  return enOrdre([...(lecture ? [lecture] : []), ...siennes], su.pas)
}

// Un travail d'une autre discussion, jamais d'une née d'ici ni de celle d'où l'on vient : la carte les montre déjà.
const lienVers = (ici: Demande[], famille: Famille | null, app: string | null, maintenant: number) =>
  rapprocher({
    ici,
    toutes: su.demandes,
    titre: su.contexte?.titre ?? '',
    app,
    famille: famille ? [famille.racine, ...descendants(famille.racine)].map(n => n.app) : [],
    maintenant,
  })

const etatDuBandeau = (maintenant: number): EtatBandeau => {
  const fiche = retrouver(su.ecran.fiche)
  if (su.ecran.fiche && !fiche) su.ecran = accueil()
  const ici = mesDemandes()
  const app = monApp()
  const r = reglages()
  const vue = vueCourante(maintenant)
  // Ce qui vient de bouger ici pour un autre projet se lit au tableau de bord, pas dans cette barre.
  const cle = vue.estDossierConnu ? vue.dossier.cle : null
  const aToi = r.blocs.atoi
    ? lignesAToi({ ici, demandes: su.demandes, commun: su.commun, app, maintenant, caches: su.caches, portee: r.portee, dossier: cle })
    : []
  const famille = familleDe({ rameaux: su.rameaux, app, sessions: su.commun?.sessions ?? [], demandes: su.demandes, conso: su.conso, maintenant })
  const suivies = [...ici.filter(d => d === vue.tete || estDuProjet(d, r.portee, cle)), ...(vue.estSuivie && vue.tete ? [vue.tete] : [])]
  return {
    vue,
    contexte: su.contexte,
    equipe: su.equipe,
    voisines: su.voisines,
    onglet: su.ecran.onglet,
    filtre: su.ecran.filtre,
    page: su.ecran.page,
    choix: su.ecran.choix,
    fiche: fiche && su.ecran.fiche ? { ...fiche, vue: su.ecran.fiche.vue } : null,
    reglages: r,
    // La page d'une conversation neuve ne prend qu'un dessin léger : elle garde le tableau.
    montree: su.leger ? 'retour' : vueDuMoment(),
    estRegle: Object.keys(su.partout).length > 0 || (['portee', 'niveau', 'disposition', 'blocs', 'fond', 'demande'] as const).some(k => su.affichage[k] !== undefined),
    travaille: su.travaille,
    ici,
    ids: mesIds(),
    conso: su.conso,
    higgsfield: su.higgsfield,
    famille,
    aToi,
    remis: new Set([...su.caches].flatMap(([quoi, fin]) => (fin > maintenant ? [quoi] : []))),
    missions: r.blocs.atoi ? missionsPour(aToi, ici, r.portee, cle, app, maintenant) : [],
    lien: lienVers(ici, famille, app, maintenant),
    sansQuestions: su.commun === null || su.commun.muet === true,
    nouvelles: nouvellesDepuis(suivies, su.dernierMessage),
    dernierMessage: su.dernierMessage,
    confirmation: su.confirmation ? { texte: su.confirmation.texte, aRetirer: su.confirmation.retirer !== null, mot: su.confirmation.mot } : null,
    retour: su.retour,
    brouillon: su.brouillon,
    reponse: su.reponse,
    dit: su.dit,
    version: su.version,
    versionPrete: su.versionPrete,
  }
}

// La feuille translucide derrière la barre se dessine à part : elle suit sa largeur, et s'en va avec elle.
function mesurer($: Dollar, colonnes: number) {
  if (colonnes === su.colonnes) return
  su.colonnes = colonnes
  redessiner($)
}

function dessinerBandeau($: Dollar, el: Elements, surface: string, props: { isWorking?: boolean; bodyColumns?: number }) {
  const estBureau = surface === 'desktop'
  su.travaille = props.isWorking === true
  mesurer($, estBureau && !su.leger ? (props.bodyColumns ?? 0) : 0)
  const dessiner = (photos: Album, maintenant: number) => {
    const outils: Outils = {
      el,
      photos,
      colonnes: props.bodyColumns ?? (surface === 'mobile' ? 42 : 92),
      maintenant,
      app: monApp(),
      aCartes: estBureau,
      sansFiches: !estBureau || su.leger,
      ...(estBureau && !su.leger && !su.guetEnPanne && 'Client' in el ? { guet: { ancres: [], montree: su.survol, relance: su.relance } } : {}),
      suivie: reglages().demande,
    }
    const e = etatDuBandeau(maintenant)
    if (estBureau && e.reponse && e.montree === 'retour') su.reponseVue = e.reponse.cle
    return bandeau(outils, e, commandesBandeau($))
  }
  return enPhotos($, !estBureau ? SANS_PHOTO : su.leger ? PHOTOS_ACCUEIL : PHOTOS_BANDEAU, dessiner, () => redessiner($))
}

const etatDuPoste = (maintenant: number): EtatPoste => {
  const fiche = retrouver(su.poste.fiche)
  if (su.poste.fiche && !fiche) su.poste = { ...su.poste, fiche: null }
  const app = monApp()
  const toutes = lignesAToi({ ici: su.demandes, demandes: su.demandes, commun: su.commun, app, maintenant, caches: su.caches, portee: 'tous', dossier: null })
  return {
    poste: su.poste,
    demandes: su.demandes,
    illisible: su.demandesIllisibles,
    dossiers: dossiersDe(su.demandes).map(cle => bilanDossier(cle, su.demandes, maintenant)),
    aToi: toutes,
    missions: missionsPour(toutes, su.demandes, 'tous', null, app, maintenant),
    aRelire: (su.commun?.questions ?? []).filter(
      q => q.type === 'relire' && q.app !== app && maintenant - q.depuis <= SEPT_JOURS && (su.caches.get(`question:${q.app}:${q.depuis}`) ?? 0) <= maintenant,
    ),
    commun: su.commun,
    visiteAvant: su.visiteAvant || maintenant - UN_JOUR,
    fiche: fiche && su.poste.fiche ? { ...fiche, vue: su.poste.fiche.vue } : null,
    confirmation: su.confirmation ? { texte: su.confirmation.texte, aRetirer: su.confirmation.retirer !== null, mot: su.confirmation.mot } : null,
    releve: relu.releve,
    releveEnCours: relu.enCours,
  }
}

const PLACES: Record<string, Place> = { full: 'plein', widget: 'petit' }

function dessinerPoste($: Dollar, el: Elements, props: { bodyColumns: number; placement: string }) {
  const dessiner = (photos: Album, maintenant: number) => {
    // L'application n'ouvre de fiche au survol que dans le bandeau : ici, un clic l'ouvre en pleine page.
    const outils: Outils = { el, photos, colonnes: props.bodyColumns, maintenant, app: monApp(), aCartes: true, sansFiches: true }
    return poste(outils, etatDuPoste(maintenant), commandesPoste($), PLACES[props.placement] ?? 'cote')
  }
  return enPhotos($, PHOTOS_POSTE, dessiner, () => redessiner($))
}

// Sur un téléphone, dans un éditeur ou un terminal, le même contenu en texte.
function posteEnTexte($: Dollar, el: Elements, maintenant: number) {
  const { Box, Text } = el
  const c = commandesPoste($)
  return (
    <Box flexDirection="column" padding={1} gap={1}>
      {enteteReleve(el, relu.releve, relu.enCours, maintenant, c)}
      <Box flexDirection="column" gap={1}>
        <Text bold>{`Tes demandes (${su.demandes.filter(estOuverte).length} en cours)`}</Text>
        {su.demandesIllisibles && <Text color="warning">demandes.json illisible : dernière liste lue affichée.</Text>}
        {su.demandes.length === 0 && !su.demandesIllisibles && <Text dimColor>Aucune demande enregistrée.</Text>}
        {ordonner(su.demandes).map(d => ligneDemande(el, d, false))}
      </Box>
      {atelier(el, relu.releve, maintenant, c)}
    </Box>
  )
}

let minuteries: { cancel: () => void }[] = []
let estDansLApplication = false

// Les phrases venues d'ailleurs et les questions des autres conversations n'existent que dans l'application.
async function brancherApplication($: Dollar) {
  if (estDansLApplication) return
  estDansLApplication = true
  minuteries.push($.clock.every(DEUX_SECONDES, () => void accueillir($).catch(() => undefined)))
}

type Dessus = MatchedHook<'ui.render', { component: 'AbovePrompt' }>
type Cote = MatchedHook<'ui.render', { component: 'BesidePrompt' }>
type Panneau = MatchedHook<'ui.render', { component: 'Pane' }>
type Appel = MatchedHook<'tool.call', { tool: RegExp }>

// Le bandeau au-dessus du champ, dans toutes les conversations.
export async function auDessus($: Dollar, e: Parameters<Dessus>[1], next: Parameters<Dessus>[2]) {
  if (e.props.hasSurvey) {
    mesurer($, 0)
    return next(e)
  }
  try {
    await preparer($)
    const el = $.ui.resolve(e)
    if (e.surface === 'terminal') return bandeauTexte(el, vueCourante(await $.clock.now()), reglages().portee)
    void brancherApplication($)
    return await dessinerBandeau($, el, e.surface, e.props)
  } catch {
    mesurer($, 0)
    return next(e)
  }
}

// La souris s'est arrêtée quelque part, ou elle est partie : la fiche suit.
export function auSurvol($: Dollar, e: { data?: unknown }) {
  const { survol, relance } = (e.data ?? {}) as { survol?: unknown; relance?: unknown }
  if (typeof survol === 'string' && (survol !== su.survol || relance === true)) {
    su.survol = survol
    if (relance === true) su.relance = 1 - su.relance
    redessiner($)
  }
  return {}
}

// Sans guetteur, les fiches s'ouvrent comme avant, dès que la souris les touche.
export function guetteurEnPanne() {
  su.guetEnPanne = true
  su.survol = null
}

export { agentsOntBouge }

// La liste de tâches de la conversation, suivie à chaque mise à jour. L'appel passe toujours, quoi qu'il arrive ici.
export async function suivreLePlan($: Dollar, e: Parameters<Appel>[1], next: Parameters<Appel>[2]) {
  const resultat = await next(e)
  if (e.agentId === undefined) {
    try {
      su.plan = appliquerPlan(su.plan, e as unknown as AppelPlan)
      redessiner($)
    } catch {
      // une liste illisible ne doit jamais gêner l'appel
    }
  }
  return resultat
}

// La feuille translucide derrière la barre, au même endroit qu'elle.
export function aCote($: Dollar, e: Parameters<Cote>[1], next: Parameters<Cote>[2]) {
  if (e.surface !== 'desktop' || su.colonnes === 0 || reglages().fond === 'plein') return next(e)
  return feuilleDerriere($.ui.resolve(e), su.colonnes)
}

// L'outil qui remplit la barre. Il n'écrit que dans le dossier de la barre : il passe sans demander.
export async function remplir($: Dollar, e: unknown) {
  const reponse = await servirOutil($, e)
  void preparer($).then(() => redessiner($), () => undefined)
  return reponse
}

// Un message de la personne : les nouvelles repartent de zéro, les cartes se rangent, ce qui était ouvert se referme.
export function auMessage($: Dollar, e: Parameters<Hook<'prompt.submit'>>[1], next: Parameters<Hook<'prompt.submit'>>[2]) {
  if (!e.isMeta && DE_LA_PERSONNE.has(e.origin?.kind)) {
    su.leger = false
    su.ecran = accueil()
    su.ordres.clear()
    void Promise.all([noterDemande($, e.text), noterPassage($)]).then(() => redessiner($), () => undefined)
  }
  return next(e)
}

export async function enFinDeTour($: Dollar, e: Parameters<Hook<'turn.complete'>>[1], next: Parameters<Hook<'turn.complete'>>[2]) {
  const { dit } = su
  const resultat = await next(e)
  if (e.agentId !== undefined) agentsOntBouge()
  if (e.agentId === undefined) {
    if (e.reason === 'answer') su.plan = finirTour(su.plan)
    su.travaille = false
    su.ordres.clear()
    await noterReponse($, e, dit).catch(() => undefined)
    redessiner($)
    // La conversation a pu publier une page ou créer un visuel : son contexte se relit après chaque tour.
    $.clock.after(1500, () => void rafraichirContexte($))
  }
  return resultat
}

export async function auDepart($: Dollar, e: Parameters<Hook<'session.start'>>[1], next: Parameters<Hook<'session.start'>>[2]) {
  const demarre = await next(e)
  await situer($)
  void relireVersion($)
  void preparer($).then(() => redessiner($), () => undefined)
  await $.command.register({
    name: 'progress',
    description: 'Ouvre le tableau de bord, ou règle la barre : moins, plus, ligne, essentiel, tout, détail, tableau, liste, kanban, aperçus, discussions, équipe, conversation, projet, tous, régler, départ',
  }).catch(() => undefined)
  // Sans la commande ou sans l’outil, la barre suit quand même la liste de tâches et les messages.
  await declarerOutil($).catch(() => undefined)
  for (const m of minuteries) m.cancel()
  estDansLApplication = false
  minuteries = [
    $.clock.every(CINQ_MINUTES, () => void actualiser($).catch(() => undefined)),
    $.clock.every(DEUX_SECONDES, () => void suivre($, estDansLApplication).then(() => (estDansLApplication ? affiner($) : undefined)).catch(() => undefined)),
  ]
  if ((await $.session.surfaces()).some(surface => surface !== 'terminal')) await brancherApplication($)
  void actualiser($).catch(() => undefined)
  return demarre
}

// « /progress moins » règle la barre ; « /progress montgolfière » ouvre le tableau de bord sur cette recherche.
export async function aLaCommande($: Dollar, e: { args: string }) {
  const recherche = e.args.trim()
  const ordre = lireOrdre(recherche, reglages().niveau)
  if (ordre?.genre === 'reglages') {
    changerEcran($, { onglet: 'reglages' })
    return { text: 'Les réglages de la barre sont ouverts au-dessus du champ.' }
  }
  if (ordre) {
    await (ordre.genre === 'regler' ? regler($, ordre.changement) : remettreAuDepart($))
    return { text: direReglages(reglages()) }
  }
  await ouvrirTableau($, recherche ? { onglet: 'projets', recherche } : {})
  return { text: recherche ? `Tableau de bord ouvert sur « ${recherche} ».` : 'Tableau de bord ouvert.' }
}

export async function dansLePanneau($: Dollar, e: Parameters<Panneau>[1]) {
  const el = $.ui.resolve(e)
  const maintenant = await $.clock.now()
  su.panneauVuA = maintenant
  if (e.surface === 'desktop') {
    try {
      await preparer($)
      return await dessinerPoste($, el, e.props)
    } catch {
      // le dessin complet a échoué : la version en texte montre les mêmes faits
    }
  }
  return posteEnTexte($, el, maintenant)
}
