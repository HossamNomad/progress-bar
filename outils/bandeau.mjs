#!/usr/bin/env node
// Ce que l'application sait d'une conversation et que le mod ne peut pas chercher lui-même : son titre, ses identifiants
// successifs, ses pages publiées.
//   node bandeau.mjs contexte <id de session> [dossier de travail] [--garder]   → une ligne de JSON
// Avec --garder, le range aussi dans contextes/<id>.json : le premier dessin l'a tout de suite.
import fs from 'node:fs'
import path from 'node:path'

import { dossierDesFiches } from './conso.mjs'
import { DONNEES, estLance } from './lieu.mjs'

const FICHES = dossierDesFiches()
const CONTEXTES = path.join(DONNEES, 'contextes')
const TRENTE_JOURS = 30 * 24 * 3600 * 1000

const lireJson = (f, defaut) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'))
  } catch {
    return defaut
  }
}

// Les fiches de l'application, une par conversation.
function fichiersFiches(racine) {
  const liste = []
  const parcourir = (dossier, niveau) => {
    for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
      const p = path.join(dossier, e.name)
      if (e.isDirectory() && niveau < 2) parcourir(p, niveau + 1)
      else if (/^local_.+\.json$/.test(e.name)) liste.push(p)
    }
  }
  try {
    parcourir(racine, 0)
  } catch {
    // application absente ou dossier déplacé : pas de fiche
  }
  return liste
}

// Une fiche pèse jusqu'à 750 ko et il y en a plus de mille, mais l'id du moteur est écrit dans les premiers octets :
// on lit le début de toutes, et en entier seulement la bonne. Tout lire prenait cinq secondes.
const DEBUT = 4096
async function debutDe(p) {
  const f = await fs.promises.open(p)
  try {
    const { buffer, bytesRead } = await f.read(Buffer.alloc(DEBUT), 0, DEBUT, 0)
    return buffer.toString('utf8', 0, bytesRead)
  } finally {
    await f.close()
  }
}

function lireFiche(p, id) {
  try {
    const texte = fs.readFileSync(p, 'utf8')
    if (!texte.includes(id)) return null
    const o = JSON.parse(texte)
    if (o.cliSessionId !== id && o.lastAssistantCliSessionId !== id) return null
    return {
      app: o.sessionId,
      titre: o.title ?? '',
      cwd: o.cwd ?? '',
      cli: [o.cliSessionId, o.lastAssistantCliSessionId].filter(Boolean),
      parent: o.spawnedFrom?.sessionId ?? null,
      pages: (o.publishedArtifacts ?? []).map(a => ({ url: a.url, titre: a.title ?? '', source: a.sourcePath ?? null })),
    }
  } catch {
    return null // fiche en cours d'écriture ou effacée entre-temps
  }
}

// La fiche d'une conversation. L'id précédent du moteur n'est écrit que loin dans la fiche : on ne le cherche
// que dans les dernières touchées, là où se trouve une conversation qui vient de changer d'id.
const TOUCHEES = 12
export async function ficheDe(id, racine = FICHES, app = null) {
  const tous = fichiersFiches(racine)
  // Déjà rencontrée : sa fiche porte l'id de l'application, inutile d'ouvrir les autres.
  const directe = app ? tous.find(p => path.basename(p) === `${app}.json`) : undefined
  const deja = directe ? lireFiche(directe, id) : null
  if (deja) return deja
  const fichiers = await Promise.all(
    tous.map(async p => {
      const [debut, s] = await Promise.all([debutDe(p).catch(() => ''), fs.promises.stat(p).catch(() => null)])
      return { p, mtime: s?.mtimeMs ?? 0, sienne: debut.includes(id) }
    }),
  )
  fichiers.sort((a, b) => b.mtime - a.mtime)
  const autres = fichiers.filter(f => !f.sienne).slice(0, TOUCHEES)
  for (const { p } of [...fichiers.filter(f => f.sienne), ...autres]) {
    const fiche = lireFiche(p, id)
    if (fiche) return fiche
  }
  return null
}

const ID_SUR = /^[0-9a-z-]{8,64}$/i
const fichierContexte = (id, dossier) => path.join(dossier, `${id}.json`)

export async function contexte(id, { racine = FICHES, dossier = CONTEXTES } = {}) {
  const avant = ID_SUR.test(id) ? lireJson(fichierContexte(id, dossier), null) : null
  const fiche = await ficheDe(id, racine, avant?.app ?? null)
  const pages = new Map()
  for (const p of fiche?.pages ?? []) if (/^https:\/\//.test(p.url ?? '')) pages.set(p.url, p)
  return {
    id,
    app: fiche?.app ?? null,
    titre: fiche?.titre ?? '',
    front: null, // le projet se lit dans le dossier de travail, par la barre elle-même
    motif: null,
    ids: [...new Set([id, ...(fiche?.cli ?? []), ...(avant?.ids ?? [])])],
    pages: [...pages.values()].slice(-6).reverse(),
    apercus: [],
  }
}

// Écrit d'un coup (fichier provisoire puis renommage) : une lecture en cours ne tombe jamais sur un fichier à moitié écrit.
export function garder(vu, dossier = CONTEXTES, maintenant = Date.now()) {
  if (!ID_SUR.test(vu.id)) return null
  fs.mkdirSync(dossier, { recursive: true })
  const sortie = fichierContexte(vu.id, dossier)
  const tmp = `${sortie}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(vu))
  fs.renameSync(tmp, sortie)
  // Une conversation pas rouverte depuis un mois refera le sien : le dossier ne grossit pas sans fin.
  for (const nom of fs.readdirSync(dossier)) {
    const f = path.join(dossier, nom)
    try {
      if (/\.(json|tmp)$/.test(nom) && fs.statSync(f).mtimeMs < maintenant - TRENTE_JOURS) fs.rmSync(f)
    } catch {
      // déjà effacé par une autre session
    }
  }
  return sortie
}

if (estLance(import.meta.url)) {
  const [cmd, id, ...reste] = process.argv.slice(2)
  if (cmd !== 'contexte' || !id) {
    console.error('usage : contexte <id de session> [dossier de travail] [--garder]')
    process.exit(1)
  }
  const vu = await contexte(id)
  if (reste.includes('--garder')) garder(vu)
  console.log(JSON.stringify(vu))
}
