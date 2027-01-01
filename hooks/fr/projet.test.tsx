// Le tableau du projet : ce qu'il met en tête, comment il répartit le reste, et ce que chaque clic fait vraiment.
import { expect, test } from 'claude-code/testing'

import type { Demande, Projet } from '../../types'
import { BASE, MAINTENANT, SESSIONS, aLEcran, app, appuyer, auSurvol, contexte, essai, existe, ilYA, intrus, lu, marque, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'
import { prioriteDe, repartir, siens } from './projet'
import type { LigneAToi } from './regle'

const CALME = { faitA: MAINTENANT, questions: [], sessions: [], credit: null }

const demande = (id: string, suite: Partial<Demande> = {}): Demande => ({ id, titre: id, session: null, front: 'demos', app: app(id), statut: 'en cours', pct: 10, maj: ilYA(3000), ...suite })
const projet = (nom: string, suite: Partial<Projet> = {}): Projet => ({ nom, etat: 'en-cours', ...suite })
const question = (id: string): LigneAToi => ({ genre: 'question', cle: id, question: { app: app(id), titre: id, projet: 'Démos', texte: 'Je continue ?', depuis: MAINTENANT, type: 'attend' } })
const bloquee = { projets: [projet('Paiement', { etat: 'bloque' })] }

// --- Ce qui passe en premier ---

test('la priorité : une réponse, un blocage, une date, ce qui débloque, puis le plus avancé', async () => {
  const aToi = [question('attendue')]
  let restent = [demande('avancee', { pct: 90 }), demande('cle', { debloque: ['avancee', 'datee'] }), demande('datee', { echeance: '2026-12-26' }), demande('coincee', bloquee), demande('attendue')]
  const ordre: [string, string][] = []
  for (let x = prioriteDe(restent, aToi, MAINTENANT); x; x = prioriteDe(restent, aToi, MAINTENANT)) {
    const { id } = x.demande
    ordre.push([id, x.raison])
    restent = restent.filter(d => d.id !== id)
  }
  expect(ordre).toEqual([['attendue', 'reponse'], ['coincee', 'blocage'], ['datee', 'echeance'], ['cle', 'debloque'], ['avancee', 'avance']])
})

test('à raison égale : la date qui presse, puis ce qui débloque le plus', async () => {
  const aToi = [question('a'), question('b'), question('c')]
  const trois = [demande('a'), demande('b', { debloque: ['a', 'c'] }), demande('c', { echeance: '2026-12-24' })]
  expect(prioriteDe(trois, aToi, MAINTENANT)).toMatchObject({ demande: { id: 'c' }, jours: 0 })
  expect(prioriteDe(trois.slice(0, 2), aToi, MAINTENANT)?.demande.id).toBe('b')
  // Une demande déjà finie n'attend plus : la débloquer ne compte pas.
  expect(prioriteDe([demande('seule', { debloque: ['finie'] })], [], MAINTENANT)).toMatchObject({ raison: 'avance', debloque: [] })
})

test('chaque demande compte une fois, dans une seule case', async () => {
  const ouvertes = [demande('a'), demande('b', { pct: 0 }), demande('c', bloquee), demande('d', bloquee), demande('e')]
  const parts = repartir(ouvertes, 3, [question('d')])
  expect(parts.map(p => p.mot)).toEqual(['3 finies', '2 en cours', '1 à toi', '1 bloquée', '1 à faire'])
  expect(parts.slice(1).reduce((n, p) => n + p.n, 0)).toBe(ouvertes.length)
  expect(repartir([demande('a')], 0, []).map(p => p.mot)).toEqual(['1 en cours'])
})

test('une demande montre ce qu’elle construit', async () => {
  const pages = (registre() as unknown as { demandes: Demande[] }).demandes.find(d => d.id === 'ventes')!
  expect(siens(pages).map(p => p.nom)).toEqual(['Site de Basil', 'Voyage au Maroc'])
})

// --- La vue ---

const ouvrir = async ($: Moteur, on: Sur, cas: Cas = {}, colonnes = 85) => {
  const monde = ouvrirMonde(on, cas)
  const monte = await monterBarre($, monde, colonnes)
  await appuyer(monte, colonnes < 60 ? 'menu-projet' : 'onglet-dossier')
  return { monde, monte }
}
const lignes = async (monte: Monte) => (await Promise.all(Array.from({ length: 12 }, (_, i) => existe(monte, `zone-demande-${i}`)))).filter(Boolean).length
type Noeud = { type?: string; key?: string; props?: Record<string, unknown>; children?: unknown }
const enfants = (n: unknown): Noeud[] => [n].flat(9).flatMap(x => (typeof x === 'object' && x !== null ? [x as Noeud] : []))
const cleDe = (n: Noeud) => n.props?.key ?? n.key
// Ce qui se voit sous l'en-tête, sans passer la souris.
const seVoit = (n: Noeud) => cleDe(n) !== 'entete' && n.props?.display !== 'none' && n.props?.position !== 'absolute'
const visibles = (n: unknown): Noeud[] => enfants(n).filter(seVoit).flatMap(x => [x, ...visibles(x.children)])
// Une vignette est plus haute qu'une pastille, une icône ou une barre d'avancement.
const estVignette = (x: Noeud) => x.type === 'Svg' && Number(x.props?.width) > 40 && Number(x.props?.height) > 20
const vignettes = async (monte: Monte, sous?: string) => {
  const tout = visibles(await monte.dessin.drawn())
  return (sous === undefined ? tout : visibles(tout.find(x => cleDe(x) === sous)?.children)).filter(estVignette)
}
// Sans image, une demande porte un petit signe carré à la place : jamais une case grise.
const signes = async (monte: Monte) => visibles(await monte.dessin.drawn()).filter(x => x.type === 'Svg' && Number(x.props?.width) === 20 && Number(x.props?.height) === 20)
const lignesLaissees = async (monte: Monte, texte: string) => visibles(await monte.dessin.drawn()).find(x => x.type === 'Text' && [x.children].flat(9).join('') === texte)?.props?.maxLines
// Tout ce que porte la vue seule, fiches au survol comprises : ses mots et ses images, sans l'en-tête.
const sousLEntete = async (monte: Monte) => JSON.stringify(await monte.dessin.drawn(), (_, x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) && cleDe(x as Noeud) === 'entete' ? null : x))
const avec = (change: (demandes: Demande[]) => Demande[]) => ({ demandes: change((registre() as unknown as { demandes: Demande[] }).demandes) })
const reglagesDe = (id: string) => `${BASE}/affichages/${app(id)}.json`

essai('à gauche la priorité et la répartition, à droite les autres : aucune ne se dit deux fois', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const texte = await vu(monte)
  for (const dit of ['Priorité', 'Site de vols en ballon', 'Attend ton accord sur le prix.', 'Réservation', 'Débloque Vitrine du couvreur', '2 à toi', '1 autre demande', 'Vitrine du couvreur', marque('vitrine')]) expect(texte).toContain(dit)
  expect(intrus(texte, 'demos')).toEqual([])
  expect(await lignes(monte)).toBe(1)
})

essai('bloquée en attendant ta réponse : le même mot sur sa carte, dans sa fiche et dans la répartition', async ($, on) => {
  const bloquer = (p: Projet): Projet => (p.nom === 'Réservation' ? { ...p, etat: 'bloque' } : p)
  const { monte } = await ouvrir($, on, { registre: avec(l => l.map(d => ({ ...d, projets: (d.projets ?? []).map(bloquer) }))) })
  const vue = await sousLEntete(monte)
  for (const dit of ['"Bloqué"', 'Bloqué · ', '1 bloquée', '1 à toi']) expect(vue).toContain(dit)
})

essai('son bouton dépose la réponse attendue, sans rien envoyer', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'priorite-geste')
  expect(monde.champ.texte).toContain('Oui pour « Réservation ».')
  expect(monde.champ.envois).toBe(0)
})

essai('une demande d’ailleurs ouvre sa discussion ; la suivre d’ici se choisit dans sa fiche', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'demande-0')
  expect(monde.lances.at(-1)).toContain(`claude://claude.ai/epitaxy/${app(SESSIONS.vitrine)}`)
  expect(lu(monde, reglagesDe(SESSIONS.ballon))).toBe(undefined)
  await appuyer(monte, 'fiche-demande-0-suivre')
  expect(lu(monde, reglagesDe(SESSIONS.ballon))).toMatchObject({ demande: 'vitrine' })
})

essai('une demande d’ici se montre ici, et la priorité peut être ailleurs', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, { registre: avec(l => l.map(d => (d.id === 'vitrine' ? { ...d, echeance: '2026-12-24' } : d))) })
  const texte = await vu(monte)
  expect(texte).toContain("Aujourd'hui")
  const avant = monde.lances.length
  await appuyer(monte, 'demande-0')
  expect(monde.lances.slice(avant).filter(x => x.includes('claude://'))).toEqual([])
  expect(await existe(monte, 'priorite-geste')).toBe(false)
  expect(await vu(monte)).toContain('Site de vols en ballon')
})

const HUIT = { registre: avec(l => [...l, ...Array.from({ length: 8 }, (_, i) => demande(`autre-${i}`, { titre: `Atelier numéro ${i + 1}` }))]), commun: CALME }

essai('six lignes, le reste se compte ; ce qu’un clic vient de faire prend la place d’une ou deux', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, HUIT)
  expect(await lignes(monte)).toBe(6)
  // Deux demandes ont une image ; les cinq autres portent un signe, et la priorité a toujours le sien.
  expect((await vignettes(monte)).length).toBe(2)
  expect((await signes(monte)).length).toBe(6)
  const texte = await vu(monte)
  expect(texte).toContain('9 autres demandes')
  expect(texte).toContain('+ 3 autres')
  expect(await aLEcran(monte)).not.toContain('Dernières créations')
  await appuyer(monte, 'priorite-geste')
  expect(await lignes(monte)).toBe(4)
  await appuyer(monte, 'toutes-demandes')
  expect(monde.ouverts.length).toBe(1)
})

essai('en étroit : la priorité, la répartition, trois lignes', async ($, on) => {
  const { monte } = await ouvrir($, on, HUIT, 48)
  expect(await lignes(monte)).toBe(3)
  const texte = await vu(monte)
  for (const dit of ['Priorité', 'Site de vols en ballon', '9 autres demandes', '+ 6 autres']) expect(texte).toContain(dit)
  expect(intrus(texte, 'demos')).toEqual([])
})

essai('une seule demande ouverte : ses voisins sont les derniers livrables, en images', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(l => l.map(d => (d.id === 'vitrine' ? { ...d, statut: 'fini', pct: 100 } : d))), commun: CALME })
  const texte = await vu(monte)
  for (const dit of ['Priorité', 'Dernières créations', marque('vitrine'), marque('ballon')]) expect(texte).toContain(dit)
  expect(await lignes(monte)).toBe(0)
  expect(intrus(texte, 'demos')).toEqual([])
  // Trois images de front sont étroites : sur moins de lignes, l'application couperait un nom au milieu.
  expect(await lignesLaissees(monte, 'Vitrine ardoise')).toBe(3)
})

essai('rien d’ouvert : « Rien en cours », et ce qui vient d’être livré', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(l => l.map(d => (/^d[eé]mos/i.test(d.front ?? '') ? { ...d, statut: 'fini', pct: 100, etapes: [] } : d))), commun: CALME })
  const texte = await vu(monte)
  for (const dit of ['Rien en cours', '2 finies cette semaine', 'Page de vente', 'Vitrine ardoise']) expect(texte).toContain(dit)
  expect(await existe(monte, 'priorite')).toBe(false)
  expect(intrus(texte, 'demos')).toEqual([])
})

const SANS_IMAGES = { [`${BASE}/affichages/defaut.json`]: '{"blocs":{"images":false}}' }

essai('images cachées par la personne : les mêmes lignes, sans vignette ni icône', async ($, on) => {
  const { monte } = await ouvrir($, on, { ...HUIT, fichiers: SANS_IMAGES })
  expect(await lignes(monte)).toBe(6)
  expect(await vignettes(monte)).toEqual([])
})

essai('peu de demandes : la place libre montre les dernières créations', async ($, on) => {
  const { monte } = await ouvrir($, on)
  expect(await lignes(monte)).toBe(1)
  const ecran = await aLEcran(monte)
  expect(ecran).toContain('Dernières créations')
  expect(ecran.join(' ')).toContain('Vitrine ardoise')
})

essai('chaque morceau de la répartition nomme ses demandes au survol', async ($, on) => {
  const { monte } = await ouvrir($, on, HUIT)
  const deux = (await auSurvol(monte, 'repartition-toi')).join(' ')
  expect(deux).toContain('Site de vols en ballon')
  // Six noms, puis le compte.
  const huit = (await auSurvol(monte, 'repartition-encours')).join(' ')
  expect(huit).toContain('Atelier numéro 1')
  expect(huit).toMatch(/\+ \d autres/)
})

essai('l’image de la priorité s’efface devant une question qui a besoin de la place', async ($, on) => {
  const { monte } = await ouvrir($, on)
  expect((await vignettes(monte, 'priorite')).map(x => String(x.props?.source).includes(marque('ballon')))).toEqual([true])
})

for (const [quoi, longue, fin, images] of [
  ['une question longue se lit en entier, à côté de son image', 'Attend ton accord : 590 € par personne avec le transport, ou 490 € sans le transport ?', 'sans le transport ?', 1],
  ['une question plus longue prend la place de l’image', 'Attend ton accord : 590 € par personne avec le transport et le petit-déjeuner, ou 490 € sans le transport ni le petit-déjeuner ?', 'ni le petit-déjeuner ?', 0],
] as const)
  essai(quoi, async ($, on) => {
    const demander = (p: Projet): Projet => (p.nom === 'Réservation' ? { ...p, note: longue } : p)
    const { monte } = await ouvrir($, on, { registre: avec(l => l.map(d => ({ ...d, projets: (d.projets ?? []).map(demander) }))) })
    expect((await aLEcran(monte, 'priorite')).join(' ')).toContain(fin)
    expect((await vignettes(monte, 'priorite')).length).toBe(images)
  })

essai('une question qui ne tient pas se coupe, et son bouton la donne à lire : jamais de réponse toute faite dessous', async ($, on) => {
  const longue = 'Attend ton accord : 590 € par personne avec le transport et le petit-déjeuner, ou 490 € sans le transport ni le petit-déjeuner, mais avec une photo offerte à chaque passager ?'
  const demander = (p: Projet): Projet => (p.nom === 'Réservation' ? { ...p, note: longue } : p)
  const { monde, monte } = await ouvrir($, on, { registre: avec(l => l.map(d => ({ ...d, projets: (d.projets ?? []).map(demander) }))) })
  const dit = await aLEcran(monte, 'priorite')
  expect([dit.join(' ').includes('à chaque passager ?'), dit.includes('Lire'), dit.includes('Dire oui')]).toEqual([false, true, false])
  await appuyer(monte, 'priorite-geste')
  expect((await vu(monte)).replace(/\\n/g, ' ')).toContain('à chaque passager ?')
  expect([monde.champ.texte, monde.champ.envois]).toEqual(['', 0])
})

// --- Sous le nom du projet, dans l'en-tête ---

essai('la demande déjà affichée se marque ; les autres se cliquent, et depuis le projet elle ramène ici', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  const offertes = async () => [await existe(monte, 'projet-demande-0'), await existe(monte, 'projet-demande-1')]
  expect(await offertes()).toEqual([false, true])
  expect(await existe(monte, 'projet-demande-0-ici')).toBe(true)
  await appuyer(monte, 'onglet-dossier')
  expect(await offertes()).toEqual([true, true])
  expect(await existe(monte, 'priorite')).toBe(true)
  await appuyer(monte, 'projet-demande-0')
  expect(await existe(monte, 'priorite')).toBe(false)
  expect(await existe(monte, 'projet-demande-0-ici')).toBe(true)
})

// --- À qui appartient ce qu'on montre ---

// « Site de Basil » est rangé sous « Pages de vente du voyage », une demande Verger, mais il est à Forge.
essai('dans une discussion Verger, rien d’un autre projet : ni dans le tableau, ni dans « À toi »', async ($, on) => {
  const id = SESSIONS.neuve
  const { monte } = await ouvrir($, on, { id, contexte: contexte(id, 'Une autre page', 'verger') })
  const texte = await vu(monte)
  for (const dit of ['Pages de vente du voyage', marque('maroc')]) expect(texte).toContain(dit)
  expect(intrus(texte, 'verger')).toEqual([])
  await appuyer(monte, 'onglet-atoi')
  expect(intrus(await vu(monte), 'verger')).toEqual([])
})

essai('même dans la discussion qui l’a construit, le tableau du projet ne le montre pas', async ($, on) => {
  const id = SESSIONS.verger
  const { monte } = await ouvrir($, on, { id, contexte: contexte(id, 'Pages de vente du voyage', 'verger') })
  const vue = await sousLEntete(monte)
  for (const dit of ['Priorité', 'Pages de vente du voyage', marque('maroc')]) expect(vue).toContain(dit)
  expect(intrus(vue, 'verger')).toEqual([])
})

const INCONNU: Cas = { id: SESSIONS.neuve, contexte: null, cwd: 'C:/Users/test' }
// Sans contexte, la barre ne connaît que la session : le réglage se garde à son nom.
const choixDInconnu = `${BASE}/affichages/${SESSIONS.neuve}.json`

for (const colonnes of [85, 48])
  essai(`projet inconnu : une question, un bouton par projet · ${colonnes} colonnes`, async ($, on) => {
    const { monde, monte } = await ouvrir($, on, INCONNU, colonnes)
    expect(await vu(monte)).toContain('De quel projet parle cette discussion ?')
    for (const cle of ['verger', 'forge', 'aucun']) expect(await existe(monte, `projet-${cle}`)).toBe(true)
    await appuyer(monte, 'projet-forge')
    expect(lu(monde, choixDInconnu)).toEqual({ dossier: 'forge' })
    const texte = await vu(monte)
    expect(texte).toContain('Publicité de la semaine')
    expect(intrus(texte, 'forge')).toEqual([])
  })

essai('« Aucun » ne garde que la discussion, et la question ne revient pas', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, INCONNU)
  await appuyer(monte, 'projet-aucun')
  expect(lu(monde, choixDInconnu)).toEqual({ portee: 'conversation' })
  expect(await vu(monte)).not.toContain('De quel projet parle cette discussion ?')
})

essai('deux demandes qui commencent pareil se distinguent par leur suite', async ($, on) => {
  const titres = ['Page du café : la carte du soir', 'Page du café : la terrasse au printemps', 'Boutique en ligne : les couleurs']
  const { monte } = await ouvrir($, on, { registre: avec(l => [...l, ...titres.map((titre, i) => demande(`pareille-${i}`, { titre }))]), commun: CALME })
  const ecrits = (await vu(monte)).split(/\\?"/)
  for (const dit of ['La carte du soir', 'La terrasse au printemps', 'Boutique en ligne']) expect(ecrits).toContain(dit)
  expect(ecrits).not.toContain('Page du café')
})
