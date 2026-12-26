// A Codex conversation, read from the log Codex keeps of it on this computer. Read only, and only what was added since.
import { closeSync, fstatSync, openSync, readFileSync, readdirSync, readSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const HOME = process.env.CODEX_HOME || join(homedir(), '.codex')
const SESSIONS = join(HOME, 'sessions')

/** The log of a conversation: its name ends with the conversation's id. */
export function logOf(id) {
  try {
    const name = readdirSync(SESSIONS, { recursive: true }).find(f => f.endsWith(`-${id}.jsonl`))
    return name ? join(SESSIONS, name) : null
  } catch {
    return null
  }
}

/** The name Codex gave a conversation; the last one written wins. */
export function nameOf(id) {
  try {
    const line = readFileSync(join(HOME, 'session_index.jsonl'), 'utf8').split('\n').findLast(l => l.includes(id))
    return line ? String(JSON.parse(line).thread_name ?? '') : ''
  } catch {
    return ''
  }
}

const USEFUL = /"type":\s*"(?:session_meta|task_started|task_complete|turn_aborted|UserMessage|AgentMessage|user_message|agent_message)"|"name":\s*"update_plan"/
const words = content => (Array.isArray(content) ? content.map(c => c?.text ?? '').join('\n') : '').trim()
const json = text => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export class Thread {
  cwd = ''
  isWorking = false
  messages = [] // { role, text, toolUses }
  #id
  #file = null
  #at = 0
  #rest = Buffer.alloc(0)
  #startedAt = 0
  #looked = 0

  constructor(id) {
    this.#id = id
  }

  /** What happened since the last read: { kind: 'message' | 'plan' | 'end', … }. */
  read(now = Date.now()) {
    if (!this.#file && now - this.#looked > 3000) {
      this.#looked = now
      this.#file = logOf(this.#id)
    }
    if (!this.#file) return []
    const events = []
    for (const line of this.#added().split('\n')) if (USEFUL.test(line)) this.#take(json(line), events)
    if (this.messages.length > 400) this.messages.splice(0, this.messages.length - 400)
    return events
  }

  // Whole lines only: the last one may still be being written.
  #added() {
    let file
    try {
      file = openSync(this.#file, 'r')
      const size = fstatSync(file).size
      if (size < this.#at) (this.#at = 0), (this.#rest = Buffer.alloc(0))
      const added = Buffer.alloc(size - this.#at)
      this.#at += readSync(file, added, 0, added.length, this.#at)
      const all = Buffer.concat([this.#rest, added])
      const end = all.lastIndexOf(10) + 1
      this.#rest = all.subarray(end)
      return all.toString('utf8', 0, end)
    } catch {
      this.#file = null // moved to the archives: looked for again
      this.#at = 0
      return ''
    } finally {
      if (file !== undefined) closeSync(file)
    }
  }

  #say(role, text) {
    const last = this.messages.at(-1)
    // Codex may write the same message under two names.
    if (text === '' || (last?.role === role && last.text === text)) return false
    this.messages.push({ role, text, toolUses: [] })
    return true
  }

  #take(line, events) {
    const p = line?.payload
    if (!p) return
    const at = Date.parse(line.timestamp) || Date.now()
    const type = p.type === 'item_completed' ? p.item?.type : line.type === 'session_meta' ? 'session_meta' : p.type
    switch (type) {
      case 'session_meta':
        this.cwd ||= p.cwd ?? ''
        break
      case 'task_started':
        this.isWorking = true
        this.#startedAt = at
        break
      case 'UserMessage':
      case 'user_message': {
        const text = p.item ? words(p.item.content) : String(p.message ?? '').trim()
        if (this.#say('user', text)) events.push({ kind: 'message', text })
        break
      }
      case 'AgentMessage':
      case 'agent_message':
        this.#say('assistant', p.item ? words(p.item.content) : String(p.message ?? '').trim())
        break
      case 'function_call': {
        if (p.name !== 'update_plan') break
        const steps = json(p.arguments)?.plan
        if (!Array.isArray(steps)) break
        const input = { todos: steps.map(s => ({ content: String(s.step ?? ''), status: s.status })) }
        this.messages.push({ role: 'assistant', text: '', toolUses: [{ tool: 'TodoWrite', input, isError: false }] })
        events.push({ kind: 'plan', input })
        break
      }
      case 'task_complete':
      case 'turn_aborted': {
        this.isWorking = false
        const answer = String(p.last_agent_message ?? '').trim()
        this.#say('assistant', answer)
        events.push({ kind: 'end', answer, reason: type === 'task_complete' ? 'answer' : 'aborted', durationMs: this.#startedAt ? at - this.#startedAt : undefined })
      }
    }
  }
}
