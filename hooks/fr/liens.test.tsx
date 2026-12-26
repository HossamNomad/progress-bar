// Le rapprochement : ce qui se fait ici ressemble-t-il à un travail d'une autre conversation ? Un suivi inventé, assez grand pour qu'un mot
// y soit rare ou courant.
import { expect, test } from 'claude-code/testing'

import type { Demande } from '../../types'
import { rapprocher } from './liens'
import { MAINTENANT, app, ilYA } from './monde'

const JOUR = 24 * 60
const demande = (id: string, titre: string, suite: Partial<Demande> = {}): Demande => ({
  id,
  titre,
  session: null,
  front: null,
  statut: 'en cours',
  app: app(id),
  depuis: ilYA(5 * JOUR + 60),
  ...suite,
})
const livrable = (nom: string) => ({ nom, etat: 'developpe' }) as const

// Treize conversations sans rapport entre elles. Presque toutes disent « page » ou « site », et cinq parlent de « clients ».
const FOND = [
  'Page du boulanger : four à bois',
  'Site du réparateur de vélos, clients fidèles',
  'Page des factures, clients en retard',
  'Site du photographe de mariage',
  "Page de l'apiculteur : miel de montagne",
  'Page des chiffres de la semaine',
  'Site du loueur de voiliers, clients pressés',
  'Page de la troupe de théâtre',
  'Site de la potière',
  'Page du professeur de piano',
  'Site du marché couvert, clients du matin',
  'Page des horaires du musée',
  'Site du menuisier',
].map((titre, i) => demande(`fond${i}`, titre))

const SERRE = demande('serre', 'Site de la serre tropicale', { projets: [livrable('Page des orchidées')] })
const ICI = demande('ici', 'ORCHIDEE rare : la fiche')

type Cas = { titre?: string; ici?: Demande[]; famille?: string[]; maintenant?: number }
const question = (autres: Demande[], { titre = 'Les serres tropicales', ici = [ICI], famille = [], maintenant = MAINTENANT }: Cas = {}) => ({
  ici,
  toutes: [...FOND, ...autres, ...ici],
  titre,
  app: app('ici'),
  famille,
  maintenant,
})
const trouve = (autres: Demande[], cas?: Cas) => rapprocher(question(autres, cas))?.demande.id ?? null

test('un travail proche se trouve malgré les accents, les majuscules et les pluriels', async () => {
  const r = rapprocher(question([SERRE]))!
  expect(r.demande).toBe(SERRE)
  expect(r.mots).toEqual(['serre tropicale', 'orchidées'])
  expect(r.jours).toBe(5)
  // Le numéro et l'étape que la barre ajoute au nom de la conversation n'en changent pas le sujet.
  const titre = 'Les serres tropicales · 3/9 · Relecture du volcan'
  expect(rapprocher(question([SERRE], { titre }))!.score).toBe(r.score)
  expect(trouve([demande('autre', 'Relecture du volcan')], { titre })).toBe(null)
})

test('un mot courant ne compte pas, et c’est le suivi qui dit lequel', async () => {
  const autre = demande('autre', 'Site : page des clients')
  const ici = [demande('ici', 'Une page de site')]
  const cas = { titre: 'Page du site des clients', ici }
  expect(trouve([autre], cas)).toBe(null)
  // Les mêmes mots, là où presque personne ne les dit : ils disent quelque chose.
  const ailleurs = FOND.map(d => ({ ...d, titre: d.titre.replace(/Page|Site|clients/g, 'Atelier') }))
  expect(rapprocher({ ...question([], cas), toutes: [...ailleurs, autre, ...ici] })?.demande.id).toBe('autre')
})

test('un mot rare dans les titres mais dit partout dans les notes ne compte pas', async () => {
  const autre = demande('autre', 'Message de session')
  const q = question([autre], { titre: 'Session, message', ici: [demande('ici', 'La suite')] })
  expect(rapprocher(q)?.demande.id).toBe('autre')
  const notes = q.toutes.map((d, i) => ({ ...d, ...(i % 2 ? { note: 'Relire le message.' } : { etapes: [{ nom: 'Fermer la session', fait: true }] }) }))
  expect(rapprocher({ ...q, toutes: notes })).toBe(null)
})

test('les nombres et les mots vides ne relient rien', async () => {
  const ici = [demande('ici', 'La fiche')]
  expect(trouve([demande('autre', 'Toutes les autres, puis les dernières : 2026 et 1220')], { titre: 'Les dernières et les autres : 2026, 1220', ici })).toBe(null)
  expect(trouve([demande('autre', 'Un film court en mai')], { titre: 'Le film de mai', ici })).toBe('autre')
  expect(trouve([demande('autre', 'Un film, mais court')], { titre: 'Le film de mai', ici })).toBe(null) // « mais » n'est pas le pluriel de « mai »
})

test('un nom propre très rare ne suffit pas seul ; avec un autre mot en commun, oui', async () => {
  const ici = [demande('ici', 'La brochure')]
  expect(trouve([demande('autre', 'Excursion à Zanzibar')], { titre: 'Film à Zanzibar', ici })).toBe(null)
  const cas = { titre: 'Zanzibar : film des clients', ici }
  expect(trouve([demande('autre', 'Clients en excursion à Zanzibar')], cas)).toBe('autre')
  expect(trouve([demande('autre', 'Clients en excursion au zanzibar')], cas)).toBe(null) // sans sa majuscule, ce n'est plus un nom
})

test('jamais soi-même, sa famille, un lien déjà décidé, un travail arrêté ou du jour même', async () => {
  expect(trouve([SERRE])).toBe('serre')
  expect(trouve([{ ...SERRE, app: app('ici') }])).toBe(null)
  expect(trouve([SERRE], { famille: [app('serre')] })).toBe(null)
  expect(trouve([SERRE], { ici: [{ ...ICI, lies: ['serre'] }] })).toBe(null)
  expect(trouve([SERRE], { ici: [{ ...ICI, nonLies: ['serre'] }] })).toBe(null)
  expect(trouve([{ ...SERRE, statut: 'arrete' }])).toBe(null)
  expect(trouve([{ ...SERRE, depuis: ilYA(JOUR - 60) }])).toBe(null)
  expect(trouve([{ ...SERRE, depuis: undefined }])).toBe(null) // sans date, on ne sait pas dire « il y a N jours »
  expect(trouve([{ ...SERRE, depuis: undefined, maj: ilYA(3 * JOUR) }])).toBe('serre')
})

test('un livrable refusé et une demande arrêtée ne disent plus de quoi on parle', async () => {
  const refuse = { ...SERRE, projets: [{ nom: 'Page des orchidées', etat: 'refuse' as const }] }
  expect(rapprocher(question([refuse]))!.mots).toEqual(['serre tropicale'])
  expect(trouve([SERRE], { titre: '', ici: [demande('ici', 'Serre tropicale : la fiche des orchidées')] })).toBe('serre')
  expect(trouve([SERRE], { titre: '', ici: [demande('ici', 'Serre tropicale : la fiche des orchidées', { statut: 'arrete' })] })).toBe(null)
})

test('le plus proche d’abord ; une fois un lien décidé, seule une évidence se propose encore', async () => {
  const LAGON = demande('lagon', 'Club de plongée : coraux du lagon')
  const ici = (suite: Partial<Demande> = {}) => [demande('ici', 'Fiche des orchidées et des coraux', suite)]
  const titre = 'Serre tropicale, lagon'
  for (const autres of [[LAGON, SERRE], [SERRE, LAGON]]) expect(trouve(autres, { titre, ici: ici() })).toBe('serre')
  expect(trouve([LAGON], { titre, ici: ici() })).toBe('lagon')
  expect(trouve([LAGON, SERRE], { titre, ici: ici({ nonLies: ['serre'] }) })).toBe(null)
  const evident = { ...LAGON, titre: 'Fiche des coraux du lagon, puis des orchidées' }
  expect(trouve([evident, SERRE], { titre, ici: ici({ lies: ['serre'] }) })).toBe('lagon')
})

test('d’un projet à l’autre, seule une évidence se propose', async () => {
  const cas = { titre: 'Serre tropicale, lagon', ici: [demande('ici', 'Fiche des orchidées et des coraux', { front: 'verger' })] }
  const lagon = (titre: string, front: string) => trouve([demande('lagon', titre, { front })], cas)
  const [proche, evident] = ['Club de plongée : coraux du lagon', 'Fiche des coraux du lagon, puis des orchidées']
  expect(lagon(proche, 'verger')).toBe('lagon')
  expect(lagon(proche, 'forge')).toBe(null)
  expect(lagon(evident, 'forge')).toBe('lagon')
})

test('les mots montrés se lisent : voisins ensemble, sans majuscule de tête, quatre au plus', async () => {
  const autre = demande('autre', 'Randonnée au Cap Vert : volcan, dunes', { projets: [livrable('Refuge'), livrable('Boussole')] })
  const ici = [demande('ici', 'Carte des randonnées : volcan, dunes, refuge, boussole')]
  const { mots } = rapprocher(question([autre], { titre: 'Cap Vert', ici }))!
  expect(mots).toEqual(['Cap Vert', 'randonnée', 'volcan', 'dunes'])
})

test('sans demande ici, ou sans nom de conversation, rien ne s’invente', async () => {
  expect(trouve([SERRE], { ici: [] })).toBe(null)
  const autre = demande('autre', 'Une conversation sans nom se renomme')
  for (const titre of ['', 'Conversation sans nom']) expect(trouve([autre], { titre, ici: [demande('ici', 'La fiche')] })).toBe(null)
  expect(rapprocher({ ...question([]), toutes: [ICI], titre: '' })).toBe(null)
})

test('même registre, même réponse gardée ; registre relu ou jour suivant, réponse refaite', async () => {
  const q = question([SERRE])
  const r = rapprocher(q)
  expect(rapprocher({ ...q })).toBe(r)
  const relu = rapprocher({ ...q, toutes: [...q.toutes] })
  expect(relu === r).toBe(false)
  expect(relu).toEqual(r)
  expect(rapprocher({ ...q, maintenant: MAINTENANT + 24 * 3600_000 })!.jours).toBe(6)
})
