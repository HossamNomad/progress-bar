// Les crédits Higgsfield : le solde, les dernières dépenses, et celles qui reviennent à une conversation.
// Lecture seule : d'ici, rien ne se génère et rien ne se dépense.
import type { EngineInterface as Dollar } from 'claude-code'
import type { Conso } from './gps'

export type Depense = { le: number; credits: number; quoi: string }
export type Higgsfield = { maj: number; solde: number | null; depenses: Depense[] }

// Le nom sous lequel la personne l'a branché. Absent : la carte ne se montre pas.
const CONNECTEURS = ['claude.ai higgsfield', 'claude.ai Higgsfield', 'higgsfield']
const DEPENSES_MAX = 60
const QUOI_MAX = 60
const UN_QUART_DHEURE = 15 * 60_000

const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const objet = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const arrondi = (v: number) => Math.round(v * 100) / 100
const enObjet = (texte: string): Record<string, unknown> => {
  try {
    return objet(JSON.parse(texte))
  } catch {
    return {}
  }
}

const recentes = (depenses: Depense[]) => [...depenses].sort((a, b) => b.le - a.le).slice(0, DEPENSES_MAX)

// Le relevé gardé sur le disque, relu sans confiance : une ligne abîmée se perd, pas les autres.
export const lireHiggsfield = (texte: string): Higgsfield | null => {
  const x = enObjet(texte)
  const maj = nombre(x.maj)
  if (maj === null) return null
  return {
    maj,
    solde: nombre(x.solde),
    depenses: recentes(
      (Array.isArray(x.depenses) ? x.depenses : []).flatMap(v => {
        const { le, credits, quoi } = objet(v)
        const [quand, combien] = [nombre(le), nombre(credits)]
        return quand === null || combien === null || combien <= 0 ? [] : [{ le: quand, credits: combien, quoi: typeof quoi === 'string' ? quoi.slice(0, QUOI_MAX) : '' }]
      }),
    ),
  }
}

// Une réponse du connecteur : l'objet qu'il donne, sinon le dernier texte qui en contient un.
type Reponse = { content?: unknown; structuredContent?: unknown; isError?: boolean }
export const lireReponse = (r: Reponse): Record<string, unknown> | null => {
  if (r.isError) return null
  const direct = objet(r.structuredContent)
  if (Object.keys(direct).length > 0) return direct
  const textes = (Array.isArray(r.content) ? r.content : []).flatMap(b => {
    const { text } = objet(b)
    return typeof text === 'string' ? [enObjet(text)] : []
  })
  return textes.reverse().find(t => Object.keys(t).length > 0) ?? null
}

// Le connecteur compte une dépense en négatif, un remboursement en positif.
export const depensesDe = (transactions: Record<string, unknown> | null): Depense[] =>
  recentes(
    (Array.isArray(transactions?.items) ? transactions.items : []).flatMap(v => {
      const { credits, created_at: cree, display_name: nom, action } = objet(v)
      const combien = nombre(credits)
      const le = typeof cree === 'string' ? Date.parse(cree) : NaN
      if (combien === null || combien >= 0 || !Number.isFinite(le) || (typeof action === 'string' && action !== 'spend')) return []
      return [{ le, credits: arrondi(-combien), quoi: typeof nom === 'string' ? nom.slice(0, QUOI_MAX) : '' }]
    }),
  )

// Sans connecteur, ou s'il refuse : rien, et la barre s'en passe.
export async function demanderHiggsfield($: Dollar, maintenant: number): Promise<Higgsfield | null> {
  const lire = async (outil: string, args: Record<string, unknown>) => {
    for (const connecteur of CONNECTEURS) {
      const lue = await $.mcp.call(connecteur, outil, args).then(lireReponse, () => null)
      if (lue) return lue
    }
    return null
  }
  const [solde, transactions] = await Promise.all([lire('balance', {}), lire('transactions', { size: DEPENSES_MAX })])
  if (!solde && !transactions) return null
  return { maj: maintenant, solde: nombre(solde?.credits), depenses: depensesDe(transactions) }
}

// Une dépense revient à la conversation qui vient de lancer une création : la plus proche, dans le quart d'heure d'avant.
// `null` : on ne sait pas. Zéro : on sait que rien n'en vient.
export const partHiggsfield = (hf: Higgsfield | null, conso: Conso | null, ids: string[]): number | null => {
  if (!hf || !conso) return null
  const creations = Object.entries(conso.sessions).flatMap(([id, s]) => (s.creations ?? []).map(le => ({ id, le })))
  if (creations.length === 0) return null
  const total = hf.depenses.reduce((somme, d) => {
    const proche = creations.reduce<{ id: string; le: number } | null>((mieux, c) => (c.le <= d.le && d.le - c.le <= UN_QUART_DHEURE && (!mieux || c.le > mieux.le) ? c : mieux), null)
    return proche && ids.includes(proche.id) ? somme + d.credits : somme
  }, 0)
  return arrondi(total)
}
