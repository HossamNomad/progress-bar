// Where things are on this computer: the folder the bar keeps its own files in, the project a conversation works on, and the
// program that opens an address.
import type { EngineInterface as Dollar } from 'claude-code'

type Systeme = 'windows' | 'macos' | 'linux' | 'wsl'

const lieux = { config: null as string | null, maison: '', systeme: 'linux' as Systeme }

const propre = (chemin: string | undefined) => (chemin ?? '').replace(/\\/g, '/').replace(/(?!^)\/+$/, '')
const estAbsolu = (chemin: string) => /^(?:[a-z]:\/|\/)/i.test(chemin)

// Read once, before anything is drawn or written.
export async function situer($: Dollar) {
  if (lieux.config !== null) return
  const [config, profil, maison, info] = await Promise.all([
    $.env.get('CLAUDE_CONFIG_DIR'),
    $.env.get('USERPROFILE'),
    $.env.get('HOME'),
    $.session.info().catch(() => null),
  ])
  lieux.maison = [profil, maison].map(propre).find(estAbsolu) ?? ''
  lieux.config = [propre(config), lieux.maison && `${lieux.maison}/.claude`].find(estAbsolu) ?? `${propre(await $.session.root().catch(() => '.'))}/.claude`
  if (info?.platform && info.platform !== 'unknown') lieux.systeme = info.platform
}

// A file of the bar's own.
export const dans = (nom: string) => {
  if (lieux.config === null) throw new Error('No home folder: the bar has nowhere to keep its files.')
  return `${lieux.config}/progress-bar/${nom}`
}
export const estALaBarre = (chemin: string) => lieux.config !== null && chemin.startsWith(dans(''))

// --- The project of a folder ---

export type Lieu = { nom: string; dossier: string }

// Folders that hold projects without being one.
const RAYONS = new Set(
  'bureau code desktop dev developer development documents downloads git github home projects projets repos repositories sites source src work workspace workspaces'.split(' '),
)
// Names that say something only with the folder above them.
const COMMUNS = new Set('api app apps backend client code docs frontend main packages project repo server site src web website www'.split(' '))
// Made for one conversation, or by the system.
const DE_PASSAGE = /^\/(?:private\/)?(?:tmp|var)(?:\/|$)|\/appdata\/local\/temp(?:\/|$)|\/scratch-workspaces(?:\/|$)/i

export const projetDuDossier = (racine: string, maison: string): Lieu | null => {
  const dossier = propre(racine).replace(/\/\.claude\/worktrees\/[^/]+$/, '')
  const [nom = '', parent = ''] = dossier.split('/').reverse()
  const estChezSoi = (chemin: string) => chemin.toLowerCase() === propre(maison).toLowerCase()
  if (!estAbsolu(`${dossier}/`) || nom === '' || /^[a-z]:$/i.test(nom) || nom.startsWith('.') || estChezSoi(dossier) || DE_PASSAGE.test(dossier)) return null
  const auDessus = dossier.slice(0, -nom.length - 1)
  if (RAYONS.has(nom.toLowerCase()) && (estChezSoi(auDessus) || !auDessus.includes('/'))) return null
  const seul = !COMMUNS.has(nom.toLowerCase()) || parent === '' || estChezSoi(auDessus) || RAYONS.has(parent.toLowerCase()) || /^[a-z]:$/i.test(parent)
  return { nom: seul ? nom : `${parent} ${nom}`, dossier }
}

// This conversation's project: its repository, else the folder it was opened in.
export async function projetDIci($: Dollar): Promise<Lieu | null> {
  const [depot, racine] = await Promise.all([$.session.repo().catch(() => null), $.session.root().catch(() => '')])
  return (depot ? projetDuDossier(depot.root, lieux.maison) : null) ?? projetDuDossier(racine, lieux.maison)
}

// --- Opening an address ---

// Never through a shell: an "&" in an address must stay an "&".
const OUVREURS: Record<Systeme, string[]> = {
  windows: ['rundll32', 'url.dll,FileProtocolHandler'],
  wsl: ['rundll32.exe', 'url.dll,FileProtocolHandler'],
  macos: ['open'],
  linux: ['xdg-open'],
}

// Under WSL the browser is Windows': a file needs the name Windows gives it.
async function vueDeWindows($: Dollar, adresse: string) {
  if (lieux.systeme !== 'wsl' || !adresse.startsWith('file://')) return adresse
  const { stdout } = await $.process.run(['wslpath', '-w', decodeURIComponent(adresse.slice('file://'.length))])
  return stdout.trim()
}

// False: this computer could not open it, as when the session runs on another one.
export async function ouvrirAdresse($: Dollar, adresse: string): Promise<boolean> {
  try {
    const { exitCode } = await $.process.run([...OUVREURS[lieux.systeme], await vueDeWindows($, adresse)], { timeoutMs: 10_000 })
    return exitCode === 0 || OUVREURS[lieux.systeme][0]!.startsWith('rundll32')
  } catch {
    return false
  }
}

// The ChatGPT app, which Skydive lives in, exists for Windows and for the Mac.
export const peutSkydive = () => lieux.systeme !== 'linux'

// --- The bar's own scripts, run by Node ---

// Asked for by name first; an app started from the desktop does not always have the terminal's PATH.
const NOEUDS = ['node', '/opt/homebrew/bin/node', '/usr/local/bin/node', 'C:/Program Files/nodejs/node.exe']
let noeud: string | null = null

// Null: no Node on this computer. The bar then lives on what the conversation itself says.
export async function executer($: Dollar, script: string, args: string[], options: { timeoutMs?: number; env?: Record<string, string> } = {}) {
  const racine = propre(await $.plugin.root)
  for (const essaye of noeud ? [noeud] : NOEUDS) {
    try {
      const r = await $.process.run([essaye, `${racine}/outils/${script}`, ...args], options)
      noeud = essaye
      return r
    } catch {
      // not there: the next one
    }
  }
  return null
}
