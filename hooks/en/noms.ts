// La conversation prend le nom de ce qui s'y fait : « Refonte du site · 4/9 · Page de vente ».
// Un nom choisi par la personne n'est jamais touché. Un nom posé exprès par un agent est gardé : on lui ajoute l'avancée.
import type { EngineInterface as Dollar } from 'claude-code'

import type { Demande, PlanVu } from '../../types'
import { SERVEUR_SESSIONS, texteDe } from './fil'
import { enClair, estArretee, estFini, estFinie, estOuverte, etapeCourante, gardes, pourcent } from './regle'

export type PourLeNom = { tete: Demande | null; plan: PlanVu | null }

const NOM_MAX = 60
const TITRE_MAX = 30
const POSE_MAX = 41 // un nom posé exprès a droit à plus de place
const CINQ_MINUTES = 5 * 60_000
const UNE_HEURE = 60 * 60_000

// --- Couper sans abîmer ---

// Ce qui ne peut pas finir un nom : une ponctuation, un signe ouvert, un petit mot qui attend la suite.
const TRAINE = /[\s.…,;:–—·(«“"/&+-]+$/u
const EN_SUSPENS =
  / (?:a|an|the|of|to|in|on|at|for|with|and|or|by|from|à|au|aux|avant|avec|ce|ces|cette|chaque|chez|cinq|contre|dans|de|depuis|des|deux|du|en|entre|et|la|le|les|leur|leurs|mon|ou|où|par|pour|puis|quatre|que|qui|sa|sans|ses|son|sous|sur|ta|ton|tous|tout|toute|toutes|trois|un|une|vers)$/iu

const sansTraine = (s: string): string => {
  const net = s.replace(TRAINE, '').replace(EN_SUSPENS, '')
  return net === s ? s : sansTraine(net)
}

// Un guillemet ou une parenthèse que la coupe laisse ouverts s'en vont, leurs mots restent.
const sansOuverture = (s: string) =>
  [['«', '»'], ['(', ')'], ['“', '”']].reduce((texte, [ouvre = '', ferme = '']) => {
    const i = texte.lastIndexOf(ouvre)
    return i > texte.lastIndexOf(ferme) ? enClair(texte.slice(0, i) + texte.slice(i + 1)) : texte
  }, s)

// Des mots entiers, sans point final. Vide si le premier mot ne tient pas.
const couper = (texte: string, max: number): string => {
  const net = enClair(texte).replace(/[\s.…]+$/u, '')
  if (net.length <= max) return net
  const entiers = net.slice(0, max + 1).split(' ').slice(0, -1).join(' ')
  return sansTraine(sansOuverture(entiers))
}
const garder = (texte: string, max: number) => couper(texte, max) || enClair(texte).slice(0, max)

// Un titre s'arrête à sa première respiration, sauf si ce qui précède ne dit presque rien (« Loyer : 1 200 € »).
const RESPIRATION = /\s*[:;,|](?=\s)|\s+[–—-](?=\s)|\s+\(|[.!?](?=\s|$)/g
const respirations = (s: string) => [...s.matchAll(RESPIRATION)].map(m => m.index)
const titreCourt = (titre: string) => {
  const net = enClair(titre)
  return garder(net.slice(0, respirations(net).find(i => i >= 8)), TITRE_MAX)
}

// Une étape trop longue s'arrête à sa dernière respiration plutôt qu'au milieu d'une idée.
const etapeCourte = (nom: string, max: number) => {
  const court = couper(nom, max)
  return enClair(nom).startsWith(`${court} `) ? couper(court.slice(0, respirations(court).findLast(i => i >= 12)), max) : court
}

// --- Le nom ---

// Où on en est, et ce qui se fait là : l'étape en cours, sinon le livrable qui reste.
const moment = (d: Demande, plan: PlanVu | null): { ou: string; quoi: string } => {
  const etapes = d.etapes ?? []
  const courante = etapeCourante(d)
  if (courante !== undefined) return { ou: `${etapes.filter(e => e.fait).length + 1}/${etapes.length}`, quoi: courante }
  const duPlan = etapes.length === 0 ? plan?.etapes.find(e => e.etat === 'en-cours') : undefined
  if (plan && duPlan) return { ou: `${plan.etapes.filter(e => e.etat === 'fait').length + 1}/${plan.etapes.length}`, quoi: duPlan.nom }
  const restent = gardes(d.projets).filter(p => !estFini(p))
  return { ou: `${pourcent(d)}%`, quoi: (restent.find(p => p.etat === 'en-cours') ?? restent[0])?.nom ?? '' }
}

export const nomDe = ({ tete, plan }: PourLeNom, base = tete ? titreCourt(tete.titre) : ''): string | null => {
  if (tete === null || base === '' || estArretee(tete)) return null
  if (estFinie(tete)) return `${base} · done`
  const { ou, quoi } = moment(tete, plan)
  const debut = `${base} · ${ou}`
  const suite = etapeCourte(quoi, NOM_MAX - debut.length - 3)
  return suite === '' ? debut : `${debut} · ${suite}`
}

// La demande que la barre montre en tête : l'ouverte la plus récente, sinon la dernière finie, pour que le nom dise « fini ».
export const pourLeNom = (demandes: Demande[], plan: PlanVu | null): PourLeNom => {
  const datee = (d: Demande) => Date.parse(d.maj ?? '') || 0
  const rangees = [...demandes].sort((a, b) => datee(b) - datee(a))
  return { tete: rangees.find(estOuverte) ?? rangees.find(estFinie) ?? null, plan }
}

// --- Le poser ---

// Ce que nous ajoutons derrière un nom : à cela se reconnaît un nom venu d'ici.
const SUITE = / · (?:\d+\/\d+|\d+%|done)(?: · .*)?$/

type Fiche = { id: string; titre: string; origine: 'auto' | 'agent' | null }

// L'application dit d'où vient un titre dans son étiquette ; sans mention, il est à la personne.
const lireFiche = (texte: string): Fiche | null => {
  try {
    const f = JSON.parse(texte) as { sessionId?: unknown; title?: unknown; label?: unknown } | null
    if (typeof f?.sessionId !== 'string' || typeof f.title !== 'string') return null
    const dit = (mot: string) => String(f.label).startsWith(`"${f.title}" (${mot})`)
    return { id: f.sessionId, titre: f.title, origine: dit('auto-generated title') ? 'auto' : dit('title set by an agent') ? 'agent' : null }
  } catch {
    return null
  }
}

// Le dernier nom traité, la conversation qui le porte, et l'heure avant laquelle on ne demande plus rien à l'application.
let dernier = { app: '', nom: '', silence: 0 }

// Appelée toutes les dix secondes : elle ne fait rien tant que le nom n'a pas changé, et agit au plus toutes les cinq minutes.
export async function nommerIci($: Dollar, x: PourLeNom, maintenant: number, app = ''): Promise<void> {
  // Une autre conversation ouverte dans le même moteur n'hérite ni du nom, ni du silence de la précédente.
  if (dernier.app !== app) dernier = { app, nom: '', silence: 0 }
  const mien = dernier
  const voulu = nomDe(x)
  if (x.tete === null || voulu === null || voulu === mien.nom || maintenant < mien.silence) return
  mien.silence = maintenant + CINQ_MINUTES
  const lue = await $.mcp.call(SERVEUR_SESSIONS, 'get_session', { session_id: 'self' })
  const fiche = lue.isError ? null : lireFiche(texteDe(lue))
  if (fiche === null) return
  if (fiche.origine === null) {
    mien.nom = voulu
    mien.silence = maintenant + UNE_HEURE
    return
  }
  const estDici = SUITE.test(fiche.titre)
  // Une vieille conversation qu'on rouvre garde son nom : « fini » ne fait que compléter le nôtre.
  if (estDici || !estFinie(x.tete)) {
    const cle = `nom:${fiche.id}`
    // Les noms posés exprès par un agent, chacun pour la demande qu'il annonçait.
    const poses = ((await $.store.get(cle)) ?? {}) as Record<string, string>
    if (!estDici && fiche.origine === 'agent') {
      poses[x.tete.id] = garder(fiche.titre, POSE_MAX)
      await $.store.set(cle, poses)
    }
    const nom = nomDe(x, poses[x.tete.id])
    if (nom !== null && nom !== fiche.titre) {
      const rendu = await $.mcp.call(SERVEUR_SESSIONS, 'set_session_title', { session_id: 'self', title: nom }).catch(() => null)
      if (rendu === null || rendu.isError) {
        mien.silence = maintenant + UNE_HEURE
        return
      }
    }
  }
  mien.nom = voulu
}
