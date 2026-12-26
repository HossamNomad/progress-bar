// Le relevé long du tableau de bord : ce qui attend un oui, les chantiers, les conversations, les dépôts.
// Il coûte une quarantaine de questions à l'application : une seule conversation le fait, les autres lisent le fichier qu'elle laisse.
import type { EngineInterface as Dollar } from 'claude-code'

import type { Attente, Demande, DepotLigne, Releve, SessionLigne } from '../../types'
import { ecrireDUnCoup, redessiner, relireDemandes, su } from './etat'
import { SERVEUR_SESSIONS, texteDe } from './fil'
import { dans, situer } from './lieux'
import { dossierDe, estFinie, estOuverte, nomDossier, pourcent, projetsConnus } from './regle'

const ATTENTES = () => dans('attentes.json')
const DERNIER_RELEVE = () => dans('dernier-releve.json')
const FRAIS = 4.5 * 60_000 // les minuteries passent toutes les cinq minutes
const PRIS = 3 * 60_000 // au-delà, celle qui devait le faire ne le fera plus
const CLE_PRISE = 'releve-pris'

// Vit dans le module : un rechargement le relit dans le fichier.
export const relu = { releve: null as Releve | null, enCours: false }

// En cours d'abord (les plus avancées en tête), puis les finies les plus récentes.
export const ordonner = (liste: Demande[]) => {
  const enCours = liste.filter(estOuverte).sort((a, b) => pourcent(b) - pourcent(a))
  const finies = liste
    .filter(estFinie)
    .sort((a, b) => (b.maj ?? '').localeCompare(a.maj ?? ''))
    .slice(0, 5)
  return [...enCours, ...finies]
}

// Un ton moyen : lisible sur fond clair comme sur fond sombre.
export const COULEUR_CHANTIER = '#6b7c94'

type Fichier = { attentes: Attente[]; faites: (Attente & { faiteLe: string })[] }

// Le dernier message rédigé de la session, ramené à sa première phrase utile.
export const dernierRapport = (transcript: string) => {
  const blocs = transcript.split(/\n(?=\[(?:assistant|user|result)\] )/)
  const ecrits = blocs.filter(bloc => bloc.startsWith('[assistant] ') && !bloc.startsWith('[assistant] (called'))
  const dernier = ecrits.at(-1)
  if (!dernier) return ''
  const premier = (dernier.slice('[assistant] '.length).split(/\n\s*\n/)[0] ?? '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  return premier.length > 220 ? `${premier.slice(0, 217)}…` : premier
}

async function lireAttentes($: Dollar): Promise<Fichier> {
  try {
    const lu = JSON.parse(await $.fs.read(ATTENTES())) as Partial<Fichier>
    return { attentes: lu.attentes ?? [], faites: lu.faites ?? [] }
  } catch {
    return { attentes: [], faites: [] }
  }
}

async function releverDepot($: Dollar, nom: string, chemin: string): Promise<DepotLigne> {
  try {
    const avance = await $.process.run(['git', '-C', chemin, 'rev-list', '--count', '@{u}..HEAD'])
    const statut = await $.process.run(['git', '-C', chemin, 'status', '--porcelain'])
    const lignes = statut.stdout.split('\n').filter(ligne => ligne.trim() !== '')

    return {
      nom,
      enAvance: Number.parseInt(avance.stdout.trim(), 10) || 0,
      nonCommites: lignes.length,
    }
  } catch (erreur) {
    return { nom, enAvance: 0, nonCommites: 0, erreur: String(erreur) }
  }
}

// Le dépôt où cette conversation travaille, s'il y en a un.
async function releverDepots($: Dollar): Promise<DepotLigne[]> {
  const depot = await $.session.repo().catch(() => null)
  return depot ? [await releverDepot($, depot.root.split(/[\\/]/).filter(Boolean).at(-1) ?? depot.root, depot.root)] : []
}

async function releverSessions($: Dollar): Promise<SessionLigne[]> {
  const liste = await $.mcp.call(SERVEUR_SESSIONS, 'list_sessions', { limit: 40 })
  if (liste.isError) throw new Error(texteDe(liste))
  const brutes = JSON.parse(texteDe(liste)) as {
    sessionId: string
    title: string
    isRunning: boolean
    lastActivityAt: string
    group?: { name: string } | null
  }[]

  // Les passages d'une même routine portent le même titre : on garde le plus récent.
  const vues = new Set<string>()
  const uniques = brutes.filter(session => {
    if (vues.has(session.title)) return false
    vues.add(session.title)

    return true
  })

  return Promise.all(
    uniques.map(async session => {
      let rapport = ''
      try {
        const evenements = await $.mcp.call(SERVEUR_SESSIONS, 'list_events', {
          session_id: session.sessionId,
          limit: 6,
        })
        rapport = evenements.isError ? '' : dernierRapport(texteDe(evenements))
      } catch {
        rapport = ''
      }

      return {
        id: session.sessionId,
        titre: session.title,
        groupe: session.group?.name ?? 'Sans groupe',
        enCours: session.isRunning,
        activiteMs: Date.parse(session.lastActivityAt),
        rapport,
      }
    }),
  )
}

// Le relevé laissé par une autre conversation, s'il est plus récent que le nôtre.
async function relire($: Dollar): Promise<number> {
  const age = await $.fs.stat(DERNIER_RELEVE()).then(s => s.mtimeMs, () => 0)
  if (age === 0 || age <= (relu.releve?.faitA ?? 0)) return age
  try {
    const lu = JSON.parse(await $.fs.read(DERNIER_RELEVE())) as Partial<Releve>
    if (typeof lu.faitA === 'number' && lu.faitA > (relu.releve?.faitA ?? 0) && Array.isArray(lu.sessions)) {
      relu.releve = {
        attentes: lu.attentes ?? [],
        demandes: [],
        fronts: lu.fronts ?? [],
        sessions: lu.sessions,
        depots: lu.depots ?? [],
        faitA: lu.faitA,
      }
      redessiner($)
    }
  } catch {
    // un relevé illisible sera refait
  }
  return age
}

// Une seule conversation à la fois prend le relevé : la mémoire commune n'accepte qu'une réponse par version.
async function prendre($: Dollar, maintenant: number): Promise<boolean> {
  try {
    const prise = await $.store.get(CLE_PRISE, { isVersioned: true })
    if (typeof prise.value === 'number' && maintenant - prise.value < PRIS) return false
    return (await $.store.set(CLE_PRISE, maintenant, { ifVersion: prise.version })).isSet
  } catch {
    return true
  }
}

export async function actualiser($: Dollar, estForce = false) {
  if (relu.enCours) return
  relu.enCours = true
  try {
    await situer($)
    const maintenant = await $.clock.now()
    const age = await relire($)
    if (!estForce && (maintenant - age < FRAIS || !(await prendre($, maintenant)))) return
    redessiner($)
    const [fichier, , depots, sessions] = await Promise.all([
      lireAttentes($),
      relireDemandes($),
      releverDepots($),
      releverSessions($).then(
        liste => ({ liste, erreur: undefined }),
        (erreur: unknown) => ({ liste: [] as SessionLigne[], erreur: String(erreur) }),
      ),
    ])
    // Relues à la fin : le relevé des sessions est lent et une étape a pu être cochée entre-temps.
    await relireDemandes($)
    const nouveau: Releve = {
      attentes: fichier.attentes,
      demandes: su.demandes,
      fronts: [],
      sessions: sessions.liste,
      depots,
      ...(sessions.erreur ? { erreurSessions: sessions.erreur } : {}),
      faitA: await $.clock.now(),
    }
    relu.releve = nouveau
    // Le même relevé en fichier, pour les autres conversations.
    // Une session hors de l'application ne voit pas les sessions : elle n'écrase pas un bon relevé.
    if (!sessions.erreur) await ecrireDUnCoup($, DERNIER_RELEVE(), `${JSON.stringify(nouveau, null, 2)}\n`)
  } finally {
    relu.enCours = false
    redessiner($)
  }
}

async function garderAttentes($: Dollar, suivant: Fichier) {
  await ecrireDUnCoup($, ATTENTES(), `${JSON.stringify(suivant, null, 2)}\n`)
  if (relu.releve) relu.releve = { ...relu.releve, attentes: suivant.attentes }
  redessiner($)
}

export async function marquerFaite($: Dollar, id: string) {
  const fichier = await lireAttentes($)
  const attente = fichier.attentes.find(une => une.id === id)
  if (!attente) return
  const jour = new Date(await $.clock.now()).toISOString().slice(0, 10)
  await garderAttentes($, {
    attentes: fichier.attentes.filter(une => une.id !== id),
    faites: [...fichier.faites, { ...attente, faiteLe: jour }],
  })
}

// « Roman: texte » range l'attente sous Roman ; sans préfixe connu, sous Divers.
export const lireSaisie = (saisie: string) => {
  const [, prefixe = '', reste = ''] = /^\s*([^:]{2,20}):\s*(.+)$/.exec(saisie) ?? []
  const chantier = projetsConnus().find(cle => cle === dossierDe(prefixe))

  return chantier ? { chantier: nomDossier(chantier), texte: reste.trim() } : { chantier: 'Divers', texte: saisie.trim() }
}

export async function ajouter($: Dollar, saisie: string) {
  if (saisie.trim() === '') return
  const { chantier, texte } = lireSaisie(saisie)
  const maintenant = await $.clock.now()
  const fichier = await lireAttentes($)
  const attente: Attente = {
    id: `a-${maintenant}`,
    chantier,
    texte,
    depuis: new Date(maintenant).toISOString().slice(0, 10),
  }
  await garderAttentes($, { ...fichier, attentes: [...fichier.attentes, attente] })
}

export const groupesDans = (sessions: SessionLigne[]) => [...new Set(sessions.map(session => session.groupe))].sort((a, b) => a.localeCompare(b))
