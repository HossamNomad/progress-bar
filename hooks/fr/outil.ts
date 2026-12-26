// The tool Claude fills the bar with. It runs the bar's own script, without a shell, and never leaves this computer.
import type { EngineInterface as Dollar } from 'claude-code'

import { monApp, su } from './etat'
import { executer } from './lieux'

export const OUTIL = 'progress'

// Written for Claude, so in English whatever language the bar speaks.
const DESCRIPTION = `Keeps the progress bar above the user's prompt box true: what they asked for, its steps, and what gets built. Call it without being asked: when the user gives you work with two steps or more, declare the task; when a step is finished, a deliverable appears or something waits for the user, record it; when all is done, finish it. Skip it for a simple question. Write titles and step names in the user's language, in plain words, short.
"args" is one command, already split into words:
- ["ajouter","<short-id>","<title>","--etapes","<step>|<step>|<step>"]: a new task and its steps, first thing
- ["etape","<id>","<step>","--fait"]: a step is done ("--pct","40" for partly done)
- ["projet","<id>","<deliverable>","--etat","en-cours|developpe|deploye|fait|bloque","--lien","<URL or file>","--apercu","<image, video, .html page or URL>"]: a page, document, app or file being made; developpe = built, deploye = really online
- ["note","<id>","<where things stand>","--attend","toi","--suite","<message ready to send>"]: something waits for the user ("--attend","rien" once answered)
- ["finir","<id>"]: all done. ["arreter","<id>","<reason>"]: given up
- ["liste"]: what is already there; look before adding a task that may exist
- ["affichage","--niveau","moins|plus"]: when the user wants the bar to show less or more
The fill-the-bar skill has the other commands. Replies that say "demande.mjs" mean this tool.`

export function declarerOutil($: Dollar) {
  return $.tool.register({
    name: OUTIL,
    description: DESCRIPTION,
    inputSchema: {
      type: 'object',
      properties: { args: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'The command and its words, for example ["etape","site","Header","--fait"]' } },
      required: ['args'],
    },
    isDeferred: false,
  })
}

const SANS_NODE = 'Node.js is not on this computer, so tasks cannot be recorded. The bar still follows your task list.'

// A new task belongs to the project this conversation works in, unless another one is named.
export function completer(args: string[], projet: string | null) {
  return args[0] === 'ajouter' && projet && !args.includes('--front') ? [...args, '--front', projet] : args
}

export async function servirOutil($: Dollar, saisie: unknown): Promise<{ result: string } | { deny: string }> {
  const args = (saisie as { args?: unknown } | null)?.args
  if (!Array.isArray(args) || args.length === 0 || !args.every(a => typeof a === 'string')) return { deny: 'args must be a list of words, for example ["liste"]' }
  const env: Record<string, string> = { CLAUDE_CODE_SESSION_ID: await $.session.id() }
  const app = monApp()
  if (app) env.CLAUDE_CODE_HOST_SESSION_ID = app
  const r = await executer($, 'demande.mjs', completer(args, su.front), { timeoutMs: 60_000, env })
  if (r === null) return { result: SANS_NODE }
  return r.exitCode === 0 ? { result: r.stdout.trim() } : { deny: r.stderr.trim() || 'The bar could not record this.' }
}
