// Ce que chaque conversation consomme de l'abonnement Claude, calculé sur ce PC, sans appel ni crédit.
// Lit seulement la fin nouvelle de chaque journal, garde où il en est, et écrit conso.json pour la barre.
// Au même passage, écrit familles.json : quelles conversations sont nées les unes des autres.
// Usage : node conso.mjs [--semaine 84 --retour 2026-12-31T01:00:00Z] [--montre]
//   --repartie <date et heure>|non : la semaine est repartie à zéro avant sa date et l'outil ne l'a pas vue (ou l'a vue à tort).
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { CONFIG, DONNEES, estLance } from './lieu.mjs'
import { ecrireAtomique } from './verrou.mjs'

const HEURE = 3_600_000
const JOUR = 24 * HEURE
const SEMAINE = 7 * JOUR
// Ce que le relevé garde en mémoire. Quand il en retient davantage, il relit la semaine une fois, depuis le début.
const FORMAT = 2
// Les demandes d'image, de vidéo ou de son faites à Higgsfield : c'est leur heure qui dit quelle conversation a dépensé ses crédits.
const CREATION = /^mcp__[\w-]*higgsfield[\w-]*__(\w*generate\w*|execute_preset|upscale_\w+|motion_control|outpaint_image|reframe|remove_background|voice_change|canvas_run|moodboard_train)$/i
const CREATIONS_MAX = 200
// Prix publics par million de jetons (entrée, sortie), par famille. Ils servent à peser les conversations entre elles.
const PRIX = { fable: [10, 50], opus: [5, 25], sonnet: [3, 15], haiku: [1, 5] }

// Ce que coûte l'abonnement, par mois : https://claude.com/pricing. Un nom inconnu se tait plutôt que d'inventer un prix.
const PAR_MOIS = { Ultra: 200 }

/** L'abonnement de ce PC, d'après le seul nom que Claude Code affiche. Rien d'autre n'est lu de ce fichier. */
export function abonnement(chemin) {
  const nom = lire(chemin, {}).oauthAccount?.planDisplayName
  return PAR_MOIS[nom] ? { nom, parMois: PAR_MOIS[nom] } : null
}

export function famille(modele) {
  return Object.keys(PRIX).find(nom => String(modele ?? '').includes(nom)) ?? 'opus'
}

/** Ce qu'une réponse aurait coûté au prix public, en dollars. */
export function valeur(modele, usage) {
  const [entree, sortie] = PRIX[famille(modele)]
  const depot = usage.cache_creation ?? {}
  const long = depot.ephemeral_1h_input_tokens ?? 0
  const court = usage.cache_creation ? (depot.ephemeral_5m_input_tokens ?? 0) : (usage.cache_creation_input_tokens ?? 0)
  return ((usage.input_tokens ?? 0) * entree + court * entree * 1.25 + long * entree * 2
    + (usage.cache_read_input_tokens ?? 0) * entree * 0.1 + (usage.output_tokens ?? 0) * sortie) / 1e6
}

/** Les réponses d'un morceau de journal : une par réponse facturée, la dernière version gagne. */
export function reponses(tampon, vues = new Map()) {
  // On cherche dans les octets et on ne lit que les lignes utiles : un journal peut peser plus d'un demi-gigaoctet.
  let ici = tampon.indexOf('"usage":{')
  while (ici >= 0) {
    const tete = tampon.lastIndexOf(10, ici) + 1
    const pied = tampon.indexOf(10, ici)
    const bout = pied < 0 ? tampon.length : pied
    let objet = null
    try { objet = JSON.parse(tampon.toString('utf8', tete, bout)) } catch { /* ligne d'autre chose */ }
    const message = objet?.message
    if (objet?.type === 'assistant' && message?.usage && objet.timestamp) {
      // Une réponse s'écrit en plusieurs lignes, un bloc par ligne : le prix est celui de la dernière, les demandes s'ajoutent.
      const cle = `${message.id}|${objet.requestId}`
      const demandes = Array.isArray(message.content) ? message.content.filter(b => b?.type === 'tool_use' && CREATION.test(b.name ?? '')).length : 0
      vues.set(cle, { quand: Date.parse(objet.timestamp), usd: valeur(message.model, message.usage), modele: message.model, creations: (vues.get(cle)?.creations ?? 0) + demandes })
    }
    ici = tampon.indexOf('"usage":{', bout)
  }
  return vues
}

const BLOC = 32 * 1_048_576

/** Passe ce qui a été ajouté depuis la dernière fois, bloc par bloc, jusqu'à la dernière ligne entière. */
function lireSuite(chemin, depuis, taille, passer) {
  let fin = depuis
  if (taille <= depuis) return fin
  const fichier = openSync(chemin, 'r')
  try {
    let bloc = BLOC
    while (fin < taille) {
      const tampon = Buffer.allocUnsafe(Math.min(bloc, taille - fin))
      let lus = 0
      while (lus < tampon.length) {
        const n = readSync(fichier, tampon, lus, tampon.length - lus, fin + lus)
        if (!n) break
        lus += n
      }
      const bout = lus ? tampon.lastIndexOf(10, lus - 1) : -1
      if (bout < 0) {
        // Une ligne plus longue que le bloc : on élargit, sauf si le journal s'arrête là, en cours d'écriture.
        if (fin + tampon.length >= taille || bloc > 512 * 1_048_576) break
        bloc *= 2
        continue
      }
      passer(tampon.subarray(0, bout + 1))
      fin += bout + 1
      bloc = BLOC
    }
  } finally { closeSync(fichier) }
  return fin
}

const dossiers = chemin => { try { return readdirSync(chemin, { withFileTypes: true }) } catch { return [] } }

/** Les journaux touchés depuis une date : conversations, puis leurs agents. */
export function journaux(base, depuis) {
  const trouves = []
  for (const projet of dossiers(base)) {
    if (!projet.isDirectory()) continue
    const lieu = join(base, projet.name)
    for (const f of dossiers(lieu)) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
      const chemin = join(lieu, f.name)
      let etat
      try { etat = statSync(chemin) } catch { continue }
      if (etat.mtimeMs < depuis) continue
      const session = f.name.slice(0, -6)
      trouves.push({ chemin, session, taille: etat.size })
      const agents = join(lieu, session, 'subagents')
      const fouiller = (dossier, reste) => {
        for (const a of dossiers(dossier)) {
          const suite = join(dossier, a.name)
          if (a.isDirectory()) { if (reste) fouiller(suite, reste - 1); continue }
          if (!a.name.endsWith('.jsonl')) continue
          try { const e = statSync(suite); if (e.mtimeMs >= depuis) trouves.push({ chemin: suite, session, taille: e.size }) } catch { /* disparu entre-temps */ }
        }
      }
      fouiller(agents, 2)
    }
  }
  return trouves
}

/** Met à jour le relevé : dépense par conversation et par heure, sur la semaine en cours. */
export function relever({ base, memoire, debut, maintenant }) {
  const suivi = memoire.debut === debut && memoire.format === FORMAT ? memoire : { format: FORMAT, debut, fichiers: {}, sessions: {}, fiches: memoire.fiches ?? {} }
  for (const j of journaux(base, debut)) {
    const connu = suivi.fichiers[j.chemin] ?? { fin: 0 }
    if (connu.fin > j.taille) connu.fin = 0
    // Une même réponse s'écrit en plusieurs lignes : on retient la dernière déjà comptée pour ne pas la recompter.
    const vues = new Map()
    const fin = lireSuite(j.chemin, connu.fin, j.taille, morceau => reponses(morceau, vues))
    for (const [cle, r] of vues) {
      if (r.quand < debut || r.quand > maintenant + 60_000 || cle === connu.derniere) continue
      const s = suivi.sessions[j.session] ??= { usd: 0, reponses: 0, premiere: r.quand, derniere: r.quand, modeles: {}, heures: {} }
      s.usd += r.usd
      s.reponses += 1
      s.premiere = Math.min(s.premiere, r.quand)
      s.derniere = Math.max(s.derniere, r.quand)
      s.modeles[famille(r.modele)] = (s.modeles[famille(r.modele)] ?? 0) + r.usd
      const heure = Math.floor(r.quand / HEURE)
      s.heures[heure] = (s.heures[heure] ?? 0) + r.usd
      if (r.creations) s.creations = [...(s.creations ?? []), ...Array(r.creations).fill(r.quand)].slice(-CREATIONS_MAX)
    }
    const derniere = [...vues.keys()].pop() ?? connu.derniere
    suivi.fichiers[j.chemin] = derniere ? { fin, derniere } : { fin }
  }
  suivi.total = Object.values(suivi.sessions).reduce((somme, s) => somme + s.usd, 0)
  suivi.maj = maintenant
  return suivi
}

const NET = 3 // en points : en dessous, l'affichage flotte ou la mesure est trop petite pour en tirer un prix
const MONTEE = 30 // en points par heure : une semaine ne se vide pas plus vite
const CROIRE = 3 // une mesure qui contredit la précédente n'est crue qu'à la troisième

/**
 * Ce que l'abonnement affiche de la semaine, d'un passage à l'autre. `mesure` vaut { retour, semaine }, ou null si rien n'est affiché.
 * La semaine peut repartir à zéro avant sa date (un cadeau, un autre abonnement) sans que cette date bouge : `remise` retient alors
 * quand, et ce que l'affichage disait déjà à cet instant. Une conversation restée endormie redonne parfois un chiffre d'avant :
 * il est refusé, sauf s'il revient et qu'il bouge, car un chiffre endormi, lui, ne bouge pas.
 */
export function semaineEnCours({ avant, mesure, maintenant }) {
  const connu = avant.retour > maintenant ? avant : {}
  const garde = { retour: connu.retour ?? null, semaine: connu.semaine ?? null, mesuree: connu.mesuree, remise: connu.remise, refus: connu.refus }
  if (!mesure) return garde
  // La même date arrive parfois avec un petit écart : ce n'est pas une autre semaine.
  const retour = Math.abs(mesure.retour - connu.retour) < HEURE ? connu.retour : mesure.retour
  const neuve = { retour, semaine: mesure.semaine, mesuree: maintenant }
  if (!connu.retour || retour > connu.retour) return neuve
  const heures = (maintenant - (connu.mesuree ?? connu.maj ?? 0)) / HEURE
  if (retour < connu.retour || (connu.remise && garde.semaine !== null && mesure.semaine - connu.semaine > NET + MONTEE * heures)) {
    const refus = connu.refus?.semaine === mesure.semaine ? connu.refus : { semaine: mesure.semaine, fois: (connu.refus?.fois ?? 0) + 1 }
    return refus.fois < CROIRE ? { ...garde, refus } : neuve
  }
  const estRepartie = connu.semaine - mesure.semaine >= NET && mesure.semaine <= connu.semaine / 2
  return { ...neuve, remise: estRepartie ? { le: maintenant, socle: mesure.semaine } : connu.remise }
}

/**
 * Quand la semaine repart avant sa date, chaque conversation retient ce qu'elle avait déjà dépensé. Rien n'est relu, les heures passées
 * restent pour la petite courbe, et une remise vue à tort s'efface sans rien perdre.
 */
export function poserRemise(suivi, remise) {
  if (suivi.remise === remise?.le) return
  for (const s of Object.values(suivi.sessions)) {
    if (remise) s.passe = Object.entries(s.heures).reduce((somme, [heure, usd]) => somme + (heure * HEURE < remise.le ? usd : 0), 0)
    else delete s.passe
  }
  suivi.remise = remise?.le
}

/** Ce qu'une conversation a dépensé de la semaine en cours. */
export const depense = s => Math.max(0, s.usd - (s.passe ?? 0))

/** La réserve Codex, lue dans la dernière conversation Codex. */
export function reserveCodex(base) {
  const recents = d => dossiers(d).filter(x => x.isDirectory()).map(x => x.name).sort().reverse()
  for (const an of recents(base).slice(0, 1)) for (const mois of recents(join(base, an)).slice(0, 2)) for (const jour of recents(join(base, an, mois)).slice(0, 3)) {
    const lieu = join(base, an, mois, jour)
    const fichiers = dossiers(lieu).filter(f => f.name.endsWith('.jsonl')).map(f => { const c = join(lieu, f.name); try { return { c, e: statSync(c) } } catch { return null } })
      .filter(Boolean).sort((a, b) => b.e.mtimeMs - a.e.mtimeMs)
    for (const { c, e } of fichiers.slice(0, 6)) {
      let texte = ''
      lireSuite(c, Math.max(0, e.size - 400_000), e.size, morceau => { texte += morceau.toString('utf8') })
      const ligne = texte.split('\n').reverse().find(l => l.includes('"rate_limits":{'))
      if (!ligne) continue
      try {
        const objet = JSON.parse(ligne)
        const limites = objet.payload?.rate_limits ?? objet.rate_limits
        const p = limites?.primary
        if (p) return { pourcent: p.used_percent, retour: p.resets_at * 1000, plan: limites.plan_type ?? null, vu: Date.parse(objet.timestamp ?? '') || e.mtimeMs }
      } catch { /* ligne incomplète */ }
    }
  }
  return null
}

// --- Les fiches de l'application : le titre, le parent et le dernier rapport de chaque conversation ---

/** Où l'application range ses conversations : chaque système a son dossier. */
export function dossierDesFiches({ env = process.env, systeme = process.platform, maison = homedir() } = {}) {
  if (env.CONSO_FICHES) return env.CONSO_FICHES
  const base = systeme === 'win32' ? env.APPDATA || join(maison, 'AppData', 'Roaming')
    : systeme === 'darwin' ? join(maison, 'Library', 'Application Support')
    : env.XDG_CONFIG_HOME || join(maison, '.config')
  return join(base, 'Claude', 'claude-code-sessions')
}

// Une fiche contient aussi des connexions et leurs jetons, neuf dixièmes de son poids. On lit donc le début et la fin, clé par clé,
// et on s'arrête à cette clé-là sans jamais décoder ce qu'elle porte.
const INTERDIT = 'remoteMcpServersConfig'
const ANCRE = '"chromePermissionMode":' // la première clé écrite après les connexions
const DEBUTS = [4096, 16_384, 65_536]
const FINS = [16_384, 65_536, 262_144]

/** Où finit la valeur JSON qui commence en i, ou -1 si le morceau s'arrête avant elle. */
function finDe(texte, i) {
  if (texte[i] === '"') {
    for (let k = i + 1; k < texte.length; k++) {
      if (texte[k] === '\\') k++
      else if (texte[k] === '"') return k + 1
    }
    return -1
  }
  if (texte[i] !== '{' && texte[i] !== '[') {
    for (let k = i; k < texte.length; k++) if (',}] \r\n\t'.includes(texte[k])) return k
    return -1
  }
  let ouverts = 0
  for (let k = i; k < texte.length; k++) {
    if (texte[k] === '"') {
      const fin = finDe(texte, k)
      if (fin < 0) return -1
      k = fin - 1
    } else if (texte[k] === '{' || texte[k] === '[') ouverts++
    else if ((texte[k] === '}' || texte[k] === ']') && --ouverts === 0) return k + 1
  }
  return -1
}

/** Les champs voulus du premier niveau : une clé du même nom, rangée plus profond, ne trompe pas. */
function champs(texte, voulus) {
  const lus = {}
  const passer = i => { while (i < texte.length && ' \r\n\t,'.includes(texte[i])) i++; return i }
  let i = passer(texte[0] === '{' ? 1 : 0)
  while (texte[i] === '"') {
    const finCle = finDe(texte, i)
    const cle = finCle < 0 ? null : texte.slice(i + 1, finCle - 1)
    if (cle === INTERDIT) return { lus, estArrete: true }
    const deuxPoints = finCle < 0 ? -1 : passer(finCle)
    if (texte[deuxPoints] !== ':') break
    const debut = passer(deuxPoints + 1)
    const fin = finDe(texte, debut)
    if (fin < 0) break
    if (voulus.includes(cle)) try { lus[cle] = JSON.parse(texte.slice(debut, fin)) } catch { /* valeur abîmée : comme absente */ }
    i = passer(fin)
  }
  return { lus, estArrete: false }
}

const morceau = (fichier, position, longueur) => {
  const tampon = Buffer.alloc(longueur)
  return tampon.subarray(0, readSync(fichier, tampon, 0, longueur, position))
}

function teteDe(fichier, taille) {
  let lus = {}
  for (const longueur of DEBUTS) {
    const lu = champs(morceau(fichier, 0, Math.min(longueur, taille)).toString('utf8'), ['sessionId', 'lastActivityAt', 'isArchived', 'title'])
    lus = lu.lus
    if (lus.title !== undefined || lu.estArrete || longueur >= taille) break
  }
  return lus
}

function queueDe(fichier, taille) {
  for (const longueur of FINS) {
    const tampon = morceau(fichier, Math.max(0, taille - longueur), Math.min(longueur, taille))
    const ancre = tampon.lastIndexOf(ANCRE)
    if (ancre >= 0) return champs(tampon.toString('utf8', ancre), ['spawnedFrom', 'lastTurnReport', 'turnWrapUp', 'postTurnSummary']).lus
    if (longueur >= taille) break
  }
  return {}
}

const TITRE_MAX = 120
const RAPPORT_MAX = 280
const CLE_SECRETE = /\b(?:[spr]k[-_]|gh[opsu]_|github_pat_|glpat-|xox[abpros]-|AKIA|AIza|eyJ)[\w.-]{12,}/g // un rapport peut en citer une

/** Un texte d'une ligne, coupé au mot, sans clé ni jeton. */
export function phrase(texte, max) {
  const propre = (typeof texte === 'string' ? texte : '').replace(CLE_SECRETE, '(clé masquée)').replace(/[\s⏎]+/g, ' ').trim()
  if (propre.length <= max) return propre
  const coupe = propre.slice(0, max - 1)
  const mot = coupe.lastIndexOf(' ')
  return `${coupe.slice(0, mot > max / 2 ? mot : max - 1).trimEnd()}…`
}

/** Une fiche de l'application, sans la lire en entier. */
export function lireFiche(chemin) {
  const fichier = openSync(chemin, 'r')
  try {
    const taille = fstatSync(fichier).size
    const tete = teteDe(fichier, taille)
    const queue = queueDe(fichier, taille)
    return {
      app: tete.sessionId ?? null,
      titre: phrase(tete.title, TITRE_MAX),
      parent: queue.spawnedFrom?.sessionId ?? null,
      rapport: phrase(queue.lastTurnReport || queue.turnWrapUp?.description || queue.postTurnSummary?.status_detail, RAPPORT_MAX),
      vu: Number(tete.lastActivityAt) || 0,
      estArchivee: tete.isArchived === true,
    }
  } finally { closeSync(fichier) }
}

/** Toutes les fiches, relues seulement quand leur date ou leur taille a changé. */
export function lireFiches({ racine, memoire = {} }) {
  const fiches = {}
  let relues = 0
  const parcourir = (relatif, niveau) => {
    for (const e of dossiers(join(racine, relatif))) {
      const ici = relatif ? `${relatif}/${e.name}` : e.name
      if (e.isDirectory()) { if (niveau < 2) parcourir(ici, niveau + 1); continue }
      if (!/^local_.+\.json$/.test(e.name)) continue
      try {
        const { mtimeMs: date, size: taille } = statSync(join(racine, ici))
        const connue = memoire[ici]
        if (connue?.date === date && connue.taille === taille) { fiches[ici] = connue; continue }
        fiches[ici] = { date, taille, ...lireFiche(join(racine, ici)) }
        relues++
      } catch { /* disparue ou occupée : au prochain passage */ }
    }
  }
  parcourir('', 0)
  return { fiches, relues, estChangee: relues > 0 || Object.keys(memoire).length !== Object.keys(fiches).length }
}

const RAMEAUX_MAX = 600
const FORMAT_FICHES = 1 // ce que familles-memoire.json garde de chaque fiche

/** Les conversations nées les unes des autres, la famille la plus récente d'abord. Une conversation seule n'y figure pas. */
export function relier(fiches, max = RAMEAUX_MAX) {
  const parApp = new Map()
  for (const f of fiches) if (f.app && !(parApp.get(f.app)?.vu >= f.vu)) parApp.set(f.app, f)
  const souche = f => {
    const vues = new Set([f.app])
    let ici = f
    while (parApp.has(ici.parent) && !vues.has(ici.parent)) { ici = parApp.get(ici.parent); vues.add(ici.app) }
    return ici.app
  }
  const familles = new Map()
  for (const f of parApp.values()) {
    const tete = souche(f)
    const { app, titre, parent, rapport, vu, estArchivee } = f
    familles.set(tete, [...(familles.get(tete) ?? []), { app, titre, parent: app === tete ? null : parent, rapport, vu, estArchivee }])
  }
  const recente = famille => Math.max(...famille.map(f => f.vu))
  const rangees = [...familles.values()].filter(famille => famille.length > 1).sort((a, b) => recente(b) - recente(a))
  const gardees = []
  for (const famille of rangees) {
    if (gardees.length && gardees.length + famille.length > max) break
    gardees.push(...famille.sort((a, b) => b.vu - a.vu))
  }
  return gardees
}

/** Tient familles.json à jour. Un passage où rien n'a bougé ne lit que les dates et n'écrit rien. */
export function tenirFamilles({ racine, sortie, cache, maintenant }) {
  const avant = lire(cache, {})
  const { fiches, relues, estChangee } = lireFiches({ racine, memoire: avant.format === FORMAT_FICHES ? avant.fiches : {} })
  const lues = Object.values(fiches)
  if (!lues.length) return { lues: 0, relues: 0, liees: 0 }
  if (estChangee) ecrire(cache, { format: FORMAT_FICHES, fiches })
  const rameaux = relier(lues)
  if (JSON.stringify(lire(sortie, {}).rameaux) !== JSON.stringify(rameaux)) ecrire(sortie, { maj: maintenant, rameaux })
  return { lues: lues.length, relues, liees: rameaux.length }
}

const RANG = 8 // les conversations nommées : celles qui pèsent le plus
const RETENTER = 6 * HEURE

/** Le nom des conversations qui pèsent le plus, lu dans les fiches de l'application. */
export function nommer({ suivi, racine, maintenant }) {
  const fiches = suivi.fiches ??= {}
  const rang = Object.entries(suivi.sessions).sort((a, b) => depense(b[1]) - depense(a[1])).slice(0, RANG).map(([id]) => id)
  const cherchees = rang.filter(id => !(fiches[id]?.chemin && existsSync(fiches[id].chemin)) && !(fiches[id]?.absenteA > maintenant - RETENTER))
  if (cherchees.length) {
    const tampon = Buffer.alloc(4096)
    const parcourir = (dossier, niveau) => {
      for (const e of dossiers(dossier)) {
        const chemin = join(dossier, e.name)
        if (e.isDirectory()) { if (niveau < 2) parcourir(chemin, niveau + 1); continue }
        if (!/^local_.+\.json$/.test(e.name)) continue
        // L'identifiant est écrit dans les premiers octets : inutile de lire des fiches qui pèsent jusqu'à 750 ko.
        try {
          const f = openSync(chemin, 'r')
          try {
            const debut = tampon.toString('utf8', 0, readSync(f, tampon, 0, tampon.length, 0))
            for (const id of cherchees) if (debut.includes(id)) fiches[id] = { chemin }
          } finally { closeSync(f) }
        } catch { /* disparue entre-temps */ }
      }
    }
    parcourir(racine, 0)
    for (const id of cherchees) if (!fiches[id]?.chemin) fiches[id] = { absenteA: maintenant }
  }
  return Object.fromEntries(rang.flatMap(id => {
    if (!fiches[id]?.chemin) return []
    try {
      const { titre, app } = lireFiche(fiches[id].chemin)
      return titre ? [[id, { titre, app }]] : []
    } catch { return [] }
  }))
}

const lire = (chemin, defaut) => { try { return JSON.parse(readFileSync(chemin, 'utf8')) } catch { return defaut } }
const ecrire = (chemin, objet) => ecrireAtomique(chemin, JSON.stringify(objet))

function principal() {
  const arg = nom => { const i = process.argv.indexOf(`--${nom}`); return i < 0 ? '' : process.argv[i + 1] ?? '' }
  const montre = process.argv.includes('--montre') ? texte => console.log(texte) : () => {}
  const sortie = process.env.CONSO_SORTIE ?? join(DONNEES, 'conso.json')
  const cache = process.env.CONSO_CACHE ?? join(DONNEES, 'conso-memoire.json')
  const racine = dossierDesFiches()
  const verrou = `${cache}.verrou`
  // Une seule mesure à la fois sur le PC ; un verrou de plus de trois minutes est celui d'une mesure morte.
  try { if (Date.now() - statSync(verrou).mtimeMs < 180_000) return; rmSync(verrou, { recursive: true, force: true }) } catch { /* pas de verrou */ }
  mkdirSync(dirname(verrou), { recursive: true })
  try { mkdirSync(verrou) } catch { return }
  try {
    const maintenant = Date.now()
    try {
      const f = tenirFamilles({ racine, sortie: process.env.CONSO_FAMILLES ?? join(dirname(sortie), 'familles.json'), cache: process.env.CONSO_FAMILLES_CACHE ?? join(dirname(cache), 'familles-memoire.json'), maintenant })
      montre(`${f.lues} fiches, ${f.relues} relues, ${f.liees} conversations liées, ${Date.now() - maintenant} ms`)
    } catch (e) { montre(`liens entre conversations non relevés : ${e.code ?? e.name}`) }
    const avant = lire(sortie, {})
    // À la minute : la même remise à zéro arrive parfois avec quelques millisecondes d'écart.
    const date = Math.round((Date.parse(arg('retour')) || 0) / 60_000) * 60_000 || (avant.retour ?? 0)
    const affichee = Number.parseFloat(arg('semaine'))
    // Une date de retour déjà passée vient d'une conversation qui n'a pas répondu depuis : son chiffre ne dit plus rien.
    const mesure = Number.isFinite(affichee) && (date > maintenant || !date) ? { retour: date || null, semaine: affichee } : null
    const etat = semaineEnCours({ avant, mesure, maintenant })
    // Sans date connue, la semaine part du dernier retour passé, sinon d'il y a sept jours, au jour près : elle ne bouge pas à chaque passage.
    const debut = etat.retour ? etat.retour - SEMAINE : Math.max(avant.retour ?? avant.debut ?? 0, Math.ceil((maintenant - SEMAINE) / JOUR) * JOUR)
    const repartie = Date.parse(arg('repartie'))
    if (arg('repartie') === 'non') delete etat.remise
    else if (repartie > debut && repartie <= maintenant) Object.assign(etat, { remise: { le: repartie, socle: 0 }, semaine: mesure?.semaine ?? null, refus: undefined })
    const suivi = relever({ base: process.env.CONSO_BASE ?? join(CONFIG, 'projects'), memoire: lire(cache, {}), debut, maintenant })
    poserRemise(suivi, etat.remise)
    const noms = nommer({ suivi, racine, maintenant })
    ecrire(cache, suivi)
    const total = Object.values(suivi.sessions).reduce((somme, s) => somme + depense(s), 0)
    // Un pour cent de la semaine vaut ce que toutes les conversations ont dépensé, divisé par ce que l'abonnement affiche en plus.
    const points = etat.semaine - (etat.remise?.socle ?? 0)
    const parPourcent = points >= NET && total > 0 ? total / points : (avant.parPourcent ?? null)
    const heure = Math.floor(maintenant / HEURE)
    ecrire(sortie, {
      maj: maintenant, debut: etat.remise?.le ?? debut, ...etat, total, parPourcent,
      // Seule la dépense repart avec la semaine : le reste porte sur les sept jours entiers. Une conversation revenue à 0 $ garde ainsi
      // sa petite courbe et ses créations.
      sessions: Object.fromEntries(Object.entries(suivi.sessions).filter(([, s]) => s.usd >= 0.005).map(([id, s]) => [id, {
        usd: depense(s), reponses: s.reponses, premiere: s.premiere, derniere: s.derniere, modeles: s.modeles,
        // Les vingt-quatre dernières heures, de la plus ancienne à la plus récente, pour la petite courbe.
        jour: Array.from({ length: 24 }, (_, i) => Math.round((s.heures[heure - 23 + i] ?? 0) * 100) / 100),
        ...(noms[id] ?? {}),
        ...(s.creations ? { creations: s.creations } : {}),
      }])),
      plan: abonnement(process.env.CONSO_ABONNEMENT ?? (process.env.CLAUDE_CONFIG_DIR ? join(CONFIG, '.claude.json') : join(homedir(), '.claude.json'))),
      codex: reserveCodex(process.env.CONSO_CODEX ?? join(homedir(), '.codex', 'sessions')),
    })
    const rang = Object.entries(suivi.sessions).sort((a, b) => depense(b[1]) - depense(a[1])).slice(0, 6)
    montre(`${Object.keys(suivi.fichiers).length} journaux, ${Object.keys(suivi.sessions).length} conversations, ${total.toFixed(0)} $ au prix public, 1 % ≈ ${parPourcent?.toFixed(1)} $, ${Date.now() - maintenant} ms`)
    if (etat.remise) montre(`semaine repartie à zéro le ${new Date(etat.remise.le).toLocaleString('fr-FR')}, à ${etat.remise.socle} %`)
    for (const [id, s] of rang) montre(`${id.slice(0, 8)} ${depense(s).toFixed(1)} $ ${parPourcent ? `${(depense(s) / parPourcent).toFixed(1)} %` : ''}`)
  } finally { rmSync(verrou, { recursive: true, force: true }) }
}

if (estLance(import.meta.url)) principal()
