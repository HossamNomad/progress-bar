// Les pièces qui font ressortir : ce qu'une carte touche dans la liste à faire, ce qu'elle montre d'abord, et ce que dit la matière d'une barre.
import { expect, test } from 'claude-code/testing'

import type { Demande, Projet } from '../../types'
import { morceau } from './icones'
import { etapes } from './monde'
import type { Segment } from './regle'
import { caseDe, comptesDe, etatDeJauge, hautDuPoint, largeurDesComptes, lignesDuPoint, pctDeJauge, pointsALire, pointsDuTravail, pointsTouches } from './relief'
import type { Case } from './relief'

const demande = (...noms: string[]): Demande => ({ id: 'a', titre: 'Le café', session: null, front: 'demos', statut: 'en cours', etapes: etapes(...noms) })
const projet = (nom: string, suite: Partial<Projet> = {}): Projet => ({ nom, etat: 'en-cours', ...suite })
const noms = (cases: Case[]) => cases.map(x => x.nom)

test('un livrable montre ses propres étapes ; sinon, celles de la demande qui le nomment', () => {
  const d = demande('Choisir les photos*', 'Écrire la page d’accueil', 'Tourner le film', 'Mettre en ligne')
  expect(noms(pointsTouches(d, projet('Film du matin', { etapes: etapes('Tournage*', 'Montage') })))).toEqual(['Tournage', 'Montage'])
  expect(noms(pointsTouches(d, projet('Page d’accueil')))).toEqual(['Écrire la page d’accueil'])
  // Un pluriel, un accent ou une majuscule ne séparent pas deux mots.
  expect(noms(pointsTouches(d, projet('PHOTO du comptoir')))).toEqual(['Choisir les photos'])
})

test('un mot partagé ne donne pas à une création l’étape d’une autre', () => {
  const deux = [projet('Film d’ouverture'), projet('Lettre d’ouverture')]
  const d = { ...demande('Film d’ouverture', 'Lettre d’ouverture', 'Soirée d’ouverture'), projets: deux }
  expect(deux.map(p => noms(pointsTouches(d, p)))).toEqual([['Film d’ouverture'], ['Lettre d’ouverture']])
  // Sans étape à son nom entier, le mot partagé sert encore, sauf si l'étape est à l'autre.
  expect(noms(pointsTouches({ ...demande('Film d’ouverture', 'Soirée d’ouverture'), projets: deux }, deux[1]!))).toEqual(['Soirée d’ouverture'])
})

test('sans lien écrit, rien n’est inventé', () => {
  const d = demande('Tourner le film', 'Mettre en ligne')
  for (const nom of ['Carte des boissons', 'Le', '', 'Nouvelle version']) expect(pointsTouches(d, projet(nom))).toEqual([])
  expect(pointsTouches({ ...d, etapes: undefined }, projet('Film'))).toEqual([])
})

test('faute de place : ce qui bloque, puis ce qui avance, puis ce qui reste ; toujours dans l’ordre du plan', () => {
  const cases: Case[] = [
    { nom: 'Fait', etat: 'fait', pct: 100 },
    { nom: 'À faire', etat: 'avenir', pct: 0 },
    { nom: 'En cours', etat: 'ici', pct: 40 },
    { nom: 'Bloqué', etat: 'bloque', pct: 0 },
  ]
  expect([1, 2, 3, 9].map(n => noms(pointsALire(cases, n)))).toEqual([['Bloqué'], ['En cours', 'Bloqué'], ['À faire', 'En cours', 'Bloqué'], ['Fait', 'À faire', 'En cours', 'Bloqué']])
})

const segment = (nom: string, etat: Segment['etat'], part = 0): Segment => ({ nom, etat, part })
const SEGMENTS = [segment('a', 'a-faire'), segment('b', 'fait', 100), segment('c', 'en-cours', 40), segment('d', 'fait', 100), segment('e', 'bloque'), segment('f', 'developpe', 100)]

test('les comptes s’accordent, un état absent ne se compte pas', () => {
  const dits = (x: Segment[]) => comptesDe(x).map(c => `${c.n} ${c.mot}`)
  expect([...dits(SEGMENTS)].sort()).toEqual(['1 bloqué', '1 en cours', '1 prêt', '1 à faire', '2 faits'])
  expect(dits([segment('a', 'fait', 100)])).toEqual(['1 fait'])
  expect(dits([])).toEqual([])
  expect(largeurDesComptes([])).toBe(0)
  expect(largeurDesComptes(comptesDe(SEGMENTS), false) < largeurDesComptes(comptesDe(SEGMENTS))).toBe(true)
})

test('une case cochée, c’est fait ou prêt ; le reste garde son état', () => {
  expect(SEGMENTS.map(s => caseDe(s).etat)).toEqual(['avenir', 'fait', 'ici', 'fait', 'bloque', 'pret'])
})

test('la jauge d’une création : la même part que partout, pleine quand c’est fini, vide quand rien n’a commencé', () => {
  const lire = (etat: Projet['etat'], pct?: number) => [etatDeJauge(projet('x', { etat, pct })), pctDeJauge(projet('x', { etat, pct }))]
  expect(lire('deploye')).toEqual(['fait', 100])
  expect(lire('developpe')).toEqual(['developpe', 67])
  expect(lire('en-cours', 42)).toEqual(['en-cours', 42])
  expect(lire('a-faire')).toEqual(['a-faire', 0])
  expect(lire('refuse')).toEqual(['a-faire', 0])
})

// Pour qui distingue mal les couleurs, la matière suffit : plein, c'est fini ; rayé, on y travaille ; uni et pâle, rien n'a commencé.
test('la matière d’une barre dit l’état sans la couleur', () => {
  const barres = [morceau('fait', 100, 60, 8), morceau('en-cours', 40, 60, 8), morceau('a-faire', 0, 60, 8)]
  const [plein, raye] = ['class="m"', 'fill="url(#r)"']
  expect(barres.map(x => [x.includes(plein), x.includes(raye)])).toEqual([[true, false], [true, true], [false, false]])
})

test('ce qui attend la personne se compte une seule fois, prêt ou en cours ; un blocage reste un blocage', () => {
  const dits = (x: Segment[]) => comptesDe(x).map(c => `${c.n} ${c.mot}`)
  const aToi = (x: Segment): Segment => ({ ...x, attend: true })
  expect(dits([segment('a', 'fait', 100), aToi(segment('b', 'developpe', 100)), aToi(segment('c', 'en-cours', 40)), segment('d', 'a-faire')])).toEqual(['1 fait', '2 à toi', '1 à faire'])
  expect([...dits([aToi(segment('a', 'bloque')), aToi(segment('b', 'en-cours', 40))])].sort()).toEqual(['1 bloqué', '1 à toi'])
})

test('une création prête qui attend la personne se compte « à toi », pas « prête »', () => {
  const d = { ...demande(), projets: [projet('Carte du soir', { etat: 'developpe', attend: 'toi' }), projet('Affiche', { etat: 'developpe' })] }
  expect(comptesDe(pointsDuTravail(d, d.projets)).map(c => `${c.n} ${c.mot}`)).toEqual(['1 à toi', '1 prêt'])
})

test('un nom trop long pour sa ligne en prend deux, jamais trois', () => {
  const point = (nom: string): Case => ({ nom, etat: 'avenir', pct: 0 })
  expect([point('Choisir les photos'), point('Choisir les photos de la terrasse et du comptoir'), point('Choisir les photos de la terrasse et du comptoir '.repeat(4))].map(x => lignesDuPoint(x, 200))).toEqual([1, 2, 2])
  expect(hautDuPoint(2) > hautDuPoint(1)).toBe(true)
})
