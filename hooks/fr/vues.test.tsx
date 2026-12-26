// Passer d'une vue à l'autre : un coup d'œil ne règle rien, et la vue de départ choisie dans les réglages tient.
import { expect } from 'claude-code/testing'

import { BASE, SESSIONS, aLEcran, app, appuyer, essai, existe, lu, monterBarre, ouvrirMonde, registre, vu } from './monde'

const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`

essai('un clic montre une autre vue, sans toucher aux réglages', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  expect(await existe(monte, 'retour')).toBe(true)
  for (const vue of ['vue-liste', 'vue-kanban', 'vue-carte', 'vue-galerie']) {
    await appuyer(monte, vue)
    expect(await existe(monte, 'retour')).toBe(false)
  }
  await appuyer(monte, 'vue-retour')
  expect(await existe(monte, 'retour')).toBe(true)
  expect(lu(monde, REGLAGE)).toBe(undefined)
  expect(monde.champ.envois).toBe(0)
})

// Un bouton foncé dit « décide ». Quand rien n'attend, il n'y en a aucun, ni dans la vue ni dans ses fiches.
const fonces = (n: unknown): string[] => {
  if (Array.isArray(n)) return n.flatMap(fonces)
  if (!n || typeof n !== 'object') return []
  const { type, props, children } = n as { type?: string; props?: Record<string, unknown>; children?: unknown }
  return [...(type === 'Button' && props?.variant === 'primary' ? [String(props.key)] : []), ...fonces(children)]
}
const VUES = ['vue-retour', 'vue-liste', 'vue-kanban', 'vue-carte', 'vue-galerie', 'regler', 'menu-credit', 'menu-idees', 'menu-versions']

essai('rien à décider : aucun bouton foncé dans les vues de cette discussion', async ($, on) => {
  const r = registre() as unknown as { demandes: { projets: unknown[]; idees?: unknown[] }[] }
  r.demandes[0]!.projets.splice(1, 1)
  r.demandes[0]!.idees = [{ titre: 'Une vidéo du vol', effort: 'petit', pourquoi: 'Elle se partage mieux.' }]
  const monte = await monterBarre($, ouvrirMonde(on, { registre: r }))
  for (const vue of VUES) {
    await appuyer(monte, vue)
    expect([vue, ...fonces(await monte.dessin.drawn())]).toEqual([vue])
  }
})

essai('une décision garde son bouton foncé, et lui seul', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  expect(fonces(await monte.dessin.drawn()).filter(cle => cle === 'decision-geste')).toEqual(['decision-geste'])
})

essai('chaque vue garde la portée choisie : le projet reste le projet', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  await appuyer(monte, 'onglet-dossier')
  const projet = (await aLEcran(monte)).join('\n')
  expect(projet).toContain('Vitrine du couvreur')
  await appuyer(monte, 'vue-galerie')
  expect((await aLEcran(monte)).join('\n')).toContain('Vitrine ardoise')
  await appuyer(monte, 'vue-retour')
  expect((await aLEcran(monte)).join('\n')).toBe(projet)
  await appuyer(monte, 'onglet-ici')
  expect(await existe(monte, 'retour')).toBe(true)
})

essai('les réglages choisissent la vue de départ, et elle tient', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'regler')
  await appuyer(monte, 'disposition-galerie')
  expect(lu(monde, REGLAGE)).toEqual({ disposition: 'galerie' })
  await appuyer(monte, 'onglet-ici')
  expect(await existe(monte, 'retour')).toBe(false)
})

essai('un ancien réglage qui nommait une vue retirée ouvre le tableau de bord', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { fichiers: { [REGLAGE]: '{"disposition":"parcours"}' } }))
  expect(await existe(monte, 'retour')).toBe(true)
})

essai('un téléphone et le terminal reçoivent la version écrite', async ($, on) => {
  const monde = ouvrirMonde(on, { fichiers: { [REGLAGE]: '{"disposition":"galerie"}' } })
  for (const surface of ['mobile', 'terminal'] as const) {
    const monte = await monterBarre($, monde, 42, surface)
    expect(await vu(monte)).toContain('Site de vols en ballon')
    expect(await existe(monte, 'vue-galerie')).toBe(false)
  }
})
