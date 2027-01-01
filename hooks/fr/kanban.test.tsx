// Le Kanban : ses colonnes suivent la discussion, ses cartes mènent à leur sujet, et rien d'ailleurs n'y entre.
import { expect, test } from 'claude-code/testing'

import type { Demande } from '../../types'
import { enColonnesDEtat } from './kanban'
import { BASE, SESSIONS, aLEcran, appuyer, auSurvol, boutonsMalDessines, contexte, essai, etapes, existe, imagesALEcran, marque, monterBarre, ouvrirMonde, registre } from './monde'
import type { Cas, Moteur, Sur } from './monde'

const LARGE = 88
const ETROIT = 48
const enKanban = (niveau = 'normal') => ({ [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition: 'kanban', niveau }) })
const ouvrir = async ($: Moteur, on: Sur, cas: Cas = {}, colonnes = LARGE, niveau?: string) => {
  const monde = ouvrirMonde(on, { ...cas, fichiers: { ...enKanban(niveau), ...cas.fichiers } })
  return { monde, monte: await monterBarre($, monde, colonnes) }
}
type Etendue = Partial<Demande> & { projets?: unknown[] }
const avec = (changer: (vol: Etendue) => void) => {
  const r = registre() as unknown as { demandes: Etendue[] }
  changer(r.demandes[0]!)
  return r
}
const NEUVE = { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') }

const carte = (etat: string) => ({ cle: etat, etat, nom: etat, apercu: null }) as unknown as Parameters<typeof enColonnesDEtat>[0][number]
const noms = (...etats: string[]) => enColonnesDEtat(etats.map(carte)).map(x => [x.nom, x.cartes.length])

test('les colonnes suivent le sens du travail, et les voisines se rejoignent au-delà de quatre', () => {
  expect(noms('fait', 'en-cours')).toEqual([['En cours', 1], ['Fait', 1]])
  expect(noms('a-faire', 'en-cours', 'pret', 'fait')).toEqual([['À faire', 1], ['En cours', 1], ['Prêt', 1], ['Fait', 1]])
  expect(noms('a-faire', 'en-cours', 'toi', 'bloque', 'pret')).toEqual([['À faire', 1], ['En cours', 1], ['À toi', 2], ['Prêt', 1]])
  expect(noms('fait', 'pret', 'bloque', 'toi', 'en-cours', 'a-faire')).toEqual([['À faire', 1], ['En cours', 1], ['À toi', 2], ['Prêt et fait', 2]])
})

test('une colonne vide ne reste que s’il y en a moins de trois pleines', () => {
  const vides = (...etats: string[]) => enColonnesDEtat(etats.map(carte), ['a-faire', 'en-cours', 'fait']).map(x => x.nom)
  expect(vides('en-cours')).toEqual(['À faire', 'En cours', 'Fait'])
  expect(vides('en-cours', 'toi', 'fait')).toEqual(['En cours', 'À toi', 'Fait'])
})

essai('chaque création dans la colonne de son état, avec son image', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const mots = await aLEcran(monte)
  expect(mots).toContain('À toi')
  expect(mots).toContain('Prêt')
  expect(mots.some(x => x.startsWith('3 créations'))).toBe(true)
  expect(await imagesALEcran(monte)).toContain(marque('ballon'))
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})

essai('rien d’une autre discussion, survols compris', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const tout = [...(await aLEcran(monte)), await imagesALEcran(monte), ...(await auSurvol(monte, 'kanban-vol:Page de vente-zone'))].join('\n')
  for (const nom of ['Vitrine', 'Basil', 'Maroc', 'Colombe', 'publicité', marque('vitrine'), marque('basil')]) expect([nom, tout.includes(nom)]).toEqual([nom, false])
})

essai('un clic sur la carte montre la création, sans rien envoyer', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'kanban-vol:Page de vente')
  // La page de la création remplace les colonnes : elle seule porte sa note entière.
  expect(await existe(monte, 'kanban-vol:Page de vente')).toBe(false)
  expect((await aLEcran(monte)).join('|')).toContain('Prête à relire')
  expect(monde.champ.envois).toBe(0)
})

essai('répondre dépose une phrase dans le champ, et la laisse à relire', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'kanban-vol:Réservation-geste')
  expect(monde.champ.texte).toContain('Réservation')
  expect(monde.champ.envois).toBe(0)
})

essai('des créations toutes au même stade : les étapes prennent les colonnes, et se lancent par un bouton qui le dit', async ($, on) => {
  const r = avec(vol => {
    vol.projets = []
    vol.etapes = etapes('Niche*', 'Page*', 'Revue', 'En ligne')
  })
  const { monde, monte } = await ouvrir($, on, { registre: r })
  const mots = await aLEcran(monte)
  expect(mots.some(x => x.startsWith('2 étapes sur 4'))).toBe(true)
  for (const nom of ['À faire', 'En cours', 'Fait', 'Niche', 'Revue', 'En ligne']) expect(mots).toContain(nom)
  await appuyer(monte, 'kanban-etape-2-lancer')
  expect(monde.champ.texte).toContain('Revue')
  expect(monde.champ.envois).toBe(0)
})

essai('une étape qui attend la personne va dans « À toi » et se répond, sans rien envoyer', async ($, on) => {
  const r = avec(vol => {
    vol.projets = []
    vol.etapes = etapes('Relevé*', 'Ton accord', 'Coupures')
  })
  const { monde, monte } = await ouvrir($, on, { registre: r })
  const mots = await aLEcran(monte)
  for (const nom of ['À faire', 'À toi', 'Fait', 'Ton accord', 'Répondre']) expect(mots).toContain(nom)
  for (const nom of ['En cours', 'Continuer']) expect(mots).not.toContain(nom)
  await appuyer(monte, 'kanban-etape-1-lancer')
  expect(monde.champ.texte).toMatch(/^Pour « Site de vols en ballon », étape « Ton accord »\..* Ma réponse : $/)
  expect(monde.champ.envois).toBe(0)
})

essai('une étape qui porte le nom d’une création prend son image', async ($, on) => {
  const r = avec(vol => {
    vol.projets = [vol.projets![0]!]
    vol.etapes = etapes('Niche*', 'Page de vente', 'Revue')
  })
  const { monte } = await ouvrir($, on, { registre: r })
  const mots = await aLEcran(monte)
  expect(mots.filter(x => x.startsWith('Page de vente')).length).toBe(1)
  expect(await imagesALEcran(monte)).toContain(marque('ballon'))
})

essai('ce qui ne tient pas se compte, et le compte mène au détail', async ($, on) => {
  const r = avec(vol => {
    vol.projets = [vol.projets![0]!, ...Array.from({ length: 8 }, (_, i) => ({ nom: `Texte ${i + 1}`, etat: 'en-cours' as const, pct: 20 }))]
  })
  const { monte } = await ouvrir($, on, { registre: r })
  expect(await existe(monte, 'kanban-reste-en-cours')).toBe(true)
  const avant = (await aLEcran(monte)).filter(x => x.startsWith('Texte')).length
  await appuyer(monte, 'kanban-reste-en-cours')
  expect((await aLEcran(monte)).filter(x => x.startsWith('Texte')).length > avant).toBe(true)
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})

essai('en étroit, deux colonnes : ce qui attend la personne n’en sort jamais', async ($, on) => {
  const { monte } = await ouvrir($, on, {}, ETROIT)
  const mots = await aLEcran(monte)
  expect(mots).toContain('À toi')
  expect(mots.filter(x => ['À faire', 'En cours', 'À toi', 'Bloqué', 'Prêt', 'Fait'].includes(x)).length).toBe(2)
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
})

essai('dans le projet : les demandes de ce projet, celle d’ici marquée, aucune d’un autre', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'onglet-dossier')
  const mots = await aLEcran(monte)
  expect(mots.some(x => x.startsWith('Vitrine du couvreur') || x.startsWith('Site de vols'))).toBe(true)
  for (const nom of ['Pages de vente du voyage', 'Outils maison', 'Publicité']) expect(mots.join('\n').includes(nom)).toBe(false)
  expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
  expect(mots.some(x => x.startsWith('Site de vols') && x.includes(', ici'))).toBe(true)
  expect(mots.some(x => x.startsWith('Vitrine') && x.includes(', ici'))).toBe(false)
  await appuyer(monte, 'kanban-vitrine')
  expect(monde.lances.filter(x => x.includes('claude://') && x.includes(SESSIONS.vitrine)).length).toBe(1)
  expect(monde.champ.envois).toBe(0)
})

essai('la question posée ici a sa carte, en tête de « À toi »', async ($, on) => {
  const messages = [{ role: 'user', text: 'Mets la page en ligne' }, { role: 'assistant', text: 'La page est prête. Je la publie ce soir ?' }]
  const { monde, monte } = await ouvrir($, on, { messages })
  const mots = await aLEcran(monte)
  const colonne = mots.indexOf('À toi')
  expect(mots.slice(colonne, colonne + 4).join(' ')).toContain('Question')
  expect(mots.join(' ')).toContain('Je la publie ce soir ?')
  expect(monde.champ.envois).toBe(0)
})

essai('sans étape ni création, le Kanban n’invente rien', async ($, on) => {
  const { monte } = await ouvrir($, on, NEUVE)
  expect((await aLEcran(monte)).filter(x => ['À faire', 'En cours', 'Fait'].includes(x))).toEqual([])
})

// Quatre colonnes pleines ne laissent que 170 pixels à chacune : la vignette et le signe cèdent leur place au nom, jamais l'inverse.
const ecrits = (n: unknown): string[] => {
  if (typeof n === 'string') return [n]
  if (Array.isArray(n)) return n.flatMap(ecrits)
  const { props, children } = (n ?? {}) as { props?: { display?: string }; children?: unknown }
  return props?.display === 'none' || children === undefined ? [] : ecrits(children)
}

essai('dans quatre colonnes serrées, un nom courant se lit en entier', async ($, on) => {
  const noms = { 'a-faire': ['Compte à rebours', 'Carte des boissons', 'Menu imprimable'], 'en-cours': ['Photo du comptoir', 'Carte de fidélité'], developpe: ['Film du matin', 'Affiche de Noël'], deploye: ['Accueil du site', 'Plan du quartier'] }
  const { monte } = await ouvrir($, on, { registre: avec(vol => void ((vol as { projets: unknown[] }).projets = Object.entries(noms).flatMap(([etat, siens]) => siens.map(nom => ({ nom, etat, pct: 40, apercu: 'C:/a/ballon.png' }))))) })
  const [tous, lus] = [Object.values(noms).flat(), ecrits(await monte.dessin.drawn())]
  expect(lus.filter(x => x.length > 3 && tous.some(nom => nom !== x && nom.startsWith(x)))).toEqual([])
  expect(tous.filter(nom => lus.includes(nom)).length >= 8).toBe(true)
})

essai('une création prête qui attend la personne le reste : la colonne dit qui, la carte dit où elle en est', async ($, on) => {
  const r = avec(vol => void (vol.projets = [{ nom: 'Page de vente', etat: 'developpe', attend: 'toi', pct: 67 }, { nom: 'Vieux site', etat: 'deploye' }, { nom: 'Film', etat: 'en-cours', pct: 20 }]))
  const mots = await aLEcran((await ouvrir($, on, { registre: r })).monte)
  const carte = mots.slice(mots.indexOf('À toi'))
  expect(carte.some(m => m.includes('Page de vente'))).toBe(true)
  expect(carte.some(m => m.includes('Prêt'))).toBe(true)
  expect(mots.some(m => m.includes('67 %'))).toBe(false)
})
