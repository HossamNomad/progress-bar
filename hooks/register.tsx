// The bar speaks the language picked in its options. fr/ is the source, en/ is generated from it: same drawing, same rules, other words.
import type { Register } from 'claude-code'

import { aCote as aCoteEN, agentsOntBouge as agentsOntBougeEN, auSurvol as auSurvolEN, guetteurEnPanne as guetteurEnPanneEN, auDessus as auDessusEN, dansLePanneau as dansLePanneauEN, suivreLePlan as suivreLePlanEN, remplir as remplirEN, auMessage as auMessageEN, enFinDeTour as enFinDeTourEN, auDepart as auDepartEN, aLaCommande as aLaCommandeEN } from './en/barre'
import { aCote as aCoteFR, agentsOntBouge as agentsOntBougeFR, auSurvol as auSurvolFR, guetteurEnPanne as guetteurEnPanneFR, auDessus as auDessusFR, dansLePanneau as dansLePanneauFR, suivreLePlan as suivreLePlanFR, remplir as remplirFR, auMessage as auMessageFR, enFinDeTour as enFinDeTourFR, auDepart as auDepartFR, aLaCommande as aLaCommandeFR } from './fr/barre'

const PLAN = /^(mcp__ccd_turn__update_plan|TodoWrite)$/
const WATCHER = 'guetteur'
const TOOL = 'mcp__progress-bar__progress'

export const register: Register = (on, options) => {
  const isFrench = options.language === 'Français'

  // The band above the prompt box, in every conversation.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => (isFrench ? auDessusFR($, e, next) : auDessusEN($, e, next)))
  on('ui.render', { component: 'BesidePrompt' }, ($, e, next) => (isFrench ? aCoteFR($, e, next) : aCoteEN($, e, next)))
  on('ui.render', { component: 'Pane', requestId: 'progress' }, ($, e) => (isFrench ? dansLePanneauFR($, e) : dansLePanneauEN($, e)))

  // Where the mouse came to rest in the band: previews wait for it.
  on('ui.message', { element: WATCHER }, ($, e) => (isFrench ? auSurvolFR($, e) : auSurvolEN($, e)))
  on('ui.fault', { element: WATCHER }, ($, e, next) => {
    ;(isFrench ? guetteurEnPanneFR : guetteurEnPanneEN)()
    return next(e)
  })

  // A subagent leaves, or hands in its work: the Team view catches up.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    ;(isFrench ? agentsOntBougeFR : agentsOntBougeEN)()
    return result
  })
  on('agent.report', async ($, e, next) => {
    const result = await next(e)
    ;(isFrench ? agentsOntBougeFR : agentsOntBougeEN)()
    return result
  })

  // The conversation's own task list, followed at each update. The call always goes through.
  on('tool.call', { tool: PLAN }, ($, e, next) => (isFrench ? suivreLePlanFR($, e, next) : suivreLePlanEN($, e, next)))

  // The tool that fills the bar. It only writes in the bar's own folder, so it never asks.
  on('tool.check', { tool: TOOL }, () => ({ decision: 'allow' }))
  on('tool.run', { tool: TOOL }, ($, e) => (isFrench ? remplirFR($, e) : remplirEN($, e)))

  on('prompt.submit', ($, e, next) => (isFrench ? auMessageFR($, e, next) : auMessageEN($, e, next)))
  on('turn.complete', ($, e, next) => (isFrench ? enFinDeTourFR($, e, next) : enFinDeTourEN($, e, next)))
  on('session.start', ($, e, next) => (isFrench ? auDepartFR($, e, next) : auDepartEN($, e, next)))
  on('command.run', { command: 'progress' }, ($, e) => (isFrench ? aLaCommandeFR($, e) : aLaCommandeEN($, e)))
}
