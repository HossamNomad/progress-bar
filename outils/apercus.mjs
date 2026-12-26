// Aperçus du bandeau et du tableau de bord : une image, une vidéo, une page locale ou une adresse web.
//   import { fabriquer, fabriquerTout } from './apercus.mjs'
//   await fabriquer(source, 'x.png')       // → x.png, 320×200, ou une erreur en une ligne
//   await fabriquerTout(source, 'x.png')   // → le nombre de vues ; écrit aussi x.webp (vignette), x-t.webp (timbre),
//                                          //   x-1.webp … x-4.webp (grandes) et x-1p.webp … x-4p.webp (les mêmes en petit)
// Une page se visite : haut, milieu, bas, puis téléphone. Un film donne quatre instants. Un format vertical se montre entier.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'

import { DONNEES } from './lieu.mjs'

export const DOSSIER = process.env.APERCUS_DOSSIER ?? path.join(DONNEES, 'apercus')
export const LARGEUR = 320
export const HAUTEUR = 200
export const VUES_MAX = 4
const GRANDE = [560, 350]
const PETITE = [192, 120]
const TIMBRE = [96, 60]
// Quatre grandes vues tiennent, une fois encodées, dans une seule image animée du bandeau (131 072 caractères au plus).
const POIDS_GRANDE = 23_000
const POIDS_VIGNETTE = 9_000
const POIDS_PETITE = 3_200
const POIDS_TIMBRE = 1_300

const dansLePath = noms => (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).flatMap(d => noms.map(n => path.join(d, n)))
const CHROME = [
  ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap(d => [
    path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ...dansLePath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']),
].find(p => fs.existsSync(p))

export const FFMPEG = (() => {
  const trouve = [...dansLePath(['ffmpeg.exe', 'ffmpeg']), '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find(f => fs.existsSync(f))
  if (trouve) return trouve
  const base = path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages')
  try {
    for (const d of fs.readdirSync(base)) {
      if (!/ffmpeg/i.test(d)) continue
      for (const v of fs.readdirSync(path.join(base, d))) {
        const f = path.join(base, d, v, 'bin', 'ffmpeg.exe')
        if (fs.existsSync(f)) return f
      }
    }
  } catch {
    // pas de paquet winget : pas d'aperçu
  }
  return null
})()

const EXT_IMAGE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i
const EXT_VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i
const EXT_PAGE = /\.html?$/i

export const genreDe = source =>
  /^https?:\/\//i.test(source)
    ? 'adresse'
    : EXT_IMAGE.test(source)
      ? 'image'
      : EXT_VIDEO.test(source)
        ? 'video'
        : EXT_PAGE.test(source)
          ? 'page'
          : null

const lancer = (programme, args, delai) =>
  new Promise(ok => {
    const enfant = spawn(programme, args, { stdio: 'ignore', windowsHide: true })
    const t = setTimeout(() => enfant.kill(), delai)
    enfant.on('exit', code => (clearTimeout(t), ok(code)))
    enfant.on('error', () => (clearTimeout(t), ok(1)))
  })

const pleine = f => fs.existsSync(f) && fs.statSync(f).size > 0

// Une capture haute se cadre sur son haut (le premier écran), une photo sur son centre. 200 couleurs suffisent à cette taille.
const CADRE =
  `scale=${LARGEUR}:${HAUTEUR}:force_original_aspect_ratio=increase:flags=lanczos,` +
  `crop=${LARGEUR}:${HAUTEUR}:(iw-${LARGEUR})/2:'if(gt(ih,iw),0,(ih-${HAUTEUR})/2)',split[a][b];` +
  '[a]palettegen=max_colors=200:stats_mode=single[p];[b][p]paletteuse=dither=sierra2_4a'

// L'application n'affiche un PNG que s'il ne contient que ces blocs ; ffmpeg y ajoute la taille d'impression (pHYs) et
// l'image était alors remplacée par son texte.
const BLOCS = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'])
export function nettoyerPng(b) {
  const gardes = [b.subarray(0, 8)]
  for (let i = 8; i + 12 <= b.length; ) {
    const fin = i + 12 + b.readUInt32BE(i)
    const type = b.toString('latin1', i + 4, i + 8)
    if (fin > b.length) throw new Error('APERCU-IMPOSSIBLE image tronquée')
    if (BLOCS.has(type)) gardes.push(b.subarray(i, fin))
    if (type === 'IEND') return Buffer.concat(gardes)
    i = fin
  }
  throw new Error('APERCU-IMPOSSIBLE image tronquée')
}

// Une image toute noire ou toute blanche (fondu d'ouverture, page restée vide) n'apprend rien : compressée, elle ne pèse rien.
export const estVide = b => {
  let poids = 0
  for (let i = 8; i + 12 <= b.length; i += 12 + b.readUInt32BE(i)) if (b.toString('latin1', i + 4, i + 8) === 'IDAT') poids += b.readUInt32BE(i)
  return poids < 600
}

const TYPES = {
  '.html': 'text/html', '.htm': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4',
}

// Ouverte comme un fichier, une page n'a pas le droit de charger ses modules : une scène 3D restait vide.
// On la sert donc le temps de la photo, sur cette machine seulement, et rien au-dessus du dossier dont elle a besoin.
async function servir(page) {
  const texte = fs.readFileSync(page, 'utf8')
  const remontees = Math.min(3, Math.max(0, ...[...texte.matchAll(/["'(=]((?:\.\.\/)+)/g)].map(m => m[1].length / 3)))
  const racine = path.resolve(path.dirname(page), '../'.repeat(remontees) || '.')
  const fichierDe = url => {
    try {
      return path.join(racine, decodeURIComponent(new URL(url, 'http://x').pathname))
    } catch {
      return ''
    }
  }
  const serveur = http.createServer((q, r) => {
    const fichier = fichierDe(q.url)
    if (!fichier.startsWith(racine + path.sep)) return r.writeHead(404).end()
    fs.readFile(fichier, (erreur, contenu) => {
      if (erreur) return r.writeHead(404).end()
      r.writeHead(200, { 'content-type': TYPES[path.extname(fichier).toLowerCase()] ?? 'application/octet-stream' }).end(contenu)
    })
  })
  await new Promise((ok, non) => serveur.on('error', non).listen(0, '127.0.0.1', ok))
  const chemin = path.relative(racine, page).split(path.sep).map(encodeURIComponent).join('/')
  return {
    adresse: `http://127.0.0.1:${serveur.address().port}/${chemin}`,
    fermer: () => (serveur.close(), serveur.closeAllConnections()),
  }
}

const pause = ms => new Promise(ok => setTimeout(ok, ms))

// Le minimum pour piloter Chrome : une commande, une réponse, et les évènements à qui les attend.
async function brancher(adresse) {
  const fil = new WebSocket(adresse)
  await new Promise((ok, non) => ((fil.onopen = ok), (fil.onerror = () => non(new Error('APERCU-IMPOSSIBLE Chrome ne répond pas')))))
  const attentes = new Map()
  const abonnes = []
  let n = 0
  fil.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (!m.id) return abonnes.forEach(f => f(m))
    const a = attentes.get(m.id)
    attentes.delete(m.id)
    m.error ? a?.non(new Error(`APERCU-IMPOSSIBLE ${m.error.message}`)) : a?.ok(m.result)
  }
  fil.onclose = () => attentes.forEach(a => a.non(new Error('APERCU-IMPOSSIBLE Chrome s’est fermé')))
  return {
    dire: (method, params = {}) => new Promise((ok, non) => (attentes.set(++n, { ok, non }), fil.send(JSON.stringify({ id: n, method, params })))),
    ecouter: f => abonnes.push(f),
    fermer: () => fil.close(),
  }
}

// Les compteurs de visites ne doivent pas prendre une photo pour un visiteur.
const COMPTEURS = ['*google-analytics.com*', '*googletagmanager.com*', '*facebook.net*', '*facebook.com/tr*', '*clarity.ms*', '*plausible.io*', '*posthog.com*', '*/_vercel/insights/*', '*/_vercel/speed-insights/*']

// Un bandeau de cookies cacherait le bas de la photo : on le masque, sans rien accepter ni refuser.
const SANS_BANDEAU = `(() => {
  for (const e of document.querySelectorAll('body *')) {
    const texte = e.innerText ?? ''
    if (texte.length > 900 || !/cookie|consent|traceur|votre choix/i.test(texte) || !/refuser|accepter|reject|accept|decline/i.test(texte)) continue
    if (['fixed', 'sticky'].includes(getComputedStyle(e).position)) e.style.setProperty('display', 'none', 'important')
  }
})()`

// Un navigateur à la fois, toutes conversations confondues, et jamais quand la mémoire manque : une vignette ne vaut pas un plantage.
const MEMOIRE_MIN = Number(process.env.APERCUS_MEMOIRE_MIN ?? 1.2 * 2 ** 30)
async function monTour() {
  if (os.freemem() < MEMOIRE_MIN) throw new Error('APERCU-REPORTE la mémoire du PC est presque pleine : relancer « apercu » plus tard')
  const tour = path.join(DOSSIER, '.visite')
  fs.mkdirSync(DOSSIER, { recursive: true })
  const vivant = () => {
    try {
      return Date.now() - fs.statSync(tour).mtimeMs < 90_000 && process.kill(Number(fs.readFileSync(tour, 'utf8')), 0)
    } catch {
      return false
    }
  }
  for (let i = 0; i < 180; i++) {
    try {
      fs.writeFileSync(tour, String(process.pid), { flag: 'wx' })
      break
    } catch {
      if (!vivant()) fs.rmSync(tour, { force: true })
      else await pause(500)
    }
  }
  // Une visite peut durer : on dit régulièrement que ce tour est toujours pris.
  const pouls = setInterval(() => {
    try {
      if (fs.readFileSync(tour, 'utf8') === String(process.pid)) fs.utimesSync(tour, new Date(), new Date())
    } catch {}
  }, 20_000)
  return () => {
    clearInterval(pouls)
    try {
      if (fs.readFileSync(tour, 'utf8') === String(process.pid)) fs.rmSync(tour, { force: true })
    } catch {}
  }
}

// Visite une page et photographie jusqu'à `vues` écrans : haut, milieu, bas, téléphone. Rend les fichiers PNG, dans cet ordre.
async function visiter(adresse, prefixe, vues) {
  if (!CHROME) throw new Error('APERCU-IMPOSSIBLE Chrome introuvable')
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'bandeau-apercu-'))
  const chrome = spawn(
    CHROME,
    [
      '--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      `--user-data-dir=${profil}`, '--window-size=1280,800', '--remote-debugging-port=0', 'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  )
  const parti = new Promise(ok => (chrome.on('exit', ok), chrome.on('error', ok)))
  const coupure = setTimeout(() => chrome.kill(), 60_000)
  const photos = []
  let page
  try {
    const porte = path.join(profil, 'DevToolsActivePort')
    for (let i = 0; i < 150 && !pleine(porte); i++) await pause(100)
    if (!pleine(porte)) throw new Error('APERCU-IMPOSSIBLE Chrome ne démarre pas')
    const port = fs.readFileSync(porte, 'utf8').split('\n')[0].trim()
    const cibles = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    page = await brancher(cibles.find(c => c.type === 'page').webSocketDebuggerUrl)
    const enCours = new Set()
    let mouvement = Date.now()
    let chargee = false
    page.ecouter(({ method, params }) => {
      if (method === 'Page.loadEventFired') chargee = true
      if (method === 'Network.requestWillBeSent' && !params.request.url.startsWith('data:')) enCours.add(params.requestId)
      else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') enCours.delete(params.requestId)
      else return
      mouvement = Date.now()
    })
    const { dire } = page
    const evaluer = async expression => (await dire('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value
    // Prête : chargée, puis une seconde sans réseau (dix au plus : certaines pages ne se taisent jamais).
    const calme = async (max = 10_000) => {
      const limite = Date.now() + max
      while (Date.now() < limite && !(chargee && enCours.size === 0 && Date.now() - mouvement > 900)) await pause(100)
      await pause(700)
    }
    const aller = async () => {
      chargee = false
      enCours.clear()
      mouvement = Date.now()
      const r = await dire('Page.navigate', { url: adresse })
      if (r.errorText) throw new Error(`APERCU-IMPOSSIBLE page injoignable (${r.errorText}) : ${adresse}`)
      await calme()
    }
    const photo = async nom => {
      const fichier = `${prefixe}.${nom}.png`
      await evaluer(SANS_BANDEAU).catch(() => {})
      const { data } = await dire('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
      fs.writeFileSync(fichier, Buffer.from(data, 'base64'))
      photos.push(fichier)
      return fichier
    }
    await Promise.all([dire('Page.enable'), dire('Network.enable'), dire('Runtime.enable')])
    await dire('Network.setBlockedURLs', { urls: COMPTEURS }).catch(() => {})
    await dire('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await aller()
    const hote = String(await evaluer('location.hostname'))
    if (/(^|\.)vercel\.com$|^accounts\.google\.com$|^login\.microsoftonline\.com$/.test(hote) && !adresse.includes(hote)) {
      throw new Error(`APERCU-IMPOSSIBLE cette adresse demande une connexion : ${adresse}`)
    }
    // Une scène 3D met parfois quelques secondes à se dessiner : on lui laisse une deuxième chance.
    const haut = await photo('haut')
    if (await uni(haut)) await pause(5000).then(() => photo('haut')).then(() => photos.pop())
    if (vues > 1) {
      const course = Number(await evaluer('Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0) - innerHeight')) || 0
      if (course > 500) {
        for (const [nom, part] of [['milieu', 0.36], ['bas', 0.74]]) {
          await evaluer(`window.scrollTo({ top: ${Math.round(course * part)}, behavior: 'instant' })`)
          await pause(1300)
          await photo(nom)
        }
      }
      await dire('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
      await aller()
      await photo('telephone')
    }
    return photos
  } catch (e) {
    for (const f of photos) fs.rmSync(f, { force: true })
    throw e
  } finally {
    clearTimeout(coupure)
    await Promise.race([page?.dire('Browser.close').catch(() => {}), pause(1500)])
    page?.fermer()
    await Promise.race([parti, pause(3000)])
    chrome.kill()
    // Chrome rend parfois ses fichiers une seconde après sa sortie : un profil resté là n'est pas une erreur.
    try {
      fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch {}
  }
}

// Ce que contient la source : ses dimensions telles qu'on les voit (un téléphone filme couché et note la rotation), et sa durée.
const FFPROBE = FFMPEG && path.join(path.dirname(FFMPEG), path.basename(FFMPEG).replace('ffmpeg', 'ffprobe'))
function mesurer(source) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', source], {
    encoding: 'utf8', timeout: 20_000, windowsHide: true,
  })
  try {
    const { streams: [s], format } = JSON.parse(r.stdout)
    const couche = Math.abs(s.side_data_list?.find(d => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90
    return { l: couche ? s.height : s.width, h: couche ? s.width : s.height, duree: Number(format?.duration) || 0 }
  } catch {
    return { l: 0, h: 0, duree: 0 }
  }
}

// Un format vertical se pose entier sur lui-même, flouté ; le reste remplit le cadre.
const remplir = (l, h, haut) =>
  `scale=${l}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${l}:${h}:(iw-${l})/2:'if(gt(ih,iw),(ih-${h})*${haut},(ih-${h})/2)'`
const entier = (l, h) =>
  `split[a][b];[a]scale=${l}:${h}:force_original_aspect_ratio=increase,crop=${l}:${h},boxblur=16:2,eq=brightness=-0.12[f];[b]scale=-2:${h}:flags=lanczos[v];[f][v]overlay=(W-w)/2:0`

// Écrit une image WebP sous le poids demandé, en baissant la qualité s'il le faut. Rend faux si l'image est illisible ou unie.
async function webp(source, sortie, filtre, plafond, instant = null, plancher = 420) {
  const tmp = `${sortie}.${process.pid}.webp`
  try {
    for (const qualite of [68, 56, 44, 32, 20]) {
      fs.rmSync(tmp, { force: true })
      await lancer(
        FFMPEG,
        ['-hide_banner', '-loglevel', 'error', '-y', ...(instant === null ? [] : ['-ss', String(instant)]), '-i', source, '-frames:v', '1', '-vf', filtre, '-c:v', 'libwebp', '-quality', String(qualite), '-compression_level', '6', '-f', 'webp', tmp],
        30_000,
      )
      if (!pleine(tmp) || fs.statSync(tmp).size < plancher) return false
      if (fs.statSync(tmp).size <= plafond) break
    }
    fs.renameSync(tmp, sortie)
    return true
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

// Vrai si l'image n'a qu'une couleur (page restée vide, fondu au noir).
async function uni(fichier) {
  const essai = `${fichier}.uni.webp`
  const pleineDeChoses = await webp(fichier, essai, remplir(LARGEUR, HAUTEUR, 0), POIDS_VIGNETTE)
  fs.rmSync(essai, { force: true })
  return !pleineDeChoses
}

export function verifier(source) {
  const genre = genreDe(source)
  if (!genre) throw new Error(`APERCU-IMPOSSIBLE ${source} : il faut une image, une vidéo, une page .html ou une adresse web`)
  if (/^https:\/\/claude\.ai\//i.test(source)) {
    throw new Error("APERCU-IMPOSSIBLE une page claude.ai est privée : donner plutôt son fichier .html ou une capture")
  }
  if (genre !== 'adresse' && !fs.existsSync(source)) throw new Error(`APERCU-IMPOSSIBLE fichier absent : ${source}`)
  if (!FFMPEG) throw new Error('APERCU-IMPOSSIBLE ffmpeg introuvable')
  return genre
}

async function photographier(source, genre, prefixe, vues) {
  const rendre = await monTour()
  const servie = genre === 'page' ? await servir(path.resolve(source)) : null
  try {
    const adresse = servie?.adresse ?? source
    return await visiter(adresse, prefixe, vues)
  } finally {
    servie?.fermer()
    rendre()
  }
}

// Les fichiers qui accompagnent un aperçu PNG : sa vignette, son timbre, ses grandes vues et leurs petites copies.
export const fichiersDe = png => {
  const base = png.replace(/\.png$/i, '')
  const rang = suffixe => Array.from({ length: VUES_MAX }, (_, i) => `${base}-${i + 1}${suffixe}.webp`)
  return { png, vignette: `${base}.webp`, timbre: `${base}-t.webp`, vues: rang(''), petites: rang('p') }
}
export const effacerApercu = png => Object.values(fichiersDe(png)).flat().forEach(f => fs.rmSync(f, { force: true }))

// Les petites tailles se tirent des grandes, déjà bien cadrées. Un aperçu d'avant, sans grande vue, reçoit au moins vignette et timbre.
export async function decliner(png, source = png) {
  const { vignette, timbre, vues, petites } = fichiersDe(png)
  if (!pleine(vignette)) await webp(source, vignette, remplir(LARGEUR, HAUTEUR, 0), POIDS_VIGNETTE)
  await Promise.all([
    pleine(vignette) && webp(vignette, timbre, remplir(...TIMBRE, 0), POIDS_TIMBRE, null, 40),
    ...vues.map((v, i) => (pleine(v) ? webp(v, petites[i], remplir(...PETITE, 0), POIDS_PETITE, null, 40) : fs.rmSync(petites[i], { force: true }))),
  ])
}

// Un PC éteint en plein travail laisse des fichiers à moitié faits, au nom du processus qui les écrivait : ils partent au passage suivant.
const RESTE = /\.(png|webp)\.\d+(\.[\w-]+)*\.(png|webp)$/i
// Chrome rend parfois ses fichiers après sa sortie : son profil d'une heure passée part aussi.
const PROFIL = /^bandeau-apercu-[A-Za-z0-9]{6}$/
export function balayer(dossier = DOSSIER, maintenant = Date.now(), temporaire = os.tmpdir()) {
  for (const nom of fs.existsSync(temporaire) ? fs.readdirSync(temporaire) : []) {
    if (!PROFIL.test(nom)) continue
    const f = path.join(temporaire, nom)
    try {
      if (maintenant - fs.statSync(f).mtimeMs > 3_600_000) fs.rmSync(f, { recursive: true, force: true })
    } catch {
      // encore tenu : au prochain passage
    }
  }
  for (const d of [dossier, path.join(dossier, 'auto')]) {
    for (const nom of fs.existsSync(d) ? fs.readdirSync(d) : []) {
      const f = path.join(d, nom)
      try {
        if (RESTE.test(nom) && maintenant - fs.statSync(f).mtimeMs > 3_600_000) fs.rmSync(f)
      } catch {
        // déjà parti
      }
    }
  }
}

// Une source, ou plusieurs séparées par « | » : quatre sites d'un même lot, quatre captures d'une même page.
export async function fabriquerTout(source, sortie) {
  balayer()
  const sources = String(source).split('|').map(s => s.trim()).filter(Boolean).slice(0, VUES_MAX)
  const genres = sources.map(verifier)
  const { vignette, vues } = fichiersDe(sortie)
  fs.mkdirSync(path.dirname(sortie), { recursive: true })
  const visite = g => g === 'page' || g === 'adresse'
  const photos = []
  let n = 0
  try {
    for (const [i, s] of sources.entries()) {
      if (visite(genres[i])) photos.push(...(await photographier(s, genres[i], `${sortie}.${process.pid}.${i}`, sources.length > 1 ? 1 : VUES_MAX)))
      else if (sources.length > 1) photos.push(s)
    }
    await fabriquer(photos[0] ?? sources[0], sortie)
    const [l, h] = GRANDE
    let premiere = null
    const vue = async (origine, filtre, instant = null) => {
      if (n >= VUES_MAX || !(await webp(origine, vues[n], filtre, POIDS_GRANDE, instant))) return
      if (n && fs.readFileSync(vues[n]).equals(fs.readFileSync(vues[n - 1]))) return
      premiere ??= { origine, instant }
      n++
    }
    // Où couper un format vertical pour la vignette : le haut d'une page, le tiers haut d'un film (là où sont les visages).
    let haut = 0
    if (photos.length) {
      for (const p of photos) {
        const m = mesurer(p)
        await vue(p, m.h > m.l * 1.05 && m.h < m.l * 2.4 ? entier(l, h) : remplir(l, h, 0), genreDe(p) === 'video' ? (m.duree * 0.4).toFixed(2) : null)
      }
    } else {
      const m = mesurer(sources[0])
      const vertical = m.h > m.l * 1.05
      if (genres[0] === 'video') {
        haut = 0.28
        const instants = m.duree > 3 ? [0.08, 0.34, 0.6, 0.86].map(p => (m.duree * p).toFixed(2)) : [0]
        for (const t of instants) await vue(sources[0], vertical ? entier(l, h) : remplir(l, h, 0.5), t)
      } else if (m.h > m.l * 2.4) {
        // Une page capturée en entier : on la parcourt.
        for (const part of [0, 0.45, 0.9]) await vue(sources[0], `crop=iw:min(ih\\,iw*${h / l}):0:(ih-oh)*${part},${remplir(l, h, 0)}`)
      } else {
        await vue(sources[0], vertical ? entier(l, h) : remplir(l, h, 0.5))
      }
    }
    if (premiere) await webp(premiere.origine, vignette, remplir(LARGEUR, HAUTEUR, haut), POIDS_VIGNETTE, premiere.instant)
    for (const reste of vues.slice(n)) fs.rmSync(reste, { force: true })
    await decliner(sortie)
    return n
  } catch (e) {
    effacerApercu(sortie)
    throw e
  } finally {
    // Seules nos propres captures s'effacent, jamais une source.
    for (const p of photos) if (p.startsWith(`${sortie}.${process.pid}.`)) fs.rmSync(p, { force: true })
  }
}

export async function fabriquer(source, sortie) {
  const genre = verifier(source)
  fs.mkdirSync(path.dirname(sortie), { recursive: true })
  const tmp = `${sortie}.${process.pid}`
  let image = source
  const photos = []
  try {
    if (genre === 'page' || genre === 'adresse') {
      photos.push(...(await photographier(source, genre, tmp, 1)))
      image = photos[0]
    }
    // Un film s'ouvre souvent au noir : on avance alors un peu plus loin.
    let png = null
    for (const instant of genre === 'video' ? ['0.6', '3', '9'] : [null]) {
      fs.rmSync(`${tmp}.png`, { force: true })
      await lancer(
        FFMPEG,
        ['-hide_banner', '-loglevel', 'error', '-y', ...(instant ? ['-ss', instant] : []), '-i', image, '-frames:v', '1', '-vf', CADRE, '-f', 'image2', '-c:v', 'png', `${tmp}.png`],
        30000,
      )
      if (!pleine(`${tmp}.png`)) break
      png = nettoyerPng(fs.readFileSync(`${tmp}.png`))
      if (!estVide(png)) break
    }
    if (!png) throw new Error(`APERCU-IMPOSSIBLE image illisible : ${source}`)
    if (estVide(png)) throw new Error(`APERCU-VIDE image d'une seule couleur : ${source}`)
    fs.writeFileSync(`${tmp}.png`, png)
    fs.renameSync(`${tmp}.png`, sortie)
    return sortie
  } finally {
    fs.rmSync(`${tmp}.png`, { force: true })
    for (const p of photos) fs.rmSync(p, { force: true })
  }
}
