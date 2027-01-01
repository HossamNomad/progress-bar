// Ce que le bandeau et le tableau de bord savent, et comment ils l'apprennent : de petites lectures locales, jamais lentes.
import type { EngineInterface as Dollar } from 'claude-code'

import type { Affichage, Brouillon, Commun, Contexte, Demande, Disposition, Equipe, Equipes, EtatProjet, PlanVu, Projet, Rameau } from '../../types'
import { lireFamilles } from './familles'
import { SERVEUR_SESSIONS, texteDe } from './fil'
import { lireConso } from './gps'
import type { Conso } from './gps'
import { demanderHiggsfield, lireHiggsfield } from './higgsfield'
import type { Higgsfield } from './higgsfield'
import { dans, executer, projetDIci, situer } from './lieux'
import type { Lieu } from './lieux'
import { lireMissions, lirePas, notesDeMissions } from './missions'
import type { Mission, Pas } from './missions'
import { nommerIci, pourLeNom } from './noms'
import {
  appliquerPlan,
  assemblerCommun,
  changerAffichage,
  composer,
  estConversation,
  finirTour,
  gardes,
  lireAffichage,
  lireCommun,
  lireContexte,
  lireRegistre,
  miennes,
  objet,
  reglagesDe,
  retenirNom,
} from './regle'
import type { AppelPlan, Changement, Onglet } from './regle'
import { lireEquipes } from './equipe-modele'
import { ARRETS, couper, dernierEchange, empreinte, lireGardee, lireReponse } from './retours'
import type { Echange, Reponse } from './retours'

const DEMANDES = () => dans('demandes.json')
const CONTEXTES = () => dans('contextes')
const COMMUN = () => dans('commun.json')
const AFFICHAGES = () => dans('affichages')
const PARTOUT = () => dans('affichages/defaut.json')
const MISSIONS = () => dans('missions.json')
const CONSO = () => dans('conso.json')
const FAMILLES = () => dans('familles.json')
const HIGGSFIELD = () => dans('higgsfield.json')
const EQUIPES = () => dans('equipes')
export const RETOURS = () => dans('retours')

const UNE_MINUTE = 60_000
const TROIS_MINUTES = 3 * UNE_MINUTE
const CINQ_MINUTES = 5 * UNE_MINUTE
const UN_QUART_DHEURE = 15 * UNE_MINUTE
const DIX_SECONDES = 10_000

export type FicheVisee = { demande: string; projet: string; vue: number | null }
// « choix » : ce que la personne a touché dans une vue, une étape, une conversation ou une image.
export type Ecran = { onglet: Onglet | null; filtre: EtatProjet | null; page: number; fiche: FicheVisee | null; choix: string | null }
export const accueil = (): Ecran => ({ onglet: null, filtre: null, page: 0, fiche: null, choix: null })

// Le tableau de bord : la page montrée, ce qu'on y cherche, la fiche ouverte. « initiale » préremplit la recherche ; « essai »
// change quand le champ doit repartir de zéro, car l'application garde ce qui a été tapé tant que le champ est le même.
export type OngletPoste = 'aujourdhui' | 'projets' | 'atelier'
export type Poste = {
  onglet: OngletPoste
  recherche: string
  initiale: string
  essai: number
  filtre: EtatProjet | null
  dossier: string | null
  parDemande: boolean
  page: number
  fiche: FicheVisee | null
  deplies: string[] // ce que la personne a déplié ou replié
}
export const posteNeuf = (essai = 0): Poste => ({
  onglet: 'aujourdhui',
  recherche: '',
  initiale: '',
  essai,
  filtre: null,
  dossier: null,
  parDemande: false,
  page: 0,
  fiche: null,
  deplies: [],
})

// `mot` : ce que dit son bouton, quand ce n'est pas « Annuler ».
export type Confirmation = { texte: string; retirer: (() => Promise<unknown>) | null; mot: string | null }

// Tout ce qu'on sait, en un seul endroit. Un rechargement du mod le relit.
export const su = {
  demandes: [] as Demande[],
  demandesIllisibles: false,
  conversation: '',
  contexte: null as Contexte | null,
  front: null as string | null,
  lieu: null as Lieu | null, // le dossier de ce projet, sur ce disque
  plan: null as PlanVu | null,
  commun: null as Commun | null,
  conso: null as Conso | null, // le crédit pris par chaque conversation cette semaine
  higgsfield: null as Higgsfield | null, // les crédits d'images et de films
  rameaux: [] as Rameau[], // les conversations nées les unes des autres
  caches: new Map<string, number>(), // « Plus tard » : jusqu'à quand
  missions: [] as Mission[], // celles des notes, tous projets
  pas: {} as Record<string, Pas>, // lesquelles sont lancées, lesquelles sont faites
  dernierMessage: 0,
  ecran: accueil(),
  tete: null as string | null, // la demande que la personne a remontée d'un clic
  ordres: new Map<string, string[]>(),
  regard: null as Disposition | null, // la vue où la personne regarde ; elle y reste, et la conversation rouverte commence par celle de ses réglages
  affichage: {} as Affichage, // ce que la personne a réglé pour cette conversation
  partout: {} as Affichage, // et pour toutes
  travaille: false,
  dit: null as { texte: string; le: number | null } | null, // la dernière demande, telle que tapée
  repondu: null as { texte: string; le: number | null } | null, // celle à laquelle une réponse est déjà arrivée
  echange: null as Echange | null, // et la réponse brute qui l'a suivie
  reponse: null as Reponse | null, // ce qu'on en a retenu
  reponseVue: '', // la dernière que la vue « Retour » a montrée
  // Aucun message encore : la page d'accueil d'une conversation neuve n'accepte qu'un dessin léger.
  leger: true,
  confirmation: null as Confirmation | null,
  retour: null as { app: string; titre: string; jusqua: number } | null,
  brouillon: null as Brouillon | null,
  equipe: null as Equipes | null, // les agents lancés ici
  voisines: null as Record<string, Equipe[]> | null, // ceux des autres discussions du projet, par conversation
  poste: posteNeuf(),
  visiteAvant: 0, // la visite précédente du tableau de bord : ce qui a bougé depuis est nouveau
  panneauVuA: 0, // le dernier dessin du tableau de bord
  colonnes: 0, // la largeur du dernier dessin de la barre ; 0 : elle n'est pas là
  version: null as string | null, // celle de la barre qui tourne ici
  versionPrete: null as string | null, // une autre, installée depuis
  survol: null as string | null, // où la souris s'est arrêtée dans la barre ; null : le guetteur n'a encore rien dit
  relance: 0, // 0 ou 1 : change un rien dans le dessin, pour que le navigateur revoie la souris
  guetEnPanne: false, // il ne tourne pas : les fiches s'ouvrent comme l'application le fait d'elle-même
}

export function redessiner($: Dollar) {
  return $.ui.invalidate('ui.render')
}

// Cette conversation, telle que l'application la nomme.
export const monApp = () => (estConversation(su.contexte?.app) ? su.contexte.app : null)
export const mesIds = () => (su.contexte ? [...new Set([su.conversation, ...su.contexte.ids])] : [su.conversation])
export const mesDemandes = () => miennes(su.demandes, mesIds())
// Les livrables suivis ici, sous le nom que la personne leur connaît : ce qu'un point ou une note peut désigner.
export const nomsDIci = () => [...new Set(mesDemandes().flatMap(d => gardes(d.projets).map(p => p.nom)))]

export const reglages = () => reglagesDe(su.partout, su.affichage)
// La vue du moment : là où la personne vient de regarder, sinon celle de ses réglages. À l'essentiel, il n'y a qu'un résumé.
export const vueDuMoment = (): Disposition => {
  const { niveau, disposition } = reglages()
  return su.regard ?? (niveau === 'essentiel' ? 'retour' : disposition)
}

export const vueCourante = (maintenant: number) => {
  const { portee, dossier, demande } = reglages()
  const vue = composer({
    demandes: su.demandes,
    ids: mesIds(),
    contexte: su.contexte,
    front: su.front,
    plan: su.plan,
    maintenant,
    tete: su.tete,
    suivie: demande,
    ordres: su.ordres,
    portee,
    dossier,
  })
  if (vue.tete && !su.ordres.has(vue.tete.id)) su.ordres.set(vue.tete.id, vue.projets.map(p => p.nom))
  return vue
}

// Le sous-projet que la personne a ouvert, tel qu'il est maintenant ; rien s'il a disparu du registre.
export const retrouver = (visee: { demande: string; projet: string } | null): { demande: Demande; projet: Projet } | null => {
  const demande = visee ? su.demandes.find(d => d.id === visee.demande) : undefined
  const projet = demande?.projets?.find(p => p.nom === visee?.projet)
  return demande && projet ? { demande, projet } : null
}

export function changerEcran($: Dollar, suite: Partial<Ecran>) {
  su.ecran = { ...accueil(), ...suite }
  redessiner($)
}

export function changerPoste($: Dollar, suite: Partial<Poste>) {
  su.poste = { ...su.poste, ...suite }
  redessiner($)
}

// --- Écrire un fichier que d'autres conversations lisent : d'un seul coup, jamais à moitié ---

export async function ecrireDUnCoup($: Dollar, chemin: string, texte: string) {
  const brouillon = `${chemin}.${su.conversation.slice(0, 8) || 'x'}.tmp`
  await $.fs.write(brouillon, texte)
  try {
    await $.fs.rename(brouillon, chemin)
  } catch (erreur) {
    await $.fs.remove(brouillon).catch(() => undefined)
    throw erreur
  }
}

function traceDe($: Dollar, chemin: string) {
  return $.fs.stat(chemin).then(s => `${s.mtimeMs}:${s.size}`, () => '')
}

// --- La version : celle qui tourne ici, et celle qui vient d'être installée ---

let derniereVersion = ''

// La première lecture, au chargement, dit celle qui tourne. Une autre ne s'annonce qu'après deux lectures pareilles :
// jamais pendant qu'elle se copie.
export async function relireVersion($: Dollar): Promise<boolean> {
  let lue: unknown
  try {
    lue = (JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)) as { version?: unknown }).version
  } catch {
    return false
  }
  if (typeof lue !== 'string') return false
  su.version ??= lue
  const avant = su.versionPrete
  if (lue === su.version) su.versionPrete = null
  else if (lue === derniereVersion) su.versionPrete = lue
  derniereVersion = lue
  return su.versionPrete !== avant
}

// --- Le registre des demandes ---

let demandesLues = false
let traceDemandes = ''

// Relu s'il a bougé. Un fichier illisible ou momentanément absent garde la dernière liste lue.
export async function relireDemandes($: Dollar): Promise<boolean> {
  const trace = await traceDe($, DEMANDES())
  if (demandesLues && trace !== '' && trace === traceDemandes) return false
  const avant = JSON.stringify([su.demandes, su.demandesIllisibles])
  try {
    su.demandes = lireRegistre(JSON.parse(await $.fs.read(DEMANDES())))
    su.demandesIllisibles = false
    traceDemandes = trace
  } catch {
    su.demandesIllisibles = true
  }
  demandesLues = true
  return JSON.stringify([su.demandes, su.demandesIllisibles]) !== avant
}

// --- Ce que toutes les conversations partagent : les questions, les conversations, le crédit ---

let traceCommun = ''
let essaiCommunA = 0

const panneauOuvert = (maintenant: number) => maintenant - su.panneauVuA < 1.5 * UNE_MINUTE

// Seul ce qui se voit compte : les questions dans le bandeau, les conversations dans le panneau.
const visible = (c: Commun | null, maintenant: number) =>
  JSON.stringify([c?.questions ?? [], ...(panneauOuvert(maintenant) ? [c?.sessions.map(s => [s.app, s.titre, s.etat, s.tourne]), c?.credit?.pct] : [])])

async function relireCommun($: Dollar, maintenant: number): Promise<boolean> {
  const trace = await traceDe($, COMMUN())
  if (trace === '' || trace === traceCommun) return false
  try {
    const lu = lireCommun(JSON.parse(await $.fs.read(COMMUN())))
    if (!lu) return false
    const change = visible(lu, maintenant) !== visible(su.commun, maintenant)
    su.commun = lu
    traceCommun = trace
    return change
  } catch {
    return false
  }
}

// Chaque conversation attend un temps à elle avant de refaire le point : la première le fait pour toutes les autres.
const decalage = () => ([...su.conversation].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) % 40) * 500

// Ce que l'application sait des conversations et du forfait. Ailleurs qu'en elle, ces outils n'existent pas.
function lireOutil($: Dollar, outil: string, args: Record<string, unknown>) {
  return $.mcp.call(SERVEUR_SESSIONS, outil, args).then(r => (r.isError ? null : texteDe(r)), () => null)
}

// Le forfait tel que la conversation le connaît, écrit comme l'application l'écrit.
async function forfait($: Dollar) {
  const semaine = (await $.session.usage().catch(() => null))?.rateLimits.find(l => l.kind === 'seven_day')
  return semaine ? JSON.stringify({ windows: [{ label: 'Weekly · all models', percentUsed: semaine.percentUsed, resetsAt: semaine.resetsAt }] }) : null
}

async function rafraichirCommun($: Dollar, maintenant: number) {
  if (maintenant - (su.commun?.faitA ?? 0) < UNE_MINUTE + decalage() || maintenant - essaiCommunA < UNE_MINUTE / 2) return
  essaiCommunA = maintenant
  const [sessions, usage] = await Promise.all([lireOutil($, 'list_sessions', { limit: 150 }), lireOutil($, 'get_usage', {}).then(lu => lu ?? forfait($))])
  if (sessions === null && usage === null) return
  const releve = { sessions, usage }
  const neuf = assemblerCommun({ lignes: [] }, releve, su.commun, maintenant)
  const change = visible(neuf, maintenant) !== visible(su.commun, maintenant)
  su.commun = neuf
  await ecrireDUnCoup($, COMMUN(), JSON.stringify(neuf)).catch(() => undefined)
  traceCommun = await traceDe($, COMMUN())
  if (change) redessiner($)
}

// --- « Plus tard » : partagé par toutes les conversations, jusqu'au lendemain 8 h ---

const CLE_CACHES = 'plus-tard'

async function lireCaches($: Dollar) {
  const brut = await $.store.get(CLE_CACHES).catch(() => null)
  return typeof brut === 'object' && brut !== null && !Array.isArray(brut)
    ? Object.entries(brut).filter((e): e is [string, number] => typeof e[1] === 'number')
    : []
}

async function relireCaches($: Dollar) {
  su.caches = new Map(await lireCaches($))
}

const demainMatin = (maintenant: number) => {
  const d = new Date(maintenant)
  d.setDate(d.getDate() + 1)
  d.setHours(8, 0, 0, 0)
  return d.getTime()
}

export async function remettre($: Dollar, cle: string, jusqua: number | null) {
  const maintenant = await $.clock.now()
  // Relus d'abord : une autre conversation a pu en ajouter.
  const vivants = new Map((await lireCaches($)).filter(([, fin]) => fin > maintenant))
  if (jusqua === null) vivants.delete(cle)
  else vivants.set(cle, jusqua)
  su.caches = vivants
  await $.store.set(CLE_CACHES, Object.fromEntries(vivants)).catch(() => undefined)
  redessiner($)
}

export async function remettreADemain($: Dollar, cle: string) {
  await remettre($, cle, demainMatin(await $.clock.now()))
}

// --- Les missions pour Skydive : les notes, relues quand elles changent, et ce qui en est déjà lancé ---

const notesLues = new Map<string, { trace: string; brut: string }>()
let tracePas = ''
let signatureMissions = ''

// Rien : le fichier est là mais ne se lit pas, un instant. On garde alors ce qu'on savait, sans jamais l'effacer.
async function lirePasSurDisque($: Dollar, trace: string): Promise<Record<string, Pas> | null> {
  if (trace === '') return {}
  try {
    return lirePas(JSON.parse(await $.fs.read(MISSIONS())))
  } catch {
    return null
  }
}

export async function relireMissions($: Dollar): Promise<boolean> {
  const notes = notesDeMissions(su.demandes)
  for (const { chemin } of notes) {
    const trace = await traceDe($, chemin)
    if (trace === notesLues.get(chemin)?.trace) continue
    const brut = trace === '' ? '' : await $.fs.read(chemin).catch(() => null)
    if (brut !== null) notesLues.set(chemin, { trace, brut })
  }
  const trace = await traceDe($, MISSIONS())
  const pas = trace === tracePas ? null : await lirePasSurDisque($, trace)
  if (pas) {
    su.pas = pas
    tracePas = trace
  }
  su.missions = notes.flatMap(n => lireMissions(notesLues.get(n.chemin)?.brut ?? '', n))
  const signature = [...notes.map(n => `${n.chemin}@${n.demande.id}@${notesLues.get(n.chemin)?.trace}`), tracePas].join('|')
  if (signature === signatureMissions) return false
  signatureMissions = signature
  return true
}

export async function noterMission($: Dollar, cle: string, pas: Pas | null) {
  // Relu d'abord : une autre conversation a pu en lancer une.
  const connus = { ...((await lirePasSurDisque($, await traceDe($, MISSIONS()))) ?? su.pas) }
  if (pas) connus[cle] = pas
  else delete connus[cle]
  await ecrireDUnCoup($, MISSIONS(), JSON.stringify(connus, null, 1))
  su.pas = connus
  redessiner($)
}

// --- Le crédit : une seule conversation le mesure pour toutes les autres ---

let traceConso = ''
let consoDemandeeA = 0

async function relireConso($: Dollar): Promise<boolean> {
  const trace = await traceDe($, CONSO())
  if (trace === traceConso) return false
  const lu = trace === '' ? null : lireConso(await $.fs.read(CONSO()).catch(() => ''))
  if (trace !== '' && !lu) return false // en train de s'écrire : on y revient
  traceConso = trace
  su.conso = lu
  return true
}

let traceFamilles = ''
async function relireFamilles($: Dollar): Promise<boolean> {
  const trace = await traceDe($, FAMILLES())
  if (trace === traceFamilles) return false
  const brut = trace === '' ? '' : await $.fs.read(FAMILLES()).catch(() => null)
  if (brut === null) return false
  traceFamilles = trace
  su.rameaux = lireFamilles(brut)
  return true
}

// Le solde Higgsfield ne se demande qu'à l'ouverture du panneau Crédit, et une fois par quart d'heure pour toutes les conversations.
let traceHiggsfield = ''
let higgsfieldDemandeA = 0
async function relireHiggsfield($: Dollar): Promise<boolean> {
  const trace = await traceDe($, HIGGSFIELD())
  if (trace === traceHiggsfield) return false
  const lu = trace === '' ? null : lireHiggsfield(await $.fs.read(HIGGSFIELD()).catch(() => ''))
  if (trace !== '' && !lu) return false
  traceHiggsfield = trace
  su.higgsfield = lu
  return true
}
export async function releverHiggsfield($: Dollar) {
  const maintenant = await $.clock.now()
  await relireHiggsfield($)
  if (maintenant - Math.max(su.higgsfield?.maj ?? 0, higgsfieldDemandeA) < UN_QUART_DHEURE) return
  higgsfieldDemandeA = maintenant
  const lu = await demanderHiggsfield($, maintenant)
  if (!lu) return
  su.higgsfield = lu
  redessiner($)
  await ecrireDUnCoup($, HIGGSFIELD(), JSON.stringify(lu))
  traceHiggsfield = await traceDe($, HIGGSFIELD())
}

async function mesurerConso($: Dollar, maintenant: number) {
  if (maintenant - Math.max(su.conso?.maj ?? 0, consoDemandeeA) < CINQ_MINUTES + decalage()) return
  consoDemandeeA = maintenant
  const semaine = (await $.session.usage()).rateLimits.find(l => l.kind === 'seven_day')
  const lue = semaine?.resetsAt ? ['--semaine', String(semaine.percentUsed), '--retour', semaine.resetsAt] : []
  await executer($, 'conso.mjs', lue, { timeoutMs: 60_000 })
}

// --- Le contexte de la conversation : son nom, son dossier, ses pages, ses dernières créations ---

const idSur = (id: string) => /^[0-9a-z-]{8,64}$/i.test(id)

// Le contexte de la dernière fois, gardé par bandeau.mjs : aperçus et titre dès le premier dessin.
async function contexteGarde($: Dollar, id: string) {
  if (!idSur(id)) return null
  try {
    return lireContexte(JSON.parse(await $.fs.read(`${CONTEXTES()}/${id}.json`)))
  } catch {
    return null
  }
}

// Le contexte frais : une seconde environ, toujours en arrière-plan.
let contexteEnCours = false
export async function rafraichirContexte($: Dollar) {
  if (contexteEnCours || !idSur(su.conversation)) return
  contexteEnCours = true
  const id = su.conversation
  try {
    const cwd = await $.session.cwd().catch(() => '')
    // Dossier encore inconnu : on le demande seul d'abord, les aperçus peuvent être longs à venir.
    if (su.contexte === null && su.front === null) await lireContexteFrais($, id, cwd, '--sans-apercus')
    await lireContexteFrais($, id, cwd)
  } catch {
    // pas de contexte frais : celui d'avant reste affiché
  } finally {
    contexteEnCours = false
  }
}

async function lireContexteFrais($: Dollar, id: string, cwd: string, ...options: string[]) {
  const r = await executer($, 'bandeau.mjs', ['contexte', id, cwd, '--garder', ...options], { timeoutMs: 25_000 })
  const frais = r?.exitCode === 0 ? lireContexte(JSON.parse(r.stdout)) : null
  if (!frais || id !== su.conversation || JSON.stringify(frais) === JSON.stringify(su.contexte)) return
  su.contexte = frais
  retenirNom(frais?.front)
  redessiner($)
}

// --- La liste de tâches de la conversation ---

export const OUTILS_PLAN = /^(mcp__ccd_turn__update_plan|TodoWrite)$/

// À la reprise d'une conversation, sa liste de tâches se retrouve dans ses derniers messages.
async function retrouverPlan($: Dollar) {
  const id = su.conversation
  try {
    const messages = await $.session.messages({ last: 400 })
    if (!Array.isArray(messages)) return
    let trouve: PlanVu | null = null
    for (const m of messages) {
      for (const appel of m.toolUses ?? []) {
        if (OUTILS_PLAN.test(appel.tool) && !appel.isError) trouve = appliquerPlan(trouve, appel.input as AppelPlan)
      }
    }
    const dernier = messages.at(-1)
    if (dernier?.role === 'assistant' && !dernier.toolUses?.length) trouve = finirTour(trouve)
    if (trouve && !su.plan && id === su.conversation) {
      su.plan = trouve
      redessiner($)
    }
  } catch {
    // moteur sans accès aux messages : pas de liste, les demandes suffisent
  }
}

// --- Les réglages de la barre : un petit fichier par conversation, et un pour toutes ---

// Celui de l'application d'abord : il suit la conversation quand sa session change.
const cheminsAffichage = () => [monApp(), idSur(su.conversation) ? su.conversation : null].flatMap(id => (id ? [`${AFFICHAGES()}/${id}.json`] : []))

let traceAffichage = ''
let ecriture: Promise<unknown> = Promise.resolve()
let aEcrire = 0

export async function relireAffichage($: Dollar): Promise<boolean> {
  if (aEcrire > 0) return false
  const chemins = cheminsAffichage()
  const traces = await Promise.all([...chemins, PARTOUT()].map(chemin => traceDe($, chemin)))
  const trace = [...chemins, ...traces].join('|')
  if (trace === traceAffichage) return false
  const lire = (chemin?: string) => (chemin ? $.fs.read(chemin).then(t => lireAffichage(JSON.parse(t))) : Promise.resolve<Affichage>({}))
  try {
    const [affichage, partout] = await Promise.all([lire(chemins.find((_, i) => traces[i] !== '')), lire(traces.at(-1) === '' ? undefined : PARTOUT())])
    // Un clic, ou un changement de conversation, est passé entre-temps : on relira.
    if (aEcrire > 0 || chemins.join() !== cheminsAffichage().join()) return false
    const change = JSON.stringify([affichage, partout]) !== JSON.stringify([su.affichage, su.partout])
    const { disposition } = reglages()
    su.affichage = affichage
    su.partout = partout
    // Une autre vue de départ vient d'être choisie ailleurs : c'est elle qu'on montre.
    if (reglages().disposition !== disposition) su.regard = null
    traceAffichage = trace
    return change
  } catch {
    return false // fichier à moitié écrit : on garde ce qu'on sait, et on relit au tour suivant
  }
}

// Les écritures se suivent. Un réglage vide enlève le fichier ; celui d'un ancien identifiant s'en va.
function garder($: Dollar, [chemin, ...anciens]: string[], affichage: Affichage) {
  if (!chemin) return Promise.resolve()
  aEcrire += 1
  const estVide = Object.keys(affichage).length === 0
  ecriture = ecriture
    .then(async () => {
      if (!estVide) await ecrireDUnCoup($, chemin, JSON.stringify(affichage, null, 1))
      for (const ancien of estVide ? [chemin, ...anciens] : anciens) await $.fs.remove(ancien).catch(() => undefined)
    })
    .catch(() => undefined)
    .finally(() => {
      aEcrire -= 1
    })
  return ecriture
}

export function poserAffichage($: Dollar, affichage: Affichage) {
  su.affichage = affichage
  redessiner($)
  return garder($, cheminsAffichage(), affichage)
}

export function regler($: Dollar, changement: Changement) {
  if (changement.disposition !== undefined) su.regard = null
  return poserAffichage($, changerAffichage(su.affichage, changement))
}

export function reglerPartout($: Dollar, affichage: Affichage) {
  su.partout = affichage
  redessiner($)
  return garder($, [PARTOUT()], affichage)
}

// --- Ouvrir une conversation ---

const cleVu = (id: string) => `vu:${id}`

// La personne a parlé, ou il a lu ce qui a bougé : le compte des nouvelles repart de là.
export async function noterPassage($: Dollar) {
  su.dernierMessage = await $.clock.now()
  void $.store.set(cleVu(su.conversation), su.dernierMessage).catch(() => undefined)
}

export async function lireMessages($: Dollar) {
  const lus = await $.session.messages({ last: 40 }).catch(() => [])
  return Array.isArray(lus) ? lus : []
}

async function ouvrirConversation($: Dollar, id: string) {
  // Le premier message d'une conversation la démarre : il part parfois avant même cette ouverture, et il reste.
  const partie = su.conversation === '' ? su.dit : null
  if (id !== su.conversation) {
    Object.assign(su, {
      contexte: null,
      front: null,
      plan: null,
      regard: null,
      affichage: {},
      ecran: accueil(),
      tete: null,
      ordres: new Map<string, string[]>(),
      confirmation: null,
      retour: null,
      brouillon: null,
      equipe: null,
      voisines: null,
      dit: partie,
      repondu: null,
      echange: null,
      reponse: null,
      leger: partie === null,
    })
  }
  su.conversation = id
  const maintenant = await $.clock.now()
  const [, garde, lieu, passage, messages, retour, equipe] = await Promise.all([
    relireDemandes($),
    contexteGarde($, id),
    projetDIci($),
    $.store.get(cleVu(id)).catch(() => null),
    lireMessages($),
    $.fs.read(`${RETOURS()}/${id}.json`).then(lireGardee, () => null),
    equipeGardee($, id),
    relireCommun($, maintenant),
    relireCaches($),
  ])
  su.contexte = garde
  retenirNom(garde?.front)
  // Le projet d'une conversation, c'est le dossier où elle travaille : rien à régler.
  su.lieu = lieu
  su.front = lieu?.nom ?? null
  retenirNom(su.front)
  su.equipe = equipe
  equipeAVoir = true
  await relireAffichage($)
  // Une demande partie pendant ces lectures est plus récente que ce qu'elles rapportent.
  if (su.dit !== null) {
    su.leger = false
    return
  }
  su.dernierMessage = typeof passage === 'number' ? passage : maintenant
  su.leger = messages.length === 0
  // La dernière réponse se relit au retour dans la conversation. Celle qu'on avait gardée vaut mieux, si c'est bien la même.
  const echange = dernierEchange(messages)
  const estLaMeme = retour !== null && (echange === null || empreinte(echange.texte) === retour.cle)
  su.echange = echange
  const lue = echange && lireReponse(echange.demande, echange.texte, nomsDIci())
  su.reponse = estLaMeme ? retour : lue && echange?.estCoupe ? couper(lue, ARRETS.aborted) : lue
  su.dit = echange?.demande ? { texte: echange.demande, le: estLaMeme ? retour.demandeLe : null } : null
  su.repondu = su.dit
}

// Le premier dessin n'attend que quelques lectures locales ; le reste arrive ensuite, sans bloquer.
// Pendant ces lectures, tout dessin attend : jamais un bandeau à moitié rempli, ni celui de la conversation d'avant.
let preparation: Promise<void> | null = null
export async function preparer($: Dollar) {
  // L'id est relu à chaque fois : après un /clear ou une reprise, la conversation en change.
  await situer($)
  const id = await $.session.id().catch(() => su.conversation)
  if (preparation === null && demandesLues && id === su.conversation) return
  preparation ??= ouvrirConversation($, id)
    .then(() => {
      redessiner($)
      void Promise.all([relireMissions($), relireConso($), relireFamilles($), relireHiggsfield($)]).then(change => (change.some(Boolean) ? redessiner($) : undefined), () => undefined)
      // Rien de gardé pour cette conversation : son contexte se cherche tout de suite, sans attendre le reste.
      const inconnue = su.contexte === null
      void Promise.all([retrouverPlan($), inconnue ? rafraichirContexte($) : null])
        .then(() => (inconnue ? undefined : rafraichirContexte($)))
        .catch(() => undefined)
    })
    .finally(() => {
      preparation = null
    })
  await preparation
}

// --- Suivre, toutes les deux secondes ---

let suiviEnCours = false
let minuteDessinee = 0
let contexteDemandeA = 0
let versionLueA = 0

// --- Les agents lancés ici : relevés dans leurs journaux par equipe.mjs, et gardés pour l'ouverture suivante ---

let equipeEnCours = false
let equipeAVoir = true
let equipeLueA = 0
let traceAgents = ''
const PASSES_MAX = 8 // une grosse discussion se lit en plusieurs fois, et se montre à mesure

// Un agent vient de partir, ou de rendre ce qu'on attendait de lui.
export const agentsOntBouge = () => {
  equipeAVoir = true
}

async function equipeGardee($: Dollar, id: string, dossier = EQUIPES()) {
  if (!idSur(id)) return null
  try {
    return lireEquipes(JSON.parse(await $.fs.read(`${dossier}/${id}.json`)))
  } catch {
    return null
  }
}

const sansHeure = (x: Equipes | null) => JSON.stringify(x && { ...x, maj: 0 })
async function rafraichirEquipe($: Dollar) {
  if (equipeEnCours || !idSur(su.conversation)) return
  equipeEnCours = true
  equipeAVoir = false
  const id = su.conversation
  try {
    for (let passe = 0; passe < PASSES_MAX; passe++) {
      const r = await executer($, 'equipe.mjs', ['equipe', ...mesIds(), '--garder'], { timeoutMs: 20_000, env: { PROGRESS_BAR_LANGUAGE: 'en' } })
      const lues = r?.exitCode === 0 ? lireEquipes(JSON.parse(r.stdout)) : null
      if (!lues || id !== su.conversation) return
      const change = sansHeure(lues) !== sansHeure(su.equipe)
      su.equipe = lues
      if (change) redessiner($)
      if (!lues.suite) return
    }
  } catch {
    // on garde ce qu'on sait
  } finally {
    equipeEnCours = false
  }
}

// Le journal d'un agent au travail a-t-il grandi ? Le regarder coûte bien moins que de tout relire.
const journauxAuTravail = () =>
  Object.values(su.equipe?.dossiers ?? {}).flatMap(d =>
    (su.equipe?.equipes ?? []).flatMap(x => x.agents.filter(a => a.etat === 'encours').map(a => (x.genre === 'etapes' ? `${d}/subagents/workflows/${x.id}/agent-${a.id}.jsonl` : `${d}/subagents/agent-${a.id}.jsonl`))),
  )
async function agentsEcrivent($: Dollar) {
  const trace = (await Promise.all(journauxAuTravail().map(chemin => traceDe($, chemin)))).join('|')
  if (trace === traceAgents) return false
  traceAgents = trace
  return true
}

async function suivreEquipe($: Dollar, maintenant: number) {
  const auTravail = su.equipe?.equipes.some(x => x.etat === 'encours') ?? false
  const depuis = maintenant - equipeLueA
  if (!equipeAVoir && !(auTravail && depuis >= DIX_SECONDES && (depuis >= TROIS_MINUTES || (await agentsEcrivent($))))) return
  equipeLueA = maintenant
  await rafraichirEquipe($)
}

// Les autres discussions du projet : relevées seulement tant qu'on regarde le projet, une fois par minute.
const VOISINES_MAX = 12
let voisinesEnCours = false
let voisinesLuesA = 0

const autresDuProjet = (maintenant: number) => {
  const [ici, app] = [new Set(mesIds()), monApp()]
  const siennes = new Map<string, string[]>()
  for (const d of vueCourante(maintenant).ouvertes) {
    if (!d.app || !d.session || d.app === app || ici.has(d.session) || !idSur(d.session)) continue
    siennes.set(d.app, [...new Set([...(siennes.get(d.app) ?? []), d.session])])
  }
  return [...siennes].slice(0, VOISINES_MAX)
}

async function suivreVoisines($: Dollar, maintenant: number) {
  if (voisinesEnCours || maintenant - voisinesLuesA < UNE_MINUTE) return
  voisinesEnCours = true
  voisinesLuesA = maintenant
  const autres = autresDuProjet(maintenant)
  const id = su.conversation
  // « Rien » ne se dit qu'une fois tout relevé : avant, on ne sait pas encore.
  const montrer = async (estFini: boolean) => {
    const lues: Record<string, Equipe[]> = {}
    for (const [app, sessions] of autres) {
      const equipes = (await Promise.all(sessions.map(id => equipeGardee($, id, `${EQUIPES()}/voisines`)))).flatMap(x => x?.equipes ?? [])
      if (equipes.length > 0) lues[app] = equipes.sort((a, b) => (b.fin ?? Infinity) - (a.fin ?? Infinity))
    }
    if (id !== su.conversation) return
    const suite = estFini || su.voisines || Object.keys(lues).length > 0 ? lues : null
    if (JSON.stringify(suite) === JSON.stringify(su.voisines)) return
    su.voisines = suite
    redessiner($)
  }
  try {
    if (autres.length === 0) return await montrer(true)
    await montrer(false)
    for (let passe = 0; passe < PASSES_MAX; passe++) {
      const r = await executer($, 'equipe.mjs', ['voisines', ...autres.flatMap(([, sessions]) => sessions)], { timeoutMs: 20_000, env: { PROGRESS_BAR_LANGUAGE: 'en' } })
      const dit: unknown = r?.exitCode === 0 ? JSON.parse(r.stdout) : null
      const encore = objet(dit) && dit.suite === true && passe < PASSES_MAX - 1
      await montrer(!encore)
      if (!encore) return
    }
  } catch {
    // On garde ce qu'on sait ; si on ne sait rien, on ne laisse pas « Je lis… » à l'écran : la prochaine minute réessaiera.
    if (su.voisines === null && id === su.conversation) {
      su.voisines = {}
      redessiner($)
    }
  } finally {
    voisinesEnCours = false
  }
}

export async function suivre($: Dollar, dansLApplication: boolean) {
  if (suiviEnCours) return
  suiviEnCours = true
  try {
    await preparer($)
    const maintenant = await $.clock.now()
    let change = await relireDemandes($)
    if (await relireAffichage($)) change = true
    if (maintenant - versionLueA >= DIX_SECONDES) {
      versionLueA = maintenant
      if (await relireVersion($)) change = true
      if (await relireMissions($)) change = true
      if (await relireConso($)) change = true
      if (await relireFamilles($)) change = true
      if (await relireHiggsfield($)) change = true
      if (dansLApplication && reglages().noms) void nommerIci($, pourLeNom(mesDemandes(), su.plan), maintenant, su.conversation).catch(() => undefined)
      if (su.travaille) void mesurerConso($, maintenant).catch(() => undefined)
    }
    if (dansLApplication) {
      if (await relireCommun($, maintenant)) change = true
      void rafraichirCommun($, maintenant).catch(() => undefined)
      if (!su.leger) void suivreEquipe($, maintenant).catch(() => undefined)
      if (!su.leger && su.ecran.onglet === 'dossier') void suivreVoisines($, maintenant).catch(() => undefined)
    }
    // « il y a 5 min » vieillit même quand rien ne bouge.
    const minute = Math.floor(maintenant / UNE_MINUTE)
    if (minute !== minuteDessinee) {
      if (minuteDessinee !== 0) change = true
      minuteDessinee = minute
      await relireCaches($)
      if (su.retour && su.retour.jusqua <= maintenant) su.retour = null
    }
    if (change) redessiner($)
    if (contexteDemandeA === 0) contexteDemandeA = maintenant
    if (su.travaille && maintenant - contexteDemandeA >= TROIS_MINUTES) {
      contexteDemandeA = maintenant
      await rafraichirContexte($)
    }
  } catch {
    // on réessaie au tour suivant
  } finally {
    suiviEnCours = false
  }
}
