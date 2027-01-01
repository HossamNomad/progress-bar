// Ce que la vue « Équipe » sait des agents lancés ici. Le relevé est relu sans confiance, puis rangé : une étape ne vient après une
// autre que si elle l'a vraiment attendue ; sinon tous travaillaient en même temps, et partent du même trait.
import type { ActionDite, AgentVu, Equipe, Equipes, EtatAgent, PhaseVue, VueDAgent } from '../../types'
import { HAUT_RESTE } from './arbre-modele'
import type { Etat, Mesures } from './arbre-modele'
import { direDuree, direQuand } from './gps'
import { accorder, estNombre, ilYa, liste, objet, phrase } from './regle'

// --- Le relevé, écrit par equipe.mjs ---

const ETATS_AGENT: EtatAgent[] = ['encours', 'fini', 'echec', 'arrete']
const ETATS_EQUIPE: Equipe['etat'][] = ['encours', 'fini', 'partiel', 'arrete']
const parmi = <T extends string>(v: unknown, permis: T[], sinon: T): T => permis.find(x => x === v) ?? sinon
const ouRien = (v: unknown, max: number) => phrase(v, max) || null
const instant = (v: unknown) => (estNombre(v) && v > 0 ? v : null)
const compte = (v: unknown) => (estNombre(v) && v > 0 ? Math.round(v) : 0)

const lireActions = (v: unknown): ActionDite[] =>
  liste(v).flatMap(x => {
    const [quand, texte] = [instant(x.quand), phrase(x.texte, 160)]
    return quand !== null && texte ? [{ quand, texte, ...(compte(x.fois) > 1 ? { fois: compte(x.fois) } : {}) }] : []
  })
const lireVues = (v: unknown): VueDAgent[] =>
  liste(v).flatMap(x => (phrase(x.png, 400) ? [{ png: phrase(x.png, 400), nom: phrase(x.nom, 120), fichier: ouRien(x.fichier, 400), quand: instant(x.quand) }] : []))
const lirePhases = (v: unknown): PhaseVue[] => liste(v).flatMap(x => (phrase(x.nom, 60) ? [{ nom: phrase(x.nom, 60), detail: ouRien(x.detail, 240) }] : []))

const lireAgent = (a: Record<string, unknown>): AgentVu[] => {
  const [id, debut] = [phrase(a.id, 90), instant(a.debut)]
  if (!/^[\w-]+$/.test(id) || debut === null) return []
  const fin = instant(a.fin)
  return [
    {
      id,
      nom: phrase(a.nom, 90) || 'Agent',
      genre: ouRien(a.genre, 60),
      phase: ouRien(a.phase, 60),
      parent: ouRien(a.parent, 90),
      etat: parmi(a.etat, ETATS_AGENT, 'arrete'),
      debut,
      fin: fin === null ? null : Math.max(debut, fin),
      touche: Math.max(debut, instant(a.touche) ?? debut),
      mission: ouRien(a.mission, 600),
      actions: compte(a.actions),
      dernieres: lireActions(a.dernieres),
      obtenu: ouRien(a.obtenu, 320),
      note: ouRien(a.note, 24),
      raison: ouRien(a.raison, 60),
      fichiers: Array.isArray(a.fichiers) ? a.fichiers.flatMap(f => phrase(f, 400) || []) : [],
      vues: lireVues(a.vues),
      modele: ouRien(a.modele, 60),
      jetons: compte(a.jetons) || null,
      complet: a.complet !== false,
    },
  ]
}

const lireEquipe = (x: Record<string, unknown>): Equipe[] => {
  const id = phrase(x.id, 90)
  const agents = liste(x.agents).flatMap(lireAgent).filter((a, i, tous) => tous.findIndex(b => b.id === a.id) === i)
  if (!/^[\w-]+$/.test(id) || agents.length === 0) return []
  return [
    {
      id,
      genre: x.genre === 'etapes' ? 'etapes' : 'envoi',
      titre: ouRien(x.titre, 200),
      phases: lirePhases(x.phases),
      etat: parmi(x.etat, ETATS_EQUIPE, 'arrete'),
      debut: instant(x.debut) ?? Math.min(...agents.map(a => a.debut)),
      fin: instant(x.fin),
      agents,
    },
  ]
}

export const lireEquipes = (brut: unknown): Equipes | null => {
  if (!objet(brut) || !Array.isArray(brut.equipes)) return null
  const dossiers = objet(brut.dossiers) ? Object.fromEntries(Object.entries(brut.dossiers).flatMap(([id, d]) => (phrase(d, 400) ? [[id, phrase(d, 400)]] : []))) : {}
  return { maj: instant(brut.maj) ?? 0, dossiers, suite: brut.suite === true, plusAnciennes: compte(brut.plusAnciennes), equipes: liste(brut.equipes).flatMap(lireEquipe) }
}

// --- Les mots ---

export const AGENT: Record<EtatAgent, Etat> = {
  encours: { ton: 'encours', mot: 'In progress', estCreux: false },
  fini: { ton: 'bien', mot: 'Done', estCreux: false },
  echec: { ton: 'mal', mot: 'Failed', estCreux: false },
  arrete: { ton: 'calme', mot: 'Stopped', estCreux: true },
}

// Un métier inconnu garde son nom ; « étape » n'en est pas un, et se tait.
const METIERS: Record<string, string> = {
  'general-purpose': 'generalist',
  Explore: 'scout',
  Plan: 'architect',
  fork: 'copy of the chat',
  'web-fetch': 'web reader',
  'claude-code-guide': 'Claude guide',
  'codex:codex-rescue': 'Codex',
  etape: '',
}
export const metierDe = (a: AgentVu) => METIERS[a.genre ?? ''] ?? (a.genre ?? '').replace(/[-_:]+/g, ' ')

// Ce qu'un agent rend commence souvent par son verdict. Un refus se lit en rouge, même si l'agent, lui, a bien fini son travail.
const REFUS = /^(?:(?:bloquant|bloqué|refusé|rejeté)e?s?|à (?:corriger|refaire|revoir)|(?:non|pas) montrable|pas encore|mélange|blocking|blocked|rejected|refused|declined|needs? (?:fixing|changes|work)|to (?:fix|redo)|not (?:ready|yet|approved)|do not merge|fail(?:s|ed)?)(?!\p{L})/iu
export const estUnRefus = (a: AgentVu) => a.etat === 'echec' || (a.etat === 'fini' && REFUS.test(a.obtenu ?? ''))

// Ce qu'une ligne dit d'un agent : ce qu'il a rendu s'il a fini, son dernier geste s'il travaille encore.
const dernierGeste = (a: AgentVu) => a.dernieres.at(-1)?.texte ?? ''
// « Fait » sous une coche verte n'apprend rien : son dernier geste dit mieux ce qu'il a fait.
const REDITE = /^(?:c'est )?(?:fait|fini|terminé|ok|done|finished|complete|completed)[.!]?$/iu
const conclusion = (a: AgentVu) => (a.obtenu && !REDITE.test(a.obtenu.trim()) ? a.obtenu : null)
export const ditDe = (a: AgentVu): string => {
  if (a.etat === 'encours') return dernierGeste(a) || 'Starting'
  return [a.etat === 'fini' ? a.note : AGENT[a.etat].mot, a.raison ?? conclusion(a) ?? dernierGeste(a)].filter(Boolean).join(' · ')
}

export const agentsDits = (n: number) => accorder(n, 'agent', 'agents')
export const nomDEquipe = (x: Equipe, maintenant: number) => {
  const quand = direQuand(x.debut, maintenant, false)
  return x.titre ?? `${accorder(x.agents.length, 'agent started', 'agents started')} ${/^\d/.test(quand) ? 'at ' : ''}${quand}`
}
export const quandDe = (x: Equipe, maintenant: number) => (x.etat === 'encours' ? `for ${direDuree(maintenant - x.debut)}` : ilYa(finDe(x), maintenant))

// Où elle en est : le nombre d'agents se lit dans l'anneau, il ne se redit pas.
export const ouEnEst = (x: Equipe, maintenant: number): { mot: string; suite: string; ton: Etat['ton'] } => {
  const n = (etat: EtatAgent) => x.agents.filter(a => a.etat === etat).length
  const [encours, echec, arrete, fini] = [n('encours'), n('echec'), n('arrete'), n('fini')]
  const finis = fini > 0 ? accorder(fini, 'done', 'done') : ''
  const duree = direDuree(dureeDEquipe(x, maintenant))
  if (encours > 0) return { mot: `${encours} in progress`, suite: [echec > 0 ? `${echec} failed` : '', finis].filter(Boolean).join(' · ') || duree, ton: 'encours' }
  if (echec > 0) return { mot: x.agents.length > 1 ? `${echec} failed` : 'Failed', suite: finis || duree, ton: 'mal' }
  if (arrete > 0) return { mot: x.agents.length > 1 ? accorder(arrete, 'stopped', 'stopped') : 'Stopped', suite: finis || duree, ton: 'calme' }
  return { mot: fini > 1 ? 'All done' : 'Done', suite: `in ${duree}`, ton: 'bien' }
}

// --- Le temps ---

const tot = (agents: AgentVu[]) => Math.min(...agents.map(a => a.debut))
const premiereFin = (agents: AgentVu[]) => Math.min(...agents.map(a => a.fin ?? Infinity))
export const finDe = (x: Equipe) => x.fin ?? Math.max(...x.agents.map(a => a.fin ?? a.touche))
export const dureeDe = (a: AgentVu, maintenant: number) => Math.max(0, (a.fin ?? (a.etat === 'encours' ? maintenant : a.touche)) - a.debut)
export const dureeDEquipe = (x: Equipe, maintenant: number) => Math.max(0, (x.etat === 'encours' ? maintenant : finDe(x)) - x.debut)

// La même heure pour tous : une barre commence où son agent a commencé, et s'arrête où il a fini.
export type Axe = { de: number; a: number; estOuvert: boolean }
export const axeDe = (agents: AgentVu[], maintenant: number): Axe => {
  const de = tot(agents)
  return { de, a: Math.max(de + 60_000, ...agents.map(x => x.debut + dureeDe(x, maintenant))), estOuvert: agents.some(x => x.etat === 'encours') }
}
export const partsDe = (a: AgentVu, axe: Axe, maintenant: number) => {
  const l = axe.a - axe.de
  return { de: (a.debut - axe.de) / l, a: (a.debut + dureeDe(a, maintenant) - axe.de) / l }
}

// --- Qui a attendu qui ---

const COLONNES_MAX = 4
export type Colonne = { phases: PhaseVue[]; agents: AgentVu[]; estAVenir: boolean }

// Une étape commencée avant que la précédente ait rendu quoi que ce soit ne l'a pas attendue : elles se rangent ensemble.
export const etapesDe = ({ phases, agents, etat }: Equipe): Colonne[] => {
  const noms = [...new Set(agents.map(a => a.phase ?? ''))]
  const groupes = noms.map(nom => ({ nom, siens: agents.filter(a => (a.phase ?? '') === nom) })).sort((a, b) => tot(a.siens) - tot(b.siens))
  const faites = groupes.reduce<Colonne[]>((toutes, { nom, siens }) => {
    const phase = nom ? [phases.find(p => p.nom === nom) ?? { nom, detail: null }] : []
    const avant = toutes.at(-1)
    return avant && tot(siens) < premiereFin(avant.agents)
      ? [...toutes.slice(0, -1), { ...avant, phases: [...avant.phases, ...phase], agents: [...avant.agents, ...siens] }]
      : [...toutes, { phases: phase, agents: siens, estAVenir: false }]
  }, [])
  const aVenir = etat === 'encours' ? phases.filter(p => !noms.includes(p.nom)).map(p => ({ phases: [p], agents: [], estAVenir: true })) : []
  return [...faites, ...aVenir]
}
// Une colonne par étape ; au-delà de quatre, il ne resterait plus de place aux noms : elles se suivent de haut en bas.
export const colonnesDe = (x: Equipe): Colonne[] => {
  const toutes = etapesDe(x)
  return toutes.length > COLONNES_MAX ? [{ phases: x.phases, agents: x.agents, estAVenir: false }] : toutes
}

// --- La place ---

export type Taille = Mesures & { deuxLignes: boolean; pastille: number; images: boolean }
export const TAILLES: [Taille, Taille, Taille] = [
  { hauteur: 52, entre: 8, deuxLignes: true, pastille: 18, images: true },
  { hauteur: 36, entre: 4, deuxLignes: true, pastille: 16, images: true },
  { hauteur: 24, entre: 2, deuxLignes: false, pastille: 14, images: false },
]
// La plus grande taille où tous tiennent ; sinon la plus petite, et une ligne pour les autres.
export const tailleDe = (n: number, place: number): { taille: Taille; montres: number } => {
  const juste = TAILLES.find(t => n * t.hauteur + (n - 1) * t.entre <= place)
  if (juste) return { taille: juste, montres: n }
  const petite = TAILLES[2]
  return { taille: petite, montres: Math.max(1, Math.floor((place - HAUT_RESTE) / (petite.hauteur + petite.entre))) }
}
// Quand il en manque, ceux qu'il faut voir passent devant : en échec, puis au travail.
const RANG: Record<EtatAgent, number> = { echec: 0, encours: 1, fini: 2, arrete: 3 }
export const enOrdre = (agents: AgentVu[], montres: number) => (montres < agents.length ? [...agents].sort((a, b) => RANG[a.etat] - RANG[b.etat] || a.debut - b.debut) : agents)

// --- Ce qui est montré : une équipe, ou l'un de ses agents en grand ---

export const cleEquipe = (x: Equipe) => `equipe:${x.id}`
export const cleAgent = (x: Equipe, a: AgentVu) => `agent:${x.id}/${a.id}`
const UN_JOUR = 24 * 3600 * 1000
// Rien n'est choisi : l'équipe au travail, sinon la dernière. Un agent parti seul après coup ne passe devant une équipe que s'il est
// encore du jour et qu'elle ne l'était déjà plus : une discussion laissée depuis des jours se rouvre sur son équipe.
const parDefaut = (equipes: Equipe[], maintenant: number): Equipe | null => {
  const recente = equipes.find(x => x.etat === 'encours') ?? equipes[0] ?? null
  if (!recente || recente.etat === 'encours' || recente.agents.length > 1) return recente
  const encoreDuJour = maintenant - finDe(recente) < UN_JOUR
  return equipes.find(x => x.agents.length > 1 && !(encoreDuJour && finDe(recente) - finDe(x) >= UN_JOUR)) ?? recente
}
export const choisie = (equipes: Equipe[], choix: string | null, maintenant: number): { equipe: Equipe | null; agent: AgentVu | null } => {
  const [, , id, seul] = /^(equipe|agent):([\w-]+)(?:\/([\w-]+))?$/.exec(choix ?? '') ?? []
  const voulue = equipes.find(x => x.id === id)
  const equipe = voulue ?? parDefaut(equipes, maintenant)
  const agent = (voulue && seul ? voulue.agents.find(a => a.id === seul) : undefined) ?? (equipe?.agents.length === 1 ? equipe.agents[0] : undefined)
  return { equipe, agent: agent ?? null }
}

// --- Tout le projet : ses discussions qui ont lancé des agents ---

export type Voisine = { cle: string; app: string | null; nom: string; estIci: boolean; equipes: Equipe[] }

const auTravail = (v: Voisine) => v.equipes.some(x => x.etat === 'encours')
const derniere = (v: Voisine) => Math.max(...v.equipes.map(finDe))

// Celles où des agents travaillent d'abord ; puis la dernière à avoir fini.
export const discussionsAEquipes = (toutes: Voisine[]) =>
  toutes.filter(v => v.equipes.length > 0).sort((a, b) => Number(auTravail(b)) - Number(auTravail(a)) || derniere(b) - derniere(a))

// « 2 au travail · 37 agents ».
export const ouEnEstLeProjet = (siennes: Voisine[]): { mot: string; suite: string } => {
  const enCours = siennes.filter(auTravail).length
  return {
    mot: enCours > 0 ? `${enCours} at work` : 'At rest', // pas « fini » : une équipe a pu être arrêtée
    suite: agentsDits(siennes.reduce((t, v) => t + v.equipes.reduce((s, x) => s + x.agents.length, 0), 0)),
  }
}
