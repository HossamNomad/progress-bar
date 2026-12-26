// Les missions pour Skydive : la note se lit, une mission se lance, se rend, et rien ne s'envoie tout seul.
import { expect, test } from 'claude-code/testing'

import type { Demande } from '../../types'
import { enOrdre, lireMissions, missionOuvrir, notesDeMissions, phraseRetour } from './missions'
import { BASE, MAINTENANT, SESSIONS, aLEcran, app, appuyer, essai, existe, ilYA, intrus, lu, monterBarre, ouvrirMonde, poser, redessine, registre } from './monde'
import { lireRegistre } from './regle'

const MISSIONS = `${BASE}/missions.json`
const NOTE = 'C:/projet vol/skydive/missions.md'
const TEXTE = `# Missions pour Skydive

| Mission | Ce qu'elle débloque | Quand |
|---|---|---|
| 1. La boîte | **Écrire aux pilotes** | Tout de suite |
| 2. Le secours | Envoyer quand même | Seulement si la mission 1 finit sur « en attente » |

## Règles à coller avant chaque mission

\`\`\`
Ne tape jamais un mot de passe.
Écris ton compte rendu dans C:\\projet vol\\skydive\\retours.txt
\`\`\`

## Mission 1 — Débloquer la boîte

\`\`\`
MISSION 1 : ouvre la messagerie.
Fini quand : le bandeau a disparu.
\`\`\`

## Mission 2 — La boîte de secours

\`\`\`
MISSION 2 : ouvre l'autre messagerie.
Fini quand : elle envoie.
\`\`\`

## Mission 3 — Le lien de paiement (5 minutes)

Pourquoi : encaisser l'acompte pendant l'appel.

\`\`\`
MISSION 3 : prépare le lien.
Fini quand : le lien s'ouvre.
\`\`\`

## Plus tard

Rien ici.
`

const avecNote = (lien = NOTE) => {
  const r = registre() as unknown as { demandes: { id: string; projets: object[] }[] }
  r.demandes[0]!.projets.push({ nom: 'Note Skydive', etat: 'fait', etatLe: ilYA(3000), maj: ilYA(3000), lien })
  return r
}
const avecMissions = () => ({ registre: avecNote(), fichiers: { [NOTE]: TEXTE } })
const demandes = (r: unknown): Demande[] => lireRegistre(r)
const lesMissions = () => lireMissions(TEXTE, notesDeMissions(demandes(avecNote()))[0]!)

// --- Dans « À toi » ---

essai('« À toi » : ses décisions d’abord, puis ce que Skydive exécute', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, avecMissions()))
  await appuyer(monte, 'onglet-atoi')
  const texte = (await aLEcran(monte)).join('\n')
  expect(texte).toContain('À décider')
  expect(texte).toContain('Réservation')
  expect(texte).toContain('À déléguer')
  for (const titre of ['Débloquer la boîte', 'La boîte de secours', 'Le lien de paiement']) expect(texte).toContain(titre)
  // Celle qui dépend d'une autre dit sa condition, et passe après.
  expect(texte).toContain('Seulement si la mission 1')
  expect(texte.indexOf('Le lien de paiement')).toBeLessThan(texte.indexOf('La boîte de secours'))
  expect(intrus(texte, 'demos')).toEqual([])
})

essai('« Lancer » copie les règles et la mission, ouvre Skydive, n’envoie rien ; « Retirer » défait', async ($, on) => {
  const monde = ouvrirMonde(on, avecMissions())
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'mission-0-lancer')
  expect(monde.copies.length).toBe(1)
  expect(monde.copies[0]).toContain('Ne tape jamais un mot de passe.')
  expect(monde.copies[0]).toContain('MISSION 1 : ouvre la messagerie.')
  expect(monde.copies[0]).not.toContain('MISSION 2')
  expect(monde.lances.filter(l => l.includes('skydive')).length).toBe(1)
  expect(monde.lances.some(l => l.endsWith('codex://skydive'))).toBe(true)
  expect(monde.champ.texte).toBe('')
  expect(monde.champ.envois).toBe(0)
  expect(Object.entries(lu(monde, MISSIONS) as object).map(([cle, p]) => [cle, p.faiteA])).toEqual([[`${NOTE}#1`, null]])
  expect(await existe(monte, 'mission-0-faite')).toBe(true)
  await appuyer(monte, 'retirer')
  expect(lu(monde, MISSIONS)).toEqual({})
  expect(await existe(monte, 'mission-0-lancer')).toBe(true)
})

essai('« C’est fait » ramène le compte rendu à Claude, sans l’envoyer, et la suivante prend la tête', async ($, on) => {
  const monde = ouvrirMonde(on, avecMissions())
  poser(monde, MISSIONS, { [`${NOTE}#1`]: { lanceeA: MAINTENANT - 600_000, faiteA: null } })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  expect((await aLEcran(monte)).join('\n')).toContain('Lancée 11:50')
  await appuyer(monte, 'mission-0-faite')
  expect(monde.champ.texte).toContain('Débloquer la boîte')
  expect(monde.champ.texte).toContain('C:\\projet vol\\skydive\\retours.txt')
  expect(monde.champ.envois).toBe(0)
  // Le clic se voit : elle passe en bas, marquée faite, et la suivante a son bouton.
  const texte = (await aLEcran(monte)).join('\n')
  expect(texte).toContain('Faite 12:00')
  expect(texte.indexOf('Le lien de paiement')).toBeLessThan(texte.indexOf('Débloquer la boîte'))
  expect(await existe(monte, 'mission-0-lancer')).toBe(true)
})

essai('lancée dans une conversation, une mission se voit partie dans l’autre', async ($, on) => {
  const monde = ouvrirMonde(on, avecMissions())
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  expect(await existe(monte, 'mission-0-lancer')).toBe(true)
  poser(monde, MISSIONS, { [`${NOTE}#1`]: { lanceeA: MAINTENANT, faiteA: null } })
  await monde.horloge.advance(12_000)
  await redessine(monte)
  expect(await existe(monte, 'mission-0-faite')).toBe(true)
})

essai('un fichier illisible un instant ne fait rien perdre : ni les missions, ni ce qui est déjà lancé', async ($, on) => {
  const monde = ouvrirMonde(on, avecMissions())
  const lancee = { lanceeA: MAINTENANT - 600_000, faiteA: null }
  poser(monde, MISSIONS, { [`${NOTE}#3`]: lancee })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  expect((await aLEcran(monte)).join('\n')).toContain('Lancée 11:50')
  // Les deux fichiers changent, et le disque refuse de les lire.
  poser(monde, NOTE, TEXTE.replace('Débloquer la boîte', 'Débloquer le courrier'))
  poser(monde, MISSIONS, { [`${NOTE}#3`]: lancee, [`${NOTE}#2`]: lancee })
  monde.pannes.add(NOTE)
  monde.pannes.add(MISSIONS)
  await monde.horloge.advance(12_000)
  await redessine(monte)
  const pendant = (await aLEcran(monte)).join('\n')
  expect(pendant).toContain('Débloquer la boîte')
  expect(pendant).toContain('Lancée 11:50')
  // Lancer une mission à ce moment-là n'efface pas la première.
  await appuyer(monte, 'mission-1-lancer')
  expect(Object.keys(lu(monde, MISSIONS) as object)).toEqual([`${NOTE}#3`, `${NOTE}#1`])
  // Le disque répond de nouveau : la nouvelle note remplace l'ancienne.
  monde.pannes.clear()
  await monde.horloge.advance(12_000)
  await redessine(monte)
  expect((await aLEcran(monte)).join('\n')).toContain('Débloquer le courrier')
})

essai('les missions d’un autre projet ne se montrent pas', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { ...avecMissions(), id: SESSIONS.forge }))
  await appuyer(monte, 'onglet-atoi')
  expect((await aLEcran(monte)).join('\n')).not.toContain('Skydive')
})


// --- La lecture d'une note, seule ---

test('une note se lit : titres, effets, conditions, durées, règles jointes', () => {
  const [une, deux, trois, ...autres] = lesMissions()
  expect(autres).toEqual([])
  expect([une!.titre, une!.debloque, une!.quand, une!.fini]).toEqual(['Débloquer la boîte', 'Écrire aux pilotes', 'Tout de suite', 'le bandeau a disparu.'])
  expect(une!.texte.startsWith('Ne tape jamais un mot de passe.')).toBe(true)
  expect(une!.retours).toBe('C:\\projet vol\\skydive\\retours.txt')
  expect(deux!.quand).toContain('Seulement si')
  expect([trois!.titre, trois!.debloque, trois!.quand, trois!.duree]).toEqual(['Le lien de paiement', "Encaisser l'acompte pendant l'appel.", '', '5 min'])
})

test('une note sans titre est une seule mission ; une note vide ou abîmée, aucune', () => {
  const note = notesDeMissions(demandes(avecNote('C:/projet vol/mission-skydive.md')))[0]!
  expect(lireMissions('Tu pilotes mon PC.\nRÈGLES\nNe paie rien.', note).map(m => [m.titre, m.texte.split('\n')[0]])).toEqual([['Note Skydive', 'Tu pilotes mon PC.']])
  expect(lireMissions('', note)).toEqual([])
  expect(lireMissions('## Mission 1 — Sans texte\n\nRien à copier.', note)).toEqual([])
})

test('seuls les fichiers de missions comptent, une fois chacun', () => {
  expect(notesDeMissions(demandes(avecNote('https://exemple.fr/skydive.md')))).toEqual([])
  expect(notesDeMissions(demandes(avecNote('C:/projet vol/notes.md')))).toEqual([])
  expect(notesDeMissions(demandes(avecNote('C:\\projet vol\\skydive\\missions.md'))).map(n => n.chemin)).toEqual([NOTE])
})

test('partie, à lancer, sous condition, faite : l’ordre des missions', () => {
  const pas = { [`${NOTE}#3`]: { lanceeA: 5, faiteA: null }, [`${NOTE}#1`]: { lanceeA: 1, faiteA: 2 } }
  expect(enOrdre(lesMissions(), pas).map(m => m.titre)).toEqual(['Le lien de paiement', 'La boîte de secours', 'Débloquer la boîte'])
  expect(phraseRetour(lesMissions()[0]!)).toContain('retours.txt')
})

test('ouvrir les conversations en attente : dès deux, sans jamais répondre à sa place', () => {
  const q = (n: number, minutes: number) => ({ app: app(`${n}`.repeat(8) + '-2222-4333-8444-555555555555'), titre: `Conversation ${n}`, projet: 'Démos', texte: 'On y va ?', depuis: MAINTENANT - minutes * 60_000, type: 'attend' as const })
  expect(missionOuvrir([q(1, 5)], null, '', {}, MAINTENANT)).toBe(null)
  expect(missionOuvrir([q(1, 5), q(2, 9)], app(SESSIONS.ballon), '', {}, MAINTENANT)).toBe(null)
  const m = missionOuvrir([q(1, 5), q(2, 9), q(3, 20)], null, 'demos', {}, MAINTENANT)!
  expect(m.titre).toBe('Ouvrir 3 conversations en attente')
  expect(m.texte).toContain('Conversation 2')
  expect(m.texte).toContain("N'y écris rien")
  // Finie : seules les questions posées depuis comptent encore.
  const finie = { [m.cle]: { lanceeA: MAINTENANT - 10 * 60_000, faiteA: MAINTENANT } }
  expect(missionOuvrir([q(1, 5), q(2, 9), q(3, 20)], null, 'demos', finie, MAINTENANT)!.titre).toBe('Ouvrir 2 conversations en attente')
  expect(missionOuvrir([q(1, 5), q(3, 20)], null, 'demos', finie, MAINTENANT)).toBe(null)
  // En cours : la même ligne reste, quoi qu'il s'y ajoute.
  const enCours = { [m.cle]: { lanceeA: MAINTENANT - 60_000, faiteA: null } }
  expect(missionOuvrir([q(1, 0), q(2, 9)], null, 'demos', enCours, MAINTENANT)!.cle).toBe(m.cle)
})
