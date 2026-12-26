// Les fiches au survol : ce que chaque bloc prend de haut, et ce qui cède quand la place manque.
import { expect, test } from 'claude-code/testing'

import { IMAGE_ENTIERE, blocLignes, blocListe, enFiche, placeApres } from './blocs'
import type { Bloc } from './blocs'
import type { Outils } from './briques'
import { lienDit } from './lignes'

const o = { el: { Box: 'Box', Text: 'Text', Button: 'Button', Svg: 'Svg', Image: 'Image' }, colonnes: 88 } as unknown as Outils
const bloc = (haut: number): Bloc => ({ haut, dessin: null as unknown as JSX.Element })

test('une ligne qui finit sur un mot souligné se compte à sa vraie hauteur', () => {
  expect(blocLignes(o, [{ texte: 'Titre plus court' }]).haut).toBe(17)
  expect(blocLignes(o, [{ texte: 'Titre plus court', geste: lienDit(o, 'faire', 'Faire', () => undefined) }]).haut).toBe(19)
})

test('une liste trop longue perd ses détails, puis ses dernières lignes, sans jamais déborder', () => {
  const lignes = Array.from({ length: 9 }, (_, i) => ({ texte: `Point numéro ${i + 1}`, detail: 'Un détail qui prend une ligne de plus' }))
  for (const place of [400, 300, 200, 120, 60, 40]) {
    const liste = blocListe(o, lignes, place)
    expect(liste !== null && liste.haut <= place).toBe(true)
  }
  expect(blocListe(o, lignes, 10)).toBe(null)
})

test('l’image prend ce que les mots laissent, et s’efface quand il en reste trop peu', () => {
  const vues: number[] = []
  const imager = (haut: number) => {
    vues.push(haut)
    return null as unknown as JSX.Element
  }
  for (const haut of [40, 180, 250]) enFiche(o, [bloc(haut)], imager)
  expect(vues).toEqual([IMAGE_ENTIERE, placeApres([bloc(180)])]) // la troisième n'a plus assez de place : pas d'image
})
