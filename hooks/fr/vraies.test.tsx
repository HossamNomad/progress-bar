// Ce que les vraies conversations ont montré le 31/12/2026 : cinq défauts, et ce qui les empêche de revenir.
import { expect, test } from 'claude-code/testing'

import type { Demande } from '../../types'
import { cheminDe, direRang } from './chemin'
import type { Chemin } from './chemin'
import { BASE, MAINTENANT, SESSIONS, app, appuyer, essai, existe, finir, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'
import { direErreur, lireRegistre } from './regle'
import { direSorte, gestesDeReponse, reponsesA } from './reponses'
import { REPRENDRE, dernierEchange } from './retours'

const LARGE = 88
const depart = (disposition: string, niveau = 'tout') => ({ [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition, niveau }) })
const ouvrir = async ($: Moteur, on: Sur, cas: Cas): Promise<Monte> => monterBarre($, ouvrirMonde(on, cas), LARGE)
// La demande de cette conversation, telle qu'un essai la veut.
const avec = (suite: object) => ({ demandes: [{ ...registre().demandes[0]!, ...suite }] })
const lue = (suite: object): Demande => lireRegistre(avec(suite))[0]!

// --- Une conversation tombée toute seule : des mots clairs, et un geste pour la reprendre ---

const PLANTEE = 'Claude Code process exited with code 3221225786'

test('un programme qui se ferme se dit en français, et se reprend d’un mot', () => {
  const dite = direErreur(PLANTEE)
  expect(dite).toBe("Elle s'est arrêtée toute seule : le programme s'est fermé.")
  expect(reponsesA(dite).map(v => v.mot)).toEqual(['Reprendre'])
  expect(direSorte(dite, 'autre')).toBe(REPRENDRE.texte)
  // Même mal lue, elle ne propose ni oui ni non : il n'y a rien à trancher.
  expect(gestesDeReponse('x', dite, false, () => undefined).map(g => g.mot)).toEqual(['Reprendre'])
})

test('une autre panne garde ses mots', () => {
  expect(direErreur('Overloaded')).toBe("Elle s'est arrêtée toute seule : Overloaded")
})

essai('sur la barre, le code de la panne ne se lit nulle part', async ($, on) => {
  const questions = [{ app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur', projet: 'Démos', texte: PLANTEE, depuis: MAINTENANT - 7200_000, type: 'erreur' }]
  const monte = await ouvrir($, on, { commun: { faitA: MAINTENANT, questions, sessions: [], credit: null } })
  await appuyer(monte, 'onglet-atoi')
  expect(await vu(monte)).not.toContain('3221225786')
})

// --- Des étapes cochées dans le désordre : un seul numéro, partout ---

const DESORDRE = [
  { nom: 'Choisir le lieu', fait: true },
  { nom: 'Écrire la carte', fait: false },
  { nom: 'Peindre la salle', fait: true },
  { nom: 'Ouvrir', fait: false },
]

test('le numéro est la place de l’étape dans la liste, pas le compte de ce qui est fait', () => {
  const chemin = cheminDe({ tete: lue({ etapes: DESORDRE, projets: [] }), projets: [], plan: [] as never })
  expect([chemin?.ici?.nom, direRang(chemin)]).toEqual(['Écrire la carte', 'Étape 2 sur 4'])
})

for (const niveau of ['tout', 'detail'])
  essai(`le même numéro d’étape à l’écran, niveau « ${niveau} »`, async ($, on) => {
    const monte = await ouvrir($, on, { registre: avec({ etapes: DESORDRE, projets: [] }), fichiers: depart('retour', niveau) })
    const dits = new Set((await vu(monte)).match(/Étape \d+ sur \d+/g) ?? [])
    expect([...dits]).toEqual(['Étape 2 sur 4'])
  })

// --- Le titre vient de sa dernière vraie réponse ---

const LONGUE = `La carte du café est prête : douze plats, trois formules, et les prix vérifiés auprès des deux fournisseurs. ${'Chaque plat a sa photo. '.repeat(6)}`
const elle = (text: string, outils = 0) => ({ role: 'assistant' as const, text, toolUses: Array.from({ length: outils }, (_, i) => ({ id: `o${i}`, name: 'Bash', input: {} })) as never })
const lui = (text: string) => ({ role: 'user' as const, text, toolUses: [] as never })
const AUTOMATIQUE = lui('<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n</task-notification>')
const VRAIE = [lui('Fais la carte du café'), elle(LONGUE)]

test('une réponse courte à un avis automatique ne prend pas la place de la vraie', () => {
  expect(dernierEchange([...VRAIE, AUTOMATIQUE, elle('Bien reçu, rien à changer.')])?.texte).toBe(LONGUE)
})

test('une vraie suite, même après un avis automatique, la remplace ; une question aussi', () => {
  const suite = `Les affiches sont prêtes elles aussi. ${'Chacune porte le nom du café et son adresse. '.repeat(5)}`
  expect(dernierEchange([...VRAIE, AUTOMATIQUE, elle(suite)])?.texte).toBe(suite)
  expect(dernierEchange([...VRAIE, AUTOMATIQUE, elle('Je lance l’impression ?')])?.texte).toBe('Je lance l’impression ?')
})

test('un tour coupé en plein travail se dit coupé', () => {
  expect(dernierEchange([lui('Fais la carte du café'), elle('La carte est commencée. J’écris les prix…', 1)])).toEqual({ demande: 'Fais la carte du café', texte: 'La carte est commencée. J’écris les prix…', estCoupe: true })
})

test('le message d’une autre conversation n’est pas une demande de la personne', () => {
  const voisine = lui('Another Claude session sent a message:\n<cross-session-message from="x">La version 2 est prête.</cross-session-message>')
  expect(dernierEchange([...VRAIE, voisine, elle('Noté.')])).toEqual({ demande: 'Fais la carte du café', texte: LONGUE })
})

essai('en direct aussi : un avis automatique expédié en trois mots laisse la vraie réponse en place', async ($, on) => {
  const monte = await ouvrir($, on, { messages: [{ role: 'user', text: 'Fais la carte du café' }, { role: 'assistant', text: LONGUE }] })
  const avant = await vu(monte)
  expect(avant).toContain('La carte du café est prête')
  await finir($, 'Bien reçu.')
  await monte.monde.horloge.advance(2_000)
  const apres = await vu(monte)
  expect([apres.includes('La carte du café est prête'), apres.includes('Bien reçu')]).toEqual([true, false])
})

// --- La même étape écrite avec deux apostrophes ---

test('deux apostrophes, une seule étape ; cochée d’un côté, elle est faite', () => {
  const { etapes } = lue({ etapes: [{ nom: 'Livraison avec mode d’emploi', fait: false }, { nom: 'Ouvrir', fait: false }, { nom: "Livraison avec mode d'emploi", fait: true }] })
  expect(etapes?.map(e => [e.nom, e.fait])).toEqual([['Livraison avec mode d’emploi', true], ['Ouvrir', false]])
})

// --- Une version refusée n'attend plus de réponse ---

const AFFICHE = { nom: 'Affiche du soir', etat: 'developpe', attend: 'toi', note: 'Refusée le 24/12 : trop chargée' }

test('un refus écrit dans la note vaut refus ; ce qui est en ligne le reste', () => {
  expect(lue({ projets: [AFFICHE] }).projets?.[0]?.etat).toBe('refuse')
  expect(lue({ projets: [{ ...AFFICHE, etat: 'deploye' }] }).projets?.[0]?.etat).toBe('deploye')
  expect(lue({ projets: [{ ...AFFICHE, note: 'Refaite après un refus' }] }).projets?.[0]?.etat).toBe('developpe')
})

essai('refusée, elle ne redemande pas une décision', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec({ projets: [AFFICHE] }) })
  expect(await existe(monte, 'decision-geste')).toBe(false)
})

test('une panne déjà dite en clair ne se traduit pas une seconde fois', () => {
  for (const brut of [PLANTEE, 'Overloaded']) expect(direErreur(direErreur(brut))).toBe(direErreur(brut))
})

test('« Étape 2 sur… » compte ce que la barre montre : autant que de morceaux', async () => {
  expect(direRang({ rang: 2, sur: 4 } as Chemin, 6)).toBe('Étape 2 sur 6')
  expect(direRang({ rang: 2, sur: 4 } as Chemin, 3)).toBe('Étape 2 sur 4')
})
