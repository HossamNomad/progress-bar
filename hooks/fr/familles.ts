// La famille d'une conversation : celle dont tout est parti, et ce qui en est né. Des données entrent, un arbre sort.
import type { Commun, Demande, Rameau } from '../../types'
import { partDe } from './gps'
import type { Conso } from './gps'
import { SEPT_JOURS, attendToi, estConversation, estFinie, estOuverte, pourcent } from './regle'

export type EtatNoeud = 'travaille' | 'attend' | 'fini' | 'pause' | 'archivee'
export type Noeud = {
  app: string
  titre: string
  etat: EtatNoeud
  pct: number | null
  demandes: Demande[]
  rapport: string
  vu: number
  part: number | null // sa part du crédit de la semaine
  enfants: Noeud[]
  estIci: boolean
}
export type Famille = { racine: Noeud; total: number }

const RAMEAUX_MAX = 3000
const NOEUDS_MAX = 400
const PROFONDEUR_MAX = 12

const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const mots = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

// Relu sans confiance : une ligne abîmée se saute, un fichier illisible donne une carte sans famille.
export const lireFamilles = (texte: string): Rameau[] => {
  let brut: unknown
  try {
    brut = JSON.parse(texte)
  } catch {
    return []
  }
  const liste = objet(brut) ? brut.rameaux : brut
  if (!Array.isArray(liste)) return []
  const lus = new Map<string, Rameau>()
  for (const v of liste.slice(0, RAMEAUX_MAX)) {
    if (!objet(v)) continue
    const app = mots(v.app, 80)
    if (!estConversation(app) || lus.has(app)) continue
    const parent = mots(v.parent, 80)
    lus.set(app, {
      app,
      titre: mots(v.titre, 160),
      parent: estConversation(parent) && parent !== app ? parent : null,
      rapport: mots(typeof v.rapport === 'string' ? v.rapport.split('⏎')[0] : '', 500), // « ⏎ » : une fin de ligne, la suite se répète
      vu: typeof v.vu === 'number' && Number.isFinite(v.vu) ? v.vu : 0,
      estArchivee: v.estArchivee === true,
    })
  }
  return [...lus.values()]
}

type Connu = { rameaux: Rameau[]; app: string | null; sessions: Commun['sessions']; demandes: Demande[]; conso: Conso | null; maintenant: number }

// Ce qui sert d'abord : ce qui travaille, ce qui attend la personne, ce qui reste ouvert ; puis le fini et le rangé.
const RANG: Record<EtatNoeud, number> = { travaille: 0, attend: 1, pause: 2, fini: 3, archivee: 4 }

const avancee = (demandes: Demande[]) => {
  const ouvertes = demandes.filter(estOuverte)
  if (ouvertes.length > 0) return Math.round(ouvertes.reduce((t, d) => t + pourcent(d), 0) / ouvertes.length)
  return demandes.some(estFinie) ? 100 : null
}

const attendIci = (d: Demande) => attendToi(d) || (d.projets ?? []).some(attendToi)

export const familleDe = ({ rameaux, app, sessions, demandes, conso, maintenant }: Connu): Famille | null => {
  if (!app) return null
  const connus = new Map(rameaux.map(r => [r.app, r]))
  const nees = new Map<string, string[]>()
  for (const r of rameaux) if (r.parent) nees.set(r.parent, [...(nees.get(r.parent) ?? []), r.app])
  if (!connus.has(app) && !nees.has(app)) return null

  // On remonte jusqu'à la plus haute que l'on connaisse. Un parent effacé, ou des parents en rond, arrêtent la montée.
  const montes = new Set([app])
  let haut = app
  for (let parent = connus.get(haut)?.parent; parent && connus.has(parent) && !montes.has(parent); parent = connus.get(haut)?.parent) {
    montes.add(parent)
    haut = parent
  }

  const vivantes = new Map(sessions.map(s => [s.app, s]))
  const depenses = new Map<string, string[]>()
  for (const [id, s] of Object.entries(conso?.sessions ?? {})) if (s.app) depenses.set(s.app, [...(depenses.get(s.app) ?? []), id])

  const vus = new Set<string>()
  const noeud = (id: string, profondeur: number): Noeud => {
    vus.add(id)
    const r = connus.get(id)
    const s = vivantes.get(id)
    const siennes = demandes.filter(d => d.app === id)
    const ouvertes = siennes.filter(estOuverte)
    const vu = Math.max(r?.vu ?? 0, s?.vu ?? 0)
    const estRecente = maintenant - vu <= SEPT_JOURS
    const etat: EtatNoeud =
      s?.tourne && s.etat !== 'needs_input'
        ? 'travaille'
        : r?.estArchivee
          ? 'archivee'
          : estRecente && (s?.etat === 'needs_input' || ouvertes.some(attendIci))
            ? 'attend'
            : ouvertes.length === 0 && (siennes.some(estFinie) || (r?.rapport ?? '') !== '')
              ? 'fini'
              : 'pause'
    const ids = [...new Set([...(depenses.get(id) ?? []), ...siennes.flatMap(d => (d.session ? Object.keys(conso?.sessions ?? {}).filter(x => x.startsWith(d.session!)) : []))])]
    const enfants: Noeud[] = []
    if (profondeur < PROFONDEUR_MAX) for (const x of nees.get(id) ?? []) if (!vus.has(x) && vus.size < NOEUDS_MAX) enfants.push(noeud(x, profondeur + 1))
    return {
      app: id,
      titre: s?.titre || r?.titre || '',
      etat,
      pct: avancee(siennes),
      demandes: siennes,
      rapport: r?.rapport ?? '',
      vu,
      part: partDe(conso, ids)?.part ?? null,
      enfants: enfants.sort((a, b) => RANG[a.etat] - RANG[b.etat] || b.vu - a.vu),
      estIci: id === app,
    }
  }
  const racine = noeud(haut, 0)
  return vus.size > 1 ? { racine, total: vus.size } : null
}

// --- Se promener dans l'arbre ---

export const contient = (n: Noeud, app: string): boolean => n.app === app || n.enfants.some(x => contient(x, app))
export const cheminVers = (n: Noeud, app: string): Noeud[] => {
  if (n.app === app) return [n]
  for (const x of n.enfants) {
    const suite = cheminVers(x, app)
    if (suite.length > 0) return [n, ...suite]
  }
  return []
}
export const descendants = (n: Noeud): Noeud[] => n.enfants.flatMap(x => [x, ...descendants(x)])

// « Sujet · 5/9 · étape » : le nom que la barre donne d'elle-même. Son sujet suffit ici, sans la parenthèse finale.
export const nomNet = (titre: string) => {
  const sujet = titre.replace(/ · (?:\d+\/\d+|\d{1,3}\s?%)(?: · .*)?$/, '').trim()
  return (sujet.replace(/\s*\([^()]*\)$/, '').trim() || sujet) || 'Conversation sans nom'
}
