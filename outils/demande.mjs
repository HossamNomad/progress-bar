#!/usr/bin/env node
// Les demandes et leur avancement en %, lus par la barre.
// Usage :
//   node demande.mjs ajouter <id> "titre" [--front <projet>] [--etapes "a|b|c"] [--lien URL]
//                                         [--session <id>, par défaut CLAUDE_CODE_SESSION_ID]
//   node demande.mjs etape <id> "nom d'étape" [--fait | --defait | --pct 40] [--projet "nom"]   (ajoute l'étape si elle manque)
//   node demande.mjs projet <id> "nom" [--etat a-faire|en-cours|developpe|deploye|fait|bloque|refuse] [--pct 40] [--etapes "a|b"]
//                                      [--lien URL ou fichier] [--apercu source] [--note "..."] [--renommer "..."] [--retirer]
//                                      [--attend toi|claude|tiers|rien] [--echeance AAAA-MM-JJ|non] [--suite "message prêt à envoyer"]
//     --attend toi : la suite dépend de la personne (un oui, un envoi, un choix) ; le bandeau le lui montre en premier.
//     --etat refuse : la personne n'en veut pas, ou l'a demandé ailleurs. Il sort du % et se garde avec sa raison (--note).
//     --attend, --echeance et --suite valent aussi pour la demande entière : avec ajouter, etape, pct ou note.
//   node demande.mjs refuser <id> "livrable" ["raison"]   puis   reprendre <id> "livrable"
//     Refusé, il sort de la barre et du %, comme avec --etat refuse. Repris, il redevient exactement ce qu'il était.
//   node demande.mjs avis <id> "livrable" --note 8,2 --par "qui a jugé" [--mieux "a|b|c"]
//     Ce que vaut un livrable, sur dix, et ce qui le rendrait meilleur : quatre idées au plus, de 80 signes. Le nouvel avis remplace l'ancien.
//   node demande.mjs relier <id> <autre id>   ou   delier <id> <autre id>
//     Relie deux demandes qui se servent l'une de l'autre, dans les deux sens. Déliées, la barre ne propose plus de les relier.
//   node demande.mjs apercu <id> <image, vidéo, page .html ou adresse web> [--projet "nom"] [--attendre]
//     L'image se fabrique en arrière-plan (--attendre : tout de suite) ; si elle rate deux fois, la commande suivante le dit.
//     Une source donne jusqu'à quatre vues (un site : haut, milieu, bas, téléphone). Plusieurs sources : "a.png|b.png|c.png".
//     Sans --apercu, un projet qui a un lien vers une page, une image ou un film reçoit ses vues tout seul, en arrière-plan.
//   node demande.mjs lien <id> <URL ou fichier>
//   node demande.mjs pct <id> <0-100>|auto [--note "où on en est"]    (avancement donné à la main ; auto le recalcule)
//   node demande.mjs note <id> "où on en est" [--front <projet>, pour corriger le projet de la demande]
//   node demande.mjs finir <id> [--note "..."]
//   node demande.mjs arreter <id> "raison"   puis   relancer <id>     (arrêtée : la demande n'attend plus personne et sort de la barre)
//   node demande.mjs liste [<id>] [--session <id>] [--detail]
//   node demande.mjs affichage [--portee conversation|projet|tous] [--niveau moins|plus|ligne|essentiel|tout|detail] [--montrer a,b] [--cacher a,b]
//                              [--projet <projet>|rien] [--suivre <id de demande>|rien]
//                              [--vue retour|carte|galerie|liste|kanban|equipe] [--fond transparent|plein] [--noms oui|non] [--partout] [--depart] [--conversation <id>]
//     Règle la barre de cette conversation quand la personne le demande avec ses mots. Sans option : dit comment elle est réglée.
//     --niveau : moins et plus passent par trois hauteurs, une ligne, normale (tout), détaillée (detail).
//     --vue : ce que la barre montre d'abord. Au départ « retour » : ce qui ressort tout de suite de la conversation.
//     --fond : transparent, on devine la conversation derrière ; plein, si la lecture en souffre.
//     --noms : la conversation se nomme seule d'après sa demande et son étape ; un nom choisi par la personne n'est jamais touché.
//     Les blocs : etapes, images, impact, demandes (les autres demandes du projet), atoi. --partout : pour toutes les conversations.
//   node demande.mjs idee <id> "piste" [--pourquoi "ce que ça change"] [--effort petit|moyen|grand] [--par claude|codex]
//                                      [--geste "phrase prête à envoyer"] [--prise | --ecartee | --retirer]
//     Les pistes s'affichent dans le panneau Idées de la barre ; la personne les prend ou les écarte d'un clic.
//   node demande.mjs version <id> "projet" [--lien URL ou fichier] [--image source] [--le AAAA-MM-JJ] [--note "..."]
//     Range à la main une version antérieure. Sinon la barre les garde seule : dès qu'un lien ou une image change, l'état d'avant se range.
//   --impact "ce que finir cette demande change pour son projet" et --debloque id1,id2|rien : avec ajouter, etape, pct ou note.
//   --dit-dans <conversation>[="titre"]|rien, avec ajouter ou note : où la demande a été dite, quand une autre conversation la porte.
//   --renommer "nouveau titre", avec note : quand le sujet de la demande a changé.
// Une option inconnue, une valeur oubliée ou un texte coupé par le terminal se refusent : rien ne s'écrit à moitié.
// Un « projet » est un livrable sous la grosse ligne (une page, un site, un envoi) : le bandeau lui donne sa sous-barre.
// Le % d'une demande vaut le pct donné à la main s'il existe, sinon la moyenne de ses étapes et de ses projets comptés ensemble ;
// jamais 100 tant qu'il en reste un d'ouvert. Un projet refusé ne compte pas.
// La même règle vit dans le mod (hooks/regle.ts) ; demande.test.mjs vérifie que les deux disent pareil.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { DONNEES, estLance } from './lieu.mjs'
import { prendre, ecrireAtomique } from './verrou.mjs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FICHIER = process.env.DEMANDES_FICHIER ?? join(DONNEES, 'demandes.json')

// Les copies de secours : la version d'avant la dernière écriture, et la première de chaque jour, sept jours durant.
const COPIES = 7
const accoler = (f, suffixe) => f.replace(/(\.json)?$/, `${suffixe}.json`)
const copieDe = f => accoler(f, '.avant')
const dossierCopies = f => join(dirname(f), 'sauvegardes')
const copiesDatees = f => {
  const nom = basename(f, '.json')
  try {
    return readdirSync(dossierCopies(f)).filter(n => n.startsWith(`${nom}-`) && /^\d{4}-\d\d-\d\d\.json$/.test(n.slice(nom.length + 1))).sort().reverse()
  } catch {
    return []
  }
}
const OCCUPE = ['EBUSY', 'EPERM', 'EACCES'] // sous Windows, un fichier qu'une autre session remplace à l'instant
const lireTexte = f => {
  for (let essai = 1; ; essai++) {
    try {
      return readFileSync(f, 'utf8')
    } catch (e) {
      if (!OCCUPE.includes(e.code) || essai === 20) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
    }
  }
}
const lireRegistre = f => {
  const data = JSON.parse(lireTexte(f))
  if (!Array.isArray(data?.demandes)) throw new SyntaxError('pas de liste de demandes')
  return data
}

// Un registre abîmé ou disparu se reprend à la dernière copie saine, jamais à zéro. Un fichier seulement occupé
// n'est pas abîmé : la commande échoue et se relance, sinon elle réécrirait une vieille version par-dessus la bonne.
export const lire = (f = FICHIER) => {
  try {
    return lireRegistre(f)
  } catch (e) {
    const estAbsent = e.code === 'ENOENT'
    if (!estAbsent && !(e instanceof SyntaxError)) throw e
    for (const copie of [copieDe(f), ...copiesDatees(f).map(n => join(dossierCopies(f), n))]) {
      try {
        const data = lireRegistre(copie)
        console.error(`REGISTRE-REPRIS ${basename(f)} ${estAbsent ? 'absent' : 'abîmé'} : repris de ${basename(copie)}`)
        return data
      } catch {
        // celle-ci ne vaut pas mieux : la suivante
      }
    }
    if (estAbsent) return { demandes: [] }
    throw new Error(`REGISTRE-ABIME ${f} : aucune copie saine, rien n'a été écrit (${e.message})`)
  }
}

const garderCopie = f => {
  try {
    if (!existsSync(f)) return
    try {
      lireRegistre(f)
    } catch {
      copyFileSync(f, accoler(f, `.abime-${Date.now()}`)) // l'abîmé se garde à part, pour voir ce qu'il contenait
      return
    }
    copyFileSync(f, copieDe(f))
    const duJour = join(dossierCopies(f), `${basename(f, '.json')}-${new Date().toISOString().slice(0, 10)}.json`)
    if (existsSync(duJour)) return
    mkdirSync(dossierCopies(f), { recursive: true })
    copyFileSync(f, duJour)
    for (const vieille of copiesDatees(f).slice(COPIES)) rmSync(join(dossierCopies(f), vieille), { force: true })
  } catch {
    // une copie refusée n'empêche jamais d'avancer
  }
}

// Écriture atomique (temporaire propre au processus, renommage réessayé sous Windows).
export const ecrire = (data, f = FICHIER) => {
  garderCopie(f)
  ecrireAtomique(f, `${JSON.stringify(data, null, 2)}\n`)
}

// Ce qui avance, daté, une ligne par évènement : le bandeau en tire « depuis ta dernière visite » et le journal.
export const journalDe = f => f.replace(/(\.json)?$/, '.historique.jsonl')
const noter = (f, maintenant, evenement) => {
  const j = journalDe(f)
  try {
    appendFileSync(j, `${JSON.stringify({ t: maintenant, ...evenement })}\n`)
    // Le journal garde les 1 200 derniers évènements : le bandeau le relit en entier.
    if (statSync(j).size > 400_000) ecrireAtomique(j, `${readFileSync(j, 'utf8').trim().split('\n').slice(-1200).join('\n')}\n`)
  } catch {
    // un journal illisible n'empêche jamais d'avancer
  }
}

// La conversation de l'application où la demande est née : le bandeau y ramène d'un clic.
const CONVERSATION = /^local_[0-9a-f-]{36}$/i
const conversation = () => (CONVERSATION.test(process.env.CLAUDE_CODE_HOST_SESSION_ID ?? '') ? process.env.CLAUDE_CODE_HOST_SESSION_ID : undefined)

// Les jalons franchis par un projet, sur trois : commencé, développé, en ligne (ou fait).
export const JALONS = { 'a-faire': 0, 'en-cours': 1, developpe: 2, deploye: 3, fait: 3 }
export const ETATS = [...Object.keys(JALONS), 'bloque', 'refuse']
// Bloqué ou refusé : `avant` retient le dernier jalon franchi.
const SUSPENDUS = ['bloque', 'refuse']
export const estRefuse = p => p.etat === 'refuse'

const borner = v => Math.max(0, Math.min(100, Math.round(v)))
const estNombre = v => typeof v === 'number' && Number.isFinite(v)
const moyenne = valeurs => (valeurs.length ? Math.round(valeurs.reduce((s, v) => s + v, 0) / valeurs.length) : 0)

export const pourcentEtape = e => (e.fait ? 100 : estNombre(e.pct) ? borner(e.pct) : 0)

export const pourcentProjet = p => {
  if (p.etat === 'deploye' || p.etat === 'fait') return 100
  if (estNombre(p.pct)) return borner(p.pct)
  if (p.etapes?.length) return moyenne(p.etapes.map(pourcentEtape))
  // Bloqué ou refusé : on garde le dernier jalon franchi.
  return Math.round((100 * (JALONS[SUSPENDUS.includes(p.etat) ? p.avant : p.etat] ?? 0)) / 3)
}

export const pourcent = d => {
  if (d.statut === 'fini') return 100
  const morceaux = [...(d.etapes ?? []).map(pourcentEtape), ...(d.projets ?? []).filter(p => !estRefuse(p)).map(pourcentProjet)]
  const valeur = estNombre(d.pct) ? borner(d.pct) : moyenne(morceaux)
  return morceaux.some(v => v < 100) ? Math.min(99, valeur) : valeur
}

const opt = (args, nom) => {
  const i = args.indexOf(`--${nom}`)
  return i === -1 ? undefined : args[i + 1]
}
const drapeau = (args, nom) => args.includes(`--${nom}`)

// Ce que chaque commande accepte : ses mots, ses options à valeur, ses options seules. Une faute de frappe passait sans un mot.
const COMMUNES = ['note', 'attend', 'echeance', 'suite', 'impact', 'debloque']
const ADMIS = {
  ajouter: { mots: ['<id>', '"titre"'], valeurs: ['front', 'etapes', 'lien', 'session', 'dit-dans', ...COMMUNES] },
  etape: { mots: ['<id>', '"nom"'], valeurs: ['pct', 'projet', ...COMMUNES], seules: ['fait', 'defait'] },
  projet: { mots: ['<id>', '"nom"'], valeurs: ['etat', 'pct', 'etapes', 'lien', 'apercu', 'note', 'renommer', 'attend', 'echeance', 'suite'], seules: ['retirer', 'attendre'] },
  refuser: { mots: ['<id>', '"livrable"', '"raison"'], valeurs: [] },
  reprendre: { mots: ['<id>', '"livrable"'], valeurs: [] },
  avis: { mots: ['<id>', '"livrable"'], valeurs: ['note', 'par', 'mieux'] },
  relier: { mots: ['<id>', '<autre id>'], valeurs: [] },
  delier: { mots: ['<id>', '<autre id>'], valeurs: [] },
  idee: { mots: ['<id>', '"piste"'], valeurs: ['pourquoi', 'effort', 'par', 'geste'], seules: ['prise', 'ecartee', 'retirer'] },
  version: { mots: ['<id>', '"projet"'], valeurs: ['lien', 'image', 'le', 'note'] },
  apercu: { mots: ['<id>', '<source>'], valeurs: ['projet'], seules: ['attendre', 'seul'] },
  lien: { mots: ['<id>', '<adresse ou fichier>'], valeurs: COMMUNES },
  pct: { mots: ['<id>', '<0-100>|auto'], valeurs: COMMUNES },
  note: { mots: ['<id>', '"texte"'], valeurs: ['front', 'dit-dans', 'renommer', ...COMMUNES] },
  finir: { mots: ['<id>'], valeurs: COMMUNES },
  arreter: { mots: ['<id>', '"raison"'], valeurs: ['note'] },
  relancer: { mots: ['<id>'], valeurs: COMMUNES },
  liste: { mots: ['<id>'], valeurs: ['session'], seules: ['detail'] },
  affichage: { mots: [], valeurs: ['portee', 'vue', 'fond', 'noms', 'niveau', 'montrer', 'cacher', 'projet', 'suivre', 'conversation'], seules: ['partout', 'depart'] },
}
const GUILLEMETS = 'Si le terminal a coupé un texte (PowerShell le fait aux guillemets droits), écrire « » à l’intérieur.'
const verifier = ([cmd, ...reste]) => {
  const admis = ADMIS[cmd]
  if (!admis) return
  const seules = admis.seules ?? []
  const mots = []
  for (let i = 0; i < reste.length; i++) {
    const nom = /^--([a-z].*)$/.exec(reste[i])?.[1]
    if (nom === undefined) mots.push(reste[i])
    else if (admis.valeurs.includes(nom)) {
      const valeur = reste[++i]
      if (valeur === undefined || /^--[a-z]+(-[a-z]+)*$/.test(valeur)) throw new Error(`VALEUR-ABSENTE --${nom} attend une valeur. ${GUILLEMETS}`)
    } else if (!seules.includes(nom)) {
      const ailleurs = Object.keys(ADMIS).filter(c => ADMIS[c].valeurs.includes(nom) || ADMIS[c].seules?.includes(nom))
      const plutot = ailleurs.length ? ` (elle va avec ${ailleurs.join(', ')})` : ''
      const siennes = [...admis.valeurs, ...seules].filter(x => x !== 'seul').map(x => `--${x}`)
      throw new Error(`OPTION-INCONNUE --${nom.slice(0, 40)}${plutot} : « ${cmd} » ${siennes.length ? `accepte ${siennes.join(', ')}` : "n'a pas d'option"}. ${GUILLEMETS}`)
    }
  }
  if (mots.length > admis.mots.length) {
    throw new Error(`MOTS-EN-TROP « ${mots.slice(admis.mots.length).join(' ').slice(0, 80)} » : « ${cmd} » attend ${admis.mots.join(' ') || 'des options seulement'}. ${GUILLEMETS}`)
  }
}

// Un projet se reconnaît à son nom, sans liste à tenir : celui du dossier de travail, ou celui que la personne lui donne.
const frontPropre = front => {
  const nom = String(front ?? '').trim()
  if (!nom) throw new Error('PROJET-VIDE --front attend le nom du projet')
  return nom.slice(0, 80)
}
const memeProjet = (a, b) => cle(a ?? '').replace(/[\s_-]+/g, ' ') === cle(b ?? '').replace(/[\s_-]+/g, ' ')

// Avant qu'un lien ou une image ne change, l'état d'avant se range : la barre sait y revenir. Douze par projet.
export const VERSIONS_MAX = 12
const PASSAGE = 20 * 60_000 // une image qui n'a pas tenu vingt minutes n'est pas une version
const parDate = (a, b) => (a.le < b.le ? -1 : a.le > b.le ? 1 : 0)

// Range la version et rend les images que plus rien ne montre.
const ajouterVersion = (p, v) => {
  const jumelle = (p.versions ?? []).find(x => x.lien === v.lien && x.apercu === v.apercu)
  if (jumelle || (!v.lien && !v.apercu)) return []
  const toutes = [...(p.versions ?? []), v].sort(parDate)
  p.versions = toutes.slice(-VERSIONS_MAX)
  return toutes.slice(0, -VERSIONS_MAX).map(x => x.apercu).filter(a => a && a !== p.apercu && !p.versions.some(x => x.apercu === a))
}
const garderVersion = (p, maintenant) =>
  ajouterVersion(p, {
    le: p.vuLe ?? p.etatLe ?? p.maj ?? maintenant,
    etat: p.etat,
    ...(p.lien ? { lien: p.lien } : {}),
    ...(p.apercu ? { apercu: p.apercu } : {}),
    ...(p.note ? { note: p.note } : {}),
  })
const aTenu = (p, maintenant) => !p.vuLe || Date.parse(maintenant) - Date.parse(p.vuLe) >= PASSAGE

export const EFFORTS = ['petit', 'moyen', 'grand']
export const IDEES_MAX = 12

const morceaux = texte => (texte ?? '').split('|').map(s => s.trim()).filter(Boolean)
const decouper = texte => morceaux(texte).map(nom => ({ nom, fait: false }))

// L'avis de qui a jugé un livrable. La barre l'affiche en entier : un texte trop long se refuse ici, il ne se coupe pas là-bas.
export const AVIS = { par: 60, mieux: 4, signes: 80 }
const lireAvis = (args, maintenant) => {
  const brut = (opt(args, 'note') ?? '').trim()
  const note = /^\d+([.,]\d+)?$/.test(brut) ? Number(brut.replace(',', '.')) : NaN
  if (!(note <= 10)) throw new Error('--note attend une note de 0 à 10, comme 8,2')
  const par = (opt(args, 'par') ?? '').trim()
  if (!par || par.length > AVIS.par) throw new Error(`--par attend qui a jugé, en ${AVIS.par} signes au plus`)
  const mieux = morceaux(opt(args, 'mieux'))
  const longue = mieux.find(m => m.length > AVIS.signes)
  if (mieux.length > AVIS.mieux || longue) {
    throw new Error(`--mieux attend ${AVIS.mieux} idées au plus, séparées par |, de ${AVIS.signes} signes chacune${longue ? ` (« ${longue.slice(0, 40)}… » en fait ${longue.length})` : ` (il y en a ${mieux.length})`}`)
  }
  return { note: Math.round(note * 10) / 10, par, le: maintenant, ...(mieux.length ? { mieux } : {}) }
}

const nombre = (args, nom) => {
  const brut = opt(args, nom)
  if (brut === undefined) return undefined
  const v = Number(brut)
  if (String(brut).trim() === '' || !Number.isFinite(v)) throw new Error(`--${nom} attend un nombre de 0 à 100`)
  return v
}

// Un lien est une adresse https ou un fichier de ce PC, rangé en chemin absolu pour s'ouvrir de partout.
const lienPropre = lien => {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(lien)) return lien
  const chemin = resolve(lien)
  if (!existsSync(chemin)) throw new Error(`LIEN-INTROUVABLE ${lien}`)
  return chemin.replace(/\\/g, '/')
}

// Sans accents ni majuscules : « Page Envol » et « page envol » désignent le même projet.
const cle = nom => String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

const trouverProjet = (d, nom) => {
  const p = (d.projets ?? []).find(x => cle(x.nom) === cle(nom))
  if (!p) throw new Error(`PROJET-INCONNU ${nom} (dans ${d.id})`)
  return p
}

// À qui de jouer, pour quand, et la phrase toute prête pour relancer : sur une demande comme sur un projet.
// « rien » se garde aussi : il dit que personne n'est attendu, donc que le bandeau n'a rien à deviner dans la note.
export const ATTEND = ['toi', 'claude', 'tiers', 'rien']
const marquer = (cible, args) => {
  const attend = opt(args, 'attend')
  if (attend !== undefined) {
    if (!ATTEND.includes(attend)) throw new Error(`ATTEND-INCONNU ${attend} (au choix : ${ATTEND.join(', ')})`)
    cible.attend = attend
  }
  const echeance = opt(args, 'echeance')
  if (echeance !== undefined) {
    if (echeance === 'non') delete cible.echeance
    else if (/^\d{4}-\d{2}-\d{2}$/.test(echeance) && !Number.isNaN(Date.parse(echeance))) cible.echeance = echeance
    else throw new Error('--echeance attend une date AAAA-MM-JJ, ou non')
  }
  const suite = opt(args, 'suite')
  if (suite !== undefined) {
    if (suite.trim() && cle(suite) !== 'rien') cible.suite = suite
    else delete cible.suite
  }
}

// Ce que finir la demande change ailleurs : une phrase, et les demandes qui attendent celle-ci.
const direEffet = (d, args, demandes) => {
  const impact = opt(args, 'impact')
  if (impact !== undefined) {
    if (impact.trim() && cle(impact) !== 'rien') d.impact = impact.trim()
    else delete d.impact
  }
  const debloque = opt(args, 'debloque')
  if (debloque === undefined) return
  const ids = debloque === 'rien' ? [] : [...new Set(debloque.split(',').map(x => x.trim()).filter(Boolean))]
  const inconnue = ids.find(x => x === d.id || !demandes.some(y => y.id === x))
  if (inconnue) throw new Error(`DEMANDE-INCONNUE ${inconnue} (--debloque attend d'autres demandes du registre, ou rien)`)
  if (ids.length) d.debloque = ids
  else delete d.debloque
}

// Dite dans une conversation, portée par une autre : la barre sait alors ramener là où la personne l'a dite.
const direOrigine = (d, args) => {
  const dit = opt(args, 'dit-dans')
  if (dit === undefined) return
  const [, app, titre = ''] = /^([^=]*)=?([^]*)$/.exec(dit)
  if (app !== 'rien' && !CONVERSATION.test(app)) throw new Error(`CONVERSATION-INCONNUE ${app} (--dit-dans attend local_…, local_…="titre" ou rien)`)
  if (app === 'rien' || app === d.app) delete d.origine
  else d.origine = { app, ...(titre.trim() ? { titre: titre.trim() } : {}) }
}

// Ce qu'un refus change sur un livrable se met de côté avec lui : repris, il redevient exactement ce qu'il était.
const MIS_DE_COTE = ['avant', 'de', 'etatLe', 'note', 'attend', 'echeance', 'suite']
// Un refus d'avant ce champ n'avait que le jalon atteint, et sa raison en note.
const refusDe = p => p.refus ?? { le: p.etatLe ?? p.maj, ...(p.note ? { raison: p.note } : {}), avant: p.avant ?? 'en-cours' }
// La raison remplace la note tant que dure le refus : c'est là que les fiches et le conseil (conseil.mjs) la lisent.
const motiver = (p, raison) => {
  p.refus = refusDe(p)
  if (raison?.trim()) p.refus.raison = p.note = raison.trim()
}

// Le même nom, écrit avec une autre majuscule, un accent en moins ou une autre apostrophe, reste la même étape (la même règle que
// dans le mod) : sans cela, « construire la page » cochait une étape neuve et laissait « Construire la page » à faire pour toujours.
const cleDuNom = nom => String(nom ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim()
export const etapeDe = (etapes, nom) => etapes.find(e => e.nom === nom) ?? etapes.find(e => cleDuNom(e.nom) === cleDuNom(nom))

const cocher = (etapes, nom, args, maintenant) => {
  let e = etapeDe(etapes, nom)
  if (!e) etapes.push((e = { nom, fait: false }))
  const etaitFaite = e.fait
  const pct = nombre(args, 'pct')
  if (pct !== undefined) {
    e.pct = borner(pct)
    e.fait = e.pct >= 100
  } else {
    e.fait = !drapeau(args, 'defait') && (drapeau(args, 'fait') || e.fait)
  }
  // Une étape faite ou remise à faire n'a plus d'avancement partiel ; faite, elle retient quand.
  if (e.fait || drapeau(args, 'defait')) delete e.pct
  if (!e.fait) delete e.le
  else if (!etaitFaite) e.le = maintenant
}

// Une note qui commence ainsi dit que la demande est arrêtée (la même règle que dans le mod) : les sessions l'écrivaient avant « arreter ».
const ARRET = /^\s*(Arrêtée :|(ARR[ÊE]T[ÉE]E?|ABANDONN[ÉE]E?|ANNUL[ÉE]E?)(?![\p{L}]))/u

const estArretee = d => d.statut !== 'fini' && (d.statut === 'arrete' || ARRET.test(d.note ?? ''))

// Ce que la commande ne montrerait pas : une demande rangée que la barre ne montre plus, un aperçu qui n'est jamais venu.
const alertes = d => [
  ...(estArretee(d) ? [`ATTENTION ${d.id} est arrêtée : la barre ne la montre plus. Si le travail reprend : demande.mjs relancer ${d.id}`] : []),
  ...[d, ...(d.projets ?? [])]
    .filter(x => x.photo?.ratee)
    .slice(0, 3)
    .map(x => `APERCU-RATE ${x.nom ?? d.id} : ${x.photo.ratee}\n  À refaire : demande.mjs apercu ${d.id} "${x.photo.lien}"${x.nom ? ` --projet "${x.nom}"` : ''}`),
]
const repondre = (d, ...lignes) => [...lignes, ...alertes(d)].join('\n')

// Rendu à la session qui vient d'écrire : sans ce rappel, les étapes avancent et les sous-barres vieillissent.
const rappel = d => {
  const projets = d.projets ?? []
  const commande = `demande.mjs projet ${d.id} "nom" --etat ${ETATS.filter(e => e !== 'a-faire').join('|')} [--lien …] [--apercu …] [--attend toi, si la suite dépend de la personne]`
  return projets.length
    ? `SOUS-PROJETS ${projets.map(p => `${p.nom} [${p.etat}]`).join(' · ')}\n  S'ils ont bougé : ${commande}`
    : `SOUS-PROJETS aucun\n  Chaque page, site, film ou document construit ici a sa sous-barre : ${commande}`
}

// « liste --detail » : chaque livrable avec son avis et son refus, puis ce à quoi la demande tient.
const jourDe = le => String(le ?? '').slice(0, 10)
const direAvis = a => `${String(a.note).replace('.', ',')}/10 par ${a.par}${a.mieux ? `, à améliorer : ${a.mieux.join(' | ')}` : ''}`
const detailler = p => [
  `        ${estRefuse(p) ? '   –' : `${String(pourcentProjet(p)).padStart(3)}%`}  ${p.nom}  (${p.etat})${p.lien ? `  ${p.lien}` : ''}`,
  ...(p.avis ? [`               avis du ${jourDe(p.avis.le)} : ${direAvis(p.avis)}`] : []),
  ...(estRefuse(p) ? [`               refusé le ${jourDe(refusDe(p).le)}${refusDe(p).raison ? ` : ${refusDe(p).raison}` : ''}`] : []),
]
const direLiens = (d, demandes) => {
  const nommer = ids => ids.map(x => `${x} (${demandes.find(y => y.id === x)?.titre ?? 'introuvable'})`).join(' · ')
  return [
    ...(d.lies?.length ? [`        reliée à ${nommer(d.lies)}`] : []),
    ...(d.nonLies?.length ? [`        à ne plus relier à ${nommer(d.nonLies)}`] : []),
    ...(d.origine ? [`        dite dans ${d.origine.titre ? `${d.origine.titre} (${d.origine.app})` : d.origine.app}`] : []),
  ]
}

// D'où viennent les vues, pour bien les nommer : une page (haut, bas, téléphone), un film (début, fin), ou des images à part.
export const GENRES_VUES = ['page', 'film', 'images']

export function executer(argv, f = FICHIER, maintenant = new Date().toISOString()) {
  const [cmd, id, ...reste] = argv
  // Toute commande qui écrit relit le fichier SOUS verrou : deux sessions ne s'écrasent plus.
  const liberer = cmd === 'liste' ? () => {} : prendre(f)
  try {
    return executerSousVerrou(cmd, id, reste, argv, f, maintenant)
  } finally {
    liberer?.()
  }
}

function executerSousVerrou(cmd, id, reste, argv, f, maintenant) {
  const data = lire(f)
  const trouver = () => {
    const d = data.demandes.find(x => x.id === id)
    if (!d) throw new Error(`DEMANDE-INCONNUE ${id}`)
    return d
  }
  const toucher = d => {
    marquer(d, reste)
    direEffet(d, reste, data.demandes)
    direOrigine(d, reste)
    d.maj = maintenant
    const n = opt(reste, 'note')
    if (n) d.note = n
  }
  // Un cap franchi se date et retient d'où il vient : le bandeau raconte « développé → en ligne ».
  const passer = (p, etat) => {
    p.de = p.etat
    p.etat = etat
    p.etatLe = maintenant
  }
  // Un livrable change d'état : le jalon atteint, ce qu'on attendait de lui et son refus suivent.
  const changer = (p, etat) => {
    const { etat: avant } = p
    const garde = Object.fromEntries(MIS_DE_COTE.filter(nom => nom in p).map(nom => [nom, p[nom]]))
    if (!SUSPENDUS.includes(etat)) delete p.avant
    else if (!SUSPENDUS.includes(avant)) p.avant = avant
    passer(p, etat)
    // Ce qu'on attendait et la phrase prête parlaient de l'état d'avant.
    for (const nom of ['attend', 'suite', 'refus']) delete p[nom]
    if (etat === 'deploye' || etat === 'fait' || etat === 'refuse') delete p.echeance
    // Refusé : plus personne n'est attendu, et le bandeau ne le devine pas non plus dans la note.
    if (etat === 'refuse') Object.assign(p, { attend: 'rien', refus: { le: maintenant, avant, garde } })
  }
  const ranger = (d, p, avant) => {
    p.maj = maintenant
    d.maj = maintenant
    ecrire(data, f)
    if (p.etat !== avant) noter(f, maintenant, { quoi: 'projet', id, projet: p.nom, ...(avant ? { de: avant } : {}), etat: p.etat, pct: pourcent(d) })
  }
  const direProjet = (d, p, avant) =>
    repondre(
      d,
      `PROJET-MAJ ${p.nom} ${p.etat}${estRefuse(p) ? ', hors du %' : ` ${pourcentProjet(p)}%`} (${id} ${pourcent(d)}%)`,
      ...(!estRefuse(p) || p.etat === avant || p.refus.raison ? [] : [`RAISON non dite : demande.mjs projet ${id} "${p.nom}" --note "ce qui n'allait pas, ou ce qui le remplace"`]),
    )
  switch (cmd) {
    case 'ajouter': {
      if (!id || !reste[0]) throw new Error('usage: ajouter <id> "titre" --session <id>')
      if (data.demandes.some(x => x.id === id)) throw new Error(`DEMANDE-EXISTE ${id}`)
      const lien = opt(reste, 'lien')
      const d = {
        id,
        titre: reste[0],
        session: opt(reste, 'session') ?? process.env.CLAUDE_CODE_SESSION_ID ?? null,
        ...(opt(reste, 'session') === undefined && conversation() ? { app: conversation() } : {}),
        front: opt(reste, 'front') === undefined ? null : frontPropre(opt(reste, 'front')),
        lien: lien ? lienPropre(lien) : null,
        etapes: decouper(opt(reste, 'etapes')),
        statut: 'en cours',
        depuis: maintenant,
      }
      toucher(d)
      data.demandes.push(d)
      ecrire(data, f)
      noter(f, maintenant, { quoi: 'demande', id, etat: 'ouverte' })
      return repondre(
        d,
        `DEMANDE-AJOUTEE ${id} ${pourcent(d)}%`,
        rappel(d),
        ...(d.impact ? [] : [`IMPACT non dit : demande.mjs note ${id} --impact "ce que la finir change pour son projet" [--debloque id1,id2]`]),
        ...(d.front ? [] : [`PROJET non dit : demande.mjs note ${id} --front "nom du projet"`]),
      )
    }
    case 'etape': {
      const d = trouver()
      const nomProjet = opt(reste, 'projet')
      const cible = nomProjet === undefined ? d : trouverProjet(d, nomProjet)
      cible.etapes ??= []
      const etaitFaite = Boolean(etapeDe(cible.etapes, reste[0])?.fait)
      cocher(cible.etapes, reste[0], reste, maintenant)
      if (cible === d) toucher(d)
      else {
        marquer(cible, reste)
        cible.maj = maintenant
        d.maj = maintenant
        if (opt(reste, 'note')) cible.note = opt(reste, 'note')
        if (cible.etat === 'a-faire' && pourcentProjet(cible) > 0) passer(cible, 'en-cours')
      }
      ecrire(data, f)
      const faite = etapeDe(cible.etapes, reste[0])
      if (!etaitFaite && faite?.fait) {
        noter(f, maintenant, { quoi: 'etape', id, ...(cible === d ? {} : { projet: cible.nom }), nom: faite.nom, pct: pourcent(d) })
      }
      return repondre(d, `DEMANDE-MAJ ${id} ${pourcent(d)}%`, rappel(d))
    }
    case 'projet': {
      const d = trouver()
      const nom = reste[0]
      if (!nom || nom.startsWith('--')) throw new Error('usage: projet <id> "nom" [--etat …] [--pct N] [--lien …] [--apercu …]')
      d.projets ??= []
      if (drapeau(reste, 'retirer')) {
        const p = trouverProjet(d, nom)
        d.projets = d.projets.filter(x => x !== p)
        d.maj = maintenant
        ecrire(data, f)
        return `PROJET-RETIRE ${p.nom}`
      }
      const etat = opt(reste, 'etat')
      if (etat !== undefined && !ETATS.includes(etat)) throw new Error(`ETAT-INCONNU ${etat} (au choix : ${ETATS.join(', ')})`)
      const lien = opt(reste, 'lien')
      const lienRange = lien === undefined ? undefined : lienPropre(lien)
      const estAuto = opt(reste, 'pct') === 'auto'
      const pct = estAuto ? undefined : nombre(reste, 'pct')
      let p = d.projets.find(x => cle(x.nom) === cle(nom))
      const avant = p?.etat
      if (!p) d.projets.push((p = { nom, etat: 'a-faire' }))
      if (etat !== undefined && etat !== p.etat) changer(p, etat)
      marquer(p, reste)
      if (estAuto) delete p.pct
      else if (pct !== undefined) p.pct = borner(pct)
      if (opt(reste, 'etapes') !== undefined) p.etapes = decouper(opt(reste, 'etapes'))
      if (lienRange !== undefined) {
        if (p.lien && p.lien !== lienRange) garderVersion(p, maintenant)
        p.lien = lienRange
      }
      if (estRefuse(p)) motiver(p, opt(reste, 'note'))
      else if (opt(reste, 'note') !== undefined) p.note = opt(reste, 'note')
      if (opt(reste, 'renommer')) p.nom = opt(reste, 'renommer')
      if (p.etat === 'a-faire' && pourcentProjet(p) > 0) passer(p, 'en-cours')
      if (!avant) {
        delete p.de
        p.etatLe = maintenant
      }
      ranger(d, p, avant)
      return direProjet(d, p, avant)
    }
    case 'refuser':
    case 'reprendre': {
      const d = trouver()
      if (!reste[0]) throw new Error(`usage: ${cmd} <id> "livrable"${cmd === 'refuser' ? ' ["raison"]' : ''}`)
      const p = trouverProjet(d, reste[0])
      const { etat: avant } = p
      if (cmd === 'refuser') {
        if (!estRefuse(p)) changer(p, 'refuse')
        motiver(p, reste[1])
      } else if (estRefuse(p)) {
        const { avant: etat, garde } = refusDe(p)
        for (const nom of [...MIS_DE_COTE, 'refus']) delete p[nom]
        Object.assign(p, garde, { etat })
      }
      ranger(d, p, avant)
      return direProjet(d, p, avant)
    }
    case 'avis': {
      const d = trouver()
      if (!reste[0] || reste[0].startsWith('--')) throw new Error('usage: avis <id> "livrable" --note 8,2 --par "qui a jugé" [--mieux "a|b|c"]')
      const p = trouverProjet(d, reste[0])
      p.avis = lireAvis(reste, maintenant)
      ecrire(data, f)
      return `AVIS-RANGE ${p.nom} ${direAvis(p.avis)}`
    }
    // Écrit des deux côtés : chaque conversation voit le lien sans chercher dans l'autre.
    case 'relier':
    case 'delier': {
      const d = trouver()
      const autre = data.demandes.find(x => x.id === reste[0])
      if (!autre || autre === d) throw new Error(`DEMANDE-INCONNUE ${reste[0] ?? ''} (${cmd} attend une autre demande du registre)`)
      const [garde, quitte] = cmd === 'relier' ? ['lies', 'nonLies'] : ['nonLies', 'lies']
      for (const [x, y] of [[d, autre], [autre, d]]) {
        x[garde] = [...new Set([...(x[garde] ?? []), y.id])]
        x[quitte] = (x[quitte] ?? []).filter(i => i !== y.id)
        if (!x[quitte].length) delete x[quitte]
      }
      ecrire(data, f)
      return `DEMANDES-${cmd === 'relier' ? 'RELIEES' : 'DELIEES'} ${id} et ${autre.id}`
    }
    case 'lien': {
      const d = trouver()
      if (!reste[0]) throw new Error('usage: lien <id> <URL ou fichier>')
      d.lien = lienPropre(reste[0])
      toucher(d)
      ecrire(data, f)
      return repondre(d, `DEMANDE-MAJ ${id} ${pourcent(d)}%`)
    }
    // Range un aperçu déjà fabriqué (voir faireApercu) : l'image, lente, se fait hors du verrou.
    case 'ranger-apercu': {
      const d = trouver()
      const nomProjet = opt(reste, 'projet')
      const cible = nomProjet === undefined ? d : trouverProjet(d, nomProjet)
      const ancien = cible.apercu
      const estRange = cible.versions?.some(v => v.apercu === ancien)
      const jetes = !ancien || ancien === reste[0] || estRange ? [] : nomProjet !== undefined && aTenu(cible, maintenant) ? garderVersion(cible, maintenant) : [ancien]
      cible.apercu = reste[0]
      cible.vuLe = maintenant
      const vues = nombre(reste, 'vues')
      if (vues) cible.vues = vues
      else delete cible.vues
      if (GENRES_VUES.includes(opt(reste, 'genre'))) cible.genreVues = opt(reste, 'genre')
      else delete cible.genreVues
      delete cible.photo
      cible.maj = maintenant
      d.maj = maintenant
      ecrire(data, f)
      return { ancien, jetes }
    }
    // Une version antérieure rangée à la main ; son image, lente, se fait hors du verrou (voir faireVersion).
    case 'version': {
      const d = trouver()
      const p = trouverProjet(d, reste[0] ?? '')
      const le = opt(reste, 'le')
      if (le !== undefined && !Number.isFinite(Date.parse(le))) throw new Error('--le attend une date AAAA-MM-JJ')
      const lien = opt(reste, 'lien')
      const image = opt(reste, 'image')
      if (!lien && !image) throw new Error('usage: version <id> "projet" --lien <adresse ou fichier> [--image source]')
      const jetes = ajouterVersion(p, {
        le: le ? new Date(le).toISOString() : maintenant,
        etat: p.etat,
        ...(lien ? { lien: lienPropre(lien) } : {}),
        ...(image ? { apercu: image } : {}),
        ...(opt(reste, 'note') ? { note: opt(reste, 'note') } : {}),
      })
      ecrire(data, f)
      return { jetes, message: `VERSION-RANGEE ${p.nom} (${p.versions.length} ${p.versions.length > 1 ? 'versions' : 'version'})` }
    }
    case 'idee': {
      const d = trouver()
      const titre = reste[0]
      if (!titre || titre.startsWith('--')) throw new Error('usage: idee <id> "piste" [--pourquoi "…"] [--effort petit|moyen|grand] [--par claude] [--geste "…"]')
      const effort = opt(reste, 'effort') === undefined ? undefined : parmi('effort', opt(reste, 'effort'), EFFORTS)
      d.idees ??= []
      let i = d.idees.find(x => cle(x.titre) === cle(titre))
      if (drapeau(reste, 'retirer') || drapeau(reste, 'prise') || drapeau(reste, 'ecartee')) {
        if (!i) throw new Error(`PISTE-INCONNUE ${titre}`)
        if (drapeau(reste, 'retirer')) d.idees = d.idees.filter(x => x !== i)
        else Object.assign(i, { statut: drapeau(reste, 'prise') ? 'prise' : 'ecartee', tranchee: maintenant })
      } else if (!i) d.idees.push((i = { titre, le: maintenant }))
      if (effort) i.effort = effort
      for (const nom of ['pourquoi', 'par', 'geste']) if (opt(reste, nom)) i[nom] = opt(reste, nom)
      // Trop de pistes : les plus anciennes déjà tranchées partent, puis les plus anciennes.
      while (d.idees.length > IDEES_MAX) d.idees.splice(Math.max(0, d.idees.findIndex(x => x.statut)), 1)
      ecrire(data, f)
      const ouvertes = d.idees.filter(x => !x.statut).length
      return `IDEE-MAJ ${id} (${ouvertes} ${ouvertes > 1 ? 'pistes ouvertes' : 'piste ouverte'})`
    }
    // Une photo demandée se retient : la même ne repart pas à chaque commande, et celle qui rate deux fois se dit.
    case 'photo': {
      const d = trouver()
      const nomProjet = opt(reste, 'projet')
      const cible = nomProjet === undefined ? d : trouverProjet(d, nomProjet)
      cible.photo = { le: maintenant, lien: reste[0], ...(opt(reste, 'ratee') ? { ratee: opt(reste, 'ratee') } : {}) }
      ecrire(data, f)
      return `PHOTO-NOTEE ${nomProjet ?? id}`
    }
    case 'pct': {
      const d = trouver()
      const v = Number(reste[0])
      if (reste[0] === 'auto') delete d.pct
      else if (!Number.isFinite(v)) throw new Error('pct attend un nombre de 0 à 100, ou auto')
      else d.pct = v
      toucher(d)
      ecrire(data, f)
      return repondre(d, `DEMANDE-MAJ ${id} ${pourcent(d)}%`)
    }
    case 'note': {
      const d = trouver()
      if (opt(reste, 'front') !== undefined) d.front = frontPropre(opt(reste, 'front'))
      const titre = opt(reste, 'renommer')
      if (titre !== undefined) {
        if (!titre.trim() || titre.startsWith('--')) throw new Error('usage: note <id> --renommer "nouveau titre"')
        d.titre = titre.trim()
      }
      toucher(d)
      if (reste[0] && !reste[0].startsWith('--')) d.note = reste[0]
      ecrire(data, f)
      return repondre(d, `DEMANDE-MAJ ${id} ${pourcent(d)}%`, rappel(d))
    }
    case 'finir': {
      const d = trouver()
      const etaitFini = d.statut === 'fini'
      d.statut = 'fini'
      if (!etaitFini) d.finiLe = maintenant
      delete d.attend
      delete d.echeance
      delete d.suite
      d.etapes = (d.etapes ?? []).map(({ pct, ...e }) => ({ ...e, fait: true, ...(e.fait || e.le ? {} : { le: maintenant }) }))
      toucher(d)
      ecrire(data, f)
      if (!etaitFini) noter(f, maintenant, { quoi: 'demande', id, etat: 'finie', pct: 100 })
      const ouverts = (d.projets ?? []).filter(p => !estRefuse(p) && pourcentProjet(p) < 100).map(p => p.nom)
      return repondre(
        d,
        `DEMANDE-FINIE ${id}`,
        ...(ouverts.length ? [`RESTE OUVERT ${ouverts.join(' · ')} : la demande est dite finie, pas eux. Les passer à fait ou deploye, ou les retirer (--retirer).`] : []),
        ...(d.projets?.length ? [rappel(d)] : []),
      )
    }
    case 'arreter': {
      const d = trouver()
      if (d.statut === 'fini') throw new Error(`DEMANDE-FINIE ${id} : rien à arrêter`)
      const raison = reste[0] && !reste[0].startsWith('--') ? reste[0] : opt(reste, 'note')
      if (!raison) throw new Error('usage: arreter <id> "raison"')
      d.statut = 'arrete'
      d.note = raison
      d.maj = maintenant
      ecrire(data, f)
      noter(f, maintenant, { quoi: 'demande', id, etat: 'arretee' })
      return `DEMANDE-ARRETEE ${id}`
    }
    case 'relancer': {
      const d = trouver()
      if (d.statut === 'fini') throw new Error(`DEMANDE-FINIE ${id} : ajouter une nouvelle demande`)
      d.statut = 'en cours'
      if (ARRET.test(d.note ?? '')) delete d.note
      toucher(d)
      ecrire(data, f)
      noter(f, maintenant, { quoi: 'demande', id, etat: 'ouverte' })
      return repondre(d, `DEMANDE-MAJ ${id} ${pourcent(d)}%`, rappel(d))
    }
    case 'liste': {
      const s = opt(argv, 'session')
      const detail = drapeau(argv, 'detail')
      return data.demandes
        .filter(d => !id || id.startsWith('--') || d.id === id)
        .filter(d => !s || (d.session ?? '').startsWith(s) || s.startsWith(d.session ?? '\u0000'))
        .flatMap(d => [
          `${String(pourcent(d)).padStart(3)}%  ${d.id}  ${d.titre}${d.note ? `  — ${d.note}` : ''}`,
          ...(detail ? [...(d.projets ?? []).flatMap(detailler), ...direLiens(d, data.demandes)] : []),
        ])
        .join('\n')
    }
    default:
      throw new Error(`commandes : ${Object.keys(ADMIS).join(', ')}`)
  }
}

// --- La barre : ce dont elle parle, combien elle en dit, ce qu'elle montre ---
// Un petit fichier par conversation, un autre pour toutes, aux mêmes valeurs que hooks/regle.ts (lireAffichage). La barre les relit
// toutes les deux secondes : un réglage demandé en mots se voit aussitôt.
export const PORTEES = ['conversation', 'projet', 'tous']
export const NIVEAUX = ['ligne', 'essentiel', 'tout', 'detail']
export const FONDS = ['transparent', 'plein']
// Les noms lus à l'écran valent aussi : « tableau », « aperçus », « discussions », « agents ».
const NOMS_DES_VUES = { tableau: 'retour', apercus: 'galerie', vitrine: 'galerie', discussions: 'carte', arbre: 'carte', agents: 'equipe' }
export const VUES = ['retour', 'parcours', 'carte', 'galerie', 'liste', 'kanban', 'equipe'] // la première est celle du départ ; « parcours », l'ancien nom, se lit encore
export const BLOCS = ['etapes', 'images', 'impact', 'demandes', 'atoi']
const DIT = {
  portee: { conversation: 'ne parle que de cette conversation', projet: 'parle de cette conversation et de son projet', tous: 'parle de tous les projets' },
  niveau: { ligne: 'sur une ligne', essentiel: "avec l'essentiel", tout: 'avec tout', detail: 'avec tous les détails' },
}
const ID_BARRE = /^(local_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
// Les mêmes hauteurs que les flèches de la barre (doser, hooks/regle.ts) : « l'essentiel » se choisit par son nom.
const HAUTEURS = ['ligne', 'tout', 'detail']
const doser = (niveau, pas) => (niveau === 'essentiel' ? (pas > 0 ? 'tout' : 'ligne') : (HAUTEURS[HAUTEURS.indexOf(niveau) + pas] ?? niveau))
const REGLABLES = ['portee', 'vue', 'fond', 'noms', 'niveau', 'montrer', 'cacher', 'projet', 'suivre', 'depart']

const parmi = (nom, v, choix) => {
  const x = choix.find(c => c === cle(v ?? '').replace(/\s/g, ''))
  if (!x) throw new Error(`--${nom} attend : ${choix.join(', ')}`)
  return x
}

export function afficher(argv, f = FICHIER) {
  const dossier = join(dirname(f), 'affichages')
  const partout = drapeau(argv, 'partout')
  const id = opt(argv, 'conversation') ?? conversation() ?? process.env.CLAUDE_CODE_SESSION_ID ?? ''
  if (!ID_BARRE.test(id) && !partout) throw new Error('CONVERSATION-INCONNUE donner --conversation <id>, ou --partout')
  const general = join(dossier, 'defaut.json')
  const sienne = ID_BARRE.test(id) ? join(dossier, `${id}.json`) : null
  const lu = chemin => {
    try {
      return JSON.parse(readFileSync(chemin, 'utf8')) ?? {}
    } catch {
      return {}
    }
  }
  const ranger = (chemin, a) => {
    if (a.blocs && !Object.keys(a.blocs).length) delete a.blocs
    mkdirSync(dossier, { recursive: true })
    if (Object.keys(a).length) ecrireAtomique(chemin, JSON.stringify(a, null, 1))
    else rmSync(chemin, { force: true })
  }
  const fichier = partout ? general : sienne
  const dessus = partout ? {} : lu(general)
  const a = drapeau(argv, 'depart') ? {} : lu(fichier)
  const changees = { blocs: [] }
  if (opt(argv, 'portee') !== undefined) a.portee = changees.portee = parmi('portee', opt(argv, 'portee'), PORTEES)
  if (opt(argv, 'vue') !== undefined) a.disposition = changees.disposition = parmi('vue', NOMS_DES_VUES[cle(opt(argv, 'vue') ?? '')] ?? opt(argv, 'vue'), VUES)
  if (opt(argv, 'fond') !== undefined) a.fond = changees.fond = parmi('fond', opt(argv, 'fond'), FONDS)
  if (opt(argv, 'noms') !== undefined) {
    a.noms = parmi('noms', opt(argv, 'noms'), ['oui', 'non']) === 'oui'
    changees.noms = true
  }
  const niveau = opt(argv, 'niveau')
  if (niveau !== undefined) {
    const la = a.niveau ?? dessus.niveau ?? 'tout'
    const pas = { moins: -1, plus: 1 }[cle(niveau)]
    a.niveau = changees.niveau = pas ? doser(la, pas) : parmi('niveau', niveau, NIVEAUX)
  }
  for (const [nom, vrai] of [['montrer', true], ['cacher', false]]) {
    for (const mot of (opt(argv, nom) ?? '').split(',').filter(x => x.trim())) {
      const bloc = parmi(nom, mot, BLOCS)
      a.blocs = { ...a.blocs, [bloc]: vrai }
      changees.blocs.push(bloc)
    }
  }
  const projet = opt(argv, 'projet')
  const suivre = opt(argv, 'suivre')
  if (partout && (projet ?? suivre) !== undefined) throw new Error('--projet et --suivre se règlent conversation par conversation')
  if (projet !== undefined) {
    if (cle(projet) === 'rien') delete a.dossier
    else {
      const connu = lire(f).demandes.find(d => d.front && memeProjet(d.front, projet))
      if (!connu) throw new Error(`PROJET-INCONNU ${projet} : aucune demande de ce projet`)
      a.dossier = cle(connu.front).replace(/[\s_-]+/g, ' ')
      // Choisir un projet, c'est vouloir le voir.
      if ((a.portee ?? dessus.portee) === 'conversation') a.portee = 'projet'
    }
  }
  if (suivre !== undefined) {
    const suivie = lire(f).demandes.find(d => d.id === suivre)
    if (suivre === 'rien') delete a.demande
    else if (!suivie) throw new Error(`DEMANDE-INCONNUE ${suivre}`)
    else if (suivie.statut === 'fini' || estArretee(suivie)) throw new Error(`DEMANDE-${suivie.statut === 'fini' ? 'FINIE' : 'ARRETEE'} ${suivre} : plus rien à suivre`)
    else a.demande = suivre
  }
  if (REGLABLES.some(nom => drapeau(argv, nom))) {
    ranger(fichier, a)
    // Réglé partout depuis une conversation qui avait son propre réglage : elle suit, elle aussi.
    if (partout && sienne && existsSync(sienne)) {
      const ici = lu(sienne)
      if (changees.portee) delete ici.portee
      if (changees.niveau) delete ici.niveau
      if (changees.disposition) delete ici.disposition
      if (changees.fond) delete ici.fond
      if (changees.noms) delete ici.noms
      for (const b of changees.blocs) delete ici.blocs?.[b]
      ranger(sienne, drapeau(argv, 'depart') ? {} : ici)
    }
  }
  const vue = a.disposition ?? dessus.disposition ?? VUES[0]
  const caches = BLOCS.filter(b => ({ ...dessus.blocs, ...a.blocs })[b] === false)
  return [
    `AFFICHAGE ${partout ? 'partout' : 'ici'} : la barre ${DIT.portee[a.portee ?? dessus.portee ?? 'projet']}, ${DIT.niveau[a.niveau ?? dessus.niveau ?? 'tout']}`,
    ...(vue === VUES[0] ? [] : [`vue ${vue}`]),
    ...((a.fond ?? dessus.fond) === 'plein' ? ['fond plein'] : []),
    ...((a.noms ?? dessus.noms ?? true) ? [] : ['sans renommer la conversation']),
    ...(caches.length ? [`sans ${caches.join(', ')}`] : []),
    ...(a.dossier ? [`projet ${a.dossier}`] : []),
    ...(a.demande ? [`travail suivi ${a.demande}`] : []),
  ].join(', ')
}

// Avant de partir en arrière-plan : une source absente ou privée se dit tout de suite.
const verifierSource = async source => {
  const { verifier: examiner } = await import('./apercus.mjs')
  for (const s of source.split('|').map(x => x.trim()).filter(Boolean)) examiner(s)
}

// Fabrique l'aperçu hors du verrou, puis le range. Le nom change à chaque fois : le bandeau voit qu'il est neuf.
export async function faireApercu(id, source, nomProjet, f = FICHIER, maintenant = new Date().toISOString()) {
  const d = lire(f).demandes.find(x => x.id === id)
  if (!d) throw new Error(`DEMANDE-INCONNUE ${id}`)
  if (nomProjet !== undefined) trouverProjet(d, nomProjet)
  const { fabriquerTout, effacerApercu, genreDe, DOSSIER } = await import('./apercus.mjs')
  const empreinte = createHash('sha1').update(`${source}|${nomProjet ?? ''}|${maintenant}`).digest('hex').slice(0, 8)
  const base = id.replace(/[^a-z0-9-]+/gi, '-').slice(0, 60)
  const sortie = join(DOSSIER, `${base}-${empreinte}.png`).replace(/\\/g, '/')
  const n = await fabriquerTout(source, sortie)
  const genre = source.includes('|') ? 'images' : { adresse: 'page', page: 'page', video: 'film' }[genreDe(source)] ?? 'images'
  let jetes
  try {
    ;({ jetes } = executer(['ranger-apercu', id, sortie, '--vues', String(n), '--genre', genre, ...(nomProjet === undefined ? [] : ['--projet', nomProjet])], f, maintenant))
  } catch (e) {
    effacerApercu(sortie)
    throw e
  }
  // On n'efface que nos propres aperçus, jamais un fichier de travail.
  for (const a of jetes) if (a !== sortie && resolve(dirname(a)) === resolve(DOSSIER)) effacerApercu(a)
  return `APERCU-RANGE ${nomProjet ?? id} (${n} ${n > 1 ? 'vues' : 'vue'})`
}

// Une version antérieure et son image.
export async function faireVersion(argv, f = FICHIER, maintenant = new Date().toISOString()) {
  const [, id, ...reste] = argv
  const source = opt(reste, 'image')
  if (source === undefined) return executer(argv, f, maintenant).message
  const { fabriquerTout, effacerApercu, DOSSIER } = await import('./apercus.mjs')
  const empreinte = createHash('sha1').update(`version|${source}|${reste[0]}|${maintenant}`).digest('hex').slice(0, 8)
  const sortie = join(DOSSIER, `${id.replace(/[^a-z0-9-]+/gi, '-').slice(0, 60)}-${empreinte}.png`).replace(/\\/g, '/')
  await fabriquerTout(source, sortie)
  const place = argv.indexOf('--image') + 1
  const { message, jetes } = executer(argv.with(place, sortie), f, maintenant)
  for (const a of jetes) if (resolve(dirname(a)) === resolve(DOSSIER)) effacerApercu(a)
  return message
}

// Un projet qui a un lien mais pas d'image, ou qui vient de passer un cap, se photographie tout seul. La conversation n'attend pas.
const MONTRABLE = /^https?:\/\/(?!claude\.ai\/|[^/]*\bgoogle\.com\/|github\.com\/)|\.(html?|png|jpe?g|webp|mp4|mov|webm)$/i
const UNE_HEURE = 3600_000
export const aPhotographier = (avant, p, maintenant = Date.now()) => {
  if (!p?.lien || !MONTRABLE.test(p.lien)) return false
  if (avant && avant.etat !== p.etat && ['developpe', 'deploye', 'fait'].includes(p.etat) && /^https?:|\.html?$/i.test(p.lien)) return true
  // Déjà demandée pour ce lien il y a moins d'une heure : elle est en route, ou vient de rater.
  return !p.apercu && !(p.photo?.lien === p.lien && maintenant - Date.parse(p.photo.le) < UNE_HEURE)
}

const enFond = f => f === FICHIER && process.env.APERCUS_AUTO !== 'non'
const lancer = (id, source, nomProjet) => {
  const ou = nomProjet === undefined ? [] : ['--projet', nomProjet]
  spawn(process.execPath, [fileURLToPath(import.meta.url), 'apercu', id, source, ...ou, '--seul'], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  return "APERCU en route : ses vues arrivent toutes seules dans le bandeau"
}

// Lancé seul en arrière-plan : un PC chargé fait parfois rater une photo, elle se reprend une fois ; ensuite on le note.
const REPRISE = Number(process.env.APERCUS_REPRISE_MS ?? 20_000)
const photographierSeul = async (id, source, nomProjet, f) => {
  for (let essai = 1; ; essai++) {
    try {
      return await faireApercu(id, source, nomProjet, f)
    } catch (e) {
      if (essai === 2) {
        executer(['photo', id, source, ...(nomProjet === undefined ? [] : ['--projet', nomProjet]), '--ratee', e.message.split('\n')[0].slice(0, 200)], f)
        throw e
      }
      await new Promise(ok => setTimeout(ok, REPRISE))
    }
  }
}

export async function commander(argv, f = FICHIER) {
  const [cmd, id, ...reste] = argv
  verifier(argv)
  if (cmd === 'affichage') return afficher(argv.slice(1), f)
  if (cmd === 'version') return faireVersion(argv, f)
  if (cmd === 'apercu') {
    if (!id || !reste[0]) throw new Error('usage: apercu <id> <image, vidéo, page .html ou adresse web> [--projet "nom"]')
    const nomProjet = opt(reste, 'projet')
    if (drapeau(reste, 'seul')) return photographierSeul(id, reste[0], nomProjet, f)
    if (drapeau(reste, 'attendre') || !enFond(f)) return faireApercu(id, reste[0], nomProjet, f)
    await verifierSource(reste[0])
    executer(['photo', id, reste[0], ...(nomProjet === undefined ? [] : ['--projet', nomProjet])], f)
    return lancer(id, reste[0], nomProjet)
  }
  const projet = () => (cmd === 'projet' && reste[0] ? lire(f).demandes.find(d => d.id === id)?.projets?.find(p => [reste[0], opt(reste, 'renommer') ?? reste[0]].some(n => cle(n) === cle(p.nom))) : undefined)
  const avant = projet()
  const sortie = executer(argv, f)
  if (cmd === 'projet' && drapeau(reste, 'retirer')) {
    // Le projet parti, ses images n'ont plus de raison d'être (les nôtres seulement).
    const { effacerApercu, DOSSIER } = await import('./apercus.mjs')
    for (const a of [avant?.apercu, ...(avant?.versions ?? []).map(v => v.apercu)]) if (a && resolve(dirname(a)) === resolve(DOSSIER)) effacerApercu(a)
    return sortie
  }
  if (cmd !== 'projet') return sortie
  const source = opt(reste, 'apercu')
  const p = projet()
  if (source === undefined) {
    if (!enFond(f) || !aPhotographier(avant, p)) return sortie
    executer(['photo', id, p.lien, '--projet', p.nom], f)
    return `${sortie}\n${lancer(id, p.lien, p.nom)}`
  }
  // Le projet est déjà rangé : un aperçu impossible se signale sans défaire le reste.
  try {
    if (drapeau(reste, 'attendre') || !enFond(f)) return `${sortie}\n${await faireApercu(id, source, p.nom, f)}`
    await verifierSource(source)
  } catch (e) {
    throw new Error(`${sortie}\n${e.message}`)
  }
  executer(['photo', id, source, '--projet', p.nom], f)
  return `${sortie}\n${lancer(id, source, p.nom)}`
}

if (estLance(import.meta.url)) {
  mkdirSync(dirname(FICHIER), { recursive: true })
  try {
    console.log(await commander(process.argv.slice(2)))
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
