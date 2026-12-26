// Écouter la conversation : la demande qui part, la réponse qui arrive, et ce qu'on en garde.
import type { EngineInterface as Dollar } from 'claude-code'
import { RETOURS, ecrireDUnCoup, lireMessages, nomsDIci, redessiner, su, vueDuMoment } from './etat'
import { LONGUEUR_UTILE, REPRENDRE, aDemander, dansSesMots, dernierEchange, empreinte, lireReponse, lireResume } from './retours'
import type { Reponse } from './retours'

// Une demande part : ce qui ressortait de la réponse d'avant n'a plus à être là.
export async function noterDemande($: Dollar, brut: string) {
  const texte = dansSesMots(brut)
  if (!texte) return
  const dit: NonNullable<typeof su.dit> = { texte, le: null }
  su.dit = dit
  su.reponse = null
  su.echange = null
  dit.le = await $.clock.now()
}

// Les écritures se suivent, et seule la réponse du moment se garde : une relecture en retard n'écrase pas la suivante.
let ecriture: Promise<unknown> = Promise.resolve()
function garder($: Dollar, id: string, r: Reponse) {
  ecriture = ecriture
    .then(() => (su.conversation === id && su.reponse !== r ? undefined : ecrireDUnCoup($, `${RETOURS()}/${id}.json`, JSON.stringify(r))))
    .catch(() => undefined)
  return ecriture
}

const ARRETS = {
  aborted: { verdict: 'pause', resultat: 'Tu as arrêté Claude en route' },
  error: { verdict: 'bloque', resultat: 'Réponse coupée avant la fin' },
} as const

// Le tour est fini : sa réponse se lit tout de suite, à la règle. Le petit modèle vient après, quand la vue l'a montrée.
// « dit » est la demande retenue avant toute attente : une autre, partie entre-temps, n'est pas celle à laquelle on répond.
export async function noterReponse($: Dollar, fin: { reason: string; answer: string; durationMs?: number }, dit: typeof su.dit) {
  const id = su.conversation
  const le = await $.clock.now()
  const demande = dit?.texte ?? ''
  const dernier = fin.answer.trim() !== '' ? { demande, texte: fin.answer } : dernierEchange(await lireMessages($))
  // Coupée avant d'avoir rien écrit, le dernier échange trouvé est celui d'avant : il répond à une autre demande.
  const lu = demande && dernier && empreinte(dernier.demande) !== empreinte(demande) ? null : dernier
  const arret = fin.reason === 'aborted' || fin.reason === 'error' ? ARRETS[fin.reason] : null
  if ((!lu && !arret) || su.conversation !== id || su.dit !== dit) return
  const lue = lireReponse(demande || lu?.demande || '', lu?.texte ?? '', nomsDIci())
  const r: Reponse = {
    ...lue,
    le,
    demandeLe: dit?.le ?? null,
    dureeMs: fin.durationMs ?? null,
    // Arrêtée en route : ce qui était déjà écrit reste, mais plus rien n'avance sans un mot, et rien n'est à choisir.
    ...(arret
      ? { verdict: arret.verdict, question: '', options: [], forme: lue.forme === 'choix' ? 'points' : lue.forme, resultat: lue.resultat || arret.resultat, suites: [REPRENDRE], par: 'arret' as const }
      : {}),
  }
  su.echange = lu
  su.reponse = r
  await garder($, id, r)
}

const relues = new Set<string>()

// La relecture par le petit modèle : une seule par réponse, et seulement pour une réponse que la vue a montrée.
export async function affiner($: Dollar) {
  const { reponse: r, echange, conversation: id } = su
  if (!r || !echange) return
  // La même phrase en réponse à une autre demande, ou ailleurs, est une autre réponse.
  const passage = `${id}:${r.cle}:${r.demandeLe ?? r.demande}`
  if (r.par !== 'regles' || su.travaille || relues.has(passage)) return
  if (su.reponseVue !== r.cle || vueDuMoment() !== 'retour' || echange.texte.length < LONGUEUR_UTILE) return
  relues.add(passage)
  const livrables = nomsDIci()
  // Une minute : la toute première demande d'une forme nouvelle peut en prendre près de la moitié, et la lecture à la règle est déjà là.
  const lu = await $.model
    .complete({ model: 'haiku', effort: 'low', ...aDemander(echange.demande, echange.texte, livrables), maxTokens: 900, timeoutMs: 60_000 })
    .catch(() => null)
  const mieux = lu?.isAnswered ? lireResume(lu.text, r, `${echange.demande}\n${echange.texte}`, livrables) : null
  // Une autre réponse est arrivée entre-temps : celle-ci n'intéresse plus personne.
  if (!mieux || su.conversation !== id || su.reponse !== r) return
  su.reponse = mieux
  redessiner($)
  await garder($, id, mieux)
}
