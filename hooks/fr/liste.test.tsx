// La vue « Liste » : les points et les livrables de cette discussion, sans rien d'une autre, et ce que fait chaque geste.
import { expect, test } from 'claude-code/testing'

import type { Demande } from '../../types'
import type { Livrable } from './discussion'
import { fenetre, utilesDAbord } from './liste'
import { EN_LISTE, aLEcran, appuyer, auSurvol, boutonsMalDessines, essai, etapes, existe, ilYA, imagesALEcran, marque, monterBarre, ouvrirMonde, registre, vu, BASE, SESSIONS, app } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'
import type { Segment } from './regle'
import { pointsDe } from './relief'
import type { Case } from './relief'

const LARGE = 88
const ETROIT = 48
const ouvrir = ($: Moteur, on: Sur, cas: Cas = {}, colonnes = LARGE) => monterBarre($, ouvrirMonde(on, { fichiers: EN_LISTE, ...cas }), colonnes)

type Etendue = Partial<Demande> & { projets?: unknown[] }
const avec = (changer: (vol: Etendue, r: { demandes: Etendue[] }) => void) => {
  const r = registre() as unknown as { demandes: Etendue[] }
  changer(r.demandes[0]!, r)
  return r
}
const longue = (vol: Etendue) => {
  vol.etapes = etapes('Un*', 'Deux*', 'Trois*', 'Quatre*', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze')
}
const ligneDe = async (monte: Monte, cle: string) => (await aLEcran(monte, cle)).join(' ')

// --- Les règles, sans dessin ---

const seg = (nom: string, etat: Segment['etat'], part = 0): Segment => ({ nom, etat, part })
const projet = (nom: string, etat: string, plus: object = {}) => ({ nom, etat, ...plus }) as unknown as Livrable['projet']

test('une étape prend le blocage et l’avancée de la création du même nom, jamais sa coche verte', () => {
  const points = pointsDe([seg('Affiche', 'fait', 100), seg('Réservation', 'a-faire'), seg('Carte', 'a-faire'), seg('Film', 'a-faire')], [projet('Affiche', 'bloque'), projet('reservation', 'en-cours', { pct: 40 }), projet('Carte', 'bloque'), projet('Film', 'deploye')])
  expect(points.map(x => x.etat)).toEqual(['fait', 'en-cours', 'bloque', 'developpe'])
  expect(points[1]!.part).toBe(40)
})

test('la fenêtre tient le point en cours, un fait avant, et ne dépasse jamais sa place', () => {
  const cases: Case[] = Array.from({ length: 12 }, (_, i) => ({ nom: String(i), etat: i < 5 ? 'fait' : i === 5 ? 'ici' : 'avenir', pct: 0 }))
  for (let max = 1; max <= 12; max++) {
    const vus = fenetre(cases, max)
    expect(vus.length).toBeLessThanOrEqual(max)
    expect(vus.some(x => x.etat === 'ici')).toBe(true)
  }
  expect(fenetre(cases, 4).map(x => x.nom)).toEqual(['4', '5', '6', '7'])
})

test('les livrables les plus utiles d’abord : ce qui t’attend, bloque, avance, vient de sortir', () => {
  const l = (nom: string, etat: string, plus: object = {}) => ({ projet: projet(nom, etat, plus), demande: {} }) as unknown as Livrable
  const ordre = utilesDAbord([l('plus tard', 'a-faire'), l('sorti', 'deploye'), l('avance', 'en-cours'), l('bloqué', 'bloque'), l('à toi', 'en-cours', { attend: 'toi' })])
  expect(ordre.map(x => x.projet.nom)).toEqual(['à toi', 'bloqué', 'avance', 'sorti', 'plus tard'])
})

// --- Pleine, vide, étroite ---

for (const colonnes of [LARGE, ETROIT])
  essai(`pleine : la tête, les livrables, les points, et rien d’une autre discussion (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, {}, colonnes)
    const mots = (await aLEcran(monte, 'liste-ici')).join('\n')
    for (const dit of ['Site de vols en ballon', '2 étapes sur 4', 'Réservation', 'Page de vente', 'Revue']) expect(mots).toContain(dit)
    for (const autre of ['Vitrine', 'Basil', 'Maroc', 'Colombe', 'Affiche']) expect(mots).not.toContain(autre)
    const images = await imagesALEcran(monte)
    expect(images).toContain(marque('ballon'))
    expect(images).not.toContain(marque('vitrine'))
    expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
  })

essai('commencée, sans rien au suivi : le tableau dit quoi faire, jamais une liste vide', async ($, on) => {
  const monte = await ouvrir($, on, { registre: { demandes: [] } })
  expect((await aLEcran(monte)).join(' ')).toContain('Décris ce que tu veux faire')
  expect(await existe(monte, 'vue-liste')).toBe(false)
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})

essai('des étapes sans livrable : la liste prend la place, sans carte', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => { vol.projets = [] }) })
  expect(await existe(monte, 'point-3')).toBe(true)
  expect(await existe(monte, 'autres-livrables')).toBe(false)
  expect(await vu(monte)).not.toContain('"fiche-vol')
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})

essai('l’étape qui attend la personne le dit au bout de sa ligne', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => { vol.projets = []; vol.etapes = etapes('Relevé*', 'Ton accord', 'Coupures') }) })
  expect(await aLEcran(monte, 'point-1')).toEqual(['Ton accord', 'À toi'])
  expect(await aLEcran(monte, 'tete')).toContain('1 à toi')
})

// --- Chaque geste ---

essai('l’image d’un livrable en ligne ouvre son lien ; son nom ouvre sa fiche', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'lien-vol:Vieux site')
  expect(monte.monde.lances.at(-1)).toContain('https://exemple.vercel.app')
  await appuyer(monte, 'fiche-vol:Vieux site')
  expect(await existe(monte, 'liste-ici')).toBe(false)
  expect((await aLEcran(monte)).join(' ')).toContain('Vieux site')
  expect(monte.monde.champ).toMatchObject({ texte: '', envois: 0 })
})

essai('l’image d’un livrable sans lien ouvre sa fiche', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'image-vol:Réservation')
  expect(await existe(monte, 'liste-ici')).toBe(false)
  expect((await aLEcran(monte)).join(' ')).toContain('Réservation')
})

essai('au-delà de trois livrables, le reste se compte et mène aux Aperçus', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => vol.projets!.push({ nom: 'Affichette', etat: 'en-cours', bouge: ilYA(5) }, { nom: 'Dépliant', etat: 'en-cours', bouge: ilYA(6) })) })
  expect(await ligneDe(monte, 'autres-livrables')).toContain('2 autres créations')
  expect((await auSurvol(monte, 'autres-livrables')).join(' ')).toContain('2 autres créations')
  await appuyer(monte, 'tous-les-apercus')
  expect(await existe(monte, 'liste-ici')).toBe(false)
})

essai('un point à faire se lance depuis sa fiche : une phrase dans le champ, rien d’envoyé', async ($, on) => {
  const monte = await ouvrir($, on)
  expect((await auSurvol(monte, 'point-3')).join(' ')).toContain('Lancer')
  await appuyer(monte, 'point-3-lancer')
  expect(monte.monde.champ.texte).toContain('« En ligne »')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('un point qui a son livrable ouvre la fiche de ce livrable', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => { vol.etapes = etapes('Niche*', 'Réservation', 'En ligne') }) })
  await appuyer(monte, 'point-1-fiche')
  expect(await existe(monte, 'liste-ici')).toBe(false)
})

essai('les points qui ne tiennent pas se comptent, et un clic les montre tous', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(longue) })
  expect(await ligneDe(monte, 'points-caches')).toMatch(/\+ \d+ faits · \d+ à faire/)
  expect(await existe(monte, 'point-4')).toBe(true) // celui qui se fait
  expect(await existe(monte, 'point-11')).toBe(false)
  await appuyer(monte, 'tous-les-points')
  for (let i = 0; i < 12; i++) expect(await existe(monte, `point-${i}`)).toBe(true)
  expect(await existe(monte, 'points-caches')).toBe(false)
})

essai('une autre demande d’ici se met au premier plan', async ($, on) => {
  const monte = await ouvrir($, on, {
    registre: avec((vol, r) => {
      vol.projets!.splice(1, 1)
      r.demandes.push({ ...structuredClone(vol), id: 'tarifs', titre: 'Grille des tarifs', etapes: etapes('Relevé*', 'Calcul'), projets: [] })
    }),
  })
  const enTete = await ligneDe(monte, 'tete')
  const [autre, nom] = enTete.includes('ballon') ? ['tarifs', 'Grille des tarifs'] : ['vol', 'Site de vols en ballon']
  await appuyer(monte, `autre-${autre}-montrer`)
  expect(await ligneDe(monte, 'tete')).toContain(nom!)
  expect(monte.monde.champ).toMatchObject({ texte: '', envois: 0 })
})

essai('l’impact se lit en une ligne, et mène à la vue du projet', async ($, on) => {
  const monte = await ouvrir($, on)
  expect(await ligneDe(monte, 'impact')).toMatch(/^Impact sur /)
  await appuyer(monte, 'impact-projet')
  expect(await existe(monte, 'demande-vitrine')).toBe(true)
})

// --- Le projet ---

for (const [colonnes, onglet] of [[LARGE, 'onglet-dossier'], [ETROIT, 'menu-projet']] as const)
  essai(`le projet : celles d’ici d’abord, les autres mènent à leur discussion (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, {}, colonnes)
    await appuyer(monte, onglet)
    expect(await ligneDe(monte, 'demande-vol')).toContain(', ici,')
    expect(await ligneDe(monte, 'demande-vitrine')).toContain(', dans une autre discussion,')
    expect(await existe(monte, 'demande-ventes')).toBe(false)
    const mots = (await aLEcran(monte, 'liste-ici')).join('\n')
    expect(mots.indexOf('Site de vols')).toBeLessThan(mots.indexOf('Vitrine du'))
    expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
    await appuyer(monte, 'demande-vitrine-montrer')
    expect([...monte.monde.lances, ...monte.monde.appels, ...monte.monde.copies].length).toBeGreaterThan(0)
    expect(monte.monde.champ.envois).toBe(0)
  })

// --- Le détail ---

essai('en détail : toutes les étapes et tous les livrables, sans rien compter à part', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(longue), fichiers: { [`${BASE}/affichages/${app(SESSIONS.ballon)}.json`]: '{"disposition":"liste","niveau":"detail"}' } })
  for (let i = 0; i < 12; i++) expect(await existe(monte, `point-${i}`)).toBe(true)
  for (const nom of ['Page de vente', 'Réservation', 'Vieux site']) expect(await existe(monte, `fiche-vol:${nom}`)).toBe(true)
  expect(await existe(monte, 'points-caches')).toBe(false)
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})
