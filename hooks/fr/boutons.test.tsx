// Chaque bouton, tel que l'app le dessine : jamais vide (son étiquette s'écrirait par-dessus), jamais amputé, jamais écrasé.
// Ces règles sont celles de l'app, relues dans son code : le dessin de l'essai ne les connaît pas, il faut les vérifier à part.
import { expect, test } from 'claude-code/testing'

import { BASE, SESSIONS, app, appuyer, boutonsMalDessines, contexte, demander, enTravail, essai, existe, monterBarre, ouvrirMonde, redessine, registre, vu } from './monde'
import type { Cas, Monte } from './monde'

type N = { type: string; props: Record<string, unknown>; children?: unknown }
const noeud = (type: string, props: Record<string, unknown> = {}, ...children: unknown[]): N => ({ type, props, children })
const carte = (...contenu: unknown[]) => noeud('Button', { key: 'b', label: 'Ouvrir', plain: true }, ...contenu)
const simple = (props: Record<string, unknown> = {}) => noeud('Button', { key: 'b', label: 'Ouvrir', ...props })

// --- Le contrôle lui-même : il voit ce qu'il doit voir ---

test('un bouton-carte sans rien de peint se remarque ; un mot, une image ou un fond suffisent', () => {
  expect(boutonsMalDessines(carte(noeud('Box', {}, noeud('Box', { width: 4 }))))).toEqual(["b : rien n'y est peint"])
  for (const peint of [noeud('Text', {}, 'mot'), noeud('Image', { source: 'x', alt: '' }), noeud('Box', { backgroundColor: '#00000000' }), noeud('Box', { borderStyle: 'round' })]) expect(boutonsMalDessines(carte(noeud('Box', {}, peint)))).toEqual([])
})

test('deux boutons de même clé se remarquent, même cachés dans une fiche', () => {
  const fiche = noeud('Box', { position: 'absolute', display: 'none' }, simple())
  expect(boutonsMalDessines(noeud('Box', {}, simple(), fiche))).toEqual(['b : 2 boutons de même clé'])
  expect(boutonsMalDessines(noeud('Box', {}, simple(), simple({ key: 'c' })))).toEqual([])
})

test('une boîte que l’app écarte dans un bouton se remarque', () => {
  for (const props of [{ position: 'absolute' }, { overflowX: 'scroll' }, { blur: 4 }, { hover: { display: 'flex' } }])
    expect(boutonsMalDessines(carte(noeud('Box', {}, noeud('Text', {}, 'mot'), noeud('Box', props, noeud('Text', {}, 'x')))))).toEqual(['b : une boîte refusée'])
  expect(boutonsMalDessines(carte(noeud('Box', { hover: { backgroundColor: 'x' } }, noeud('Text', {}, 'mot'))))).toEqual([])
})

test('un bouton simple s’écrase sous une hauteur fixe, un défilement ou des colonnes inégales', () => {
  expect(boutonsMalDessines(noeud('Box', { height: 1.4 }, simple()))).toEqual(['b : écrasé (hauteur fixe)'])
  expect(boutonsMalDessines(noeud('Box', { height: 2 }, noeud('Box', {}, simple({ plain: true }))))).toEqual(['b : écrasé (hauteur fixe)'])
  expect(boutonsMalDessines(noeud('Box', { overflowX: 'scroll' }, simple()))).toEqual(['b : écrasé (défilement)'])
  const colonne = (...x: unknown[]) => noeud('Box', { flexDirection: 'column' }, ...x)
  expect(boutonsMalDessines(noeud('Box', {}, colonne(simple()), colonne(noeud('Text', {}, 'mot'))))).toEqual(['b : écrasé (colonnes inégales)'])
  expect(boutonsMalDessines(noeud('Box', { minHeight: 1.4 }, simple()))).toEqual([])
  expect(boutonsMalDessines(noeud('Box', {}, colonne(simple()), colonne(simple({ key: 'c' }))))).toEqual([])
  // Une fiche de survol ne compte pas pour sa colonne ; un bouton-carte garde sa taille.
  const fiche = noeud('Box', { position: 'absolute', display: 'none' }, simple({ key: 'c' }))
  expect(boutonsMalDessines(noeud('Box', {}, colonne(noeud('Text', {}, 'mot'), fiche), colonne(noeud('Text', {}, 'mot'))))).toEqual([])
  expect(boutonsMalDessines(noeud('Box', { height: 2 }, carte(noeud('Box', {}, noeud('Text', {}, 'mot')))))).toEqual([])
})

// --- Toutes les vues, à toutes les largeurs ---

const VUES = ['vue-carte', 'vue-liste', 'vue-kanban', 'vue-galerie', 'montrer-grille', 'vue-retour', 'onglet-atoi', 'regler', 'menu-credit', 'menu-idees', 'menu-versions', 'onglet-ici']
const QUESTION = [{ role: 'user', text: 'Mets la page en ligne' }, { role: 'assistant', text: 'La page est prête.\n\n- **Le prix** : 590 € affiché.\n- **Page de vente** : notée 7,5/10.\n\nJe la publie ?' }]
const riche = () => {
  const r = registre() as unknown as { demandes: Record<string, unknown>[] }
  const [vol] = r.demandes as [Record<string, unknown> & { projets: Record<string, unknown>[] }]
  Object.assign(vol.projets[0]!, { avis: { note: 7.5, par: 'juge', mieux: ['Titre plus court'] }, versions: [{ le: '2026-12-20T00:00:00.000Z', etat: 'en-cours', apercu: 'C:/a/ballon-un.png', lien: 'https://exemple.app' }] })
  vol.projets.push({ nom: 'Dépliant', etat: 'bloque', note: 'Il manque la photo.' }, { nom: 'Affiche', etat: 'refuse', refus: { le: '2026-12-22T00:00:00.000Z', avant: 'fait', raison: 'Trop rose' } })
  vol.idees = [{ titre: 'Une vidéo du vol', effort: 'petit', par: 'claude', pourquoi: 'Elle se partage mieux.' }]
  return r
}

const CAS: Record<string, Cas> = {
  pleine: { registre: riche(), messages: QUESTION },
  neuve: { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') },
  inconnue: { id: SESSIONS.neuve, contexte: null },
  mince: { registre: riche(), fichiers: { [`${BASE}/affichages/${app(SESSIONS.ballon)}.json`]: '{"blocs":{"images":false,"etapes":false}}' } },
}

const controler = async (monte: Monte, ou: string, defauts: string[]) => {
  await vu(monte)
  defauts.push(...boutonsMalDessines(await monte.dessin.drawn()).map(d => `${ou} · ${d}`))
}

for (const colonnes of [48, 60, 88, 140])
  for (const [nom, cas] of Object.entries(CAS))
    essai(`${nom}, ${colonnes} colonnes : chaque bouton est entier dans chaque vue`, async ($, on) => {
      const monte = await monterBarre($, ouvrirMonde(on, cas), colonnes)
      const defauts: string[] = []
      await controler(monte, 'au départ', defauts)
      for (const cle of colonnes >= 67 ? [...VUES, 'onglet-dossier', 'vue-carte', 'vue-liste', 'vue-kanban', 'vue-galerie'] : [...VUES, 'menu-projet']) {
        // Sans aucune création, il n'y a ni vitrine ni grille à montrer ; dans une conversation vide, aucune vue ne s'offre.
        if ((cle === 'montrer-grille' || cle.startsWith('vue-')) && !(await existe(monte, cle))) continue
        await appuyer(monte, cle)
        await controler(monte, cle, defauts)
      }
      expect(defauts).toEqual([])
    })

for (const colonnes of [48, 88])
  essai(`${colonnes} colonnes : la fiche d’un livrable et la barre au travail aussi`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, CAS.pleine!), colonnes)
    const defauts: string[] = []
    // Celui qui t'attend se montre en grand, à côté du lien principal.
    await appuyer(monte, 'ouvrir-vol:Réservation')
    await controler(monte, 'fiche', defauts)
    await demander($, 'Continue')
    const auTravail = enTravail(monte)
    await redessine(auTravail)
    await controler(auTravail, 'au travail', defauts)
    expect(defauts).toEqual([])
  })
