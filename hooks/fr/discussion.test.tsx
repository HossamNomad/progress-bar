// Le modèle d'une discussion : ce qui est à elle, ce qui attend, d'où elle vient, ce qu'elle propose. Rien ne se dessine ici.
import { expect, test } from 'claude-code/testing'

import type { Demande, Projet, Question } from '../../types'
import { decisionsDe, demandesDIci, enImage, jalonsDe, livrablesDIci, origineDe, propositionsDe, refusesDIci } from './discussion'
import type { Matiere } from './discussion'
import type { Famille, Noeud } from './familles'
import type { MissionVue } from './missions'
import { MAINTENANT, app, etapes, ilYA } from './monde'
import type { Reponse } from './retours'

const JOUR = 24 * 60
const demande = (id: string, suite: Partial<Demande> = {}): Demande => ({ id, titre: `La demande ${id}`, session: null, front: 'demos', statut: 'en cours', app: app('ici'), ...suite })
const projet = (nom: string, etat: Projet['etat'], suite: Partial<Projet> = {}): Projet => ({ nom, etat, maj: ilYA(JOUR), ...suite })
const reponse = (suite: Partial<Reponse> = {}): Reponse => ({
  cle: 'r', le: MAINTENANT - 60_000, demande: 'La page', demandeLe: MAINTENANT - 600_000, resultat: 'La page est prête', verdict: 'fait', pourquoi: '', forme: 'points', points: [], question: '', options: [], suites: [], par: 'regles', ...suite,
})
const matiere = (tete: Demande | null, suite: Partial<Matiere> = {}, vue: Partial<Matiere['vue']> = {}): Matiere => ({
  vue: { tete, projets: tete?.projets ?? [], autres: [], ouvertes: [], plan: null, estSuivie: false, estDossierConnu: true, dossier: { cle: 'demos', nom: 'Démos', pct: 0, enCours: 1, finies: 0, partFinie: 0, partEnCours: 0 }, ...vue },
  reponse: null,
  dernierMessage: 0,
  brouillon: null,
  famille: null,
  aToi: [],
  missions: [],
  travaille: false,
  lien: null,
  ...suite,
})
const noeud = (nom: string, suite: Partial<Noeud> = {}): Noeud => ({ app: app(nom), titre: `Discussion ${nom}`, etat: 'calme', pct: null, demandes: [], rapport: '', vu: MAINTENANT - 3_600_000, part: null, enfants: [], estIci: false, ...suite }) as Noeud
const famille = (...enfants: Noeud[]): Famille => ({ racine: noeud('mere', { enfants: [noeud('ici', { estIci: true, enfants })] }), total: 2 + enfants.length })
const noms = (m: Matiere) => livrablesDIci(m).map(l => l.projet.nom)

// --- Les livrables ---

test('ce qui vient de sortir passe devant, ce qui n’est pas commencé ferme la marche', async () => {
  const tete = demande('a', {
    projets: [
      projet('Pas commencé', 'a-faire', { apercu: 'x.png', maj: ilYA(1) }),
      projet('Ancien en image', 'fait', { apercu: 'x.png' }),
      projet('Ancien sans image', 'fait'),
      projet('Nommé par la réponse', 'developpe'),
      projet('Bougé depuis la demande', 'en-cours', { maj: ilYA(5) }),
    ],
  })
  const dit = reponse({ points: [{ genre: 'fait', titre: 'Page prête', detail: '', chiffre: '', livrable: 'nomme par la  réponse' }] })
  expect(noms(matiere(tete, { reponse: dit }))).toEqual(['Bougé depuis la demande', 'Nommé par la réponse', 'Ancien en image', 'Ancien sans image', 'Pas commencé'])
  expect(livrablesDIci(matiere(tete, { reponse: dit })).filter(l => l.estNeuf).length).toBe(2)
  // Sans réponse lue, c'est l'heure du dernier message qui sépare le neuf de l'ancien ; sans elle non plus, rien n'est dit neuf.
  expect(livrablesDIci(matiere(tete, { dernierMessage: MAINTENANT - 600_000 })).filter(l => l.estNeuf).map(l => l.projet.nom)).toEqual(['Bougé depuis la demande'])
  expect(livrablesDIci(matiere(tete)).some(l => l.estNeuf)).toBe(false)
})

test('une note écrite au suivi l’emporte sur celle que la réponse rapporte', async () => {
  const tete = demande('a', { projets: [projet('Page', 'developpe', { avis: { note: 8.2, par: 'juge' } }), projet('Affiche', 'developpe'), projet('Film', 'en-cours')] })
  const lue = reponse({ avis: [{ livrable: 'page', note: 5, par: 'moi', mieux: [] }, { livrable: 'AFFICHE', note: 6.5, par: 'relecteur', mieux: ['Titre plus court'] }] })
  const parNom = Object.fromEntries(livrablesDIci(matiere(tete, { reponse: lue })).map(l => [l.projet.nom, l.avis]))
  expect(parNom['Page']).toEqual({ note: 8.2, par: 'juge' })
  expect(parNom['Affiche']).toEqual({ note: 6.5, par: 'relecteur', mieux: ['Titre plus court'] })
  expect(parNom['Film']).toBe(null)
})

test('un livrable refusé quitte les livrables et se retrouve à part', async () => {
  const tete = demande('a', { projets: [projet('Gardé', 'fait'), projet('Écarté', 'refuse', { refus: { le: ilYA(9), avant: 'developpe', raison: 'Trop rose' } })] })
  expect(noms(matiere(tete))).toEqual(['Gardé'])
  expect(refusesDIci(matiere(tete).vue).map(l => l.projet.nom)).toEqual(['Écarté'])
})

test('une autre demande d’ici n’apporte que ce qui est de ce projet', async () => {
  const autre = demande('b', { projets: [projet('Vitrine', 'fait')] })
  const ailleurs = demande('c', { front: 'forge', projets: [projet('Affiche Forge', 'fait')] })
  const m = matiere(demande('a', { projets: [projet('Page', 'fait')] }), {}, { autres: [autre, ailleurs] })
  expect(demandesDIci(m.vue).length).toBe(3)
  expect(noms(m).sort()).toEqual(['Page', 'Vitrine'])
})

test('une demande suivie d’ailleurs garde les livrables de son projet', async () => {
  const tete = demande('a', { front: 'verger', projets: [projet('Page de vente', 'developpe')] })
  expect(noms(matiere(tete, {}, { estSuivie: true }))).toEqual(['Page de vente'])
})

test('une demande se présente par ses images, sauf celles qu’on a écartées', async () => {
  const image = { apercu: 'x.png' }
  const d = demande('v', { front: 'verger', projets: [projet('Site de Basil', 'developpe', image), projet('Voyage au Maroc', 'en-cours', image), projet('Écarté', 'refuse', image), projet('Sans image', 'fait')] })
  expect(enImage(d).map(p => p.nom)).toEqual(['Site de Basil', 'Voyage au Maroc'])
  expect(enImage(demande('vide'))).toEqual([])
})

// --- Ce qui attend une réponse ---

test('tout ce qui est d’ici d’abord, puis ce que réclament les discussions nées d’ici', async () => {
  const tete = demande('a', { projets: [projet('Bloqué ici', 'bloque'), projet('Attend un prix', 'en-cours', { attend: 'toi' }), projet('Tranquille', 'fait')] })
  const question = (qui: string): Question => ({ app: app(qui), titre: qui, projet: 'Démos', texte: `Question de ${qui} ?`, depuis: MAINTENANT, type: 'attend' })
  const enfant = noeud('fille', { demandes: [demande('c', { app: app('fille'), projets: [projet('Bloqué là-bas', 'bloque')] })] })
  const m = matiere(tete, {
    brouillon: { texte: 'Une idée', sujet: '', ts: 0 },
    reponse: reponse({ question: 'Je publie ?', options: ['Oui', 'Non'] }),
    famille: famille(enfant, noeud('voisine')),
    aToi: ['fille', 'etrangere'].map(qui => ({ genre: 'question' as const, cle: qui, question: question(qui) })),
  })
  expect(decisionsDe(m, MAINTENANT).map(d => [d.genre, d.genre === 'brouillon' || d.genre === 'question' ? d.texte : d.genre === 'enfant' ? d.question.texte : d.livrable.projet.nom])).toEqual([
    ['brouillon', 'Une idée'],
    ['question', 'Je publie ?'],
    ['livrable', 'Attend un prix'],
    ['blocage', 'Bloqué ici'],
    ['enfant', 'Question de fille ?'],
    ['blocage', 'Bloqué là-bas'],
  ])
  // La question d'une discussion étrangère n'est jamais une décision d'ici ; elle reste dans « À toi ».
  expect(JSON.stringify(decisionsDe(m, MAINTENANT))).not.toContain('etrangere')
  // Pendant que Claude travaille, sa question d'avant a déjà sa réponse.
  expect(decisionsDe({ ...m, travaille: true }, MAINTENANT).some(d => d.genre === 'question')).toBe(false)
})

test('une discussion née d’ici, rangée ou oubliée depuis une semaine, ne réclame plus rien', async () => {
  const bloquee = [demande('c', { app: app('fille'), projets: [projet('Bloqué là-bas', 'bloque')] })]
  const combien = (suite: Partial<Noeud>) => decisionsDe(matiere(demande('a'), { famille: famille(noeud('fille', { demandes: bloquee, ...suite })) }), MAINTENANT).length
  expect(combien({})).toBe(1)
  expect(combien({ etat: 'archivee' })).toBe(0)
  expect(combien({ vu: MAINTENANT - 8 * JOUR * 60_000 })).toBe(0)
})

// --- D'où elle vient, et le chemin ---

test('elle vient de sa discussion mère ; sinon de ce qu’on a noté ; sinon de nulle part', async () => {
  const notee = demande('a', { origine: { app: app('loin'), titre: 'Une vieille discussion · 3/7 · Relecture' } })
  expect(origineDe(notee, famille(), app('ici'))).toEqual({ app: app('mere'), titre: 'Discussion mere' })
  expect(origineDe(notee, null, app('ici'))).toEqual({ app: app('loin'), titre: 'Une vieille discussion' })
  expect(origineDe(demande('a', { origine: { app: app('ici') } }), null, app('ici'))).toBe(null)
  expect(origineDe(demande('a'), null, app('ici'))).toBe(null)
  expect(origineDe(null, null, null)).toBe(null)
})

const chemin = (nomsDesEtapes: string[], max: number, origine = false) =>
  jalonsDe(matiere(demande('a', { titre: 'Le but', etapes: etapes(...nomsDesEtapes) })).vue, origine ? { app: null, titre: 'Mère' } : null, max).map(j => `${j.genre}:${j.nom}:${j.etat}`)

test('le fait se tait d’abord ; l’étape du moment, la suivante et le but gardent toujours leur nom', async () => {
  const sept = ['Un*', 'Deux*', 'Trois*', 'Quatre', 'Cinq', 'Six', 'Sept']
  expect(chemin(sept, 6, true)).toEqual(['origine:Mère:fait', 'etape:Trois:fait', 'etape:Quatre:ici', 'etape:Cinq:avenir', 'etape:Six:avenir', 'but:Le but:avenir'])
  expect(chemin(sept, 4, true)).toEqual(['origine:Mère:fait', 'etape:Quatre:ici', 'etape:Cinq:avenir', 'but:Le but:avenir'])
  expect(chemin(sept, 9)).toEqual(['etape:Un:fait', 'etape:Deux:fait', 'etape:Trois:fait', 'etape:Quatre:ici', 'etape:Cinq:avenir', 'etape:Six:avenir', 'etape:Sept:avenir', 'but:Le but:avenir'])
  expect(chemin(['Un*', 'Deux*'], 5)).toEqual(['etape:Un:fait', 'etape:Deux:fait', 'but:Le but:fait'])
  for (const max of [3, 4, 5, 6, 7]) {
    const vu = chemin(sept, max, true)
    expect(vu.some(j => j.endsWith(':ici'))).toBe(true)
    expect(vu[vu.length - 1]).toBe('but:Le but:avenir')
    expect(vu).toContain('etape:Cinq:avenir')
    expect([max, vu.length <= Math.max(4, max)]).toEqual([max, true])
  }
  expect(chemin([], 6)).toEqual([])
})

test('aucune étape ne se perd : celles que la ligne tait se lisent sur leur voisine, dans l’ordre', async () => {
  const noms = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept']
  for (let faites = 0; faites <= noms.length; faites++)
    for (const max of [3, 4, 5, 6, 9]) {
      const vue = matiere(demande('a', { etapes: etapes(...noms.map((nom, i) => (i < faites ? `${nom}*` : nom))) })).vue
      const jalons = jalonsDe(vue, null, max).filter(j => j.genre !== 'but')
      expect([faites, max, jalons.flatMap(j => [...j.avant, j.nom, ...j.apres])]).toEqual([faites, max, noms])
      expect(jalons.every(j => j.avant.length === 0 || j === jalons[0])).toBe(true)
    }
})

test('une étape bloquée se dit bloquée', async () => {
  const d = demande('a', { projets: [projet('Page', 'fait'), projet('Paiement', 'bloque')] })
  expect(jalonsDe(matiere(d).vue, null, 6).find(j => j.nom === 'Paiement')?.etat).toBe('bloque')
})

// --- Ce qu'elle propose ---

const genres = (m: Matiere) => propositionsDe(m).map(p => p.genre)

test('la suite d’abord ; ni pendant le travail, ni quand une question attend', async () => {
  const tete = demande('a', { etapes: etapes('Un*', 'Deux') })
  const [premiere] = propositionsDe(matiere(tete, { reponse: reponse({ suites: [{ mot: 'Publier', texte: 'Publie la page.' }] }) }))
  expect(premiere).toEqual({ genre: 'suite', mot: 'Publier', texte: 'Publie la page.' })
  expect(propositionsDe(matiere(tete, { reponse: reponse() }))[0]).toMatchObject({ genre: 'etape', nom: 'Deux' })
  expect(genres(matiere(tete, { travaille: true }))).toEqual([])
  expect(genres(matiere(tete, { reponse: reponse({ question: 'Je publie ?' }) }))).toEqual([])
  expect(genres(matiere(demande('a', { statut: 'fini', etapes: etapes('Un*') })))).toEqual([])
})

test('déléguer, relier, améliorer, creuser une idée : seulement ce qui touche cette discussion', async () => {
  const tete = demande('a', {
    projets: [projet('Page', 'developpe', { avis: { note: 7, par: 'juge', mieux: ['Titre plus court'] } }), projet('Affiche', 'developpe', { avis: { note: 5, par: 'juge', mieux: ['Moins de rose'] } })],
    idees: [{ titre: 'Déjà prise', statut: 'prise' }, { titre: 'Une vidéo' }],
  })
  const mission = (d: Demande | null, suite: object = {}): MissionVue => ({ cle: d?.id ?? 'x', titre: 'Relire les fiches', debloque: '', quand: '', duree: '5 min', fini: '', texte: '', retours: null, demande: d, dossier: null, ...suite })
  const lien = { demande: demande('z', { app: app('loin') }), mots: ['orchidées'], score: 5, jours: 21 }
  const m = matiere(tete, { missions: [mission(demande('ailleurs')), mission(tete)], lien })
  expect(genres(m)).toEqual(['etape', 'skydive', 'relier', 'ameliorer', 'idee'])
  const [, sky, , mieux, idee] = propositionsDe(m)
  expect(sky).toMatchObject({ mission: { demande: { id: 'a' } } })
  expect(mieux).toMatchObject({ mieux: 'Moins de rose' }) // la moins bien notée d'abord
  expect(idee).toMatchObject({ idee: { titre: 'Une vidéo' } })
  expect(genres(matiere(tete, { missions: [mission(tete, { lanceeA: MAINTENANT })] })).includes('skydive')).toBe(false)
  expect(genres(matiere(null, { lien })).includes('relier')).toBe(false)
})

test('une discussion neuve n’a rien à dire', async () => {
  const m = matiere(null)
  expect([livrablesDIci(m), refusesDIci(m.vue), decisionsDe(m, MAINTENANT), jalonsDe(m.vue, null, 6), propositionsDe(m)]).toEqual([[], [], [], [], []])
})
