// One bar, for one Codex conversation. The bar itself is the plugin's own, bundled in bar-fr.mjs and bar-en.mjs: here it finds
// what Claude Code gives it there, a disk, a clock, a prompt box and a conversation, made from Node and from Codex's log.
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Thread, nameOf } from './thread.mjs'

const slashes = path => path.replaceAll('\\', '/')
const ROOT = slashes(fileURLToPath(new URL('..', import.meta.url))).replace(/\/$/, '')
const CONFIG = slashes(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'))
const OWN = `${CONFIG}/progress-bar`

/** Optional: ~/.claude/progress-bar/settings.json, { "language": "English" or "Français", "folder": where the tasks are kept }. */
const settings = (() => {
  try {
    return JSON.parse(readFileSync(`${OWN}/settings.json`, 'utf8'))
  } catch {
    return {}
  }
})()
const FOLDER = slashes(process.env.PROGRESS_BAR_HOME || settings.folder || OWN).replace(/\/$/, '')
export const isFrench = /^fr/i.test(process.env.PROGRESS_BAR_LANGUAGE || settings.language || Intl.DateTimeFormat().resolvedOptions().locale)

const place = path => (path.startsWith(`${OWN}/`) ? FOLDER + path.slice(OWN.length) : path)
const platform = () => (process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : process.env.WSL_DISTRO_NAME ? 'wsl' : 'linux')

function run([program, ...args], { timeoutMs = 30_000, env, input } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { env: { ...process.env, ...env }, windowsHide: true, timeout: timeoutMs })
    const out = { stdout: '', stderr: '' }
    for (const name of ['stdout', 'stderr']) child[name].setEncoding('utf8').on('data', text => (out[name] += text))
    child.on('error', reject)
    child.on('close', code => resolve({ exitCode: code ?? 1, ...out }))
    child.stdin.on('error', () => undefined).end(input ?? '')
  })
}

const COPIERS = {
  windows: ['powershell', '-NoProfile', '-Command', '[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);Set-Clipboard -Value ([Console]::In.ReadToEnd())'],
  wsl: ['clip.exe'],
  macos: ['pbcopy'],
  linux: ['xclip', '-selection', 'clipboard'],
}
const copy = text => run(COPIERS[platform()], { input: text, timeoutMs: 10_000 }).then(r => r.exitCode === 0, () => false)

async function write(path, text) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}

// What every conversation shares, kept in one small file: { key: { value, version } }.
const STORE = `${FOLDER}/codex-store.json`
const stored = () => readFile(STORE, 'utf8').then(JSON.parse).catch(() => ({}))
let storing = Promise.resolve()
const change = edit => {
  const done = storing.then(async () => {
    const all = await stored()
    const result = edit(all)
    if (result === false) return false
    const draft = `${STORE}.${randomUUID().slice(0, 8)}.tmp`
    await write(draft, JSON.stringify(all))
    await rename(draft, STORE)
    return true
  })
  storing = done.catch(() => undefined)
  return done
}

const LONG = 2000 // characters: from there a picture travels once, then by name
const IDLE = 60_000
const DRAWINGS = 4 // the last ones stay pressable: a click may cross a redraw on its way
const sha = text => createHash('sha1').update(text).digest('base64url').slice(0, 16)

export class Bar {
  todo = []
  pane = null // 'dock' or 'full' while the dashboard is open under the bar
  isTop = false
  #id
  #cwd
  #thread
  #mod
  #timers = new Set()
  #seenAt = 0
  #isAwake = false
  #copied = ''
  #isProjectGuessed = false
  #repo
  #manifest
  #handlers = { bar: new Map(), behind: new Map(), pane: new Map() }
  #images = new Map()
  #changed = () => undefined

  constructor(id, cwd = '') {
    this.#id = id
    this.#cwd = cwd
    this.#thread = id ? new Thread(id) : null
    this.$ = this.#engine()
  }

  get #folder() {
    return this.#thread?.cwd || this.#cwd || homedir()
  }

  // --- What the bar calls ---

  #timer(set, clear, ms, act) {
    const id = set(() => {
      if (set === setTimeout) this.#timers.delete(cancel)
      act()
    }, ms)
    const cancel = () => (clear(id), this.#timers.delete(cancel))
    this.#timers.add(cancel)
    return { cancel }
  }

  #engine() {
    const none = async () => undefined
    return {
      clock: {
        now: async () => Date.now(),
        after: (ms, act) => this.#timer(setTimeout, clearTimeout, ms, act),
        every: (ms, act) => this.#timer(setInterval, clearInterval, ms, act),
      },
      fs: {
        read: async (path, { as } = {}) => {
          if (as === 'bytes') return { base64: (await readFile(place(path))).toString('base64') }
          // The version that runs here stays the one read first: an update comes with the next start.
          if (path === `${ROOT}/.claude-plugin/plugin.json`) return (this.#manifest ??= await readFile(path, 'utf8'))
          return readFile(place(path), 'utf8')
        },
        write: (path, text) => write(place(path), text),
        stat: async path => {
          const { mtimeMs, size } = await stat(place(path))
          return { mtimeMs, size }
        },
        rename: (from, to) => rename(place(from), place(to)),
        remove: path => rm(place(path)),
      },
      store: {
        get: async (key, { isVersioned } = {}) => {
          const kept = (await stored())[key]
          return isVersioned ? { value: kept?.value, version: kept?.version ?? 0 } : kept?.value
        },
        set: async (key, value, { ifVersion } = {}) => ({
          isSet: await change(all => {
            const version = all[key]?.version ?? 0
            if (ifVersion !== undefined && ifVersion !== version) return false
            all[key] = { value, version: version + 1 }
          }),
        }),
        delete: key => change(all => void delete all[key]),
      },
      env: { get: async name => process.env[name] },
      plugin: { root: ROOT },
      process: { run: (argv, options) => this.#run(argv, options) },
      session: {
        id: async () => this.#id,
        info: async () => ({ platform: platform() }),
        root: async () => slashes(this.#folder),
        cwd: async () => slashes(this.#folder),
        repo: async () => (this.#repo ??= await this.#findRepo()).root,
        messages: async ({ last = 40 } = {}) => this.#thread?.messages.slice(-last) ?? [],
        surfaces: async () => ['desktop'],
        // Codex's own limits are not Claude's: the shared figures stay as Claude Code left them.
        usage: () => Promise.reject(new Error('unknown here')),
      },
      mcp: { call: async () => ({ isError: true, content: [] }) },
      model: { complete: async () => ({ isAnswered: false }) },
      tool: { register: none },
      command: { register: none },
      prompt: {
        read: async () => ({ text: '', cursor: 0 }),
        fill: async ({ text }) => {
          if (text.trim() !== '') this.#do({ kind: 'draft', text: text.trim() })
          return { isFilled: true, text, isFinal: true }
        },
      },
      ui: {
        resolve: () => new Proxy({}, { get: (_, name) => name }),
        invalidate: async () => this.#changed(),
        copy: async ({ text }) => {
          this.#copied = text
          return { isCopied: await copy(text) }
        },
        open: async ({ placement }) => {
          this.pane = placement === 'full' ? 'full' : (this.pane ?? 'dock')
          this.isTop = true
          this.#changed()
          return { isPlaced: true }
        },
        scroll: async () => void (this.isTop = true),
      },
    }
  }

  async #findRepo() {
    const r = await run(['git', '-C', this.#folder, 'rev-parse', '--show-toplevel'], { timeoutMs: 5000 }).catch(() => null)
    return { root: r?.exitCode === 0 ? { root: slashes(r.stdout.trim()) } : null }
  }

  #do(what) {
    this.todo.push(what)
    this.#changed()
  }

  async #run(argv, options = {}) {
    const script = argv.findIndex(a => a.startsWith(`${ROOT}/outils/`))
    if (script >= 0) return this.#script(basename(argv[script]), argv.slice(script + 1), options)
    const address = argv.at(-1) ?? ''
    // A new conversation is a new one here, with the same sentence as a draft.
    if (address.startsWith('claude://code/new')) {
      this.#do({ kind: 'new', text: new URL(address).searchParams.get('q') ?? this.#copied })
      return { exitCode: 0, stdout: '', stderr: '' }
    }
    return run(argv, options)
  }

  // The bar's own scripts, by the Node that runs this. A folder of tasks may come with its own.
  async #script(name, args, options) {
    if (name === 'bandeau.mjs') {
      const context = { id: this.#id, app: null, titre: nameOf(this.#id), front: null, motif: null, ids: [this.#id], pages: [], apercus: [] }
      return { exitCode: 0, stdout: JSON.stringify(context), stderr: '' }
    }
    const own = `${FOLDER}/${name}`
    const file = existsSync(own) ? own : `${ROOT}/outils/${name}`
    const env = { CLAUDE_CODE_SESSION_ID: this.#id, CLAUDE_CODE_HOST_SESSION_ID: '', PROGRESS_BAR_HOME: FOLDER, ...options.env }
    const go = words => run([process.execPath, file, ...words], { ...options, env })
    const r = await go(args)
    const front = args.indexOf('--front')
    // The project was only the folder's name, and this folder of tasks has its own list of projects.
    if (r.exitCode === 0 || !this.#isProjectGuessed || front < 0 || !/PROJET-INCONNU/.test(r.stdout + r.stderr)) return r
    return go(args.toSpliced(front, 2))
  }

  // --- Its life ---

  // Its timers run while someone looks at it, and a minute more.
  async #wake() {
    this.#seenAt = Date.now()
    // One module for each conversation: the bar keeps what it knows in its module.
    this.#mod ??= await import(`./bar-${isFrench ? 'fr' : 'en'}.mjs?thread=${this.#id}`)
    if (!this.#isAwake) {
      this.#isAwake = true
      this.#thread?.read()
      await this.#mod.auDepart(this.$, {}, async () => ({}))
      this.#timer(setInterval, clearInterval, 5000, () => {
        if (Date.now() - this.#seenAt > IDLE) this.sleep()
      })
    } else await this.#follow()
  }

  sleep() {
    this.#isAwake = false
    for (const cancel of [...this.#timers]) cancel()
  }

  // What was said since the last look, told to the bar as Claude Code would.
  async #follow() {
    for (const e of this.#thread?.read() ?? []) {
      if (e.kind === 'message') await this.#mod.auMessage(this.$, { text: e.text, origin: { kind: 'composer' } }, async x => x)
      if (e.kind === 'plan') await this.#mod.suivreLePlan(this.$, e.input, async () => undefined)
      if (e.kind === 'end') await this.#mod.enFinDeTour(this.$, e, async () => ({ text: e.answer }))
    }
  }

  /** The tool the model fills the bar with. */
  async fill(args) {
    await this.#wake()
    this.#isProjectGuessed = !args?.includes?.('--front')
    await this.$.session.repo() // its project is known before the task is written
    return this.#mod.remplir(this.$, { args })
  }

  async press({ place: where, id, hash, value }) {
    await this.#wake()
    if (id === 'close') return void (this.pane = null)
    const act = this.#handlers[where]?.get(hash)?.[id]
    if (!act) return
    // The answer waits for what the press changes, and no longer than a second and a half.
    const changed = new Promise(resolve => (this.#changed = resolve))
    const done = Promise.resolve(act(value)).catch(() => undefined)
    await Promise.race([Promise.all([changed, done]), new Promise(resolve => setTimeout(resolve, 1500))])
    await new Promise(resolve => setTimeout(resolve, 30))
    this.#changed = () => undefined
  }

  /** A draft the prompt box refused: it goes to the clipboard, and the bar says so. */
  async refused(text) {
    await this.#wake()
    const isCopied = await copy(text)
    const [yes, no] = isFrench ? ['Copié. Colle-le dans ton champ.', "Ton champ n'est pas disponible pour le moment."] : ['Copied. Paste it into your prompt box.', 'Your prompt box is not available right now.']
    this.#mod.confirmer(this.$, isCopied ? yes : no)
  }

  // --- Its drawing, ready to travel ---

  async draw({ isWhole, columns, paneColumns }) {
    await this.#wake()
    const on = (component, props) => ({ component, surface: 'desktop', props })
    const nothing = async () => null
    const isWorking = this.#thread?.isWorking ?? false
    const bar = isWhole ? null : await this.#mod.auDessus(this.$, on('AbovePrompt', { hasSurvey: false, isWorking, bodyColumns: columns }), nothing)
    const behind = bar ? await this.#mod.aCote(this.$, on('BesidePrompt', {}), nothing) : null
    const placement = isWhole ? 'full' : this.pane
    const pane = placement ? await this.#mod.dansLePanneau(this.$, on('Pane', { bodyColumns: paneColumns, placement })) : null
    return { bar: this.#pack('bar', bar), behind: this.#pack('behind', behind), pane: this.#pack('pane', pane) }
  }

  image = hash => this.#images.get(hash)

  #pack(where, tree) {
    if (!tree) return { hash: '' }
    const acts = [], images = new Set()
    const walk = n => {
      if (Array.isArray(n)) return n.map(walk)
      if (n === null || typeof n !== 'object') return n
      const props = {}
      for (const [name, value] of Object.entries(n.props ?? {})) {
        if (typeof value === 'function') props[name] = { do: acts.push(value) - 1 }
        else if (name === 'source' && typeof value === 'string' && value.length > LONG) {
          const hash = sha(value)
          this.#images.set(hash, value)
          images.add(hash)
          props[name] = { image: hash }
        } else props[name] = value
      }
      return { type: n.type, props, children: walk(n.children) }
    }
    const packed = walk(tree)
    const hash = sha(JSON.stringify(packed))
    const kept = this.#handlers[where]
    kept.delete(hash)
    kept.set(hash, acts)
    if (kept.size > DRAWINGS) kept.delete(kept.keys().next().value)
    return { hash, tree: packed, images }
  }

  /** Pictures no drawing on screen uses any more are let go. */
  forget(used) {
    if (this.#images.size > 200) for (const hash of [...this.#images.keys()]) if (!used.has(hash)) this.#images.delete(hash)
  }
}
