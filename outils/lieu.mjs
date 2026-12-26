// The one folder the bar keeps its files in: the person's own Claude folder, never the plugin's.
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CONFIG = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
export const DONNEES = process.env.PROGRESS_BAR_HOME || join(CONFIG, 'progress-bar')

/** True when this file was started by itself, not imported. */
export const estLance = adresse => {
  try {
    return realpathSync(process.argv[1]).toLowerCase() === realpathSync(fileURLToPath(adresse)).toLowerCase()
  } catch {
    return false
  }
}
