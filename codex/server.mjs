#!/usr/bin/env node
// The bar in Codex: a local MCP server, without dependencies. Codex starts it, and talks to it by lines of JSON.
// It shows one page (page.html), beside a conversation or from the sidebar, and gives the model the tool that fills the bar.
import { appendFileSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { createInterface } from 'node:readline'

import { Bar, isFrench } from './bar.mjs'

// Windows locks the folder a program stands in, and Codex replaces this one at each update.
process.chdir(homedir())

const here = name => new URL(name, import.meta.url)
const { version } = JSON.parse(readFileSync(here('../.claude-plugin/plugin.json'), 'utf8'))
const ICON = { src: `data:image/svg+xml;base64,${readFileSync(here('icon.svg')).toString('base64')}`, mimeType: 'image/svg+xml', sizes: ['any'] }
const PAGE = `ui://progress-bar/page-${version}`
const TITLE = isFrench ? 'Avancement' : 'Progress'
const say = isFrench
  ? { opened: 'La barre est ouverte à côté de la conversation.', close: 'Fermer le tableau de bord', failed: "La barre n'a pas pu se dessiner. Elle réessaie." }
  : { opened: 'The bar is open beside the conversation.', close: 'Close the dashboard', failed: 'The bar could not be drawn. It is trying again.' }

const log = (...what) => {
  if (process.env.PROGRESS_BAR_LOG) appendFileSync(process.env.PROGRESS_BAR_LOG, what.map(w => (typeof w === 'string' ? w : JSON.stringify(w))).join(' ') + '\n')
}

// --- The conversations ---

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const parsed = value => {
  try {
    return typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    return null
  }
}
/** The conversation a call comes from, as Codex says it beside the call. */
const threadOf = meta => {
  const turn = parsed(meta?.['x-codex-turn-metadata'])
  return [meta?.threadId, meta?.['openai/threadId'], turn?.thread_id, turn?.session_id].find(id => UUID.test(id ?? '')) ?? ''
}

const bars = new Map()
const barOf = id => {
  if (!bars.has(id)) bars.set(id, new Bar(id))
  return bars.get(id)
}

// --- What the page asks for ---

const pages = new Map() // the pictures each page already has
async function view({ thread = '', place, columns = 80, paneColumns = 80, seen = {}, known = '', presses = [], refused }) {
  const bar = barOf(UUID.test(thread) ? thread : '')
  const isWhole = place === 'global'
  if (typeof refused === 'string') await bar.refused(refused)
  for (const press of presses) await bar.press(press)
  const drawn = await bar.draw({ isWhole, columns: Math.max(20, columns), paneColumns: Math.max(20, paneColumns) })

  const [page, count] = known.split(':')
  let has = pages.get(page)
  // A page that starts, or that missed an answer, gets its pictures again.
  const isLost = !has || has.size !== Number(count)
  if (isLost) pages.set(page, (has = new Set()))
  if (pages.size > 20) pages.delete(pages.keys().next().value)
  const answer = { images: {}, reset: isLost, close: !isWhole && drawn.pane.hash ? say.close : '', title: TITLE, top: bar.isTop, todo: bar.todo.splice(0) }
  bar.isTop = false
  const used = new Set()
  for (const where of ['bar', 'behind', 'pane']) {
    const { hash, tree, images = [] } = drawn[where]
    for (const image of images) used.add(image)
    answer[where] = hash === (seen[where] ?? '') ? { hash } : { hash, tree }
    if (answer[where].tree) for (const image of images) if (!has.has(image)) has.add(image), (answer.images[image] = bar.image(image))
  }
  bar.forget(used)
  if (!drawn.bar.hash && !drawn.pane.hash) answer.note = say.failed
  return answer
}

// --- The tools ---

const { description: FILL } = await import('./tool.mjs')
const TOOLS = [
  {
    name: 'progress',
    title: isFrench ? 'Tenir la barre à jour' : 'Keep the bar up to date',
    description: FILL,
    inputSchema: {
      type: 'object',
      properties: { args: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'The command and its words, for example ["etape","site","Header","--fait"]' } },
      required: ['args'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    icons: [ICON],
    async call(args, thread) {
      const r = await barOf(thread).fill(args.args)
      return 'deny' in r ? { isError: true, content: [{ type: 'text', text: r.deny }] } : { content: [{ type: 'text', text: r.result || (isFrench ? 'Rien pour l\'instant.' : 'Nothing yet.') }] }
    },
  },
  {
    name: 'open_progress',
    title: TITLE,
    description: "Opens the user's progress bar beside the conversation. Use it only when they ask to see the bar, their progress or the dashboard. It takes no argument.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    icons: [ICON],
    _meta: { ui: { resourceUri: PAGE, visibility: ['model', 'app'] }, 'openai/ui': { entrypoints: [{ type: 'thread' }, { type: 'global' }] } },
    async call(_, thread) {
      return { content: [{ type: 'text', text: say.opened }], structuredContent: { thread, place: thread ? 'thread' : 'global' } }
    },
  },
  {
    name: 'progress_view',
    title: TITLE,
    description: 'The drawing of the bar, for its own page.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: true },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: PAGE, visibility: ['app'] } },
    async call(args) {
      return { content: [], structuredContent: await view(args) }
    },
  },
]

// --- The protocol ---

const SERVER = { name: 'progress-bar', title: TITLE, version, icons: [ICON] }
const RESOURCE = { uri: PAGE, name: 'progress-bar', title: TITLE, mimeType: 'text/html;profile=mcp-app' }
const failure = (code, message) => Object.assign(new Error(message), { code })

const METHODS = {
  initialize: ({ protocolVersion }) => ({ protocolVersion: protocolVersion ?? '2025-11-25', capabilities: { tools: {}, resources: {} }, serverInfo: SERVER }),
  ping: () => ({}),
  'tools/list': () => ({ tools: TOOLS.map(({ call, ...tool }) => tool) }),
  'resources/list': () => ({ resources: [RESOURCE] }),
  'resources/templates/list': () => ({ resourceTemplates: [] }),
  'resources/read': ({ uri }) => {
    if (uri !== PAGE) throw failure(-32002, `Unknown resource: ${uri}`)
    const text = readFileSync(here('page.html'), 'utf8')
    return { contents: [{ uri, mimeType: RESOURCE.mimeType, text, _meta: { ui: { prefersBorder: false }, 'openai/ui': { availableDisplayModes: ['inline', 'fullscreen'], preferredDisplayMode: 'fullscreen' } } }] }
  },
  'tools/call': async ({ name, arguments: args, _meta }) => {
    const tool = TOOLS.find(t => t.name === name)
    if (!tool) throw failure(-32602, `Unknown tool: ${name}`)
    if (name !== 'progress_view') log('call', name, _meta ?? {})
    try {
      return await tool.call(args ?? {}, threadOf(_meta))
    } catch (error) {
      log('failed', name, String(error?.stack ?? error))
      return { isError: true, content: [{ type: 'text', text: String(error?.message ?? error) }] }
    }
  },
}

const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
createInterface({ input: process.stdin })
  .on('line', async line => {
    const m = parsed(line)
    if (!m?.method || m.id === undefined) return // a notification, or an answer to nothing
    try {
      const act = METHODS[m.method]
      if (!act) throw failure(-32601, `Unknown method: ${m.method}`)
      const result = await act(m.params ?? {})
      send({ id: m.id, result: result })
    } catch (error) {
      send({ id: m.id, error: { code: error.code ?? -32603, message: error.message } })
    }
  })
  .on('close', () => process.exit(0))
// One bar that stumbles never takes the others down.
process.on('unhandledRejection', error => log('rejected', String(error?.stack ?? error)))
