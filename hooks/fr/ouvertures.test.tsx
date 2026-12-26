// Chaque clic mène où il le dit : la page publiée dans l'application, le film, le site, la bonne discussion. Rien ne part tout seul.
import { expect, test } from 'claude-code/testing'

import { appuyer, essai, monterBarre, ouvrirMonde, registre } from './monde'
import type { Cas, Monte } from './monde'
import { verbeOuvrir } from './phrases'
import { dansLApp, pagePubliee } from './regle'

const PAGE = '0a1b2c3d-1111-4222-8333-444455556666'
const PUBLIEE = `https://claude.ai/code/artifact/${PAGE}`
const DANS_L_APP = `claude://claude.ai/artifact/${PAGE}`
const FILM = 'file:///C:/films%20vol/ballon.mp4'
const SITE = 'https://exemple.app'

const cas = (): Cas => {
  const r = registre() as unknown as { demandes: { projets: unknown[] }[] }
  r.demandes[0]!.projets = [
    { nom: 'Tableau partagé', etat: 'developpe', apercu: 'C:/a/ballon.png', lien: PUBLIEE },
    { nom: 'Le film', etat: 'fait', apercu: 'C:/a/vitrine.png', lien: 'C:/films vol/ballon.mp4', genreVues: 'film', vues: 2 },
    { nom: 'Le site', etat: 'deploye', apercu: 'C:/a/maroc.png', lien: SITE },
    { nom: 'Affiche', etat: 'en-cours', pct: 30, apercu: 'C:/a/affiche.png' },
  ]
  return { registre: r }
}

test('une page publiée s’ouvre dans l’application ; tout le reste du web garde sa forme', () => {
  for (const adresse of [PUBLIEE, `https://claude.ai/artifact/${PAGE}`, `https://claude.ai/artifacts/${PAGE}/`, ` ${PUBLIEE} `]) {
    expect(pagePubliee(adresse)).toBe(PAGE)
    expect(dansLApp(adresse)).toBe(DANS_L_APP)
  }
  // Une clé de partage, un ancrage, un autre site qui imite l'adresse : rien n'est réécrit.
  for (const adresse of [`${PUBLIEE}?cle=1`, `${PUBLIEE}#haut`, `https://exemple.app/artifact/${PAGE}`, `https://claude.ai.exemple.app/artifact/${PAGE}`, 'https://claude.ai/artifact/pas-un-identifiant', SITE]) {
    expect(pagePubliee(adresse)).toBe(null)
    expect(dansLApp(adresse)).toBe(adresse)
  }
})

test('le bouton nomme ce qu’il ouvre', () => {
  expect([PUBLIEE, 'C:/films vol/ballon.mp4', 'C:/a/affiche.png', 'C:/a/devis.pdf', 'file:///C:/a/index.html', SITE].map(verbeOuvrir)).toEqual(['Ouvrir la page', 'Voir le film', "Voir l'image", 'Lire le document', 'Voir la page', 'Ouvrir le site'])
})

// La vue, le bouton pressé, ce qui doit s'ouvrir.
const CHEMINS: [string, string, string][] = [
  ['vue-retour', 'lien-principal', SITE],
  ['vue-retour', 'fiche-0-ouvrir', SITE],
  ['vue-liste', 'lien-vol:Tableau partagé', DANS_L_APP],
  ['vue-liste', 'lien-vol:Le film', FILM],
  ['vue-liste', 'survol-2-ouvrir', FILM],
  ['vue-kanban', 'kanban-fiche-vol:Tableau partagé-ouvrir', DANS_L_APP],
  ['vue-kanban', 'kanban-fiche-vol:Le film-ouvrir', FILM],
  ['vue-kanban', 'kanban-fiche-vol:Le site-ouvrir', SITE],
  ['vue-galerie', 'vitrine-ouvrir', DANS_L_APP],
  ['montrer-grille', 'fiche-vol:Le film-ouvrir', FILM],
  ['montrer-grille', 'fiche-vol:Le site-ouvrir', SITE],
  ['vue-carte', 'branche-0-ouvrir', DANS_L_APP],
  ['vue-carte', 'branche-2-ouvrir', SITE],
]

essai('dans chaque vue, « Ouvrir » et « Voir » ouvrent le livrable qu’ils désignent', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, cas()), 88)
  await appuyer(monte, 'vue-galerie')
  for (const [vue, cle, adresse] of CHEMINS) {
    await appuyer(monte, vue)
    monte.monde.lances.length = 0
    await appuyer(monte, cle)
    expect([vue, cle, monte.monde.lances.length, monte.monde.lances[0]?.split(' ').slice(2).join(' ')]).toEqual([vue, cle, 1, adresse])
  }
  expect(monte.monde.champ.envois).toBe(0)
})

essai('une page publiée se reprend dans le navigateur d’un clic', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, cas()), 88)
  await appuyer(monte, 'vue-liste')
  await appuyer(monte, 'lien-vol:Tableau partagé')
  expect(JSON.stringify(await monte.dessin.find({ key: 'retirer' }))).toContain('Dans le navigateur')
  await appuyer(monte, 'retirer')
  expect(monte.monde.lances.at(-1)).toContain(PUBLIEE)
})

const lienACote = async (monte: Monte) => (await monte.dessin.find({ type: 'Link' }))?.props?.href ?? null

essai('« Ouvrir à côté » : pour une page publiée, et pour elle seule', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, cas()), 88)
  await appuyer(monte, 'vue-galerie')
  await appuyer(monte, 'montrer-grille')
  const trouves: Record<string, unknown> = {}
  for (const nom of ['Tableau partagé', 'Le film', 'Le site', 'Affiche']) {
    await appuyer(monte, `ouvrir-vol:${nom}`)
    trouves[nom] = await lienACote(monte)
    await appuyer(monte, 'fiche-fermer')
  }
  expect(trouves).toEqual({ 'Tableau partagé': PUBLIEE, 'Le film': null, 'Le site': null, Affiche: null })
})
