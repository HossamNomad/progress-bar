#!/usr/bin/env node
// Les équipes d'agents d'une conversation : qui a été lancé, avec quelle mission, ce que chacun a fait, regardé et rendu.
//   node equipe.mjs equipe <id de session> [autres ids de la même conversation…]            → une ligne de JSON
//   node equipe.mjs equipe <id de session> [autres ids…] --garder                           (le range aussi dans equipes/<id>.json)
//   node equipe.mjs equipe <id de session> --sans-vues                                      (plus rapide : pas d'image)
// Lecture seule sur les journaux de Claude Code ; n'écrit que dans equipes/ et equipes/vues/.
// Un journal d'agent pèse jusqu'à 75 Mo : on retient jusqu'où il a été lu, et un agent fini n'est jamais relu.
import fs from 'node:fs'
import path from 'node:path'
import { decliner, fichiersDe } from './apercus.mjs'
import { CONFIG, DONNEES, estLance } from './lieu.mjs'

// The language of the words this file writes; what an agent wrote stays in its own.
const EN = process.env.PROGRESS_BAR_LANGUAGE === 'en'
const dit = (fr, en) => (EN ? en : fr)
const cite = t => dit(`« ${t} »`, `“${t}”`)
const titrer = (fr, en, t) => `${dit(`${fr} :`, `${en}:`)} ${t}`
const PROJETS = process.env.PROJETS_DOSSIER ?? path.join(CONFIG, 'projects')
const EQUIPES = process.env.EQUIPES_DOSSIER ?? path.join(DONNEES, 'equipes')
const TRENTE_JOURS = 30 * 24 * 3600 * 1000

// Au-delà, les équipes sont seulement comptées : on regarde les dernières, pas les archives.
export const EQUIPES_MAX = 8
const DERNIERES_MAX = 6
const FICHIERS_MAX = 5
const VUES_MAX = 3
const MORCEAU = 8 * 1024 * 1024
// Ce que la barre attend au plus ; le reste se lit au passage suivant (« suite »).
const PATIENCE = 6000
// Une commande longue n'écrit rien pendant dix minutes : avant vingt, un agent muet est encore au travail.
const MUET = 20 * 60 * 1000
// Deux agents partis à moins de quatre minutes l'un de l'autre font partie du même envoi.
const MEME_ENVOI = 4 * 60 * 1000

export const ID_SUR = /^[0-9a-z-]{8,64}$/i

const lireJson = (f, defaut) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'))
  } catch {
    return defaut
  }
}
const lister = d => {
  try {
    return fs.readdirSync(d)
  } catch {
    return []
  }
}
const etatFichier = f => {
  try {
    return fs.statSync(f)
  } catch {
    return null
  }
}
const droit = p => p.replace(/\\/g, '/')

// ── les mots ────────────────────────────────────────────────────────────────────────────────────────────────────────

const uneLigne = t => String(t ?? '').replace(/\s+/g, ' ').trim()
const majuscule = t => (t ? t[0].toLocaleUpperCase('fr') + t.slice(1) : t)

// Coupe entre deux mots, jamais au milieu ; les points de suspension disent qu'il en manque.
export function couper(texte, max) {
  const t = uneLigne(texte)
  if (t.length <= max) return t
  const coupe = t.slice(0, max - 1)
  const mot = coupe.lastIndexOf(' ')
  return `${(mot > max * 0.6 ? coupe.slice(0, mot) : coupe).replace(/[\s,;:.(«–—-]+$/, '')}…`
}

const sansMarques = t =>
  String(t ?? '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*`]{1,3}(?=\S)|(?<=\S)[*`]{1,3}|(?<!\S)_{1,3}(?=\S)|(?<=\S)_{1,3}(?!\S)/g, '')
    .replace(/^\s{0,3}(#{1,6}|>|[-•*]|\d+[.)])\s+/, '')
    .trim()

const LIES = /(?<!\p{L})(?:oeil|[cs]oeur|oeuvre|noeud|voeu|boeuf|oeuf)(?=[sx]?(?!\p{L}))/giu
const lier = t => EN ? t : t.replace(LIES, mot => mot.replace('oe', 'œ').replace('Oe', 'Œ').replace('OE', 'Œ'))

// « creuser:attente » dans la phase « Creuser » se lit « Attente », ailleurs « Creuser : attente » ; « oeil-de-studio » se lit « Œil de studio ».
export function nomDAgent(etiquette, phase = '') {
  let t = uneLigne(etiquette)
  const deux = /^([^:]{2,24}?)\s*:\s*(\S.*)$/.exec(t)
  const nu = s => s.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase()
  if (deux && phase && nu(phase).startsWith(nu(deux[1]).slice(0, 5))) t = deux[2]
  if (/^\d{1,2}$/.test(t)) t = `${phase || 'Agent'} ${t}`
  if (!/\s/.test(t)) t = t.replace(/[-_]+/g, ' ')
  return majuscule(lier(t.replace(/^(\p{L}[^:]*?)\s*:\s*(?=\p{L})/u, dit('$1 : ', '$1: '))))
}

// Un script écrit souvent « echecs » sans accent ; la consigne, elle, dit « échecs » : on reprend le mot de la consigne.
const COURANTS = { pieges: 'pièges', references: 'références', reference: 'référence', donnees: 'données', idees: 'idées', details: 'détails', detail: 'détail', securite: 'sécurité', qualite: 'qualité', verification: 'vérification', synthese: 'synthèse', decor: 'décor', modeles: 'modèles', videos: 'vidéos', echecs: 'échecs', acces: 'accès', methode: 'méthode', strategie: 'stratégie', reglages: 'réglages', etapes: 'étapes', etat: 'état', couts: 'coûts', durees: 'durées', durabilite: 'durabilité', lisibilite: 'lisibilité', fidelite: 'fidélité', verite: 'vérité', cles: 'clés' }
export function reaccentuer(nom, consigne) {
  if (EN || /[À-ÿ]/.test(nom)) return nom
  const nu = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const accentues = new Map()
  for (const m of (consigne ?? '').toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []) if (/[à-ÿ]/.test(m) && !accentues.has(nu(m))) accentues.set(nu(m), m)
  return majuscule(nom.replace(/[A-Za-z]{4,}/g, mot => accentues.get(mot.toLowerCase()) ?? COURANTS[mot.toLowerCase()] ?? mot))
}

const MODELES = /^claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?:-|$)/
export const nomDeModele = m => {
  const [, famille, grand, petit] = MODELES.exec(m ?? '') ?? []
  return famille ? `${majuscule(famille)} ${grand}${petit ? `.${petit}` : ''}` : null
}

// ── la mission ──────────────────────────────────────────────────────────────────────────────────────────────────────

// Ce que Claude Code écrit avant la consigne : pour une étape d'équipe, pour une copie de la conversation.
const CADRE = 'The computed task text follows:'
const COPIE = '</fork-boilerplate>'
const sansCadre = t => {
  const apres = [CADRE, COPIE].reduce((reste, borne) => (reste.includes(borne) ? reste.slice(reste.lastIndexOf(borne) + borne.length) : reste), t)
  return apres.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/^\s*Your directive:\s*/, '').replace(/^ {2}/gm, '').trim()
}

// Le début d'un journal suffit : la consigne est la première chose écrite.
const TETE = 96 * 1024
const TETE_MAX = 3 * 1024 * 1024
function debutDe(fichier, combien = TETE) {
  try {
    const f = fs.openSync(fichier, 'r')
    try {
      const b = Buffer.alloc(combien)
      return b.toString('utf8', 0, fs.readSync(f, b, 0, combien, 0))
    } finally {
      fs.closeSync(f)
    }
  } catch {
    return null
  }
}
export function consigneDe(fichier, combien = TETE) {
  const texte = debutDe(fichier, combien)
  if (texte === null) return null
  let premiere = null
  for (const ligne of texte.split('\n')) {
    let o
    try {
      o = JSON.parse(ligne)
    } catch {
      continue
    }
    if (o.type !== 'user') continue
    const c = o.message?.content
    const t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter(b => b.type === 'text').map(b => b.text).join('\n') : ''
    if (t.includes(CADRE)) return sansCadre(t)
    // Une équipe à étapes commence par rappeler la demande ; sa vraie consigne vient au message suivant.
    if (premiere === null && t && !t.startsWith('[Workflow harness')) premiere = t
  }
  if (premiere !== null) return sansCadre(premiere)
  // Une consigne qui porte tout un dossier dépasse cette tête : sa ligne n'est pas finie, on en relit plus.
  return combien < TETE_MAX && Buffer.byteLength(texte) >= combien ? consigneDe(fichier, combien * 8) : null
}

const BUT = /(?:^|\n)[ \t]*(?:#+ )?\**(?:TON |TA |LE |LA |VOTRE )?(?:BUT|OBJECTIFS?|MISSION|T[ÂA]CHE|TRAVAIL|ANGLE|LOT|SUJET|P[ÉE]RIM[ÈE]TRE|QUESTIONS?|DEMANDE|GOAL|TASK|YOUR TASK)\b[^\n.:]{0,24}(?:[.:—–-]+\**[ \t]*|\**[ \t]*(?=\n))/i
// Ce qui règle la conduite de l'agent (sa langue, ses interdits) ne dit pas ce qu'il cherche.
const CONDUITE =
  /^(tu es (un|une|le|la) \S+( \S+)?[.,]?$|you are (an?|the) \S+( \S+)?[.,]?$|respond\b|reply\b|answer in |don['’]t |always |rules?\b|guidelines?\b|working directory\b|tu es une copie|tu ne |tu n['’]|ne |n['’]|r[ée]ponds|travaille en |lecture seule|read[- ]only|do not|never |you must not|jamais|commandes courtes|contexte\b[^.]{0,3}$|(ton |ta |le |la )?(dossier|atelier|brief|racine|fichiers?)\b|lis\b|lisez\b|puis,? (lis|dans|regarde|ouvre)\b|utilise\b|charge\b|ta copie\b|chaque commande|r[èe]gles?\b|personne ne t['’]|o[ùu] tu [ée]cris|note\s*:|r[ée]f[ée]rences? vis[ée]e|today is\b|vise moins|ouvre ta propre\b|\S*[\\/]\S*\.\w{2,4}\b)|\b(n['’]y touche|ne touche(s)? (à|pas|ni)|tu ne les touches|n['’]ouvre rien)\b/i
// À partir de là, on ne parle plus de ce qu'il cherche mais de la façon de s'y prendre.
// Une adresse, une commande, une branche ou une liste de fichiers guident l'agent ; à qui suit son travail, elles ne disent rien.
const COULISSE = /\blocalhost\b|\b127\.0\.0\.1\b|:\d{4,5}\b|\bfile:\/\/|\bgit (?:diff|status|log|show|add)\b|\bgh api\b|\bworktrees?\b|\bclaude\/[\w-]+|(?<![\w-])[a-z]{4,}-[a-z]{4,}-[0-9a-f]{6}\b|\b(?:node|npm|npx|python3?|bash|cd) (?:--?\w|[\w./-]+ &&)|&&|\w+ = \S+\.\w{2,4}\b/
const UN_FICHIER = /(?<![\w/])[\w-][\w.-]*\.(?:mjs|cjs|jsx?|tsx?|py|jsonl?|md|html|css|png|jpe?g|webp|mp4)\b/gi
const deCoulisse = p => COULISSE.test(p) || (p.match(UN_FICHIER) ?? []).join(' ').length > p.length * 0.25
// « Elle sert de modèle… » ne se comprend plus quand la phrase d'avant est partie.
const REPREND = /^(?:il|elle|ils|elles|c['’]est|ceci|cela|celui-ci|celle-ci|it|they|this is|these are)\s/i
// La phrase où la demande se dit d'elle-même.
const DEMANDE = /^(?:il faut (?:savoir|trouver|dire|v[ée]rifier|d[ée]cider|comprendre)|on veut|ta (?:seule )?(?:vraie )?question|find out|we (?:want|need) to|your (?:only )?question)\b/i
const PREFIXE = /^(?:(?:ton|ta|tes|votre|vos)\s[\p{L}'’ -]{3,24}|livrable[^:]{0,30}|contexte[^:]{0,24})\s?:\s+(?=\S)/iu
const EN_ANGLAIS = /\b(?:the|and|you|your|with|this|that|from|are|is|of|to|for|each|must|it)\b/gi
const EN_FRANCAIS = /\b(?:le|la|les|des|du|une|un|est|et|pour|dans|que|qui|sur|pas|de|au|aux|ta|ton)\b/gi
const combienDe = (t, motif) => (t.match(motif) ?? []).length
const enAnglais = t => combienDe(t, EN_ANGLAIS) > Math.max(2, combienDe(t, EN_FRANCAIS))
const RAPPELS = /^(rappels?|reminders?|constraints?|guidelines?|where to look|output|expected output|contraintes?|r[èe]gles?|interdits?|garde-fous?|o[ùu] regarder|o[ùu] sont|rendu attendu|format)\b/i
const EN_DONNEES = /^\s*[[{]["{[]/
const TROP_COURT = 28
// Un titre en capitales ouvre une autre partie : où chercher, comment répondre. La mission s'arrête avant.
const TITRE = /\n[ \t]*(?:#{1,4} \S|\**[A-ZÀ-Ý][A-ZÀ-Ý’']{1,}(?:[ -]+[A-ZÀ-Ý’'0-9]{1,}){1,6}\b|\**[A-ZÀ-Ý]{4,}\**[ \t]*[:.—–(-])/
const TU_ES = /^(?:tu es|you are) [^.:;!?«]{2,70}[:.]\s+(?=\S)/i
// « Angle ATTENTE (prompts 2 et 3). » ou « LE RENDU ET LA COMPRÉHENSION. » redit le nom de l'agent, déjà écrit au-dessus.
const INTITULE = /^(?:(?:[Aa]ngle|[Ll]ot|[Vv]olet|[Pp]artie)\s[^.:;!?«]{2,60}|[A-ZÀ-Ý][A-ZÀ-Ý '’,-]{8,90})[.:]\s+(?=\S{2})/
const ADRESSE = /https?:\/\/([^\s/"'»)`,;]+)[^\s"'»)`,;]*/g
// Un chemin entier ne se lit pas : son dernier nom suffit. Un dossier a parfois une espace dans son nom : le chemin continue
// tant que la suite a encore des barres, et que ce qui précède n'est pas déjà un fichier.
const CHEMIN = /(?:(?<![A-Za-z])[A-Za-z]:[\\/]|~\/|\/(?:home|Users|tmp)\/)[^\s"'»)`,;]+(?:(?<!\.\w{1,5}) [^\s"'»)`,;\\/]*[\\/][^\s"'»)`,;]*)*/g
const cheminsCourts = s => s.replace(ADRESSE, (_, hote) => hote.replace(/^www\./, '').replace(/[.:]+$/, '')).replace(CHEMIN, p => { const nu = p.replace(/[\\/.:]+$/, ''); return nu.split(/[\\/]/).pop() || nu })
const enPhrases = s => s.split(/(?<=[.!?…])\s+(?=[A-ZÉÈÀÂÇ«"(0-9])/)

export function missionDe(consigne, max = 420) {
  if (!consigne) return null
  const trouve = BUT.exec(consigne)
  // Une consigne qui commence par ce qu'elle veut n'attend pas sa liste de questions pour le dire.
  const tete = enPhrases(uneLigne(consigne.slice(0, 600)))[0] ?? ''
  const but = trouve && /questions/i.test(trouve[0]) && tete.length >= TROP_COURT && !CONDUITE.test(tete) && !/^tu es /i.test(tete) ? null : trouve
  let reste = but ? consigne.slice(but.index + but[0].length) : consigne
  let faute = null
  // La première partie qui dit autre chose que des règles de conduite.
  for (let tour = 0; tour < 4 && reste.trim(); tour++) {
    const titre = reste.slice(TROP_COURT).search(TITRE)
    const texte = titre < 0 ? reste : reste.slice(0, titre + TROP_COURT)
    const lignes = texte.slice(0, 6000).split('\n').filter(l => !EN_DONNEES.test(l)).map(sansMarques)
    // Une ligne sans point final reste une phrase à elle seule.
    const phrases = lignes.flatMap(l => enPhrases(uneLigne(cheminsCourts(l)))).filter(Boolean)
    faute ??= phrases
    const rappel = phrases.findIndex(p => RAPPELS.test(p))
    const siens = (rappel > 0 ? phrases.slice(0, rappel) : phrases).filter(p => !CONDUITE.test(p))
    const claires = siens.filter(p => !deCoulisse(p))
    // La première a disparu : la suite ne commence pas par un « elle » qui la reprend.
    const depuis = claires[0] !== siens[0] ? Math.max(0, claires.findIndex(p => !REPREND.test(p))) : 0
    const utiles = claires.slice(depuis)
    const debut = but && !tour ? 0 : utiles.findIndex(p => p.length >= TROP_COURT)
    if (utiles.length && debut >= 0) {
      const dite = utiles.slice(debut).join(' ').replace(PREFIXE, '').replace(TU_ES, '')
      const nue = dite.replace(INTITULE, '')
      return majuscule(couper(nue.length >= TROP_COURT ? nue : dite, max)) || null
    }
    if (titre < 0) break
    reste = reste.slice(titre + TROP_COURT).replace(/^\s*(?:#{1,4} )?\**[A-ZÀ-Ý][A-ZÀ-Ý’' -]{3,}\**[ \t]*[:.—–-]*\s*/, '')
  }
  return majuscule(couper((faute ?? []).filter(p => !deCoulisse(p) && !CONDUITE.test(p)).join(' '), max)) || null
}

// Dans une équipe, le début des consignes est commun : la mission d'un agent est ce que ses voisins n'ont pas. Quand toute
// une étape reçoit la même consigne (deux sceptiques), sa mission est ce que les autres étapes n'ont pas.
// Deux phrases qui ne diffèrent que par un chemin, un chiffre ou la lettre d'un atelier sont la même phrase.
const phrasesDe = t => t.split('\n').filter(l => !EN_DONNEES.test(l)).flatMap(l => enPhrases(uneLigne(l))).filter(p => p.length > 3)
const pareille = p => p.replace(/\S*[\\/]\S*/g, '').replace(/«\s*\S{1,2}\s*»/g, '').toLowerCase().replace(/[^a-zà-ÿ]+/g, ' ').trim()
const siennes = (consigne, autres) => {
  const communes = new Map()
  for (const a of autres) for (const p of new Set(phrasesDe(a).map(pareille))) communes.set(p, (communes.get(p) ?? 0) + 1)
  return phrasesDe(consigne).filter(p => (communes.get(pareille(p)) ?? 0) < autres.length / 2).join('\n')
}
// Une consigne en anglais n'aide que si le nom ne dit pas déjà tout : on en garde alors la première phrase.
const lisible = (mission, nom) => {
  if (EN || !mission || !enAnglais(mission)) return mission
  return uneLigne(nom).split(' ').length >= 3 ? null : couper(enPhrases(mission)[0], 160)
}
export function missionPropre(consigne, voisins, ailleurs = [], nom = '') {
  if (!consigne) return null
  let redite = false
  for (const autres of [voisins, ailleurs]) {
    if (!autres.length) continue
    const propre = missionDe(siennes(consigne, autres))
    if (!propre || /:$/.test(propre)) continue
    if (propre.length >= TROP_COURT && !reditLeNom(propre, nom)) return lisible(propre, nom)
    redite = true
  }
  // Sa part (« Hôtels de Paris ») est déjà dans son nom : ce qu'on lui demande d'en faire est écrit pour tous.
  const demande = redite ? consigne.slice(0, 6000).split('\n').flatMap(l => enPhrases(uneLigne(cheminsCourts(sansMarques(l))))).find(p => DEMANDE.test(p) && p.length >= TROP_COURT && !deCoulisse(p)) : null
  return demande ? majuscule(couper(demande, 420)) : lisible(missionDe(consigne), nom)
}

// ── ce qu'il a fait ─────────────────────────────────────────────────────────────────────────────────────────────────

const EST_IMAGE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i
const nomFichier = p => path.basename(String(p ?? '').replace(/\\/g, '/'))
const domaine = url => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return couper(url, 40)
  }
}
// Ces outils servent à s'organiser : les citer ne dirait rien de ce qui avance.
const COULISSES = /^(ToolSearch|TodoWrite|TaskCreate|TaskUpdate|TaskList|TaskGet|TaskOutput|StructuredOutput|SubagentHandback|ListMcpResources\w*|mcp__ccd_turn__\w+)$/

const VERSIONS = [
  [/^diff$/, dit('Comparé les versions', 'Compared versions')],
  [/^(log|show|blame|reflog)$/, dit('Relu l’historique', 'Read the history')],
  [/^(status|ls-files)$/, dit('Relevé les changements', 'Checked the changes')],
  [/^(add|commit|stash)$/, dit('Enregistré une version', 'Saved a version')],
  [/^push$/, dit('Envoyé le code', 'Pushed the code')],
  [/^(clone|fetch|pull)$/, dit('Récupéré le code', 'Fetched the code')],
]
// Une commande sans description se dit par son geste : le programme lancé, le fichier lu, la page appelée.
export function direCommande(commande) {
  const lignes = String(commande ?? '').split(/\n|&&|;/).map(l => l.trim())
  const utile = lignes.find(l => l && !/^(cd|export|set|source|\.|sleep|true|echo|printf|mkdir|break|continue|exit|return|wait|read|local|trap|[A-Za-z_]\w*=|\$\w+\s*=|#|\$env:|for |while |if |do\b|done\b|then\b|else\b|fi\b|esac\b|\(|\{|\})/.test(l)) ?? lignes.find(l => l && !/^(cd|export|#)/.test(l)) ?? ''
  const mots = utile.replace(/^(rtk|timeout \d+\w?|sudo|time|command|env)\s+/, '').replace(/^(rtk|timeout \d+\w?)\s+/, '').split(/\s+/)
  const programme = nomFichier(mots[0].replace(/^["'(&]+|["')]+$/g, '')).replace(/\.exe$/i, '')
  const cible = mots.slice(1).map(m => m.replace(/^["']|["';,]+$/g, '')).find(m => /[\\/.]\w/.test(m) && !m.startsWith('-') && !/^\d/.test(m))
  const visee = cible && !/[*$<>|{}]/.test(nomFichier(cible)) ? couper(nomFichier(cible), 44) : null
  if (/^(node|python3?|py|bash|sh|npx|npm|pnpm|deno|bun|pwsh|powershell)$/i.test(programme)) return ['commande', visee ? titrer('Lancé', 'Ran', visee) : dit('Lancé un programme', 'Ran a program')]
  if (/^(cat|head|tail|sed|awk|less|type|Get-Content|jq|wc)$/i.test(programme)) return ['lu', visee ? titrer('Lu', 'Read', visee) : dit('Lu un fichier', 'Read a file')]
  if (/^(grep|rg|egrep|findstr|Select-String)$/i.test(programme)) return ['cherche', visee ? titrer('Cherché dans', 'Searched', visee) : dit('Cherché dans les fichiers', 'Searched the files')]
  if (/^(ls|dir|find|tree|stat|du|Get-ChildItem|Test-Path)$/i.test(programme)) return ['cherche', dit('Parcouru un dossier', 'Browsed a folder')]
  if (/^(curl|wget|Invoke-WebRequest|iwr)$/i.test(programme)) {
    const url = /https?:\/\/[^\s"']+/.exec(utile)?.[0]
    return ['web', url ? titrer('Ouvert', 'Opened', domaine(url)) : dit('Appelé une adresse', 'Called an address')]
  }
  if (/^(ffmpeg|ffprobe|magick)$/i.test(programme)) return ['commande', visee ? titrer('Traité', 'Processed', visee) : dit('Traité un média', 'Processed a media file')]
  if (/^(cp|mv|rm|touch|Copy-Item|Move-Item|Remove-Item|New-Item)$/i.test(programme)) return ['commande', visee ? titrer('Rangé', 'Filed', visee) : dit('Rangé des fichiers', 'Filed some files')]
  if (/^(Get|Measure|Select|Resolve|Test)-\w+$/i.test(programme)) return ['lu', dit('Vérifié l’état du PC', 'Checked the computer')]
  if (/^gh$/i.test(programme)) return ['web', dit('Consulté GitHub', 'Checked GitHub')]
  if (/^git$/i.test(programme)) return ['commande', VERSIONS.find(([motif]) => motif.test(mots.slice(1).find(m => /^[a-z]/.test(m)) ?? ''))?.[1] ?? dit('Suivi les versions', 'Tracked versions')]
  return ['commande', dit('Lancé une commande', 'Ran a command')]
}

// Un service connecté se nomme comme la personne le connaît ; un identifiant de connecteur ne lui dirait rien.
const SERVICES = [
  [/browser|chrome|devtools/i, dit('le navigateur', 'the browser')],
  [/scheduled/i, dit('les tâches planifiées', 'scheduled tasks')],
  [/ccd_session|session_mgmt|sidebar/i, dit('les conversations', 'the conversations')],
  [/artifact/i, dit('les pages publiées', 'the published pages')],
  [/computer-use/i, dit('l’écran', 'the screen')],
  [/memory|claude-mem/i, dit('la mémoire', 'the memory')],
  [/terminal/i, dit('le terminal', 'the terminal')],
]
const direService = serveur => {
  const connu = SERVICES.find(([r]) => r.test(serveur))
  if (connu) return connu[1]
  if (/^[0-9a-f]{8}-/i.test(serveur)) return dit('un service connecté', 'a connected service')
  return majuscule(serveur.replace(/^plugin_[^_]+_/, '').replace(/[_-]+/g, ' ').slice(0, 24).trim())
}
const AGIT = /^(create|update|write|add|send|publish|deploy|apply|execute|delete|set|upload|import|generate|edit|move|rename|run|start)/i

// Un motif de recherche est du code : on dit alors où l'agent a cherché.
const EST_CODE = /[|\\[\](){}*+^$]/
const direRecherche = ({ pattern, path: ou }) => {
  if (!EST_CODE.test(pattern ?? '')) return titrer('Cherché', 'Searched', cite(couper(pattern, 44)))
  const lieu = nomFichier(ou).replace(/^\.+$/, '')
  return lieu ? titrer('Cherché dans', 'Searched', lieu) : dit('Cherché dans les fichiers', 'Searched the files')
}

// Une action dite simplement, et la famille qui la compte.
export function direAction(nom, input = {}) {
  if (COULISSES.test(nom)) return null
  const i = input ?? {}
  const outil = nom.replace(/^mcp__/, '')
  switch (nom) {
    case 'Read':
      return EST_IMAGE.test(i.file_path ?? '') ? ['regarde', titrer('Regardé', 'Looked at', nomFichier(i.file_path))] : ['lu', titrer('Lu', 'Read', nomFichier(i.file_path))]
    case 'Grep':
    case 'Glob':
      return ['cherche', direRecherche(i)]
    case 'Write':
      return ['ecrit', titrer('Écrit', 'Wrote', nomFichier(i.file_path))]
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return ['ecrit', titrer('Modifié', 'Edited', nomFichier(i.file_path ?? i.notebook_path))]
    case 'Bash':
    case 'PowerShell':
      return i.description ? ['commande', majuscule(couper(i.description, 90))] : direCommande(i.command)
    case 'WebSearch':
      return ['web', titrer('Cherché sur le web', 'Searched the web', cite(couper(i.query, 60)))]
    case 'WebFetch':
      return ['web', titrer('Ouvert', 'Opened', domaine(i.url))]
    case 'Skill':
      return ['autre', titrer('Compétence', 'Skill', i.skill ?? '')]
    case 'Agent':
    case 'Task':
      return ['agent', titrer('Lancé un agent', 'Started an agent', couper(i.description, 60))]
    default:
  }
  if (i.url && /navigate|new_page|preview_start|tabs_create|web_fetch/i.test(nom)) return ['web', titrer('Ouvert', 'Opened', domaine(i.url))]
  if (/screenshot|zoom|take_snapshot/i.test(nom) || /^(screenshot|zoom)$/.test(i.action ?? '')) return ['regarde', dit('Photographié l’écran', 'Took a screenshot')]
  if (/search|find|recall/i.test(nom)) return ['cherche', titrer('Cherché', 'Searched', cite(couper(i.query ?? i.prompt ?? i.building ?? outil.split('__').pop().replace(/_/g, ' '), 60)))]
  if (/click|type_text|fill|hover|press_key|scroll|computer|evaluate|javascript|resize|browser_batch/i.test(nom)) return ['page', dit('Essayé la page', 'Tried the page')]
  const [serveur, geste] = outil.split('__')
  if (!geste) return ['autre', majuscule(outil)]
  return ['autre', `${AGIT.test(geste) ? dit('Agi avec', 'Used') : dit('Consulté', 'Checked')} ${direService(serveur)}`]
}

// ── ce qu'il a rendu ────────────────────────────────────────────────────────────────────────────────────────────────

const NOTE = /(?:note|ensemble|moyenne|score|overall|rating|average)[^.\n]{0,30}?(\d{1,3}(?:[.,]\d+)?)\s*(?:\/|sur|out of)\s*(100|20|10)\b/i
// « Moyenne : (6,5 + 8 + 7) ÷ 3 = 7,2/10 » : la note est après le calcul.
const NOTE_CALCULEE = /(?:note|ensemble|moyenne|score|overall|rating|average)[^\n=]{0,90}=\s*(\d{1,3}(?:[.,]\d+)?)\s*(?:\/|sur|out of)\s*(100|20|10)\b/i
const A_PASSER = /^(sources?|urls?|limites?|grille|sauf indication|s =|dossier|r[ée]sultats? par|report on|t[âa]che|scope|p[ée]rim[èe]tre|port[ée]e|fichiers?|[\w-]+\.(tsx?|m?js|py|md|html|css|json))\b/i
// Une limite annoncée d'emblée dit ce qu'il n'a pas regardé, pas ce qu'il a trouvé.
const LIMITE = /^(?:limites?|port[ée]e|p[ée]rim[èe]tre|scope)\s*:/i
const RENVOIE = /^(?:une? seule?|aucune?|l['’]une?|ils?|elles?|tous|toutes|all|both|none|neither|they|it)\s/i
// Le « Mais » qui suit un « Oui » fait partie de la réponse.
const RESERVE = /^(?:mais|non|sauf|cependant|toutefois|en revanche|par contre|but|however|except)\b/i
// Ce qui dit où l'on en est, même dans un titre ou derrière « Tâche : ».
const ABOUTI = /bloquant|pas encore|montrable|\baucun|\bfini|termin[ée]|\bpr[êe]te?s?\b|corriger|[ée]chou|r[ée]ussi|valid[ée]|livr[ée]|\bblocking|\bnot yet|\bfixed\b|\bshipped\b|\bno (?:issues?|problems?|defects?)\b|\bfaite?s?\b|\bdone\b|\bready\b|\bpass(?:es|ed)\b|\bfail|commit[ée]/i
// Comment il s'y est pris, ou l'annonce de ce qui suit : pas encore ce qu'il a trouvé.
const PREAMBULE = /^(?:i(?:['’]ve| have)? (?:also |then |first )?(?:read|checked|looked|reviewed|opened|went through|examined|tested|ran)\b|this report|facts from|quotes are|environ \d+ (?:essais|passages|contr[ôo]les)|answers? (?:from|to)|here (?:are|is)|voici|j['’]ai (?:aussi |ensuite |d['’]abord )?(?:relev|jou[ée]|lu\b|ouvert|regard|parcouru|essay|test[ée]|mesur|rejou)|je (?:rends|reprends|r[ée]ponds)|le rapport est|tout est (?:dans|not[ée])|rapport\b)/i
const RESUME = /(?:^|[^\p{L}])(?:en bref|short version|en r[ée]sum[ée]|r[ée]sum[ée]|verdict|conclusion|summary|in short|tl;?dr|answer|r[ée]ponse|r[ée]sultats?|results?|bottom line)\s*[.:]\s*(?=\S)/iu
// « Trois défauts bloquants » : un titre qui compte ce qu'il a trouvé est déjà la réponse.
const COMPTE = /^(?:\d+|one|two|three|four|five|seven|eight|nine|ten|no|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|aucune?) .*(?:bloquant|d[ée]faut|erreur|probl[èe]me|corriger|blocking|defect|error|issue|problem|bug)/i
// Une première ligne courte qui redit le nom de l'agent est un titre, pas une conclusion.
const mots = s => (s ?? '').toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []
const reditLeNom = (l, nom) => {
  const siens = mots(nom)
  return l.length < 90 && siens.length > 1 && siens.filter(m => l.toLowerCase().includes(m)).length >= siens.length * 0.7
}

// « DOUZE CLIPS GARDÉS » : plusieurs mots en capitales se lisent comme un cri.
const sansCris = s => s.replace(/(?<![\p{L}\p{N}])\p{Lu}[\p{Lu}'’-]+(?: [\p{Lu}\d'’-]+)+(?!\p{L})/gu, m => (m.length < 10 ? m : m.toLocaleLowerCase('fr')))

// La première phrase qui conclut : ni un titre seul, ni une liste de sources.
export function conclusionDe(rapport, max = 170, nom = '') {
  const t = String(rapport ?? '')
  const lignes = t.split('\n').map(l => ({ brute: l.trim(), titre: /^\s*(#{1,6}\s|\*\*[^*]+\*\*\s*$)/.test(l) })).filter(l => l.brute && !/^[|=-]{3,}/.test(l.brute) && !l.brute.startsWith('|'))
  for (const [rang, { brute, titre }] of lignes.entries()) {
    if (rang > 12) break
    let l = uneLigne(sansMarques(sansMarques(brute)))
    // Un numéro de dossier ou une suite de chiffres ne conclut rien.
    if (!/\p{L}{3}/u.test(l)) continue
    const resume = RESUME.exec(l)
    if (resume && resume.index < 90) l = l.slice(resume.index + resume[0].length)
    else if ((titre && !COMPTE.test(l) && (l.split(' ').length <= 6 || !ABOUTI.test(l))) || (rang < 2 && lignes.length > 2 && reditLeNom(l, nom) && !ABOUTI.test(l))) continue
    l = l.replace(/^\(?[a-z0-9]\)\s*/i, '')
    if ((l.length < 12 && !resume) || LIMITE.test(l)) continue
    // Ce qui suit un numéro de version n'intéresse que la machine.
    l = l.replace(/([.!?])\s[^.!?]*\b(?=[a-f0-9]*\d)(?=[a-f0-9]*[a-f])[a-f0-9]{7,40}\b.*$/, '$1')
    let phrases = enPhrases(sansCris(cheminsCourts(l)))
    let ensemble = false
    // « Tâche : panneaux. Tout est prêt. » : on passe l'intitulé, pas la réponse qui le suit.
    while (phrases.length > 1 && !resume && (A_PASSER.test(phrases[0]) || PREAMBULE.test(phrases[0])) && !/^t[âa]che\s*:.*(?:fini|termin|pr[êe]t)/i.test(phrases[0])) {
      // « J'ai lu les trois devis. Ils sont tous faux. » : la seconde ne se comprend pas sans la première.
      if (RENVOIE.test(phrases[1])) { ensemble = true; break }
      phrases = phrases.slice(1)
    }
    if (!resume && !ensemble && (A_PASSER.test(phrases[0]) || PREAMBULE.test(phrases[0]))) {
      if (!/^t[âa]che\s*:/i.test(phrases[0]) || !ABOUTI.test(phrases[0])) continue
      phrases[0] = phrases[0].replace(/^t[âa]che\s*:\s*/i, '')
    }
    const combien = (ensemble || phrases[0].length < 34) && phrases[1] ? 2 : 1
    const reserve = RESERVE.test(phrases[combien] ?? '')
    return majuscule(couper(phrases.slice(0, reserve ? combien + 1 : combien).join(' '), reserve ? max + 90 : max)).replace(/\s*:$/, '')
  }
  return null
}
export const noteDe = rapport => {
  const t = String(rapport ?? '').slice(0, 1500).replace(/\*/g, '')
  const m = NOTE_CALCULEE.exec(t) ?? NOTE.exec(t)
  return m && Number(m[1].replace(',', '.')) <= Number(m[2]) ? `${m[1].replace(/[.,]/, dit(',', '.'))}/${m[2]}` : null
}

const PHRASES = ['conclusion', 'synthese', 'synthèse', 'resume', 'résumé', 'bilan', 'idee_maitresse', 'reponse', 'réponse', 'phrase', 'impression', 'avis', 'constat', 'recit', 'raison', 'remarque', 'lecon', 'meilleure_idee', 'critique', 'fait', 'summary', 'message', 'answer', 'finding', 'overview', 'explanation', 'reason']
const ACCENTS = { defauts: 'défauts', defautsRestants: 'défauts restants', oublis: 'oublis', priorite: 'priorités', priorites: 'priorités', resultats: 'résultats', ecartes: 'écartés', lecons: 'leçons', ecarts: 'écarts', idees: 'idées', reglages: 'réglages', etapes: 'étapes', decisions: 'décisions', ameliorations: 'améliorations', reperes: 'repères', ecrans: 'écrans', pieges: 'pièges', reserves: 'réserves', a_corriger: 'points à corriger', a_greffer: 'idées à reprendre', a_eviter: 'pièges à éviter', reste: 'points restants', fait: 'points faits', blockers: 'blocages', constats_communs: 'constats communs', problemes: 'problèmes', verifies: 'points vérifiés', verifie: 'points vérifiés', non_verifies: 'points non vérifiés', non_verifie: 'points non vérifiés', nonVerifie: 'points non vérifiés', reussi: 'points réussis', solide: 'points solides', points_forts: 'points forts', forces: 'points forts', fortes: 'points forts', faibles: 'points faibles', refs: 'références', liens_casses: 'liens cassés' }
// Ce qui accompagne un travail sans être ce qu'on lui demandait.
const A_COTE = /^(?:non_?(?:verifies?|mesures?)|verifies?|fichiers\w*|images|captures|sources|refs|exports|planches|ecartes|points_forts|forces|fortes|reussi|solide|demandes_tenues|hauteurs|actuels|files\w*|screenshots|references|strengths|verified|unverified|not_verified|\w*\d\w*)$/i
const INTITULES = ['titre', 'nom', 'title', 'name', 'quoi', 'constat', 'defaut', 'ecart', 'probleme', 'point', 'fait', 'sujet', 'film', 'lieu', 'projet', 'conversation', 'issue', 'problem', 'finding', 'summary', 'description']
const JUGEMENTS = EN ? {} : { confirme: 'confirmé', refute: 'réfuté', nuance: 'à nuancer', tient: 'confirmé', tient_corrige: 'confirmé à corriger', pret: 'prêt', pret_en_coupant: 'prêt en coupant', a_corriger: 'à corriger', oui: 'réel', non: 'écarté' }
const grave = x => {
  const g = x?.gravite ?? x?.severity
  return typeof g === 'number' ? 2 - g / 10 : /bloqu|block|crit/i.test(g ?? '') ? 0 : /import|g[êe]n|corrig|haut|high|maj/i.test(g ?? '') ? 1 : 2
}

// « 28 techniques : Mur d'images, Loupe au survol » ; « 8 défauts : le plus grave » ; « 18 verdicts : 9 confirmés, 6 à nuancer ».
const motDe = cle => (EN ? null : ACCENTS[cle]) ?? (/\d/.test(cle) ? 'points' : reaccentuer(cle.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '), '').toLowerCase())
function direListe(cle, liste) {
  const n = liste.length
  // Un classement se dit par son premier, et par ce qui l'y a mis.
  const tete = /^(?:classement|podium|ranking)$/i.test(cle) ? liste[0] : null
  const premier = tete && (typeof tete === 'string' ? tete : (tete.nom ?? tete.titre ?? tete.lettre ?? tete.version ?? tete.name ?? tete.title))
  if (typeof premier === 'string' && premier.length <= 40) return `${titrer('En tête', 'On top', premier)}${typeof (tete.raison ?? tete.reason) === 'string' ? ` · ${conclusionDe(tete.raison ?? tete.reason, 110)}` : ''}`
  const mot = motDe(cle)
  const compte = `${n} ${n > 1 ? mot : mot.replace(/(?<=\p{L}{3})s\b/gu, '')}`
  const jugements = new Map()
  for (const x of liste) {
    const j = x?.verdict ?? x?.decision ?? x?.reel
    if (typeof j === 'string' && j.length <= 24) jugements.set(j, (jugements.get(j) ?? 0) + 1)
  }
  if (jugements.size && jugements.size <= 4 && [...jugements.values()].reduce((a, b) => a + b, 0) === n && n > 1) {
    const dits = [...jugements].sort((a, b) => b[1] - a[1]).map(([j, k]) => { const m = JUGEMENTS[j.toLowerCase()] ?? (EN ? j.replace(/_/g, ' ') : j.replace(/_/g, ' ').replace(/^(?=\p{L}+[ei]r(?:\s|$))/u, 'à ')); return `${k} ${k > 1 && !EN ? m.replace(/^(\p{L}+[étl])(?=\s|$)/u, '$1s') : m}` })
    return titrer(compte, compte, dits.join(', '))
  }
  const noms = [...liste].sort((a, b) => grave(a) - grave(b)).map(x => (typeof x === 'string' ? conclusionDe(x, 110) : INTITULES.map(k => x?.[k]).find(v => typeof v === 'string' && /\p{L}{3}/u.test(v)))).filter(Boolean).map(t => uneLigne(sansMarques(t)).replace(/^\d{1,2}[.)]\s+/, '').replace(/[.\s]+$/, ''))
  if (!noms.length) return compte
  const dits = [couper(noms[0], 110)]
  for (const t of noms.slice(1)) if (t.length <= 44 && dits.join(', ').length + t.length <= 100 && dits[0].length <= 44) dits.push(t)
  return titrer(compte, compte, dits.join(', '))
}
export function conclusionDUnObjet(o, nom = '') {
  if (!o || typeof o !== 'object') return null
  let phrase = null
  for (const cle of PHRASES) if (typeof o[cle] === 'string' && (phrase = conclusionDe(o[cle]))) break
  const listes = Object.entries(o).filter(([, v]) => Array.isArray(v) && v.length)
  // « Références » qui rend quatorze références et dix leçons : ce qu'on lui demandait porte son nom.
  const sien = mots(reaccentuer(nom, ''))
  const premiere = listes.find(([k]) => mots(motDe(k)).some(m => sien.includes(m))) ?? listes.find(([k]) => !A_COTE.test(k)) ?? listes[0]
  // Un juge répond d'un mot : ce mot d'abord, puis ce qui l'explique.
  const verdict = typeof o.verdict === 'string' ? uneLigne(sansMarques(o.verdict)).replace(/[.\s]+$/, '') : ''
  if (verdict && verdict.length <= 40) {
    const explique = o.phrase ? phrase : premiere ? direListe(...premiere) : phrase
    return majuscule(explique ? `${verdict} · ${explique}` : verdict)
  }
  if (phrase ?? (verdict && conclusionDe(verdict))) return phrase ?? conclusionDe(verdict)
  if (premiere) {
    const dite = direListe(...premiere)
    // Un compte sans un seul nom en dit peu : le suivant le complète.
    const autre = /^\d+ [^:]+$/.test(dite) ? listes.find(l => l !== premiere) : null
    return majuscule(autre ? `${dite}, ${direListe(autre[0], autre[1].map(() => 1))}` : dite)
  }
  const longue = Object.values(o).find(v => typeof v === 'string' && v.length > 20)
  return longue ? conclusionDe(longue) : null
}
// Un nombre seul ne se montre pas : 12 sur quoi ? Il faut que la réponse donne son échelle.
export function noteDUnObjet(o) {
  if (!o || typeof o !== 'object') return null
  const [cle, valeur] = Object.entries(o).find(([k, v]) => /^note/i.test(k) && /^\s*\d/.test(String(v)) && typeof v !== 'object') ?? []
  if (!cle) return null
  if (typeof valeur === 'string') return noteDe(`note ${valeur}`)
  const echelle = /_sur_(10|20|100)$/.exec(cle)?.[1] ?? (/(?:\/|sur )\s?10\b/.test(JSON.stringify(o)) ? '10' : null)
  return echelle && valeur <= Number(echelle) ? `${String(valeur).replace('.', dit(',', '.'))}/${echelle}` : null
}

// ── le journal d'un agent ───────────────────────────────────────────────────────────────────────────────────────────

const neuf = () => ({ lu: 0, actions: 0, compte: {}, dernieres: [], fichiers: [], vues: [], nVues: 0, debut: null, fin: null, parle: false, modele: null, obtenu: null, note: null, rendu: false, bouge: null, finDeTour: false })

// Avant de parler, un agent ne fait que recevoir. La demande d'origine y est recopiée avec sa vieille heure ;
// sa propre consigne vient en dernier, et c'est elle qui dit quand il est parti.
const dater = (a, quand, estParole) => {
  if (!quand) return
  if (a.debut === null || !(a.parle || estParole)) a.debut = quand
  if (estParole) a.parle = true
  a.fin = Math.max(a.fin ?? 0, quand)
}

// Ce que l'agent dit et fait.
function retenirGestes(a, o, enAttente, quand) {
  const blocs = o.message?.content
  if (!Array.isArray(blocs)) return
  a.modele ??= nomDeModele(o.message.model)
  a.finDeTour = o.message.stop_reason === 'end_turn'
  for (const b of blocs) {
    if (b.type === 'text' && b.text.trim()) a.dernierTexte = b.text.slice(0, 3000)
    if (b.type !== 'tool_use') continue
    if (b.name === 'SubagentHandback' || b.name === 'StructuredOutput') {
      const rapport = b.name === 'SubagentHandback' ? b.input?.message : null
      a.obtenu = (rapport ? conclusionDe(rapport, 170, a.nom) : conclusionDUnObjet(b.input, a.nom)) ?? a.obtenu
      a.note = (rapport ? noteDe(rapport) : noteDUnObjet(b.input)) ?? a.note
      a.rendu = true
      continue
    }
    // Il reprend après un premier rendu refusé : il n'a pas fini.
    a.rendu = false
    const dite = direAction(b.name, b.input)
    if (!dite) continue
    const [famille, texte] = dite
    a.actions++
    a.compte[famille] = (a.compte[famille] ?? 0) + 1
    const derniere = a.dernieres.at(-1)
    if (derniere?.texte === texte) Object.assign(derniere, { quand, fois: (derniere.fois ?? 1) + 1 })
    else a.dernieres = [...a.dernieres, { quand, texte }].slice(-DERNIERES_MAX)
    if (famille === 'ecrit') {
      const p = droit(String(b.input?.file_path ?? b.input?.notebook_path ?? ''))
      if (p) a.fichiers = [...a.fichiers.filter(x => x !== p), p].slice(-FICHIERS_MAX)
    }
    if (b.name === 'Read' && EST_IMAGE.test(b.input?.file_path ?? '')) enAttente.set(b.id, droit(b.input.file_path))
  }
}

// L'image d'une réponse d'outil, avec le fichier qu'il avait demandé à voir.
function retenirImage(o, images, enAttente) {
  const quand = o.timestamp ? Date.parse(o.timestamp) : null
  const blocs = Array.isArray(o.message?.content) ? o.message.content : []
  for (const b of blocs) {
    if (b.type !== 'tool_result' || !Array.isArray(b.content)) continue
    const image = b.content.findLast(x => x.type === 'image' && x.source?.type === 'base64')
    if (!image) continue
    const fichier = enAttente.get(b.tool_use_id) ?? null
    enAttente.delete(b.tool_use_id)
    const deja = fichier ? images.findIndex(x => x.fichier === fichier) : -1
    if (deja >= 0) images.splice(deja, 1)
    images.push({ fichier, quand, donnees: image.source.data, type: image.source.media_type })
    if (images.length > VUES_MAX) images.shift()
  }
}

// Le début d'une ligne dit ce qu'elle est : seules les paroles de l'agent se décodent. Une réponse d'outil pèse souvent un méga
// d'image ; on garde les dernières telles quelles, et on ne décode que celles-là.
const PAROLE = /^\{(?!"type":)[^{]*"message":\{[^{[]*"role":"assistant"/
const REPONSE = /^\{(?!"type":)[^{]*"type":"user","message"/
const HEURE = /"timestamp":"([^"]{20,30})"/g
const IMAGE = Buffer.from('"type":"image"')
const quandDe = ligne => {
  const m = [...ligne.toString('latin1', Math.max(0, ligne.length - 1500)).matchAll(HEURE)].pop()
  return m ? Date.parse(m[1]) : null
}

const RELAIS = Buffer.from(COPIE)
async function avancer(a, fichier, butoir, depart = 0, estCopie = false) {
  const s = etatFichier(fichier)
  if (!s) return { images: [], aJour: true }
  if (s.size < a.lu) Object.assign(a, neuf(), { vues: a.vues, nVues: a.nVues })
  const images = []
  // Un relevé tombe souvent entre la demande d'une image et sa réponse : la demande attend d'une passe à l'autre.
  const enAttente = new Map(a.attente ?? [])
  const brutes = []
  if (s.size === a.lu) return { images, aJour: true }
  const f = await fs.promises.open(fichier)
  try {
    let pos = a.lu
    let reste = Buffer.alloc(0)
    while (pos < s.size && Date.now() < butoir) {
      const n = Math.min(MORCEAU, s.size - pos)
      const { bytesRead, buffer } = await f.read(Buffer.allocUnsafe(n), 0, n, pos)
      if (!bytesRead) break
      pos += bytesRead
      const bloc = reste.length ? Buffer.concat([reste, buffer.subarray(0, bytesRead)]) : buffer.subarray(0, bytesRead)
      let debut = 0
      for (let fin = bloc.indexOf(10); fin >= 0; fin = bloc.indexOf(10, debut)) {
        const ligne = bloc.subarray(debut, fin)
        debut = fin + 1
        const tete = ligne.toString('latin1', 0, 600)
        const estParole = PAROLE.test(tete)
        const estReponse = !estParole && REPONSE.test(tete)
        const quand = quandDe(ligne)
        if (quand) a.bouge = Math.max(a.bouge ?? 0, quand)
        if (!estParole && !estReponse) continue
        // Un agent né d'une copie de la conversation porte l'histoire de sa mère : seul compte ce qui suit sa propre consigne.
        if (estCopie && a.debut === null && !ligne.includes(RELAIS) && !(quand && quand >= depart - 5000)) continue
        // Sa consigne arrive juste après le geste de sa mère qui l'a lancée : ce geste-là n'est pas à elle.
        if (estCopie && a.debut !== null && quand && quand - a.debut < 10_000 && ligne.includes(RELAIS)) Object.assign(a, neuf(), { vues: a.vues, nVues: a.nVues, bouge: quand })
        dater(a, quand, estParole)
        try {
          if (estParole) retenirGestes(a, JSON.parse(ligne.toString('utf8')), enAttente, quand)
          else if (ligne.includes(IMAGE)) {
            brutes.push(Buffer.from(ligne))
            if (brutes.length > 2 * VUES_MAX) brutes.shift()
          }
        } catch {
          // ligne abîmée par un arrêt brutal : la suivante est bonne
        }
      }
      reste = bloc.subarray(debut)
      a.lu = pos - reste.length
    }
    for (const ligne of brutes) {
      try {
        retenirImage(JSON.parse(ligne.toString('utf8')), images, enAttente)
      } catch {
        // une réponse abîmée ne prive pas des autres images
      }
    }
    a.attente = [...enAttente].slice(-VUES_MAX)
    return { images, aJour: pos >= s.size }
  } finally {
    await f.close()
  }
}

// ── les aperçus ─────────────────────────────────────────────────────────────────────────────────────────────────────

const EXTENSION = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }
async function rangerVues(a, images, dossier) {
  if (!images.length) return
  fs.mkdirSync(dossier, { recursive: true })
  for (const { fichier, quand, donnees, type } of images) {
    if (!EXTENSION[type]) continue
    const png = path.join(dossier, `${a.id}-${a.nVues++}.png`)
    const source = `${png}.${process.pid}.${EXTENSION[type]}`
    try {
      fs.writeFileSync(source, Buffer.from(donnees, 'base64'))
      await decliner(png, source)
      if (!fs.existsSync(fichiersDe(png).vignette)) continue
      a.vues = [...a.vues.filter(v => !fichier || v.fichier !== fichier), { png: droit(png), nom: fichier ? nomFichier(fichier) : dit('Capture d’écran', 'Screenshot'), fichier, quand }]
    } catch {
      // une image illisible ne prive pas des autres
    } finally {
      fs.rmSync(source, { force: true })
    }
  }
  for (const v of a.vues.splice(0, Math.max(0, a.vues.length - VUES_MAX))) for (const f of Object.values(fichiersDe(v.png)).flat()) fs.rmSync(f, { force: true })
}

// ── trouver les agents ──────────────────────────────────────────────────────────────────────────────────────────────

export function dossiersDe(ids, racine = PROJETS, connus = {}) {
  const trouves = {}
  const manquants = []
  for (const id of ids) {
    if (connus[id] && fs.existsSync(connus[id])) trouves[id] = connus[id]
    else manquants.push(id)
  }
  if (manquants.length) {
    for (const p of lister(racine)) {
      for (const id of manquants) {
        const d = path.join(racine, p, id)
        if (!trouves[id] && fs.existsSync(path.join(d, 'subagents'))) trouves[id] = droit(d)
      }
    }
  }
  return trouves
}

const JOURNAL = /^agent-([\w-]+)\.meta\.json$/
// Un dossier copié ou restauré donne à ses fichiers une naissance plus jeune que leur contenu : on lit alors l'heure de la consigne.
const debutDuFichier = (s, fichier, estCopie = false) => {
  if (!s) return 0
  if (s.birthtimeMs && s.birthtimeMs <= s.mtimeMs) return s.birthtimeMs
  const texte = debutDe(fichier) ?? ''
  const recu = estCopie ? texte.slice(Math.max(0, texte.indexOf(COPIE))) : texte.split(/\n(?=[^\n]{0,600}"type":"assistant")/)[0]
  const heures = [...recu.matchAll(/"timestamp":"([^"]{20,30})"/g)].map(m => Date.parse(m[1]))
  const heure = estCopie ? heures[0] : heures.at(-1)
  return heure ? Math.min(heure, s.mtimeMs) : s.mtimeMs
}

function directsDe(dossier) {
  const s = path.join(dossier, 'subagents')
  const agents = []
  for (const n of lister(s)) {
    const id = JOURNAL.exec(n)?.[1]
    if (!id) continue
    const meta = lireJson(path.join(s, n), null)
    const fichier = path.join(s, `agent-${id}.jsonl`)
    const st = etatFichier(fichier)
    if (!meta || !st) continue
    agents.push({ id, nom: nomDAgent(meta.name && !meta.description ? meta.name : (meta.description ?? meta.agentType)), genre: meta.agentType ?? null, parent: meta.parentAgentId ?? null, phase: null, fini: meta.finished === true, fichier, depart: debutDuFichier(st, fichier, meta.agentType === 'fork' || meta.isFork === true), touche: st.mtimeMs })
  }
  return agents.sort((a, b) => a.depart - b.depart)
}

// Un même envoi : partis presque ensemble, ou pendant que les premiers travaillaient encore.
export function enVagues(agents) {
  const vagues = []
  for (const a of agents) {
    const v = vagues.at(-1)
    if (v && (a.depart <= v.dernier + MEME_ENVOI || a.depart < v.fin)) {
      v.agents.push(a)
      v.dernier = a.depart
      v.fin = Math.max(v.fin, a.touche)
    } else vagues.push({ agents: [a], dernier: a.depart, fin: a.touche })
  }
  return vagues.map(v => ({ id: `envoi-${v.agents[0].id}`, genre: 'envoi', titre: null, detail: null, phases: [], statut: null, debut: v.agents[0].depart, fin: v.fin, agents: v.agents }))
}

const TEXTE_JS = String.raw`(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|` + '`((?:[^`\\\\]|\\\\.)*)`)'
const champ = (texte, nom) => {
  const m = new RegExp(String.raw`\b${nom}\s*:\s*${TEXTE_JS}`).exec(texte)
  return m ? (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1') : null
}
// L'en-tête d'un script d'équipe est une donnée pure : on la lit comme un texte, on ne l'exécute jamais.
export function enteteDeScript(texte) {
  const meta = /export const meta\s*=\s*\{([\s\S]*?)\n\}/.exec(texte)?.[1] ?? texte.slice(0, 3000)
  const phases = /phases\s*:\s*\[([\s\S]*?)\]/.exec(meta)?.[1] ?? ''
  const avant = meta.replace(/phases\s*:\s*\[[\s\S]*?\]/, '')
  return {
    nom: champ(avant, 'name'),
    description: champ(avant, 'description'),
    phases: [...phases.matchAll(/\{([^{}]*)\}/g)].map(m => ({ nom: champ(m[1], 'title'), detail: champ(m[1], 'detail') })).filter(p => p.nom),
  }
}

function equipesAEtapes(dossier) {
  const w = path.join(dossier, 'subagents', 'workflows')
  const scripts = lister(path.join(dossier, 'workflows', 'scripts'))
  const equipes = []
  for (const run of lister(w)) {
    if (!/^wf_[\w-]+$/.test(run)) continue
    const d = path.join(w, run)
    const st = etatFichier(d)
    if (!st?.isDirectory()) continue
    const journaux = lister(d).map(n => JOURNAL.exec(n)?.[1]).filter(Boolean)
    if (!journaux.length) continue
    const touches = journaux.map(id => etatFichier(path.join(d, `agent-${id}.jsonl`))).filter(Boolean)
    if (!touches.length) continue
    equipes.push({ id: run, genre: 'etapes', dossier: d, final: path.join(dossier, 'workflows', `${run}.json`), script: scripts.find(n => n.includes(run)) ? path.join(dossier, 'workflows', 'scripts', scripts.find(n => n.includes(run))) : null, debut: Math.min(...touches.map(s => Math.min(s.birthtimeMs || s.mtimeMs, s.mtimeMs))), fin: Math.max(...touches.map(s => s.mtimeMs)) })
  }
  return equipes
}

// Le détail d'une équipe à étapes ne se lit que si elle est montrée : son fichier final pèse parfois plusieurs Mo.
function detaillerEtapes(e) {
  const final = lireJson(e.final, null)
  const script = e.script ? enteteDeScript(fs.readFileSync(e.script, 'utf8').slice(0, 20_000)) : { nom: null, description: null, phases: [] }
  const journal = new Map()
  const rendus = new Map()
  try {
    for (const l of fs.readFileSync(path.join(e.dossier, 'journal.jsonl'), 'utf8').split('\n')) {
      if (!l) continue
      // Une ligne coupée ne prive pas des suivantes.
      let o = null
      try { o = JSON.parse(l) } catch { continue }
      if (o.type === 'started') journal.set(o.agentId, { etiquette: o.label, phase: o.phase ?? null })
      if (o.type === 'result') rendus.set(o.agentId, o.result ?? null)
    }
  } catch {
    // journal absent : les fiches des agents suffisent
  }
  // Coupée puis reprise, une équipe garde le bilan de sa première vie : il ne dit rien des agents qui ont écrit depuis.
  const finDuBilan = final ? (final.startTime && final.durationMs ? final.startTime + final.durationMs : (etatFichier(e.final)?.mtimeMs ?? 0)) : 0
  const suivi = new Map((final?.workflowProgress ?? []).filter(p => p.type === 'workflow_agent' && p.agentId).map(p => [p.agentId, p]))
  const agents = []
  for (const n of lister(e.dossier)) {
    const id = JOURNAL.exec(n)?.[1]
    if (!id) continue
    const fichier = path.join(e.dossier, `agent-${id}.jsonl`)
    const st = etatFichier(fichier)
    if (!st) continue
    const meta = lireJson(path.join(e.dossier, n), {})
    const p = suivi.get(id)
    const phase = p?.phaseTitle ?? journal.get(id)?.phase ?? meta.workflowPhase ?? null
    const rendu = rendus.has(id)
    // Passé d'un clic par la personne : ni un échec, ni un travail rendu.
    const passe = p?.state === 'error' && (p.skipped === true || p.error === 'skipped')
    agents.push({
      id, phase, parent: null, genre: 'etape', fichier,
      nom: nomDAgent(p?.label ?? journal.get(id)?.etiquette ?? meta.description ?? 'Agent', phase ?? ''),
      fini: p?.state === 'done' || rendu,
      passe, echec: p?.state === 'error' || (rendu && rendus.get(id) === null),
      raison: passe ? dit("Passé d'un clic", 'Skipped by you') : p?.state === 'error' ? raisonDe(p.error) : null,
      jetons: p?.tokens ?? null,
      depart: p?.startedAt ?? debutDuFichier(st, fichier), touche: st.mtimeMs,
    })
  }
  // Relancé après une coupure, un agent laisse derrière lui un premier essai que le bilan d'une équipe allée au bout ne compte plus.
  if (final?.status === 'completed') {
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i]
      if (!a.fini && !a.echec && !suivi.has(a.id) && agents.some(b => b !== a && b.fini && b.nom === a.nom && b.phase === a.phase)) agents.splice(i, 1)
    }
  }
  agents.sort((a, b) => (suivi.get(a.id)?.index ?? 1e6) - (suivi.get(b.id)?.index ?? 1e6) || a.depart - b.depart)
  const prevues = final?.phases?.length ? final.phases.map(p => ({ nom: p.title, detail: p.detail ?? null })) : script.phases
  // Une étape que le script n'annonçait pas garde sa place, à la suite.
  const phases = [...prevues, ...[...new Set(agents.map(a => a.phase).filter(Boolean))].filter(nom => !prevues.some(p => p.nom === nom)).map(nom => ({ nom, detail: null }))]
  return {
    ...e, agents, phases,
    titre: uneLigne(final?.summary ?? script.description) || nomDAgent(final?.workflowName ?? script.nom ?? dit('Équipe', 'Team')),
    statut: final?.status ?? null, finDuBilan,
    debut: final?.startTime ?? e.debut,
    fin: final?.durationMs ? final.startTime + final.durationMs : e.fin,
  }
}

// ── l'état ──────────────────────────────────────────────────────────────────────────────────────────────────────────

// L'app dit la cause en anglais, avec un code : ici, trois mots que tout le monde comprend. Une cause inconnue se tait.
const RAISONS = [
  [/overloaded|rate.?limit|\b(?:429|503|529)\b/i, dit('Service saturé', 'Service overloaded')],
  [/spend limit|usage limit|session limit|weekly limit|credit|quota/i, dit('Limite de crédit atteinte', 'Usage limit reached')],
  [/ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|reach the API|connection|network|socket/i, dit('Connexion coupée', 'Connection lost')],
  [/timed?.?out|stalled/i, dit('Trop long', 'Took too long')],
]
export const raisonDe = erreur => RAISONS.find(([motif]) => motif.test(String(erreur ?? '')))?.[1] ?? null

// « Fini » se prouve (compte rendu remis), « En cours » aussi (le journal bouge) ; le reste s'est arrêté. Un agent qui a fini de
// parler et se tait depuis longtemps a fini lui aussi : les anciennes versions de l'app ne posaient pas de marque.
export function etatDe({ fini, echec, rendu, passe, finDeTour = false }, touche, statutEquipe, maintenant) {
  if (passe) return 'arrete'
  if (echec) return 'echec'
  if (fini || rendu) return 'fini'
  if (statutEquipe) return 'arrete'
  if (maintenant - touche < MUET) return 'encours'
  return finDeTour ? 'fini' : 'arrete'
}

const PUBLICS = ['actions', 'compte', 'dernieres', 'obtenu', 'note', 'modele', 'vues', 'lu', 'nVues', 'debut', 'fin', 'parle', 'rendu', 'mission', 'nom', 'attente', 'bouge', 'finDeTour', 'dernierTexte']

// Un relevé garde ce qui a déjà été lu. Quand la façon de lire change, ceux d'avant se relisent en entier ; leurs images restent.
// Un relevé fait dans une langue se refait dans l'autre.
const FACON = dit(6, '6en')
export async function equipesDe(ids, { racine = PROJETS, avant: releve = null, vues = path.join(EQUIPES, 'vues'), avecVues = true, maintenant = Date.now(), patience = PATIENCE } = {}) {
  const butoir = Date.now() + patience
  const avant = releve?.facon === FACON ? releve : null
  const dossiers = dossiersDe(ids, racine, avant?.dossiers ?? {})
  const toutes = []
  for (const d of new Set(Object.values(dossiers))) toutes.push(...enVagues(directsDe(d)), ...equipesAEtapes(d))
  toutes.sort((a, b) => b.fin - a.fin)
  const connus = new Map((avant?.equipes ?? []).flatMap(e => e.agents).map(a => [a.id, a]))
  const montrees = []
  let suite = false
  for (const brute of toutes.slice(0, EQUIPES_MAX)) {
    const e = brute.genre === 'etapes' ? detaillerEtapes(brute) : brute
    const lus = []
    for (const a of e.agents) lus.push({ ...neuf(), ...Object.fromEntries(PUBLICS.filter(k => connus.get(a.id)?.[k] !== undefined).map(k => [k, connus.get(a.id)[k]])), fichiers: connus.get(a.id)?.fichiers ?? [], id: a.id })
    // Les consignes d'une équipe se comparent entre elles : on les relit ensemble dès qu'un agent s'ajoute.
    if (lus.some(x => x.mission === undefined)) {
      const consignes = e.agents.map(a => consigneDe(a.fichier))
      const celles = garder => consignes.filter((c, j) => c && garder(e.agents[j], j))
      for (const [i, x] of lus.entries()) {
        const { phase, nom } = e.agents[i]
        x.mission = missionPropre(consignes[i], celles((a, j) => j !== i && a.phase === phase), celles(a => a.phase !== phase), nom)
        x.nom = reaccentuer(nom, consignes[i])
      }
    }
    const aRanger = []
    for (const [i, a] of e.agents.entries()) {
      const { images, aJour } = await avancer(lus[i], a.fichier, butoir, a.depart, a.genre === 'fork')
      lus[i].complet = aJour
      if (!aJour) suite = true
      if (images.length) aRanger.push([lus[i], images])
    }
    if (avecVues) await Promise.all(aRanger.map(([x, images]) => rangerVues(x, images, vues)))
    const agents = e.agents.map((a, i) => {
      const x = lus[i]
      // Une sauvegarde ou un antivirus change la date d'un vieux fichier sans rien y écrire : seule compte sa dernière ligne.
      const touche = x.complet && x.bouge ? Math.min(a.touche, x.bouge) : a.touche
      const etat = etatDe({ fini: a.fini, echec: a.echec, rendu: x.rendu, passe: a.passe, finDeTour: x.finDeTour }, touche, e.statut && touche <= e.finDuBilan + 5000 ? e.statut : null, maintenant)
      return {
        id: a.id, nom: x.nom ?? a.nom, genre: a.genre, phase: a.phase, parent: a.parent, etat,
        debut: x.debut ?? a.depart, fin: etat === 'encours' ? null : (x.fin ?? touche), touche: Math.round(touche),
        mission: x.mission ?? null, actions: x.actions, compte: x.compte, dernieres: x.dernieres,
        // Sans rapport remis dans les formes, sa dernière parole en tient lieu, seulement s'il a bien fini.
        obtenu: x.obtenu ?? (etat === 'fini' && !x.rendu && x.dernierTexte ? conclusionDe(x.dernierTexte, 170, x.nom ?? a.nom) : null), note: x.note, raison: etat === 'echec' || etat === 'arrete' ? (a.raison ?? null) : null,
        fichiers: x.fichiers, vues: x.vues.filter(v => fs.existsSync(fichiersDe(v.png).vignette)), modele: x.modele, jetons: a.jetons ?? null, lu: x.lu, nVues: x.nVues, parle: x.parle, rendu: x.rendu, complet: x.complet, bouge: x.bouge, finDeTour: x.finDeTour, ...(x.attente?.length && { attente: x.attente }),
        // Sa marque de fin arrive parfois quelques secondes après sa dernière phrase : elle attend la passe suivante.
        ...(!x.rendu && etat !== 'fini' && x.dernierTexte && { dernierTexte: x.dernierTexte }),
      }
    })
    const enCours = agents.some(a => a.etat === 'encours')
    const debut = Math.min(...agents.map(a => a.debut))
    montrees.push({
      id: e.id, genre: e.genre, titre: e.titre, phases: e.phases,
      etat: enCours ? 'encours' : agents.every(a => a.etat === 'fini') ? 'fini' : agents.some(a => a.etat === 'fini') ? 'partiel' : 'arrete',
      debut, fin: enCours ? null : Math.max(...agents.map(a => a.fin ?? a.debut)), agents,
    })
    if (Date.now() > butoir && toutes.length > montrees.length) {
      suite = true
      break
    }
  }
  // Celles que le temps n'a pas permis de relire restent comme on les connaissait.
  const vus = new Set(montrees.map(e => e.id))
  const gardees = toutes.slice(0, EQUIPES_MAX).filter(e => !vus.has(e.id)).map(e => (avant?.equipes ?? []).find(x => x.id === e.id)).filter(Boolean)
  const equipes = [...montrees, ...gardees].sort((a, b) => (b.fin ?? Infinity) - (a.fin ?? Infinity) || b.debut - a.debut)
  return { id: ids[0], facon: FACON, maj: maintenant, dossiers, suite, plusAnciennes: Math.max(0, toutes.length - EQUIPES_MAX), equipes }
}

// Écrit d'un coup (fichier provisoire puis renommage) : une lecture en cours ne tombe jamais sur un fichier à moitié écrit.
export function garder(vu, dossier = EQUIPES, maintenant = Date.now()) {
  if (!ID_SUR.test(vu.id)) return null
  fs.mkdirSync(dossier, { recursive: true })
  const sortie = path.join(dossier, `${vu.id}.json`)
  const tmp = `${sortie}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(vu))
  fs.renameSync(tmp, sortie)
  // Un mois sans y revenir : le relevé et ses images repartiront des journaux si la conversation est rouverte.
  for (const d of [dossier, path.join(dossier, 'vues')]) {
    for (const nom of lister(d)) {
      const f = path.join(d, nom)
      const s = etatFichier(f)
      if (s?.isFile() && /\.(json|tmp|webp|png|jpg|gif)$/.test(nom) && s.mtimeMs < maintenant - TRENTE_JOURS) fs.rmSync(f, { force: true })
    }
  }
  return sortie
}

// Les autres discussions d'un projet : ce que la barre lit quand on regarde tout le projet. Sans leurs images, qu'elle ne montre pas
// là et qui prennent dix fois plus de temps ; d'où un dossier à part, pour ne pas en priver la discussion elle-même. Une seule
// patience pour toutes : ce qui n'a pas eu le temps se lit à la passe suivante.
export async function voisines(ids, { dossier = path.join(EQUIPES, 'voisines'), patience = PATIENCE, ...options } = {}) {
  const butoir = Date.now() + patience
  const relevees = []
  let suite = false
  for (const id of [...new Set(ids)].filter(x => ID_SUR.test(x))) {
    const reste = butoir - Date.now()
    if (reste <= 0) {
      suite = true
      break
    }
    const avant = lireJson(path.join(dossier, `${id}.json`), null)
    const vu = await equipesDe([id], { avant, patience: reste, avecVues: false, ...options })
    if (vu.suite) suite = true
    // Une discussion sans agent ne laisse pas de fichier.
    if (!vu.equipes.length) continue
    garder(vu, dossier, options.maintenant)
    relevees.push(id)
  }
  return { suite, relevees }
}

if (estLance(import.meta.url)) {
  const [cmd, ...reste] = process.argv.slice(2)
  const ids = reste.filter(x => ID_SUR.test(x) && !x.startsWith('--'))
  if (!['equipe', 'voisines'].includes(cmd) || !ids.length) {
    console.error('usage : equipe <id de session> [autres ids…] [--garder] [--sans-vues]\n        voisines <id de session>…')
    process.exit(1)
  }
  if (cmd === 'voisines') {
    console.log(JSON.stringify(await voisines(ids)))
    process.exit(0)
  }
  const vu = await equipesDe(ids, { avant: lireJson(path.join(EQUIPES, `${ids[0]}.json`), null), avecVues: !reste.includes('--sans-vues') })
  if (reste.includes('--garder')) garder(vu)
  console.log(JSON.stringify(vu))
}
