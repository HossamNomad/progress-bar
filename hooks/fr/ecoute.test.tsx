// Ce que la barre retient de la conversation : la dernière demande, la dernière réponse, et rien d'autre. La première vue suit seule.
import { expect } from 'claude-code/testing'

import { BASE, SESSIONS, aLEcran, app, appuyer, demander, enTravail, essai, existe, finir, lu, monterBarre, ouvrirMonde, redessine } from './monde'
import type { Monte } from './monde'
import { lireReponse, lireResume } from './retours'

const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`
const GARDEE = `${BASE}/retours/${SESSIONS.ballon}.json`

const DEMANDE = 'Mets la page en ligne et dis-moi si je peux la montrer'
const LIVREE = `La page est en ligne.

- **Le prix** : 590 € affiché en haut de page.
- **Le téléphone** : un clic appelle directement.
- **Attention** : la photo du four manque encore, je mets une photo d'attente.

Tu la montres au client ce soir ?`
const DEJA = [
  { role: 'user', text: DEMANDE },
  { role: 'assistant', text: LIVREE },
]

const SOURCE = `${DEMANDE}\n${LIVREE}`
// La même, sans question à la fin : la suite peut alors proposer autre chose que « Oui » et « Non ».
const SANS_QUESTION = [DEJA[0]!, { role: 'assistant', text: LIVREE.replace(/\n\nTu la montres.*$/, '') }]

const RESUME = JSON.stringify({
  demande: 'Mettre la page en ligne',
  resultat: 'Ta page est visible par tout le monde',
  verdict: 'fait',
  pourquoi: 'Tu peux la montrer au client dès ce soir',
  forme: 'points',
  points: [
    { genre: 'fait', titre: 'Le prix est affiché', detail: 'En haut de page', chiffre: '' },
    { genre: 'risque', titre: 'Une photo manque', detail: "Une photo d'attente la remplace", chiffre: '' },
  ],
  question: '',
  suites: [{ mot: 'Remplacer la photo', texte: 'Voici la photo du four, remplace celle qui attend.' }],
})
const lisible = async (monte: Monte) => (await aLEcran(monte)).join('\n')

// --- La première vue suit la conversation ---

essai('la barre ne change jamais de vue toute seule : la réponse attend au Tableau, à un clic', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { messages: DEJA }))
  await appuyer(monte, 'vue-galerie')
  expect(await existe(monte, 'retour')).toBe(false)
  await demander($, 'Change la photo du four')
  await finir($, 'La photo du four est posée.')
  await redessine(monte)
  expect(await existe(monte, 'retour')).toBe(false)
  await appuyer(monte, 'vue-retour')
  expect(await existe(monte, 'retour')).toBe(true)
  expect(await lisible(monte)).toContain('La photo du four est posée')
})

essai('une nouvelle demande efface le retour d’avant, puis la nouvelle réponse prend sa place', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: DEJA })
  const monte = await monterBarre($, monde)
  expect(await lisible(monte)).toContain('La page est en ligne')
  await demander($, 'Change la photo du four')
  await redessine(enTravail(monte))
  const pendant = await lisible(monte)
  expect(pendant).not.toContain('La page est en ligne')
  expect(pendant).not.toContain('Le téléphone')
  await finir($, 'La photo du four est posée.')
  await redessine(monte)
  expect(await lisible(monte)).toContain('La photo du four est posée')
  expect(lu(monde, GARDEE)).toMatchObject({ resultat: 'La photo du four est posée', par: 'regles' })
})

// Le premier message démarre la conversation : il part avant que la barre ait fini de se préparer, parfois avant qu'elle ait commencé.
for (const [quand, avant] of [['pendant', false], ['avant', true]] as const)
  essai(`la première demande, partie ${quand} que la barre se prépare, ne se perd pas`, async ($, on) => {
    const monde = ouvrirMonde(on, { neuve: true })
    const premiere = avant ? demander($, 'Change la photo du four') : null
    const debut = $.session.start({ cwd: monde.cwd, surface: 'desktop', isInteractive: true } as never)
    await (premiere ?? demander($, 'Change la photo du four'))
    await debut
    const monte = await monterBarre($, monde)
    await finir($, 'La photo du four est posée.')
    await redessine(monte)
    expect(await lisible(monte)).toContain('La photo du four est posée')
    expect(lu(monde, GARDEE)).toMatchObject({ demande: 'Change la photo du four' })
  })

essai('une réponse qui finit quand une autre demande est déjà partie ne s’y attache pas', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: DEJA })
  const monte = await monterBarre($, monde)
  await demander($, 'Change la photo du four')
  const fin = finir($, 'La photo du four est posée.')
  await demander($, 'Mets aussi le menu')
  await fin
  await redessine(enTravail(monte))
  expect(await lisible(monte)).not.toContain('La photo du four est posée')
  expect(lu(monde, GARDEE)).toBe(undefined)
})

essai('un rappel ou une aide qui parle ne passe pas pour une demande', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { messages: DEJA }))
  await $.prompt.submit({ text: 'Une aide a fini son travail', wait: false, isMeta: true, origin: { kind: 'composer' } } as never)
  await redessine(monte)
  const texte = await lisible(monte)
  expect(texte).toContain('La page est en ligne')
  expect(texte).not.toContain('Une aide a fini')
})

essai('arrêtée en route, elle le dit et propose de reprendre', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: DEJA })
  const monte = await monterBarre($, monde)
  await demander($, 'Change la photo du four')
  await finir($, '', 'aborted')
  await redessine(monte)
  const texte = await lisible(monte)
  expect(texte).toContain('En pause')
  // Rien n'était écrit : la réponse d'avant ne revient pas sous la nouvelle demande.
  expect(texte).toContain('Tu as arrêté Claude en route')
  expect(texte).not.toContain('La page est en ligne')
  const envois = monde.champ.envois // sa demande à lui en est un
  await appuyer(monte, 'retour-suite-0')
  expect(monde.champ.texte).toBe("Reprends là où tu t'es arrêté.")
  expect(monde.champ.envois).toBe(envois)
})

essai('une conversation sans demande inscrite montre aussi sa réponse', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { id: SESSIONS.neuve, messages: DEJA }))
  expect(await existe(monte, 'retour')).toBe(true)
  expect(await lisible(monte)).toContain('La page est en ligne')
})

essai('une phrase venue d’une autre discussion passe en premier, et s’ajoute au champ sans rien effacer', async ($, on) => {
  const chemin = `${BASE}/brouillons/${app(SESSIONS.ballon)}.json`
  const depose = { texte: 'Garde l’ardoise.', sujet: 'Vitrine', ts: Date.parse('2026-12-24T04:59:00.000Z'), de: { app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur' } }
  const monde = ouvrirMonde(on, { messages: DEJA, champ: 'Déjà tapé', fichiers: { [chemin]: JSON.stringify(depose) } })
  const monte = await monterBarre($, monde)
  await monde.horloge.advance(2100)
  await redessine(monte)
  await appuyer(monte, 'decision-brouillon')
  expect(monde.champ.texte).toContain('Déjà tapé')
  expect(monde.champ.texte).toContain('Garde l’ardoise.')
})

essai('« L’essentiel » garde le résultat, sans les détails', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { messages: DEJA, fichiers: { [REGLAGE]: '{"niveau":"essentiel"}' } }))
  const texte = await lisible(monte)
  expect(texte).toContain('La page est en ligne')
  expect(texte).not.toContain('Le téléphone')
})

// --- La relecture par le petit modèle : une fois, après l'affichage, jamais pour rien ---

const patienter = async (monde: ReturnType<typeof ouvrirMonde>, monte: Monte, fois = 3) => {
  for (let i = 0; i < fois; i++) {
    await monde.horloge.advance(2100)
    await redessine(monte)
  }
}

essai('le petit modèle relit une seule fois, après le premier affichage', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: SANS_QUESTION, modele: RESUME })
  const monte = await monterBarre($, monde)
  expect(await lisible(monte)).toContain('La page est en ligne')
  await patienter(monde, monte, 4)
  expect(monde.modeles.length).toBe(1)
  expect(monde.modeles[0]).toContain('Mets la page en ligne')
  expect(await lisible(monte)).toContain('Ta page est visible par tout le monde')
  expect(lu(monde, GARDEE)).toMatchObject({ par: 'modele' })
  await appuyer(monte, 'retour-suite-0')
  expect(monde.champ.texte).toBe('Voici la photo du four, remplace celle qui attend.')
})

essai('une réponse courte ne se relit pas', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: [DEJA[0]!, { role: 'assistant', text: 'C’est en ligne.' }], modele: RESUME })
  const monte = await monterBarre($, monde)
  await patienter(monde, monte)
  expect(monde.modeles).toEqual([])
})

essai('dans une autre vue, rien ne part au petit modèle', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: DEJA, modele: RESUME, fichiers: { [REGLAGE]: '{"disposition":"galerie"}' } })
  const monte = await monterBarre($, monde)
  await patienter(monde, monte)
  expect(monde.modeles).toEqual([])
})

essai('un modèle qui ne répond pas laisse la lecture à la règle', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: DEJA })
  const monte = await monterBarre($, monde)
  await patienter(monde, monte)
  expect(monde.modeles.length).toBe(1)
  expect(await lisible(monte)).toContain('La page est en ligne')
})

essai('une réponse coupée ne se relit pas, une réponse qui parle d’une pause se relit comme les autres', async ($, on) => {
  const long = 'Le chantier de la page est en pause depuis hier. Le prix est affiché, le téléphone appelle, et il manque encore la photo du four, que le client doit envoyer avant la fin de la semaine.'
  const monde = ouvrirMonde(on, { messages: DEJA, modele: RESUME })
  const monte = await monterBarre($, monde)
  await demander($, 'Où en est la page ?')
  await finir($, long, 'aborted')
  await patienter(monde, monte)
  expect(monde.modeles).toEqual([])
  expect(lu(monde, GARDEE)).toMatchObject({ par: 'arret', verdict: 'pause' })
  await demander($, 'Et maintenant ?')
  await finir($, long)
  await patienter(monde, monte)
  expect(monde.modeles.length).toBe(1)
})

essai('de retour dans la conversation, la lecture gardée revient sans rien redemander', async ($, on) => {
  const gardee = { ...lireResume(RESUME, lireReponse(DEMANDE, LIVREE), SOURCE)!, le: 1, demandeLe: 1 }
  const monde = ouvrirMonde(on, { messages: DEJA, modele: RESUME, fichiers: { [GARDEE]: JSON.stringify(gardee) } })
  const monte = await monterBarre($, monde)
  expect(await lisible(monte)).toContain('Ta page est visible par tout le monde')
  await patienter(monde, monte, 2)
  expect(monde.modeles).toEqual([])
})
