// La vue « Vitrine » : ce qu'elle met au centre, où mène chaque clic, et rien que l'application dessinerait mal.
import { expect } from 'claude-code/testing'

import { BASE, MAINTENANT, SESSIONS, appuyer, boutonsMalDessines, contexte, essai, existe, ilYA, intrus, marque, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'

const [GRAND, ETROIT] = [88, 48]
type Livre = { nom: string; [cle: string]: unknown }
type Registre = { demandes: { projets: Livre[] }[] }
const avec = (changer: (siens: Livre[]) => Livre[]) => {
  const r = registre() as unknown as Registre
  r.demandes[0]!.projets = changer(r.demandes[0]!.projets)
  return r
}
const FILM = { nom: 'Film du matin', etat: 'developpe', lien: 'C:/projet vol/film.mp4', apercu: 'C:/a/film.png', etatLe: ilYA(5000), maj: ilYA(5000) }
const sites = Array.from({ length: 14 }, (_, i) => ({ nom: `Site ${i + 1}`, etat: 'fait', apercu: `C:/a/s${i}.png`, etatLe: ilYA(6000 + i), maj: ilYA(6000 + i) }))

const ouvrir = async ($: Moteur, on: Sur, cas: Cas = {}, colonnes = GRAND, niveau = '') => {
  const monde = ouvrirMonde(on, { ...cas, fichiers: { [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition: 'galerie', ...(niveau ? { niveau } : {}) }), ...cas.fichiers } })
  return { monde, monte: await monterBarre($, monde, colonnes) }
}

// --- Relire le dessin ---

type Piece = { type?: string; props?: Record<string, unknown>; hover?: Record<string, unknown>; children?: unknown }
const dedans = (n: Piece): Piece[] => (Array.isArray(n.children) ? n.children : []).filter((x): x is Piece => typeof x === 'object' && x !== null)
const cleDe = (n: Piece) => String(n.props?.key ?? '')
const tout = (n: Piece, avecSurvols = false): Piece[] => [n, ...dedans(n).filter(x => avecSurvols || x.props?.display !== 'none').flatMap(x => tout(x, avecSurvols))]
const textes = (n: Piece, avecSurvols = false) => tout(n, avecSurvols).flatMap(x => (x.type === 'Text' ? [(x.children as unknown[]).join('').replaceAll('\u00a0', ' ')] : []))
const boutons = (n: Piece) => tout(n).filter(x => x.type === 'Button')
const voisines = (n: Piece) => boutons(n).map(cleDe).filter(cle => cle.startsWith('vitrine-voisine-')).sort()
const etiquette = (n: Piece, cle: string) => String(boutons(n).find(x => cleDe(x) === cle)?.props?.label ?? '')
const auCentre = (n: Piece) => etiquette(n, 'vitrine-centre').split(' : ')[1]

const laVue = async (monte: Monte, cle = 'vitrine'): Promise<Piece> => {
  await vu(monte)
  const tete = (await monte.dessin.drawn()) as Piece
  expect(boutonsMalDessines(tete)).toEqual([])
  const vue = tout(tete).find(n => cleDe(n) === cle)!
  const partout = tout(vue, true)
  const cles = partout.filter(n => n.type === 'Button').map(cleDe)
  expect(cles.filter((x, i) => cles.indexOf(x) !== i)).toEqual([])
  expect(partout.filter(n => n.type === 'Button' && !n.props?.label).map(cleDe)).toEqual([])
  // Aucun mot dans un dessin, et jamais un dessin que l'application refuserait pour son poids.
  for (const n of partout.filter(x => x.type === 'Svg')) expect([String(n.props?.source).includes('<text'), String(n.props?.source).length < 131_072]).toEqual([false, true])
  expect(new Set(tout(vue).flatMap(n => (n.type === 'Text' ? [n.props?.size] : []))).size).toBeLessThan(4)
  expect(boutons(vue).filter(n => n.props?.variant === 'primary').length).toBeLessThan(2)
  return vue
}

// --- Le carrousel ---

essai('trois créations : une au centre, une de chaque côté, jamais deux fois la même', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const vue = await laVue(monte)
  expect(voisines(vue)).toEqual(['vitrine-voisine--1', 'vitrine-voisine-1'])
  const noms = [auCentre(vue), ...voisines(vue).map(cle => etiquette(vue, cle).split(' : ')[1])]
  expect([...noms].sort()).toEqual(['Page de vente', 'Réservation', 'Vieux site'])
  expect(textes(vue)).toContain('1 sur 3')
})

essai('une voisine, une flèche ou une petite vignette amène sa création au centre', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  const debut = await laVue(monte)
  const suivante = etiquette(debut, 'vitrine-voisine-1').split(' : ')[1]
  await appuyer(monte, 'vitrine-voisine-1')
  expect(auCentre(await laVue(monte))).toBe(suivante)
  await appuyer(monte, 'vitrine-avant')
  expect(auCentre(await laVue(monte))).toBe(auCentre(debut))
  await appuyer(monte, 'vitrine-avant')
  expect(textes(await laVue(monte))).toContain('3 sur 3')
  await appuyer(monte, 'vitrine-apres')
  expect(textes(await laVue(monte))).toContain('1 sur 3')
  await appuyer(monte, 'pellicule-1')
  expect(auCentre(await laVue(monte))).toBe(suivante)
  expect([monde.champ.texte, monde.champ.envois, monde.lances.join(' ').includes('file:')]).toEqual(['', 0, false])
})

// Amène une création au centre par la pellicule, comme le ferait la personne.
const montrer = async (monte: Monte, nom: string) => {
  const cle = boutons(await laVue(monte)).find(n => cleDe(n).startsWith('pellicule-') && String(n.props?.label).startsWith(nom))
  await appuyer(monte, cleDe(cle!))
  return laVue(monte)
}

essai('un clic au centre ouvre la fiche ; Corriger dépose sa phrase, Ouvrir ouvre la page, rien ne part', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  const vue = await montrer(monte, 'Page de vente')
  expect(textes(vue)).toContain('Prêt')
  await appuyer(monte, 'vitrine-geste')
  expect(monde.champ.texte).toBe("À corriger sur « Page de vente » (C:/projet vol/index.html) : \nNe touche à rien d'autre. Montre-moi le résultat sur ordinateur et sur téléphone.")
  await appuyer(monte, 'vitrine-ouvrir')
  expect(monde.lances.filter(x => x.includes('file:///C:/projet%20vol/index.html'))).toHaveLength(1)
  await appuyer(monte, 'vitrine-centre')
  expect(await existe(monte, 'fiche-fermer')).toBe(true)
  expect(monde.champ.envois).toBe(0)
})

essai('un film se lance d’un clic au centre, sans passer par sa fiche', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, { registre: avec(siens => [...siens, FILM]) })
  expect(etiquette(await montrer(monte, 'Film du matin'), 'vitrine-centre')).toBe('Regarder : Film du matin')
  await appuyer(monte, 'vitrine-centre')
  expect(monde.lances.join('\n')).toContain('film.mp4')
  expect(await existe(monte, 'fiche-fermer')).toBe(false)
})

essai('la pellicule suit le centre, même très loin, et en étroit aussi', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(siens => [...siens, ...sites]) }, ETROIT)
  expect(voisines(await laVue(monte))).toHaveLength(2)
  for (const total of [17, 16]) {
    await appuyer(monte, 'vitrine-avant')
    const vue = await laVue(monte)
    expect(textes(vue)).toContain(`${total} sur 17`)
    expect(boutons(vue).map(cleDe)).toContain(`pellicule-${total - 1}`)
  }
})

essai('en grand, cinq créations et plus : deux voisines de chaque côté', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(siens => [...siens, ...sites]) })
  expect(voisines(await laVue(monte))).toHaveLength(4)
})

// --- Peu, ou rien ---

essai('une seule création : au centre, sans voisine, sans flèche ni pellicule', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(siens => siens.slice(0, 1)) })
  const vue = await laVue(monte)
  expect(boutons(vue).map(cleDe).filter(cle => /voisine|avant|apres|pellicule|montrer/.test(cle))).toEqual([])
  expect(auCentre(vue)).toBe('Page de vente')
})

essai('deux créations : une seule voisine ; sans image, une tuile tient la place', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(siens => siens.slice(0, 2)) })
  expect(voisines(await laVue(monte))).toEqual(['vitrine-voisine-1'])
  const source = String(tout(await montrer(monte, 'Réservation')).find(n => cleDe(n) === 'place-centre' || cleDe(n) === 'vitrine-centre') && JSON.stringify(tout(await laVue(monte)).find(n => cleDe(n) === 'vitrine-centre')))
  expect([source.includes('<image'), source.includes('linearGradient')]).toEqual([false, true])
})

essai('rien créé ici : la vitrine ne s’ouvre pas vide ; dans le projet, les créations des autres y sont', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec(() => []) })
  expect([await existe(monte, 'vitrine'), await existe(monte, 'vue-galerie')]).toEqual([false, false])
  await appuyer(monte, 'onglet-dossier')
  expect(auCentre(await laVue(monte))).toBe('Vitrine ardoise')
})

essai('des créations sans aucune image : pas d’icône pour y aller, mais « Tout voir » les ouvre', async ($, on) => {
  const auTableau = { [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition: 'retour' }) }
  const nues = (siens: Livre[]) => [...siens, ...sites.slice(0, 4)].map(s => ({ ...s, apercu: undefined, versions: [] }))
  const { monte } = await ouvrir($, on, { registre: avec(nues), fichiers: auTableau })
  expect([await existe(monte, 'vue-retour'), await existe(monte, 'vue-galerie')]).toEqual([true, false])
  await appuyer(monte, 'tout-voir')
  expect([await existe(monte, 'vitrine'), await existe(monte, 'vue-galerie')]).toEqual([true, true])
  await appuyer(monte, 'vue-retour')
  expect(await existe(monte, 'vue-galerie')).toBe(false)
})

essai('une seule vraie image suffit à proposer la vitrine', async ($, on) => {
  const auTableau = { [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition: 'retour' }) }
  const { monte } = await ouvrir($, on, { registre: avec(siens => siens.map((s, i) => ({ ...s, versions: [], apercu: i === 0 ? 'C:/a/une.png' : undefined }))), fichiers: auTableau })
  expect(await existe(monte, 'vue-galerie')).toBe(true)
})

essai('une discussion neuve, sans projet construit : ni vitrine, ni icône pour y aller', async ($, on) => {
  const { monte } = await ouvrir($, on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') })
  expect([await existe(monte, 'vitrine'), await existe(monte, 'vue-galerie')]).toEqual([false, false])
})

essai('une image créée ici sans être au suivi se montre et s’ouvre', async ($, on) => {
  const creation = { nom: 'affiche du soir', type: 'image', fichier: 'C:/projet vol/affiche.png', ts: MAINTENANT - 60_000, png: 'C:/a/affiche.png' }
  const { monde, monte } = await ouvrir($, on, { id: SESSIONS.neuve, contexte: { ...contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger'), apercus: [creation] } })
  const vue = await laVue(monte)
  for (const mot of ['Affiche du soir', 'Créé ici']) expect(textes(vue)).toContain(mot)
  await appuyer(monte, 'vitrine-centre')
  expect(monde.lances.join('\n')).toContain('affiche.png')
})

// --- D'où viennent les créations ---

essai('« Ici » ne montre rien d’une autre discussion ; le projet dit d’où vient chacune', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const ici = JSON.stringify(await laVue(monte))
  for (const nom of ['Vitrine ardoise', 'Vitrine du couvreur', marque('vitrine')]) expect(ici.includes(nom)).toBe(false)
  await appuyer(monte, 'onglet-dossier')
  const voisine = await montrer(monte, 'Vitrine ardoise')
  expect(etiquette(voisine, 'vitrine-aller')).toBe('Aller dans « Vitrine du couvreur »')
  expect(intrus(JSON.stringify(voisine), 'demos')).toEqual([])
})

// --- Vitrine ou grille ---

for (const colonnes of [GRAND, ETROIT])
  essai(`à ${colonnes} colonnes : la grille s’ouvre, « Tout » y reste, et on revient à la vitrine`, async ($, on) => {
    const { monte } = await ouvrir($, on, {}, colonnes)
    await laVue(monte)
    await appuyer(monte, 'montrer-grille')
    for (const cle of ['filtre-toi', 'filtre-tout']) {
      await appuyer(monte, cle)
      expect(await existe(monte, 'ouvrir-vol:Page de vente') || cle === 'filtre-toi').toBe(true)
      expect(await existe(monte, 'vitrine-centre')).toBe(false)
    }
    await appuyer(monte, 'montrer-vitrine')
    expect(await existe(monte, 'vitrine-centre')).toBe(true)
  })

essai('une création et un refusé : la grille des refusés reste à un clic', async ($, on) => {
  const refuse = { nom: 'Affiche rose', etat: 'refuse', etatLe: ilYA(90), maj: ilYA(90), note: 'Trop rose.', refus: { le: ilYA(90), raison: 'Trop rose.' }, apercu: 'C:/a/rose.png' }
  const { monte } = await ouvrir($, on, { registre: avec(siens => [siens[0]!, refuse]) })
  expect(JSON.stringify(await laVue(monte)).includes('Affiche rose')).toBe(false)
  await appuyer(monte, 'montrer-grille')
  await appuyer(monte, 'filtre-refuse')
  expect(await existe(monte, 'ouvrir-vol:Affiche rose')).toBe(true)
})

// --- En détail ---

for (const colonnes of [GRAND, ETROIT])
  essai(`en détail, à ${colonnes} colonnes : comment c’est fait, ses versions, sa note, puis les autres`, async ($, on) => {
    const riche = avec(([page, ...reste]) => [{ ...page!, etapes: [{ nom: 'Maquette', fait: true }, { nom: 'Textes', fait: false }], avis: { note: 8.2, par: 'Astra', le: ilYA(30), mieux: ['Prix visibles sans défiler'] }, versions: [{ le: ilYA(9000), etat: 'en-cours', apercu: 'C:/a/croquis.png', lien: 'https://avant.vercel.app' }] }, ...reste])
    const { monde, monte } = await ouvrir($, on, { registre: riche }, colonnes, 'detail')
    await montrer(monte, 'Page de vente')
    const tete = (await monte.dessin.drawn()) as Piece
    const dits = textes(tete)
    for (const mot of ['Comment c’est fait', 'Maquette', '2 versions', '8,2 sur 10', 'Prix visibles sans défiler', '2 autres créations']) expect(dits).toContain(mot)
    await appuyer(monte, 'vitrine-version-0')
    expect(monde.lances.join('\n')).toContain('avant.vercel.app')
    await appuyer(monte, 'vitrine-mieux-0')
    expect(monde.champ.texte).toContain('Prix visibles sans défiler')
    expect(monde.champ.envois).toBe(0)
    await appuyer(monte, 'vitrine-autre-0')
    expect(await existe(monte, 'fiche-fermer')).toBe(true)
  })
