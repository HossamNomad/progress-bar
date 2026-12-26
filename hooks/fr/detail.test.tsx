// Le tableau détaillé : six panneaux, chacun sa question, et rien d'une autre discussion. Chaque geste est essayé.
import { expect } from 'claude-code/testing'

import type { Demande } from '../../types'
import { enRangees } from './detail'
import { BASE, SESSIONS, aLEcran, app, appuyer, boutonsMalDessines, contexte, essai, existe, imagesALEcran, marque, monterBarre, ouvrirMonde, registre } from './monde'
import type { Cas, Moteur, Monte, Sur } from './monde'

const LARGE = 88
const ETROIT = 48
const AILLEURS = ['Vitrine du couvreur', 'Vitrine ardoise', 'Pages de vente du voyage', 'Voyage au Maroc', 'Site de Basil', 'Outils maison', 'Publicité de la semaine', 'Affiche du vendredi', marque('vitrine'), marque('maroc'), marque('affiche')]
const REPONSE = `La page est en ligne.

- **Le prix** : 590 € affiché en haut de page.
- **Le téléphone** : un clic appelle directement.`
const MESSAGES = [{ role: 'user', text: 'Mets la page en ligne' }, { role: 'assistant', text: REPONSE }]
const EN_GRAND = { [`${BASE}/affichages/defaut.json`]: '{"niveau":"detail","disposition":"retour"}' }

type Etendue = Partial<Demande> & { projets?: unknown[] }
const avec = (changer: (vol: Etendue, tout: Etendue[]) => void) => {
  const r = registre() as unknown as { demandes: Etendue[] }
  changer(r.demandes[0]!, r.demandes)
  return r
}
const ouvrir = ($: Moteur, on: Sur, cas: Cas = {}, colonnes = LARGE): Promise<Monte> => monterBarre($, ouvrirMonde(on, { messages: MESSAGES, ...cas, fichiers: { ...EN_GRAND, ...cas.fichiers } }), colonnes)
const place = (mots: string[], debut: string) => mots.findIndex(m => m.startsWith(debut))

for (const colonnes of [LARGE, ETROIT]) {
  essai(`les six questions, dans l’ordre, sans rien d’une autre discussion (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, {}, colonnes)
    const mots = await aLEcran(monte)
    const places = ['À décider', 'Étape 3 sur 4', 'Ce qui reste', 'À voir', 'Suggestions', 'Le contexte'].map(x => place(mots, x))
    expect(places.includes(-1) ? mots : 'tout y est').toBe('tout y est')
    expect(places).toEqual([...places].sort((a, b) => a - b))
    const texte = mots.join('\n')
    expect(AILLEURS.filter(x => texte.includes(x) && x !== 'Vitrine du couvreur')).toEqual([])
    expect(boutonsMalDessines(await monte.dessin.drawn())).toEqual([])
  })

  essai(`une discussion neuve : pas de panneau creux, rien d’emprunté (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, { id: SESSIONS.neuve, messages: [], contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') }, colonnes)
    const mots = await aLEcran(monte)
    expect(['À décider', 'Ce qui reste', 'À voir', 'Suggestions'].filter(x => mots.includes(x))).toEqual([])
    expect(AILLEURS.filter(x => mots.join('\n').includes(x))).toEqual([])
  })
}

essai('ce qui reste : tous les points se lisent au large', async ($, on) => {
  const etapes = Array.from({ length: 9 }, (_, i) => ({ nom: `Point ${i + 1}`, fait: i < 3 }))
  const cas = { registre: avec(vol => Object.assign(vol, { etapes })) }
  const large = await aLEcran(await ouvrir($, on, cas))
  expect(etapes.filter(x => !large.includes(x.nom))).toEqual([])
})

essai('ce qui reste, en étroit : « Tout voir » mène à la liste', async ($, on) => {
  const etapes = Array.from({ length: 9 }, (_, i) => ({ nom: `Point ${i + 1}`, fait: i < 3 }))
  const monte = await ouvrir($, on, { registre: avec(vol => Object.assign(vol, { etapes })) }, ETROIT)
  const mots = await aLEcran(monte)
  expect(mots.includes('Point 1')).toBe(false)
  expect(mots.includes('Point 4')).toBe(true)
  await appuyer(monte, 'reste-tout')
  expect(await existe(monte, 'reste-tout')).toBe(false)
})

essai('décider : la réponse se dépose dans le champ, rien ne part', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'decision-geste')
  expect(monte.monde.champ.texte).toContain('« Réservation »')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('deux décisions : chacune son texte et son geste', async ($, on) => {
  const registreDouble = avec(vol => Object.assign(vol.projets![0]!, { attend: 'toi', note: 'Choisir la photo' }))
  const monte = await ouvrir($, on, { registre: registreDouble })
  expect(await existe(monte, 'decision')).toBe(true)
  expect(await existe(monte, 'decision-1')).toBe(true)
  expect(await existe(monte, 'decision-geste')).toBe(true)
  const titres = ['Page de vente', 'Réservation'] // la seconde affichée répond pour son livrable, pas pour l'autre
  const mots = await aLEcran(monte)
  const [premiere, seconde] = titres.sort((a, b) => place(mots, a) - place(mots, b))
  await appuyer(monte, 'decision-geste-1')
  expect(monte.monde.champ.texte).toContain(`« ${seconde} »`)
  expect(monte.monde.champ.texte).not.toContain(`« ${premiere} »`)
})

essai('à voir : une image s’ouvre d’un clic quand elle a une adresse, sinon sa fiche', async ($, on) => {
  const monte = await ouvrir($, on)
  const cles = JSON.stringify(await monte.dessin.drawn()).match(/apercu-[^"]+/g) ?? []
  const uniques = [...new Set(cles)]
  expect(uniques.length).toBe(3)
  expect(await imagesALEcran(monte)).toContain(marque('ballon'))
  await appuyer(monte, 'apercu-vol:Vieux site')
  expect(monte.monde.lances.filter(x => x.includes('https://exemple.vercel.app'))).toHaveLength(1)
  await appuyer(monte, 'apercu-vol:Page de vente')
  expect(monte.monde.lances.filter(x => x.includes('index.html'))).toHaveLength(1)
  const avant = monte.monde.lances.length
  await appuyer(monte, 'apercu-vol:Réservation')
  expect(monte.monde.lances).toHaveLength(avant)
  expect(await existe(monte, 'apercu-vol:Réservation')).toBe(false) // sa fiche a pris la place du tableau
})

essai('sans les images : les mêmes livrables, nommés, aucune image dessinée', async ($, on) => {
  const monte = await ouvrir($, on, { fichiers: { [`${BASE}/affichages/defaut.json`]: '{"niveau":"detail","disposition":"retour","blocs":{"images":false}}' } })
  const mots = await aLEcran(monte)
  expect(['Page de vente, Prêt', 'Réservation, À toi', 'Vieux site, En ligne'].filter(x => !mots.includes(x))).toEqual([])
  expect((await imagesALEcran(monte)).includes(marque('ballon'))).toBe(false)
})

essai('dix livrables : huit au large, « Tout voir » mène à la galerie', async ($, on) => {
  const projets = Array.from({ length: 10 }, (_, i) => ({ nom: `Affiche ${i + 1}`, etat: 'developpe', apercu: 'C:/a/ballon.png' }))
  const monte = await ouvrir($, on, { registre: avec(vol => Object.assign(vol, { projets })) })
  const cles = new Set(JSON.stringify(await monte.dessin.drawn()).match(/"apercu-[^"]+/g))
  expect(cles.size).toBe(8)
  await appuyer(monte, 'tout-voir')
  expect(await existe(monte, 'tout-voir')).toBe(false)
})

essai('une suggestion : son geste écrit dans le champ, sans envoyer', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'suggestion-0')
  expect(monte.monde.champ.texte.length).toBeGreaterThan(0)
  expect(monte.monde.champ.envois).toBe(0)
})

essai('une autre demande d’ici passe en tête d’un clic', async ($, on) => {
  const r = avec((_, tout) => Object.assign(tout[1]!, { session: SESSIONS.ballon, app: app(SESSIONS.ballon) }))
  const monte = await ouvrir($, on, { registre: r })
  const cle = (await existe(monte, 'demande-vitrine')) ? 'demande-vitrine' : 'demande-vol'
  await appuyer(monte, cle)
  expect(await existe(monte, cle)).toBe(false)
  expect(await existe(monte, cle === 'demande-vol' ? 'demande-vitrine' : 'demande-vol')).toBe(true)
})

essai('ce que la demande débloque mène à sa discussion', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'debloque-vitrine')
  expect(monte.monde.lances.filter(x => x.endsWith(app(SESSIONS.vitrine)))).toHaveLength(1)
})

essai('les rangées d’images se ferment toujours', async () => {
  for (const max of [2, 4]) {
    for (let n = 1; n <= 8; n++) {
      const rangs = enRangees(n, max)
      expect(rangs.reduce((a, b) => a + b, 0)).toBe(n)
      expect(Math.max(...rangs)).toBeLessThanOrEqual(max)
    }
  }
  expect(enRangees(5, 4)).toEqual([2, 3])
  expect(enRangees(7, 4)).toEqual([3, 4])
})

// Une barre où le vert, le bleu et le gris se mélangent ne dit plus où l'on en est : ce qui est fait d'abord, ce qui reste à la fin.
essai('la barre de la demande va du fait vers ce qui reste, sans mélanger', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => void Object.assign(vol, { etapes: ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'].map((nom, i) => ({ nom, fait: i === 0 || i === 4 })), projets: [{ nom: 'Deux', etat: 'bloque' }, { nom: 'Trois', etat: 'en-cours', pct: 20 }, { nom: 'Six', etat: 'developpe' }] })) })
  const etats = [...JSON.stringify(await monte.dessin.drawn()).matchAll(/"alt":"[^"]*, (fait|prêt|en cours|bloqué|à faire)"/g)].map(m => m[1]!)
  const rang = ['fait', 'prêt', 'en cours', 'bloqué', 'à faire']
  expect(etats.length).toBeGreaterThan(5)
  expect(etats).toEqual([...etats].sort((a, b) => rang.indexOf(a) - rang.indexOf(b)))
})
