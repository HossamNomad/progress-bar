// Ce qu'un bouton écrit dans le champ de la personne. Il relit, il complète, il envoie : rien ne part tout seul.
import type { Demande, EtatProjet, Idee, Projet } from '../../types'
import { adresseOuvrable, attendToi, dossierDuProjet, estArretee, estFini, estFinie, estOuverte, etapeCourante, gardes, nomDossier, pagePubliee } from './regle'

// La place du curseur dans un texte à compléter.
export const CURSEUR = '▮'

export type Geste = { verbe: string; texte: string }

const NOTE_MAX = 220
// « (GAFJvfriDW3Uiq8kB8X6Rm) » : le nom de code d'une machine n'apprend rien à personne.
const NOM_DE_CODE = /\s*\((?=[^)]*\d)(?=[^)]*[A-Za-z])[\w-]{12,}\)/g

// Une note longue se coupe à la fin d'une phrase, sinon à la fin d'un mot.
export const abreger = (note: string | undefined, max = NOTE_MAX) => {
  const n = (note ?? '').replace(NOM_DE_CODE, '').replace(/\s+/g, ' ').trim()
  if (n.length <= max) return n
  const debut = n.slice(0, max)
  const phrase = Math.max(debut.lastIndexOf('. '), debut.lastIndexOf(' ; '), debut.lastIndexOf(' · '))
  if (phrase > max * 0.45) return debut.slice(0, phrase + 1).trim()
  return `${debut.slice(0, Math.max(debut.lastIndexOf(' '), max * 0.6)).replace(/[\s,;:·]+$/, '')}…`
}

// Des guillemets dans une citation : on passe aux guillemets anglais, la phrase reste lisible.
export const citer = (s: string) => `“${s.replace(/[«»“”]\s?/g, '').replace(/\s+/g, ' ').trim()}”`

const noter = (note: string | undefined, intro: string, max = NOTE_MAX) => {
  const n = abreger(note, max)
  return n ? ` ${intro}: ${citer(n)}` : ''
}

// Sous un point « À toi », répéter « À toi : » n'apprend rien.
export const attendu = (note = '') => {
  const dit = note.replace(NOM_DE_CODE, '').replace(/\s+/g, ' ').trim().replace(/^(?:à toi|your turn)\s*:\s*/i, '')
  return dit.charAt(0).toUpperCase() + dit.slice(1)
}

const SANS_RISQUE = 'Nothing gets sent, published or paid for without my OK.'

const lancer = (d: Demande, p: Projet) =>
  `Start ${citer(p.nom)}, from the task ${citer(d.titre)}.${noter(p.note, 'You had noted')} Show me a first result here before going further. ${SANS_RISQUE}`

const reprendre = (p: Projet) =>
  `Resume ${citer(p.nom)}.${noter(p.note, 'You had noted')} Finish what is missing, check the result for real, then update its progress and its views. If you need something from me, ask me a single question.`

const debloquer = (p: Projet) =>
  p.attend === 'tiers'
    ? `${citer(p.nom)} depends on someone else.${noter(p.note, 'You had noted')} Find how to move forward without waiting and prepare the reminder message. Send nothing before my OK.`
    : `Unblock ${citer(p.nom)}.${noter(p.note, 'You had noted')} Settle it yourself if you can. If not, tell me in one sentence the exact thing I have to do, with the link.`

// Un accord dit en entier ce qu'il couvre : coupé, il en couvrirait plus que ce qui a été lu.
const ENTIERE = 4000

const cestFait = (p: Projet) =>
  `It's done on my side for ${citer(p.nom)}.${noter(p.note, 'You were waiting for', ENTIERE)} Check it yourself, then continue to the next step.`

const direOui = (p: Projet) =>
  `Yes for ${citer(p.nom)}.${noter(p.note, 'You were waiting for my OK', ENTIERE)} It covers this one action only. Do it, then confirm the result with proof.`

const aRepondre = (p: Projet) => `About ${citer(p.nom)}.${noter(p.note, 'You were waiting for', ENTIERE)} My answer: ${CURSEUR}`

const corriger = (p: Projet, vue?: string) => {
  const lien = adresseOuvrable(p.lien) ? ` (${p.lien})` : ''
  return vue
    ? `To fix on ${citer(p.nom)}, view ${citer(vue)}${lien}: ${CURSEUR}
Touch nothing else. Show me this view before and after.`
    : `To fix on ${citer(p.nom)}${lien}: ${CURSEUR}
Touch nothing else. Show me the result on a computer and on a phone.`
}

// Un refus se reprend avec sa raison sous les yeux, et la place pour dire ce qu'on veut à la place.
const refaire = (p: Projet) =>
  `I had declined ${citer(p.nom)}.${noter(p.note, 'The reason')} Suggest another version: ${CURSEUR}
Show me a first result here before going further. ${SANS_RISQUE}`

const refaireLeLien = (p: Projet) =>
  `The link of ${citer(p.nom)} does not open any more. Make a link that works without signing in, try it yourself, then update it in the tracking.`

const DEMANDE_UN_OUI = /(^|[^\p{L}])(yes|ok|okay|approval|approve|go-ahead|choice|choose|decide|decision|oui|accord|feu vert|valide|valider|validation)([^\p{L}]|$)/iu
// Choisir, trancher, ou deux voies séparées par « ou » : un oui n'y répondrait pas.
const DEMANDE_UN_CHOIX = /(^|[^\p{L}])(choix|choisi|choisis|choisir|décision|décisions|décide|décider|tranche|trancher|préfères|lequel|laquelle|lesquels|lesquelles)([^\p{L}]|$)|(?<!(?:^|[^\p{L}])oui)\s+ou\s+(?!non(?:[^\p{L}]|$))/iu
const DEMANDE = /\?\s*$/
const LIEN_MORT = /(?:dead|broken|expired) link|link is (?:dead|broken)|lien (mort|cassé|expiré)|ne s'ouvre plus|\b404\b/i
const NE_PAS_CLIQUER = /ne (pas )?(clique|cliquer|ouvre|ouvrir)( pas)?/i

// Un lien que sa note demande de ne pas ouvrir ne s'ouvre pas d'un clic.
export const lienDe = (p: { lien?: string | null; note?: string }) => (NE_PAS_CLIQUER.test(p.note ?? '') ? null : adresseOuvrable(p.lien))

const VERBES: Record<EtatProjet, string> = {
  'a-faire': 'Start',
  'en-cours': 'Resume',
  developpe: 'Fix',
  deploye: 'Fix',
  fait: 'Edit',
  bloque: 'Unblock',
  refuse: 'Redo differently',
}

// Le geste utile sur un sous-projet, d'après son état. Une phrase déjà préparée dans le suivi l'emporte sur le modèle.
// `estLue` : ce qu'elle attend se lit jusqu'au dernier mot là où est le bouton ; sinon, aucune réponse toute faite.
export const gesteDe = (d: Demande, p: Projet, vue?: string, estLue = false): Geste => {
  if (p.etat === 'refuse') return { verbe: VERBES.refuse, texte: p.suite ?? refaire(p) }
  if (vue && p.etat !== 'a-faire') return { verbe: 'Fix this view', texte: corriger(p, vue) }
  if (attendToi(p)) {
    // Une phrase prête n'est pas forcément un oui : le bouton dit alors qu'il y a une réponse à relire.
    if (p.suite) return { verbe: 'Answer', texte: p.suite }
    const note = attendu(p.note)
    const attendDesMots = note === '' || DEMANDE_UN_CHOIX.test(note) || (DEMANDE.test(note) && !estOuiNon(note))
    if (!estLue || attendDesMots) return { verbe: 'Answer', texte: aRepondre(p) }
    return DEMANDE_UN_OUI.test(note) || DEMANDE.test(note) ? { verbe: 'Say yes', texte: direOui(p) } : { verbe: 'It\'s done', texte: cestFait(p) }
  }
  const verbe = LIEN_MORT.test(p.note ?? '') ? 'Redo the link' : VERBES[p.etat]
  if (p.suite) return { verbe, texte: p.suite }
  if (verbe === 'Redo the link') return { verbe, texte: refaireLeLien(p) }
  if (p.etat === 'a-faire') return { verbe, texte: lancer(d, p) }
  if (p.etat === 'en-cours') return { verbe, texte: reprendre(p) }
  if (p.etat === 'bloque') return { verbe, texte: debloquer(p) }
  return { verbe, texte: corriger(p) }
}

// Prêt, et rien d'autre n'est attendu : il ne reste qu'à regarder et dire si c'est bon.
export const seValide = (p: Projet) => p.etat === 'developpe' && !attendToi(p)
// Un bouton foncé ne sert qu'à ce qui attend la personne : une décision, ou un blocage à lever.
export const estPressant = (p: Projet) => p.etat === 'bloque' || attendToi(p)

// Sur une demande entière : la phrase prête, sinon on reprend là où elle s'est arrêtée.
export const repriseDe = (d: Demande): Geste => {
  if (d.suite) return { verbe: attendToi(d) ? 'Answer' : 'Resume', texte: d.suite }
  if (estFinie(d)) return { verbe: 'Edit', texte: `About ${citer(d.titre)}: ${CURSEUR}` }
  if (estArretee(d)) return { verbe: 'Restart', texte: `I want to restart ${citer(d.titre)}, which was stopped. What changes: ${CURSEUR}` }
  const etape = etapeCourante(d)
  return {
    verbe: 'Resume',
    texte: `Resume ${citer(d.titre)}${etape ? `, at the step ${citer(etape)}` : ''}. Tell me in three lines where it stands and what blocks, then move on the next step. Send, publish and pay for nothing without my OK.`,
  }
}

// Ce qu'elle attend de la personne passe d'abord : une réponse à écrire, pas un travail à relancer.
export const gesteDemande = (d: Demande): Geste => {
  if (d.suite || !estOuverte(d) || !attendToi(d)) return repriseDe(d)
  const etape = etapeCourante(d)
  const estDit = attendToi({ ...(d.attend ? { attend: d.attend } : {}), ...(d.note ? { note: d.note } : {}) })
  return { verbe: 'Answer', texte: `About ${citer(d.titre)}${etape ? `, step ${citer(etape)}` : ''}.${noter(d.note, estDit ? 'You were waiting for' : 'You had noted', ENTIERE)} My answer: ${CURSEUR}` }
}

// Une étape à venir, choisie sur la route.
export const gesteEtape = (d: Demande, etape: string): Geste => ({
  verbe: 'Start this step',
  texte: `Move to the step ${citer(etape)} of ${citer(d.titre)}. Tell me in one sentence what you are going to do, then go to the end of this step. ${SANS_RISQUE}`,
})

// Une piste qu'on prend devient le prochain message, relu avant de partir.
export const gesteIdee = (d: Demande, idee: Idee) =>
  idee.geste ?? `We take this idea for ${citer(d.titre)}: ${citer(idee.titre)}.${idee.pourquoi ? ` ${idee.pourquoi.replace(/[.\s]*$/, '.')}` : ''} Show me a first result here before going further. ${SANS_RISQUE}`

// Une seule amélioration à la fois : ce qui plaisait déjà ne doit pas changer avec.
export const gesteMieux = (p: Projet, mieux: string): Geste => ({
  verbe: 'Improve',
  texte: `Improve ${citer(p.nom)}: ${mieux.replace(/[.\s]*$/, '.')} Keep the rest as it is, then show me the result.`,
})

// Un travail d'une autre discussion, à relire avant de s'en servir : sa page ou son fichier, puis là où il s'est fait.
export const seServirDe = (d: Demande, autre: Demande) => {
  const siens = gardes(autre.projets)
  const source = [autre, ...siens.filter(estFini), ...siens].find(lienDe)?.lien
  const ou = [source, autre.app && `conversation ${autre.app}`].filter(Boolean).join(', ') || `“${autre.id}” in the tracking`
  return `Read ${citer(autre.titre)} (${ou}) and use it here, for ${citer(d.titre)}. First tell me in three lines what we take from it, then continue.`
}

// Rien à suivre encore : ce que Claude doit inscrire pour que la barre sache où l'on va.
export const tracerRoute = (d: Demande | null) =>
  d
    ? `Split ${citer(d.titre)} into steps and save them to the tracking, so the bar shows the road.`
    : 'Save what we are doing in this conversation, with its steps, to the tracking, so the bar shows the road.'

// D'autres pistes, cherchées ici même.
export const demanderPistes = (d: Demande) =>
  `Suggest three clever ideas for ${citer(d.titre)}: a quick one, an ambitious one, one I would not have thought of. For each, what it changes and the effort needed. Save them to the bar (task “${d.id}”), without starting anything.`

// Le nom du bouton qui ouvre un lien, d'après ce qu'il y a au bout.
// Le même geste en un mot, sur la carte elle-même.
export const verbeBref = (lien: string) => (/\.(mp4|webm|mov)(\?|$)/i.test(lien) ? 'Watch' : /\.(png|jpe?g|webp|gif)(\?|$)/i.test(lien) ? 'View' : /\.(pdf|md|txt)(\?|$)/i.test(lien) ? 'Read' : 'Open')

export const verbeOuvrir = (lien: string) => {
  if (/\.(mp4|webm|mov)(\?|$)/i.test(lien)) return 'Watch the film'
  if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(lien)) return 'See the image'
  if (/\.(pdf|md|txt)(\?|$)/i.test(lien)) return 'Read the document'
  if (/^file:/i.test(lien)) return 'See the page'
  if (pagePubliee(lien)) return 'Open the page'
  return 'Open the site'
}

// --- Les questions posées dans d'autres conversations ---

const SENSIBLE = /send|post|publish|go live|purchase|buy|delete|remov|replace|spend|subscri|envoi|envoy|publi|en ligne|pay|achet|achat|crédit|abonn|supprim|effac|sign|transf|install|remplac|dépens/i
const OUI_NON = /^(?:(?:alors|donc|et|du coup|sinon),?\s+)?(?:(?:je|on|tu|il|elle|ils|elles|nous|vous|ça|cela|est-ce que|should|shall|do|does|did|can|could|would|will|may|is|are|have|has)(?!\p{L})|j['’]|c['’]est(?!\p{L})|[^?]*\p{L}-(?:t-)?(?:je|tu|on|il|elle|ils|elles|nous|vous|ce)(?!\p{L})|\p{Lu}\p{Ll}+(?:er|ir|re)\s)/iu
// Celles-ci attendent des mots : une date, une raison, un renseignement.
const OUVERTE = /(?:^|[\s,(])(?:quoi|comment|combien|quand|où|pourquoi|what|how|when|where|why)(?!\p{L})|^(?:que|qui)(?!\p{L})|^qu['’]|\squ['’]est-ce|(?:^|\s)(?:à|de|avec|pour|chez|par)\s+qui(?!\p{L})|(?:^|\s)(?:me |m['’])(?:donnes|dis|envoies|indiques|précises|racontes|transmets)(?!\p{L})/iu
const CHOIX = /(^|[^\p{L}])(ou|or|lequel|laquelle|lesquels|lesquelles|quel|quelle|which)([^\p{L}]|$)/iu

// « Oui » et « Non » ne se proposent que sur une question qui s'y prête : jamais devant un choix entre deux voies.
export const estOuiNon = (question: string) => OUI_NON.test(question.trim()) && /\?\s*$/.test(question) && !CHOIX.test(question) && !OUVERTE.test(question)

export const reponse = (question: string, oui: boolean) => {
  const q = citer(abreger(question, 320))
  if (!oui) return `No, don't do it. I am answering: ${q} Suggest another way, in one sentence.`
  if (SENSIBLE.test(question)) return `Yes, for this one action only: ${q} Tell me when it is done, with proof.`
  return `Yes, go ahead. I am answering: ${q}`
}

export const repondre = (question: string) => `I am answering: ${citer(abreger(question, 320))}
${CURSEUR}`

// --- Une nouvelle conversation, avec ce qu'elle doit savoir ---

export const nouvelleConversation = (d: Demande, p: Projet, geste: Geste) => {
  const dossier = dossierDuProjet({ demande: d, projet: p })
  return [
    geste.texte,
    dossier ? `Folder: ${nomDossier(dossier)}. First read the project memory and the state of the folder.` : 'First read the project memory.',
    `To know: ${citer(p.nom)}, task ${citer(d.titre)}.${p.lien ? ` ${p.lien}` : ''}`,
    `Save this task and its steps to the tracking from your first message. ${SANS_RISQUE}`,
  ].join('\n')
}

// Le texte sans sa marque, et l'endroit où la personne reprend la main.
export const poserCurseur = (texte: string) => {
  const i = texte.indexOf(CURSEUR)
  return i < 0 ? { texte, curseur: texte.length } : { texte: texte.replace(CURSEUR, ''), curseur: i }
}

// Un geste qui n'a pas abouti : la seule phrase d'après clic qui ne soit pas une réussite.
export const ECHEC = 'It did not work. Try again in a moment.'
