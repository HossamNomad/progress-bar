// Ce qu'un clic fait. Rien n'est envoyé à la place de la personne : un geste écrit une phrase dans un champ, ouvre un lien, ou va
// dans une autre conversation. Son brouillon n'est jamais effacé, et « Retirer » remet le champ comme il était.
import type { EngineInterface as Dollar } from 'claude-code'

import type { Demande, Idee, Projet, Question } from '../../types'
import type { CommandesBandeau } from './bandeau'
import type { Commandes } from './briques'
import {
  accueil,
  changerEcran,
  changerPoste,
  ecrireDUnCoup,
  mesDemandes,
  monApp,
  noterMission,
  noterPassage,
  poserAffichage,
  posteNeuf,
  redessiner,
  reglages,
  regler,
  reglerPartout,
  releverHiggsfield,
  relireDemandes,
  remettre,
  remettreADemain,
  su,
} from './etat'
import type { Poste } from './etat'
import { dans, executer, ouvrirAdresse } from './lieux'
import { phraseRetour } from './missions'
import type { MissionVue } from './missions'
import { ECHEC, demanderPistes, gesteDe, gesteDemande, gesteEtape, gesteIdee, gesteMieux, nouvelleConversation, poserCurseur, seServirDe } from './phrases'
import type { Geste } from './phrases'
import type { CommandesPoste } from './poste-pieces'
import { adresseOuvrable, dansLApp, dossierDe, dossierDuProjet, doser, estConversation, lienConversation, lireBrouillon } from './regle'
import { actualiser, ajouter, marquerFaite } from './releve'
import { direSorte } from './reponses'

const brouillonDe = (app: string) => dans(`brouillons/${app}.json`)
const DIX_MINUTES = 10 * 60_000
const CONFIRMATION = 8000
const ADRESSE_MAX = 2000

export const PANE = 'progress'
export const TITRE = 'Dashboard'

// La visite précédente du tableau de bord : « depuis ta dernière visite » compte à partir d'elle. Le rouvrir dans la
// demi-heure, c'est la même visite.
const CLE_VISITE = 'poste-vu'
const MEME_VISITE = 30 * 60_000
const UN_JOUR = 24 * 3600_000

async function noterVisite($: Dollar) {
  const maintenant = await $.clock.now()
  const lu = (await $.store.get(CLE_VISITE).catch(() => undefined)) as { avant?: unknown; a?: unknown } | undefined
  const a = typeof lu?.a === 'number' ? lu.a : maintenant - UN_JOUR
  const avant = typeof lu?.avant === 'number' ? lu.avant : maintenant - UN_JOUR
  su.visiteAvant = maintenant - a < MEME_VISITE ? avant : a
  await $.store.set(CLE_VISITE, { avant: su.visiteAvant, a: maintenant }).catch(() => undefined)
}

export async function ouvrirTableau($: Dollar, ou: Partial<Poste> = {}) {
  await noterVisite($).catch(() => undefined)
  su.poste = { ...posteNeuf(su.poste.essai + 1), ...ou, initiale: ou.recherche ?? '' }
  await $.ui.open({ id: PANE, title: TITRE })
  redessiner($)
  void actualiser($).catch(() => undefined)
}

// --- Dire ce qui vient d'être fait, et pouvoir revenir dessus ---

export function confirmer($: Dollar, texte: string, retirer: (() => Promise<unknown>) | null = null, mot: string | null = null) {
  const confirmation = { texte, retirer, mot }
  su.confirmation = confirmation
  redessiner($)
  $.clock.after(CONFIRMATION, () => {
    if (su.confirmation !== confirmation) return
    su.confirmation = null
    redessiner($)
  })
}

async function retirer($: Dollar) {
  const { retirer: defaire } = su.confirmation ?? {}
  su.confirmation = null
  redessiner($)
  await defaire?.()
}

// Un double clic ne fait pas deux fois la même chose.
let dernierGeste = 0
async function uneFois($: Dollar, faire: () => Promise<unknown>) {
  const maintenant = await $.clock.now()
  if (maintenant - dernierGeste < 600) return
  dernierGeste = maintenant
  try {
    await faire()
  } catch {
    confirmer($, ECHEC)
  }
}

// --- Le champ ---

type Pose = 'champ' | 'absent'

const sansDernier = (tout: string, bout: string) => {
  const i = tout.lastIndexOf(bout)
  return i === -1 ? null : tout.slice(0, i) + tout.slice(i + bout.length)
}

// Écrit dans le champ de cette conversation, toujours à la suite : ce que la personne tape pendant ce temps n'est jamais recouvert.
async function ecrireDansLeChamp($: Dollar, texte: string, curseur: number, dit = 'Written in your prompt box. Read it, then send.'): Promise<Pose> {
  const avant = (await $.prompt.read()).text
  const estVide = avant.trim() === ''
  const ajoute = estVide ? texte : `

${texte}`
  const r = await $.prompt.fill({ text: ajoute, mode: 'append', cursor: avant.length + ajoute.length - texte.length + curseur })
  // « Sans réponse » ne veut pas dire « refusé » : on regarde avant de conclure.
  const apres = r.isFilled ? r.text : r.refusal === 'unanswered' ? (await $.prompt.read()).text : ''
  if (!r.isFilled && !apres.includes(texte)) return 'absent'

  // Hors de Claude Code, le champ se remplit sans se relire : rien à y reprendre.
  if ((r as { isFinal?: boolean }).isFinal === true) {
    confirmer($, dit)
    return 'champ'
  }
  confirmer($, estVide ? dit : 'Added after your draft.', async () => {
    // Seule la phrase ajoutée s'en va. Ce qu'il a tapé avant, pendant ou après reste.
    const actuel = (await $.prompt.read()).text
    const remis = sansDernier(actuel, ajoute) ?? sansDernier(actuel, texte)
    if (remis !== null) await $.prompt.fill({ text: remis, mode: 'replace' })
    else if (actuel.trim() !== '') confirmer($, 'You already changed this sentence: it stays in your prompt box.')
  })
  return 'champ'
}

async function deposer($: Dollar, marque: string) {
  const { texte, curseur } = poserCurseur(marque)
  if ((await ecrireDansLeChamp($, texte, curseur)) === 'champ') return
  const { isCopied } = await $.ui.copy({ text: texte })
  confirmer($, isCopied ? 'Copied. Paste it in your prompt box.' : 'Your prompt box is not available right now.')
}

// L'application ne laisse pas une extension se recharger elle-même : le clic écrit la commande, la personne appuie sur Entrée.
// Une commande ne vaut que seule dans le champ : un brouillon déjà là reste comme il est.
const COMMANDE = '/reload-plugins'
const ENTREE = 'Press Enter: the bar updates.'
async function mettreAJour($: Dollar) {
  const dedans = (await $.prompt.read()).text
  if (dedans === COMMANDE) return confirmer($, ENTREE)
  if (dedans.trim() !== '') return confirmer($, 'Your prompt box must be empty: the update is written there.')
  // Une espace ou une ligne vide devant, et ce n'est plus une commande : elle partirait à Claude comme un message.
  if (dedans !== '') await $.prompt.fill({ text: '', mode: 'replace' })
  if ((await ecrireDansLeChamp($, COMMANDE, COMMANDE.length, ENTREE)) === 'absent') confirmer($, `Type ${COMMANDE} in your prompt box, then Enter.`)
}

// --- Les liens ---

export async function ouvrirLien($: Dollar, lien: string) {
  const adresse = adresseOuvrable(lien)
  if (!adresse) return
  const interne = dansLApp(adresse)
  if (interne !== adresse && (await ouvrirAdresse($, interne))) return confirmer($, 'The page opens in the app.', () => ouvrirAdresse($, adresse), 'In the browser')
  if (await ouvrirAdresse($, adresse)) return
  await $.ui.copy({ text: lien })
  confirmer($, 'This link does not open from here: it is copied.')
}

// --- D'une conversation à l'autre ---

type Depot = { texte: string; sujet: string }

// Une conversation dont ce module tourne déjà sait lire un brouillon. Pour les autres, le texte part aussi dans le presse-papiers.
const cleArrivee = (app: string) => `arrivee:${app}`
let presentee: string | null = null
function sePresenter($: Dollar) {
  const app = monApp()
  if (!app || app === presentee) return
  presentee = app
  void $.store.set(cleArrivee(app), true).catch(() => undefined)
}

// Une phrase attend peut-être déjà là-bas : la nouvelle s'écrit à sa suite, elle ne la remplace pas.
async function joindre($: Dollar, chemin: string, pose: { texte: string; curseur: number }, maintenant: number) {
  const enAttente = lireBrouillon(enJson(await $.fs.read(chemin).catch(() => '')), maintenant)?.texte ?? ''
  if (enAttente === '' || enAttente.endsWith(pose.texte)) return enAttente === '' ? pose : { texte: enAttente, curseur: enAttente.length }
  const debut = `${enAttente}

`
  return { texte: debut + pose.texte, curseur: debut.length + pose.curseur }
}

async function partir($: Dollar, app: string, titre: string, depot: Depot | null = null) {
  const lien = lienConversation(app)
  if (!lien) return
  const ici = monApp()
  if (app === ici) {
    if (depot) await deposer($, depot.texte)
    return
  }
  const chemin = brouillonDe(app)
  const maintenant = await $.clock.now()
  const pose = depot ? await joindre($, chemin, poserCurseur(depot.texte), maintenant) : null
  const ticket = {
    ...(pose ? pose : {}),
    sujet: depot?.sujet ?? '',
    ts: maintenant,
    ...(ici ? { de: { app: ici, titre: su.contexte?.titre ?? '' } } : {}),
  }
  if (pose || ici) await ecrireDUnCoup($, chemin, JSON.stringify(ticket))
  const connue = (await $.store.get(cleArrivee(app)).catch(() => false)) === true
  const copie = pose && !connue ? (await $.ui.copy({ text: pose.texte })).isCopied : false
  await ouvrirAdresse($, lien)
  confirmer($, `Heading to “${titre || 'the conversation'}”${pose ? (copie ? ': your sentence waits there, copied too' : ': your sentence waits there') : ''}.`)
}

// Une conversation neuve s'ouvre dans le dossier du projet quand on le connaît : celui d'ici. Sinon, la personne choisit.
async function ouvrirNouvelle($: Dollar, front: string | null, marque: string) {
  const dossier = su.lieu && dossierDe(su.lieu.nom) === dossierDe(front) ? `folder=${encodeURIComponent(su.lieu.dossier)}` : ''
  const { texte } = poserCurseur(marque)
  const adresse = (q: string) => `claude://code/new?q=${encodeURIComponent(q)}${dossier && `&${dossier}`}`
  // Une adresse trop longue se ferait couper par Windows : la phrase voyage alors dans le presse-papiers.
  const tient = adresse(texte).length <= ADRESSE_MAX
  if (!tient) await $.ui.copy({ text: texte })
  await ouvrirAdresse($, tient ? adresse(texte) : `claude://code/new${dossier && `?${dossier}`}`)
  confirmer($, tient ? 'New conversation ready, with your sentence.' : 'New conversation open: paste your sentence, it is copied.')
}

// Une phrase va là où le sujet se travaille : ici, dans sa conversation, sinon dans une neuve.
const estIci = (d: Demande) => (d.app !== undefined && d.app === monApp()) || mesDemandes().some(m => m.id === d.id)

async function porter($: Dollar, d: Demande, p: Projet | null, geste: Geste) {
  const dossier = p ? dossierDuProjet({ demande: d, projet: p }) : dossierDe(d.front)
  if (estIci(d)) return deposer($, geste.texte)
  // Un morceau rangé sous la demande d'un autre projet : on dit le sien, pas le titre de cette demande.
  if (estConversation(d.app)) return partir($, d.app, p && dossier !== dossierDe(d.front) ? p.nom : d.titre, { texte: geste.texte, sujet: p?.nom ?? d.titre })
  return ouvrirNouvelle($, dossier, p ? nouvelleConversation(d, p, geste) : geste.texte)
}

// --- Skydive : la mission se copie avec ses règles, Skydive s'ouvre, et la personne colle et envoie lui-même ---

const SKYDIVE = 'codex://skydive'

async function lancerMission($: Dollar, m: MissionVue) {
  const { isCopied } = await $.ui.copy({ text: m.texte })
  if (!isCopied) return confirmer($, 'The mission could not be copied. Try again.')
  await noterMission($, m.cle, { lanceeA: await $.clock.now(), faiteA: null })
  await ouvrirAdresse($, SKYDIVE)
  confirmer($, 'Copied. Paste it in Skydive, then send.', () => noterMission($, m.cle, null))
}

// Skydive a fini : son compte rendu revient là où le sujet se travaille.
async function missionFaite($: Dollar, m: MissionVue) {
  const maintenant = await $.clock.now()
  await noterMission($, m.cle, { lanceeA: m.lanceeA ?? maintenant, faiteA: maintenant })
  const texte = phraseRetour(m)
  if (m.demande && !estIci(m.demande) && estConversation(m.demande.app)) return partir($, m.demande.app, m.demande.titre, { texte, sujet: m.titre })
  return deposer($, texte)
}

// --- Ce qui s'écrit au registre ---

// Le registre s'écrit par son outil, jamais à la main : une autre conversation peut y écrire au même instant.
// Relu aussitôt : la barre change en même temps que la phrase qui l'annonce.
async function inscrire($: Dollar, ordre: string[]) {
  const r = await executer($, 'demande.mjs', ordre, { timeoutMs: 15_000 })
  if (r?.exitCode !== 0) throw new Error(r?.stderr ?? 'Node is missing')
  if (await relireDemandes($)) redessiner($)
}

// --- Un livrable refusé, puis remis ---

async function reprendre($: Dollar, d: Demande, p: Projet) {
  await inscrire($, ['reprendre', d.id, p.nom])
  confirmer($, 'Back in the bar.')
}

// Il disparaît de partout : sa fiche, restée ouverte, se ferme avec lui.
async function refuser($: Dollar, d: Demande, p: Projet) {
  await inscrire($, ['refuser', d.id, p.nom])
  const { fiche } = su.ecran
  if (fiche?.demande === d.id && fiche.projet === p.nom) su.ecran = { ...su.ecran, fiche: null }
  confirmer($, 'Removed from the bar.', () => reprendre($, d, p).catch(() => confirmer($, ECHEC)))
}

// La personne a regardé, c'est bon : le livrable est fait. L'instant d'après, un clic le remet comme il était.
async function valider($: Dollar, d: Demande, p: Projet) {
  const { attend, suite, echeance } = p
  const avant = Object.entries({ etat: p.etat, attend, suite, echeance }).flatMap(([nom, valeur]) => (valeur ? [`--${nom}`, valeur] : []))
  await inscrire($, ['projet', d.id, p.nom, '--etat', 'fait'])
  confirmer($, 'Approved.', () => inscrire($, ['projet', d.id, p.nom, ...avant]).catch(() => confirmer($, ECHEC)))
}

// --- Un travail d'une autre discussion : relié et relu ici, ou écarté ---

async function relier($: Dollar, d: Demande, autre: Demande) {
  await inscrire($, ['relier', d.id, autre.id])
  await deposer($, seServirDe(d, autre))
}

async function nePasRelier($: Dollar, d: Demande, autre: Demande) {
  await inscrire($, ['delier', d.id, autre.id])
  confirmer($, 'I will not suggest it again.')
}

// --- Les pistes : prises, écartées, ou demandées ---

function noterIdee($: Dollar, d: Demande, idee: Idee, sorte: '--prise' | '--ecartee') {
  return inscrire($, ['idee', d.id, idee.titre, sorte])
}

async function prendreIdee($: Dollar, d: Demande, idee: Idee) {
  await deposer($, gesteIdee(d, idee))
  await noterIdee($, d, idee, '--prise')
}

function demanderIdees($: Dollar, d: Demande) {
  return deposer($, demanderPistes(d))
}

// --- L'arrivée : ce qu'une autre conversation a laissé pour celle-ci ---

const cheminBrouillon = () => {
  const app = monApp()
  return app ? brouillonDe(app) : null
}
async function effacerBrouillon($: Dollar) {
  su.brouillon = null
  const chemin = cheminBrouillon()
  if (chemin) await $.fs.remove(chemin).catch(() => undefined)
}

const enJson = (texte: string): unknown => {
  try {
    return JSON.parse(texte)
  } catch {
    return null
  }
}

let traceVue = ''
let essais = 0

// Toutes les deux secondes. Champ libre : la phrase s'y écrit. Champ occupé : le bandeau la propose.
export async function accueillir($: Dollar) {
  sePresenter($)
  const chemin = cheminBrouillon()
  if (!chemin) return
  const trace = await $.fs.stat(chemin).then(s => `${s.mtimeMs}:${s.size}`, () => '')
  if (trace === '') {
    essais = 0
    if (su.brouillon) {
      su.brouillon = null
      redessiner($)
    }
    return
  }
  if (trace === traceVue) return
  // Conversation pas encore à l'écran : on insiste une minute, puis on y revient de loin en loin.
  essais += 1
  if (essais > 30 && essais % 15 !== 0) return
  const maintenant = await $.clock.now()
  // Une lecture ratée n'est pas un brouillon vide : la phrase attend, on repassera.
  const brut = await $.fs.read(chemin).catch(() => null)
  if (brut === null) return
  const ticket = lireBrouillon(enJson(brut), maintenant)
  if (!ticket) return effacerBrouillon($)
  if (ticket.de) su.retour = { ...ticket.de, jusqua: ticket.ts + DIX_MINUTES }
  if (ticket.texte === '') {
    await effacerBrouillon($)
    redessiner($)
    return
  }
  if ((await $.prompt.read()).text.trim() !== '') {
    su.brouillon = ticket
    traceVue = trace
    redessiner($)
    return
  }
  if ((await ecrireDansLeChamp($, ticket.texte, ticket.curseur ?? ticket.texte.length)) === 'champ') await effacerBrouillon($)
}

// Agrandir ou réduire ne change pas de sujet : qui regardait le projet le regarde encore.
const memeOnglet = () => ({ ...accueil(), onglet: su.ecran.onglet === 'dossier' ? ('dossier' as const) : null })

// --- Les commandes du bandeau et du tableau de bord ---

export type Hote = Pick<Commandes, 'ouvrirFiche' | 'fermerFiche' | 'choisirVue'>

export function commandes($: Dollar, hote: Hote): Commandes {
  return {
    ...hote,
    ouvrir: lien => uneFois($, () => ouvrirLien($, lien)),
    geste: (d, p, vue, estLue) => uneFois($, () => porter($, d, p, gesteDe(d, p, vue, estLue))),
    gesteDemande: d => uneFois($, () => porter($, d, null, gesteDemande(d))),
    aller: (app, titre) => uneFois($, () => partir($, app, titre)),
    repondre: (q: Question, sorte) =>
      uneFois($, () => partir($, q.app, q.titre, { texte: direSorte(q.texte, sorte), sujet: q.titre })),
    plusTard: cle =>
      uneFois($, async () => {
        await remettreADemain($, cle)
        confirmer($, 'Put off until tomorrow, 8:00.', () => remettre($, cle, null))
      }),
    lancerMission: m => uneFois($, () => lancerMission($, m)),
    missionFaite: m => uneFois($, () => missionFaite($, m)),
  }
}

// Le réglage de cette conversation s'efface d'abord ; s'il n'y en a pas, c'est celui de toutes. Le projet choisi reste.
export async function remettreAuDepart($: Dollar) {
  const avant = { ici: su.affichage, partout: su.partout }
  const { dossier } = avant.ici
  const garde = dossier ? { dossier } : {}
  const estRegleIci = Object.keys(avant.ici).length > Object.keys(garde).length
  if (estRegleIci) await poserAffichage($, garde)
  else await reglerPartout($, {})
  confirmer($, 'Bar back to its original settings.', () => (estRegleIci ? poserAffichage($, avant.ici) : reglerPartout($, avant.partout)))
}

export function commandesBandeau($: Dollar): CommandesBandeau {
  return {
    ...commandes($, {
      ouvrirFiche: (d, p) => changerEcran($, { ...su.ecran, fiche: { demande: d.id, projet: p.nom, vue: null } }),
      fermerFiche: () => changerEcran($, { ...su.ecran, fiche: null }),
      choisirVue: vue => su.ecran.fiche && changerEcran($, { ...su.ecran, fiche: { ...su.ecran.fiche, vue } }),
    }),
    moins: () => {
      const { niveau } = reglages()
      // Une fiche ouverte se referme d'abord : on retrouve la vue d'où elle venait.
      if (su.ecran.fiche !== null && niveau !== 'ligne') return changerEcran($, { ...su.ecran, fiche: null })
      // Ce qui s'est ouvert depuis la ligne ou l'essentiel : « Réduire » y revient, sans rien régler.
      const estOuvert = su.ecran.onglet !== null || su.ecran.fiche !== null
      const estEnPassant = su.regard !== null && su.regard !== 'retour'
      if (niveau !== 'detail') su.regard = null
      if ((niveau === 'ligne' && estOuvert) || (niveau === 'essentiel' && estEnPassant)) return changerEcran($, accueil())
      su.ecran = niveau === 'detail' ? memeOnglet() : accueil()
      return regler($, { niveau: doser(niveau, -1) })
    },
    plus: () => {
      su.ecran = memeOnglet()
      return regler($, { niveau: doser(reglages().niveau, 1) })
    },
    regler: changement => regler($, changement),
    // Changer de vue n'écrit rien : la vue choisie reste tant que la conversation est ouverte, même quand une réponse arrive.
    // Rouverte, la conversation commence par sa vue de départ, celle de « Réglages ».
    // L'endroit reste le même : ici reste ici, le projet reste le projet. Depuis la ligne seule, la vue s'ouvre en entier.
    voir: disposition => {
      const { onglet } = su.ecran
      const estSurPlace = onglet === 'ici' || onglet === 'dossier'
      su.regard = disposition
      changerEcran($, { onglet: estSurPlace ? onglet : reglages().niveau === 'ligne' ? 'ici' : null })
    },
    choisir: cle => changerEcran($, { ...su.ecran, choix: cle }),
    montrerImage: cle => {
      su.regard = 'galerie'
      changerEcran($, { onglet: su.ecran.onglet === 'dossier' ? 'dossier' : 'ici', choix: cle })
    },
    lancerEtape: (d, etape) => uneFois($, () => porter($, d, null, gesteEtape(d, etape))),
    recentrer: texte => uneFois($, () => deposer($, texte)),
    nouvelle: texte => uneFois($, () => ouvrirNouvelle($, su.front, texte)),
    prendreIdee: (d, idee) => uneFois($, () => prendreIdee($, d, idee)),
    ecarterIdee: (d, idee) =>
      uneFois($, async () => {
        await noterIdee($, d, idee, '--ecartee')
        confirmer($, 'Idea dismissed.')
      }),
    demanderIdees: d => demanderIdees($, d),
    refuser: (d, p) => uneFois($, () => refuser($, d, p)),
    valider: (d, p) => uneFois($, () => valider($, d, p)),
    reprendre: (d, p) => uneFois($, () => reprendre($, d, p)),
    relier: (d, autre) => uneFois($, () => relier($, d, autre)),
    nePasRelier: (d, autre) => uneFois($, () => nePasRelier($, d, autre)),
    ameliorer: (d, p, mieux) => uneFois($, () => porter($, d, p, gesteMieux(p, mieux))),
    suivre: id => {
      su.tete = null
      return regler($, { demande: id })
    },
    partout: () =>
      uneFois($, async () => {
        const avant = { ici: su.affichage, partout: su.partout }
        const { portee, niveau, disposition, blocs, noms, fond } = reglages()
        await reglerPartout($, { portee, niveau, disposition, blocs, noms, fond })
        await regler($, { portee: null, niveau: null, disposition: null, blocs: null, noms: null, fond: null })
        confirmer($, 'Set everywhere, except in the conversations with their own settings.', async () => {
          await reglerPartout($, avant.partout)
          await poserAffichage($, avant.ici)
        })
      }),
    depart: () => uneFois($, () => remettreAuDepart($)),
    fermer: () => changerEcran($, accueil()),
    tableau: ou => ouvrirTableau($, ou),
    allerA: onglet => {
      // Un double-clic sur un onglet ne doit pas presser ce qui vient de se dessiner sous la souris.
      void $.clock.now().then(t => {
        dernierGeste = t
      })
      changerEcran($, { onglet })
      if (onglet === 'credit') void releverHiggsfield($).catch(() => undefined)
    },
    filtrer: filtre => changerEcran($, { onglet: 'tout', filtre }),
    tourner: page => changerEcran($, { ...su.ecran, page }),
    remonter: d => {
      su.tete = d.id
      changerEcran($, { onglet: 'ici' })
    },
    vu: async () => {
      await noterPassage($)
      redessiner($)
    },
    mettreAJour: () => uneFois($, () => mettreAJour($)),
    retirer: () => retirer($),
    revenir: () =>
      uneFois($, async () => {
        const { retour } = su
        su.retour = null
        if (retour) await partir($, retour.app, retour.titre)
      }),
    prendreBrouillon: () =>
      uneFois($, async () => {
        const { brouillon } = su
        if (!brouillon) return
        if ((await ecrireDansLeChamp($, brouillon.texte, brouillon.curseur ?? brouillon.texte.length)) === 'champ') await effacerBrouillon($)
      }),
    jeterBrouillon: async () => {
      await effacerBrouillon($)
      redessiner($)
    },
  }
}

// --- Les commandes du tableau de bord ---

// Changer de page remonte en haut : la nouvelle ne s'ouvre jamais au milieu.
function tournerLaPage($: Dollar, suite: Partial<Poste>) {
  changerPoste($, suite)
  void $.ui.scroll({ in: PANE, to: 'start' }).catch(() => undefined)
}

// La recherche suit la frappe, sans redessiner à chaque lettre.
const PAUSE_FRAPPE = 180
let frappe: { cancel: () => void } | null = null
function chercher($: Dollar, recherche: string) {
  su.poste = { ...su.poste, recherche, page: 0 }
  frappe?.cancel()
  frappe = $.clock.after(PAUSE_FRAPPE, () => redessiner($))
}

const basculee = (cles: string[], cle: string) => (cles.includes(cle) ? cles.filter(x => x !== cle) : [...cles, cle])

export function commandesPoste($: Dollar): CommandesPoste {
  const aller = (suite: Partial<Poste>) => tournerLaPage($, { ...posteNeuf(su.poste.essai + 1), ...suite, initiale: suite.recherche ?? '' })
  return {
    ...commandes($, {
      ouvrirFiche: (d, p) => tournerLaPage($, { fiche: { demande: d.id, projet: p.nom, vue: null } }),
      fermerFiche: () => tournerLaPage($, { fiche: null }),
      choisirVue: vue => su.poste.fiche && changerPoste($, { fiche: { ...su.poste.fiche, vue } }),
    }),
    retirer: () => retirer($),
    allerA: onglet => aller({ onglet }),
    montrer: ou => aller({ onglet: 'projets', ...ou }),
    chercher: recherche => chercher($, recherche),
    effacer: () => changerPoste($, { recherche: '', initiale: '', page: 0, essai: su.poste.essai + 1 }),
    filtrer: filtre => changerPoste($, { filtre, page: 0 }),
    choisirDossier: dossier => changerPoste($, { dossier, page: 0 }),
    ranger: parDemande => changerPoste($, { parDemande, page: 0 }),
    tourner: n => tournerLaPage($, { page: n }),
    deplier: cle => changerPoste($, { deplies: basculee(su.poste.deplies, cle) }),
    agrandir: () => $.ui.open({ id: PANE, title: TITRE, placement: 'full' }),
    actualiser: () => actualiser($, true),
    marquerFaite: id => marquerFaite($, id),
    ajouter: saisie => ajouter($, saisie),
  }
}
