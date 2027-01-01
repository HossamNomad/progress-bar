// Une souris qui traverse la barre n'ouvre rien ; une souris qui s'arrête ouvre une fiche, une seule.
import { expect, test } from 'claude-code/testing'

import { DEPART, GUETTEUR, PAS, PAUSE, REVOIR, largeurGuet, lire } from './guet'
import { essai, monterBarre, ouvrirMonde } from './monde'
import type { Monte } from './monde'

type N = { type?: string; props?: Record<string, unknown>; hover?: Record<string, unknown>; children?: unknown }
const tous = (x: unknown): N[] => (Array.isArray(x) ? x.flatMap(tous) : x && typeof x === 'object' ? [x as N, ...tous((x as N).children)] : [])
const arbre = async (m: Monte) => tous(await m.dessin.drawn())
const fiches = async (m: Monte) => (await arbre(m)).filter(n => n.props?.position === 'absolute' && n.props.display === 'none').length
const cles = async (m: Monte) => ((await arbre(m)).find(n => n.type === 'Client')?.props?.props as { cles: string[] }).cles
const survoler = async (m: Monte, rang: number) => m.dessin.resize({ columns: largeurGuet((await cles(m)).length) - PAS * rang, rows: 1, in: GUETTEUR })

test('la largeur dit le rang, et un arrondi d’une colonne ne désigne jamais le voisin', () => {
  const trois = ['a', 'b', 'c']
  expect([0, 1, 2, 3].map(r => lire(largeurGuet(3) - PAS * r, trois))).toEqual(['', 'a', 'b', 'c'])
  for (const r of [1, 2, 3]) for (const ecart of [-1, 1]) expect([trois[r - 1], '', trois[r - 2] ?? '']).toContain(lire(largeurGuet(3) - PAS * r + ecart, trois))
  expect([lire(0, trois), lire(99, trois)]).toEqual([null, null])
})

essai('traverser n’ouvre rien, s’arrêter ouvre une seule fiche, partir la retire', async ($, on) => {
  const m = await monterBarre($, ouvrirMonde(on, {}))
  expect(await fiches(m)).toBeGreaterThan(3)
  await survoler(m, 0)
  await m.dessin.advance(DEPART)
  expect(await fiches(m)).toBe(0)
  await survoler(m, 1)
  await m.dessin.advance(PAUSE - 40)
  await survoler(m, 2)
  await m.dessin.advance(PAUSE - 40)
  expect(await fiches(m)).toBe(0)
  await m.dessin.advance(60)
  expect(await fiches(m)).toBe(1)
  const deux = (await cles(m))[1]
  const porteur = (await arbre(m)).find(n => n.props?.key === deux || (n as { key?: string }).key === deux)
  expect(tous(porteur?.children).filter(n => n.props?.position === 'absolute' && n.props.display === 'none')).toHaveLength(1)
  await survoler(m, 0)
  await m.dessin.advance(DEPART)
  expect(await fiches(m)).toBe(0)
})

essai('souris figée : si le navigateur perd l’élément après le dessin, un second dessin part aussitôt', async ($, on) => {
  const m = await monterBarre($, ouvrirMonde(on, {}))
  const hauteur = async () => (await arbre(m)).find(n => n.props?.width === largeurGuet((n.children as unknown[] | undefined)?.length ? (n.children as unknown[]).flat().length - 1 : -9))?.props?.height
  await survoler(m, 1)
  await m.dessin.advance(PAUSE)
  const avant = await hauteur()
  await survoler(m, 0)
  await m.dessin.advance(REVOIR)
  expect(await fiches(m)).toBe(1)
  expect([avant, await hauteur()]).toEqual([1, 2])
})
