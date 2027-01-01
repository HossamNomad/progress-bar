// Les noms raccourcis : des mots entiers, et rien qui attende une suite.
import { expect, test } from 'claude-code/testing'
import { dansLaPlace, LETTRE, largeurDe, lignesPour, motsEntiers, motsQuiTiennent, phraseEnLignes, phraseQuiTient, seLitEn, titreQuiTient } from './lettres'

const COUPES: [string, number, string][] = [
  ['Galerie d’aperçus', 40, 'Galerie d’aperçus'],
  ['Tableau de bord par discussion', 20, 'Tableau de bord'],
  ['Douze fichiers lus, aucun défaut.', 26, 'Douze fichiers lus'],
  ['Skydive ne répond pas encore', 22, 'Skydive ne répond pas'],
  ["Ce qu'elle coûte et si tu es d'accord", 24, "Ce qu'elle coûte"],
  ['Rapport sur les 12 films du soir', 19, 'Rapport'],
  ['Version 12 en ligne ce soir', 14, 'Version 12'],
  ['Page de vente : le voyage', 16, 'Page de vente'],
  ['Une image de « Tableau de bord »', 24, 'Une image de Tableau'],
  ['Relue en 7 min, corrigée ensuite', 12, 'Relue'],
  ['Budget de 1 700 € validé', 15, 'Budget'],
  ['Prête depuis 2 jours', 14, 'Prête'],
  ['Trouver les vidéos libres (soirée, villa, durées) et leurs droits', 41, 'Trouver les vidéos libres'],
  ['Relire la page (deux fois) puis corriger', 28, 'Relire la page (deux fois)'],
  ['Anticonstitutionnellement', 10, 'Anticonstitutionnellement'],
]

test('un nom trop long perd des mots entiers, jamais la moitié d’un mot ni son sens', async () => {
  for (const [texte, lettres, attendu] of COUPES) expect(motsEntiers(texte, lettres)).toBe(attendu)
})

test('ce qui reste tient toujours dans la place donnée', async () => {
  for (const [texte] of COUPES.slice(0, -1))
    for (const place of [70, 90, 116, 180, 260]) {
      const dit = motsQuiTiennent(texte, place)
      expect(texte.replace(/[«»] ?/g, '').startsWith(dit.replace(/[«»] ?/g, ''))).toBe(true)
      expect(dit.includes(' ') ? largeurDe(dit, LETTRE.point) <= place : true).toBe(true)
    }
})

// La place s'arrête juste après ces mots-là : que garde-t-on de la phrase ?
const PHRASES: [string, string, string][] = [
  ['La page est prête. Il reste la photo du four à poser', 'La page est prête. Il reste la', 'La page est prête'],
  ['Note de 8,2 sur 10 pour la page, relue par Astra', 'Note de 8,2 sur 10 pour la page, relue', 'Note de 8,2 sur 10 pour la page'],
  ["Prêt. La page de vente s'ouvre sur ton téléphone", "Prêt. La page de vente s'ouvre sur", "Prêt. La page de vente s'ouvre"],
  ['Tout est prêt.', 'Tout est prêt. Et le reste aussi', 'Tout est prêt.'],
  ['Trouver les vidéos libres (soirée, villa, durées) et leurs droits', 'Trouver les vidéos libres (soirée, villa, dur', 'Trouver les vidéos libres'],
]

test('une phrase trop longue finit à sa ponctuation, ou au dernier mot qui tient quand elle en dirait trop peu', async () => {
  for (const [texte, jusque, attendu] of PHRASES) expect(phraseQuiTient(texte, largeurDe(jusque, LETTRE.corps) + 1, LETTRE.corps)).toBe(attendu)
})

test('sur plusieurs lignes, elle raccourcit jusqu’à ce que chaque ligne tienne, retours à la ligne compris', () => {
  const longue = 'Les vingt-deux photographies retravaillées remplacent progressivement les anciennes illustrations promotionnelles du catalogue printemps'
  for (const place of [90, 120, 160, 238, 316])
    for (const lignes of [1, 2, 3]) {
      const dite = phraseEnLignes(longue, lignes, place)
      expect(longue.startsWith(dite) && !/\s$/.test(dite)).toBe(true)
      expect(dite.includes(' ') ? lignesPour(dite, place, LETTRE.corps) <= lignes : true).toBe(true)
    }
  expect(phraseEnLignes('Tout est prêt.', 2, 160)).toBe('Tout est prêt.')
})

test('un texte juste à la limite passe pour coupé, jamais pour lu', () => {
  const question = 'Je garde la toiture en ardoise bleue ?'
  const prise = largeurDe(question, LETTRE.corps)
  expect([seLitEn(question, 1, prise * 1.1), seLitEn(question, 1, prise + 1), seLitEn(question, 1, prise - 1)]).toEqual([true, false, false])
})

test('un mot plus large que sa ligne en prend plusieurs : il ne passe pas pour lu', () => {
  const adresse = 'https://exemple.fr/une-adresse-sans-espace-bien-trop-longue-pour-tenir-sur-une-seule-ligne'
  expect(lignesPour(adresse, 160, LETTRE.corps)).toBe(Math.ceil(largeurDe(adresse, LETTRE.corps) / 160))
  expect([seLitEn(adresse, 1, 160), seLitEn(`Je garde ${adresse} ?`, 3, 160), seLitEn(adresse, 1, 900)]).toEqual([false, false, true])
  expect(lignesPour('Je garde la toiture', 400, LETTRE.corps)).toBe(1)
})

test('un nom trop long perd ses derniers mots sans bruit ; une question coupée le dit', () => {
  const nom = 'Relancer les couvreurs de la région avant vendredi'
  const question = 'Je relance les couvreurs de la région avant vendredi ou lundi ?'
  for (const place of [90, 140, 180, 220, 260]) {
    expect(dansLaPlace(nom, place)).toBe(phraseEnLignes(nom, 1, place))
    const coupee = dansLaPlace(question, place)
    expect(coupee.endsWith('…') && question.startsWith(coupee.slice(0, -1))).toBe(true)
    expect(largeurDe(coupee, LETTRE.corps) <= place).toBe(true)
  }
  expect([dansLaPlace(nom, 900), dansLaPlace(question, 900), dansLaPlace(nom, 0)]).toEqual([nom, question, ''])
})

test('le titre d’une page perd d’abord le nom du site', () => {
  const nom = 'Nos massages à quatre mains · Maison Lila'
  expect(titreQuiTient(nom, 400)).toBe(nom)
  expect(titreQuiTient(nom, 190)).toBe('Nos massages à quatre mains')
  expect(titreQuiTient(nom, 90)).toBe('Nos massages')
})
