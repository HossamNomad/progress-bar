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
export const citer = (s: string) => `« ${s.replace(/[«»]\s?/g, '').replace(/\s+/g, ' ').trim()} »`

const noter = (note: string | undefined, intro: string, max = NOTE_MAX) => {
  const n = abreger(note, max)
  return n ? ` ${intro} : ${citer(n)}` : ''
}

// Sous un point « À toi », répéter « À toi : » n'apprend rien.
export const attendu = (note = '') => {
  const dit = note.replace(NOM_DE_CODE, '').replace(/\s+/g, ' ').trim().replace(/^à toi\s*:\s*/i, '')
  return dit.charAt(0).toUpperCase() + dit.slice(1)
}

const SANS_RISQUE = "Rien ne part, rien n'est publié et rien n'est payé sans mon accord."

const lancer = (d: Demande, p: Projet) =>
  `Lance ${citer(p.nom)}, de la demande ${citer(d.titre)}.${noter(p.note, 'Tu avais noté')} Montre-moi un premier résultat ici avant d'aller plus loin. ${SANS_RISQUE}`

const reprendre = (p: Projet) =>
  `Reprends ${citer(p.nom)}.${noter(p.note, 'Tu avais noté')} Termine ce qui manque, vérifie le résultat en vrai, puis mets à jour son avancement et ses vues. S'il te faut quelque chose de moi, pose-moi une seule question.`

const debloquer = (p: Projet) =>
  p.attend === 'tiers'
    ? `${citer(p.nom)} dépend de quelqu'un d'autre.${noter(p.note, 'Tu avais noté')} Trouve comment avancer sans attendre et prépare le message de relance. N'envoie rien avant mon accord.`
    : `Débloque ${citer(p.nom)}.${noter(p.note, 'Tu avais noté')} Règle-le toi-même si tu peux. Sinon, dis-moi en une phrase le geste exact que j'ai à faire, avec le lien.`

// Un accord dit en entier ce qu'il couvre : coupé, il en couvrirait plus que ce qui a été lu.
const ENTIERE = 4000

const cestFait = (p: Projet) =>
  `C'est fait de mon côté pour ${citer(p.nom)}.${noter(p.note, 'Tu attendais', ENTIERE)} Vérifie-le toi-même, puis continue jusqu'à la prochaine étape.`

const direOui = (p: Projet) =>
  `Oui pour ${citer(p.nom)}.${noter(p.note, 'Tu attendais mon accord', ENTIERE)} Il vaut pour cette seule action. Fais-la, puis confirme-moi le résultat avec une preuve.`

const aRepondre = (p: Projet) => `Pour ${citer(p.nom)}.${noter(p.note, 'Tu attendais', ENTIERE)} Ma réponse : ${CURSEUR}`

const corriger = (p: Projet, vue?: string) => {
  const lien = adresseOuvrable(p.lien) ? ` (${p.lien})` : ''
  return vue
    ? `À corriger sur ${citer(p.nom)}, vue ${citer(vue)}${lien} : ${CURSEUR}\nNe touche à rien d'autre. Montre-moi cette vue avant et après.`
    : `À corriger sur ${citer(p.nom)}${lien} : ${CURSEUR}\nNe touche à rien d'autre. Montre-moi le résultat sur ordinateur et sur téléphone.`
}

// Un refus se reprend avec sa raison sous les yeux, et la place pour dire ce qu'on veut à la place.
const refaire = (p: Projet) =>
  `J'avais refusé ${citer(p.nom)}.${noter(p.note, 'La raison')} Propose-moi une autre version : ${CURSEUR}\nMontre-moi un premier résultat ici avant d'aller plus loin. ${SANS_RISQUE}`

const refaireLeLien = (p: Projet) =>
  `Le lien de ${citer(p.nom)} ne s'ouvre plus. Refais un lien qui marche sans connexion, essaie-le toi-même, puis mets-le à jour dans le suivi.`

const DEMANDE_UN_OUI = /(^|[^\p{L}])(oui|accord|feu vert|valide|valider|validation)([^\p{L}]|$)/iu
// Choisir, trancher, ou deux voies séparées par « ou » : un oui n'y répondrait pas.
const DEMANDE_UN_CHOIX = /(^|[^\p{L}])(choix|choisi|choisis|choisir|décision|décisions|décide|décider|tranche|trancher|préfères|lequel|laquelle|lesquels|lesquelles)([^\p{L}]|$)|(?<!(?:^|[^\p{L}])oui)\s+ou\s+(?!non(?:[^\p{L}]|$))/iu
const DEMANDE = /\?\s*$/
const LIEN_MORT = /lien (mort|cassé|expiré)|ne s'ouvre plus|\b404\b/i
const NE_PAS_CLIQUER = /ne (pas )?(clique|cliquer|ouvre|ouvrir)( pas)?/i

// Un lien que sa note demande de ne pas ouvrir ne s'ouvre pas d'un clic.
export const lienDe = (p: { lien?: string | null; note?: string }) => (NE_PAS_CLIQUER.test(p.note ?? '') ? null : adresseOuvrable(p.lien))

const VERBES: Record<EtatProjet, string> = {
  'a-faire': 'Lancer',
  'en-cours': 'Reprendre',
  developpe: 'Corriger',
  deploye: 'Corriger',
  fait: 'Modifier',
  bloque: 'Débloquer',
  refuse: 'Refaire autrement',
}

// Le geste utile sur un sous-projet, d'après son état. Une phrase déjà préparée dans le suivi l'emporte sur le modèle.
// `estLue` : ce qu'elle attend se lit jusqu'au dernier mot là où est le bouton ; sinon, aucune réponse toute faite.
export const gesteDe = (d: Demande, p: Projet, vue?: string, estLue = false): Geste => {
  if (p.etat === 'refuse') return { verbe: VERBES.refuse, texte: p.suite ?? refaire(p) }
  if (vue && p.etat !== 'a-faire') return { verbe: 'Corriger cette vue', texte: corriger(p, vue) }
  if (attendToi(p)) {
    // Une phrase prête n'est pas forcément un oui : le bouton dit alors qu'il y a une réponse à relire.
    if (p.suite) return { verbe: 'Répondre', texte: p.suite }
    const note = attendu(p.note)
    const attendDesMots = note === '' || DEMANDE_UN_CHOIX.test(note) || (DEMANDE.test(note) && !estOuiNon(note))
    if (!estLue || attendDesMots) return { verbe: 'Répondre', texte: aRepondre(p) }
    return DEMANDE_UN_OUI.test(note) || DEMANDE.test(note) ? { verbe: 'Dire oui', texte: direOui(p) } : { verbe: "C'est fait", texte: cestFait(p) }
  }
  const verbe = LIEN_MORT.test(p.note ?? '') ? 'Refaire le lien' : VERBES[p.etat]
  if (p.suite) return { verbe, texte: p.suite }
  if (verbe === 'Refaire le lien') return { verbe, texte: refaireLeLien(p) }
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
  if (d.suite) return { verbe: attendToi(d) ? 'Répondre' : 'Reprendre', texte: d.suite }
  if (estFinie(d)) return { verbe: 'Modifier', texte: `Sur ${citer(d.titre)} : ${CURSEUR}` }
  if (estArretee(d)) return { verbe: 'Relancer', texte: `Je veux relancer ${citer(d.titre)}, qui était arrêtée. Ce qui change : ${CURSEUR}` }
  const etape = etapeCourante(d)
  return {
    verbe: 'Reprendre',
    texte: `Reprends ${citer(d.titre)}${etape ? `, à l'étape ${citer(etape)}` : ''}. Dis-moi en trois lignes où ça en est et ce qui bloque, puis avance sur la prochaine étape. N'envoie, ne publie et ne paie rien sans mon accord.`,
  }
}

// Ce qu'elle attend de la personne passe d'abord : une réponse à écrire, pas un travail à relancer.
export const gesteDemande = (d: Demande): Geste => {
  if (d.suite || !estOuverte(d) || !attendToi(d)) return repriseDe(d)
  const etape = etapeCourante(d)
  const estDit = attendToi({ ...(d.attend ? { attend: d.attend } : {}), ...(d.note ? { note: d.note } : {}) })
  return { verbe: 'Répondre', texte: `Pour ${citer(d.titre)}${etape ? `, étape ${citer(etape)}` : ''}.${noter(d.note, estDit ? 'Tu attendais' : 'Tu avais noté', ENTIERE)} Ma réponse : ${CURSEUR}` }
}

// Une étape à venir, choisie sur la route.
export const gesteEtape = (d: Demande, etape: string): Geste => ({
  verbe: 'Lancer cette étape',
  texte: `Passe à l'étape ${citer(etape)} de ${citer(d.titre)}. Dis-moi en une phrase ce que tu vas faire, puis avance jusqu'au bout de cette étape. ${SANS_RISQUE}`,
})

// Une piste qu'on prend devient le prochain message, relu avant de partir.
export const gesteIdee = (d: Demande, idee: Idee) =>
  idee.geste ?? `On prend cette piste pour ${citer(d.titre)} : ${citer(idee.titre)}.${idee.pourquoi ? ` ${idee.pourquoi.replace(/[.\s]*$/, '.')}` : ''} Montre-moi un premier résultat ici avant d'aller plus loin. ${SANS_RISQUE}`

// Une seule amélioration à la fois : ce qui plaisait déjà ne doit pas changer avec.
export const gesteMieux = (p: Projet, mieux: string): Geste => ({
  verbe: 'Améliorer',
  texte: `Améliore ${citer(p.nom)} : ${mieux.replace(/[.\s]*$/, '.')} Garde le reste tel quel, puis montre-moi le résultat.`,
})

// Un travail d'une autre discussion, à relire avant de s'en servir : sa page ou son fichier, puis là où il s'est fait.
export const seServirDe = (d: Demande, autre: Demande) => {
  const siens = gardes(autre.projets)
  const source = [autre, ...siens.filter(estFini), ...siens].find(lienDe)?.lien
  const ou = [source, autre.app && `conversation ${autre.app}`].filter(Boolean).join(', ') || `« ${autre.id} » dans le suivi`
  return `Lis ${citer(autre.titre)} (${ou}) et sers-t'en ici, pour ${citer(d.titre)}. Dis-moi d'abord en trois lignes ce qu'on en reprend, puis continue.`
}

// Rien à suivre encore : ce que Claude doit inscrire pour que la barre sache où l'on va.
export const tracerRoute = (d: Demande | null) =>
  d
    ? `Découpe ${citer(d.titre)} en étapes et inscris-les dans le suivi, pour que la barre montre la route.`
    : "Inscris ce qu'on fait dans cette conversation avec ses étapes dans le suivi, pour que la barre montre la route."

// D'autres pistes, cherchées ici même.
export const demanderPistes = (d: Demande) =>
  `Propose trois pistes ingénieuses pour ${citer(d.titre)} : une rapide, une ambitieuse, une à laquelle je n'aurais pas pensé. Pour chacune, ce que ça change et l'effort demandé. Range-les dans la barre (demande « ${d.id} »), sans rien lancer.`

// Le nom du bouton qui ouvre un lien, d'après ce qu'il y a au bout.
// Le même geste en un mot, sur la carte elle-même.
export const verbeBref = (lien: string) => (/\.(mp4|webm|mov)(\?|$)/i.test(lien) ? 'Regarder' : /\.(png|jpe?g|webp|gif)(\?|$)/i.test(lien) ? 'Voir' : /\.(pdf|md|txt)(\?|$)/i.test(lien) ? 'Lire' : 'Ouvrir')

export const verbeOuvrir = (lien: string) => {
  if (/\.(mp4|webm|mov)(\?|$)/i.test(lien)) return 'Voir le film'
  if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(lien)) return "Voir l'image"
  if (/\.(pdf|md|txt)(\?|$)/i.test(lien)) return 'Lire le document'
  if (/^file:/i.test(lien)) return 'Voir la page'
  if (pagePubliee(lien)) return 'Ouvrir la page'
  return 'Ouvrir le site'
}

// --- Les questions posées dans d'autres conversations ---

const SENSIBLE = /envoi|envoy|publi|en ligne|pay|achet|achat|crédit|abonn|supprim|effac|sign|transf|install|remplac|dépens/i
const OUI_NON = /^(?:(?:alors|donc|et|du coup|sinon),?\s+)?(?:(?:je|on|tu|il|elle|ils|elles|nous|vous|ça|cela|est-ce que|should i|do you want|shall i)(?!\p{L})|j['’]|c['’]est(?!\p{L})|[^?]*\p{L}-(?:t-)?(?:je|tu|on|il|elle|ils|elles|nous|vous|ce)(?!\p{L})|\p{Lu}\p{Ll}+(?:er|ir|re)\s)/iu
// Celles-ci attendent des mots : une date, une raison, un renseignement.
const OUVERTE = /(?:^|[\s,(])(?:quoi|comment|combien|quand|où|pourquoi|what|how|when|where|why)(?!\p{L})|^(?:que|qui)(?!\p{L})|^qu['’]|\squ['’]est-ce|(?:^|\s)(?:à|de|avec|pour|chez|par)\s+qui(?!\p{L})|(?:^|\s)(?:me |m['’])(?:donnes|dis|envoies|indiques|précises|racontes|transmets)(?!\p{L})/iu
const CHOIX = /(^|[^\p{L}])(ou|or|lequel|laquelle|lesquels|lesquelles|quel|quelle|which)([^\p{L}]|$)/iu

// « Oui » et « Non » ne se proposent que sur une question qui s'y prête : jamais devant un choix entre deux voies.
export const estOuiNon = (question: string) => OUI_NON.test(question.trim()) && /\?\s*$/.test(question) && !CHOIX.test(question) && !OUVERTE.test(question)

export const reponse = (question: string, oui: boolean) => {
  const q = citer(abreger(question, 320))
  if (!oui) return `Non, ne le fais pas. Je réponds à : ${q} Propose-moi une autre voie, en une phrase.`
  if (SENSIBLE.test(question)) return `Oui, pour cette seule action : ${q} Dis-moi quand c'est fait, avec la preuve.`
  return `Oui, vas-y. Je réponds à : ${q}`
}

export const repondre = (question: string) => `Je réponds à : ${citer(abreger(question, 320))}\n${CURSEUR}`

// --- Une nouvelle conversation, avec ce qu'elle doit savoir ---

export const nouvelleConversation = (d: Demande, p: Projet, geste: Geste) => {
  const dossier = dossierDuProjet({ demande: d, projet: p })
  return [
    geste.texte,
    dossier ? `Dossier : ${nomDossier(dossier)}. Lis d'abord la mémoire du projet et l'état du dossier.` : "Lis d'abord la mémoire du projet.",
    `À connaître : ${citer(p.nom)}, demande ${citer(d.titre)}.${p.lien ? ` ${p.lien}` : ''}`,
    `Inscris cette demande et ses étapes dans le suivi dès ton premier message. ${SANS_RISQUE}`,
  ].join('\n')
}

// Le texte sans sa marque, et l'endroit où la personne reprend la main.
export const poserCurseur = (texte: string) => {
  const i = texte.indexOf(CURSEUR)
  return i < 0 ? { texte, curseur: texte.length } : { texte: texte.replace(CURSEUR, ''), curseur: i }
}

// Un geste qui n'a pas abouti : la seule phrase d'après clic qui ne soit pas une réussite.
export const ECHEC = "Ça n'a pas marché. Réessaie dans un instant."
