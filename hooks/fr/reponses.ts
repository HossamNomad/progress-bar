// Les réponses qu'une question propose d'elle-même. Un bouton pose la phrase dans le champ ; la personne la relit et l'envoie.
import type { Demande, Projet } from '../../types'
import type { CommandesBandeau } from './bandeau'
import { abreger, citer, estOuiNon, gesteDe, repondre, reponse } from './phrases'
import { ARRETEE_SEULE, attendToi } from './regle'
import { REPRENDRE, alternativesDe } from './retours'

export type Sorte = 'oui' | 'non' | 'autre' | { choix: string }
export type GesteDit = { cle: string; mot: string; faire: () => unknown; style?: 'plein' | 'borde' }

const MOT_MAX = 26 // au-delà, un bouton se lit moins vite que la question
const RANG_MAX = 48 // des noms plus longs, mis bout à bout, ne tiendraient pas sur une ligne
const VOIES_MAX = 4
const lettre = (i: number) => String.fromCharCode(65 + i)

type Voie = { cle: string; mot: string; sorte: Sorte }
const LIBRE: Voie = { cle: 'repondre', mot: 'Répondre', sorte: 'autre' }
// Une conversation arrêtée toute seule n'attend pas de réponse : elle attend qu'on la relance.
const RELANCE: Voie = { cle: 'repondre', mot: 'Reprendre', sorte: 'autre' }
const estArretSeul = (question: string) => question.startsWith(ARRETEE_SEULE)

// Oui et non ; les voies par leur nom quand il tient en entier, par leur lettre là où leur liste se lit à côté. Rien à deviner : de quoi écrire.
export const reponsesA = (question: string, options: string[] = alternativesDe(question), avecListe = false): Voie[] => {
  if (estArretSeul(question)) return [RELANCE]
  if (options.length === 0 && estOuiNon(question)) return [{ cle: 'oui', mot: 'Oui', sorte: 'oui' }, { cle: 'non', mot: 'Non', sorte: 'non' }]
  if (options.length < 2 || options.length > VOIES_MAX) return [LIBRE]
  const noms = options.map(x => x.trim())
  const seNomment = new Set(noms).size === noms.length && noms.every(m => m.length >= 2 && m.length <= MOT_MAX) && noms.join('').length <= RANG_MAX
  if (!seNomment && !avecListe) return [LIBRE]
  return options.map((choix, i) => ({ cle: `choix-${i}`, mot: seNomment ? noms[i]! : lettre(i), sorte: { choix: seNomment ? choix : `${lettre(i)}, ${choix}` } }))
}

export const direSorte = (question: string, sorte: Sorte) =>
  estArretSeul(question) ? REPRENDRE.texte : sorte === 'autre' ? repondre(question) : typeof sorte === 'object' ? `Je choisis ${citer(sorte.choix)}. Je réponds à : ${citer(abreger(question, 320))}` : reponse(question, sorte === 'oui')

// Aucune réponse toute faite sous une question qui n'est pas lue en entier. Entre deux voies, aucun bouton ne se met en avant.
export const gestesDeReponse = (cle: string, question: string, estLue: boolean, faire: (s: Sorte) => unknown, options?: string[], avecListe = false): GesteDit[] =>
  (estLue || estArretSeul(question) ? reponsesA(question, options, avecListe) : [LIBRE]).map(({ cle: laquelle, mot, sorte }) => ({
    cle: `${cle}-${laquelle}`,
    mot,
    faire: () => faire(sorte),
    ...(typeof sorte === 'object' ? { style: 'borde' as const } : sorte === 'non' ? {} : { style: 'plein' as const }),
  }))

const LIRE = 'Lire'
/** Le geste d'une création, là où il se propose. `estLue` : ce qu'elle attend s'y lit jusqu'au dernier mot ; sinon le bouton ouvre sa fiche, où il se lit avant d'y répondre. */
export const gesteSur = (c: Pick<CommandesBandeau, 'geste' | 'ouvrirFiche'>, d: Demande, p: Projet, estLue: boolean) =>
  attendToi(p) && p.etat !== 'refuse' && !estLue
    ? { mot: LIRE, faire: () => c.ouvrirFiche(d, p) }
    : { mot: gesteDe(d, p, undefined, estLue).verbe, faire: () => c.geste(d, p, undefined, estLue) }
