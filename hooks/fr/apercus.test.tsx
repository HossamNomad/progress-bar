// La vue « Aperçus » et la fiche d'un livrable : ce qu'elles montrent, ce que dépose chaque geste, et rien que l'application dessinerait mal.
import { expect, test } from 'claude-code/testing'

import { BASE, MAINTENANT, SESSIONS, appuyer, contexte, essai, existe, ilYA, intrus, marque, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'
import { PX_PAR_COLONNE, largeurPleine } from './regle'
import { lireReponse } from './retours'

const [GRAND, ETROIT] = [88, 48]

// --- Une discussion qui a beaucoup construit ---

type Livre = { nom: string; [cle: string]: unknown }
type Registre = { demandes: { id: string; projets: Livre[]; [cle: string]: unknown }[] }
const avec = (changer: (siens: Livre[], r: Registre) => void) => {
  const r = registre() as unknown as Registre
  changer(r.demandes[0]!.projets, r)
  return r
}
const VILLES = ['Annecy', 'Arles', 'Colmar', 'Dinan', 'Honfleur', 'Sarlat', 'Semur-en-Auxois']
const sites = VILLES.map((ville, i) => ({ nom: `Site Montgolfière ${ville}`, etat: 'en-cours', apercu: `C:/a/${'abcdefg'[i]}.png`, etatLe: ilYA(4000 + i), maj: ilYA(4000 + i) }))
const DIX = avec(siens => siens.push(...sites))
const REFUS = avec(siens => siens.push({ nom: 'Affiche rose', etat: 'refuse', etatLe: ilYA(90), maj: ilYA(90), note: 'Trop rose.', refus: { le: ilYA(90), raison: 'Trop rose.' }, apercu: 'C:/a/rose.png' }))

const PAGE = 'ouvrir-vol:Page de vente'
const ouvrir = async ($: Moteur, on: Sur, cas: Cas = {}, colonnes = GRAND) => {
  const monde = ouvrirMonde(on, { ...cas, fichiers: { [`${BASE}/affichages/defaut.json`]: '{"disposition":"galerie"}', ...cas.fichiers } })
  const monte = await monterBarre($, monde, colonnes)
  // La vue s'ouvre sur la vitrine : ces essais regardent la grille, à un clic de là.
  if (await existe(monte, 'montrer-grille')) await appuyer(monte, 'montrer-grille')
  return { monde, monte }
}

// La note d'un juge, telle que la barre la garde quand une réponse la rapporte ; et ce que la page montrait avant.
const [DEMANDE, TEXTE] = ['Fais noter la page de vente.', 'La page est notée par un regard indépendant.']
const VERSIONS = [
  { le: ilYA(9000), etat: 'en-cours', apercu: 'C:/a/croquis.png', note: 'Un premier croquis.' },
  { le: ilYA(4000), etat: 'en-cours', apercu: 'C:/a/maquette.png', lien: 'https://avant.vercel.app', note: 'Sans la réservation.' },
]
const NOTEE: Cas = {
  registre: avec(([page]) => Object.assign(page!, { versions: VERSIONS })),
  messages: [{ role: 'user', text: DEMANDE }, { role: 'assistant', text: TEXTE }],
  fichiers: {
    [`${BASE}/retours/${SESSIONS.ballon}.json`]: JSON.stringify({
      ...lireReponse(DEMANDE, TEXTE),
      par: 'modele',
      avis: [{ livrable: 'Page de vente', note: 8.2, par: 'Astra', mieux: ['Prix visibles sans défiler', "Une photo de l'équipe"] }],
      demandeLe: MAINTENANT - 30 * 60_000,
      le: MAINTENANT - 20 * 60_000,
    }),
  },
}

// --- Relire le dessin ---

type Piece = { type?: string; props?: Record<string, unknown>; hover?: Record<string, unknown>; children?: unknown }
const dedans = (n: Piece): Piece[] => (Array.isArray(n.children) ? n.children : []).filter((x): x is Piece => typeof x === 'object' && x !== null)
const cleDe = (n: Piece) => String(n.props?.key ?? '')
// Une pièce et ce qu'elle porte ; sans les survols, il reste ce qui se voit d'abord.
const tout = (n: Piece, avecSurvols = false): Piece[] => [n, ...dedans(n).filter(x => avecSurvols || x.props?.display !== 'none').flatMap(x => tout(x, avecSurvols))]
const motsDe = (n: Piece) => (n.children as unknown[]).join('').replaceAll('\u00a0', ' ')
const textes = (n: Piece, avecSurvols = false) => tout(n, avecSurvols).flatMap(x => (x.type === 'Text' ? [motsDe(x)] : []))
const boutons = (n: Piece) => tout(n).filter(x => x.type === 'Button')
const cartes = (n: Piece) => boutons(n).map(cleDe).filter(cle => cle.startsWith('ouvrir-'))
const etiquettes = (n: Piece) => Object.fromEntries(boutons(n).map(x => [cleDe(x), x.props?.label]))
const filtresDe = (n: Piece) => boutons(n).map(cleDe).filter(cle => cle.startsWith('filtre'))
const trouver = (n: Piece, cle: string) => tout(n).find(x => cleDe(x) === cle)!
const formatDe = (fiche: Piece) => {
  const source = String(tout(trouver(fiche, 'fiche-image')).find(n => n.type === 'Svg')?.props?.source)
  return source.match(/width="(\d+)" height="(\d+)"/)?.slice(1).join(' × ')
}
// Au bout de la ligne, la pastille déborde et son mot tombe à l'aplomb des images : ce qu'il manque, en pixels, filet compris.
const ecartAuBord = (vue: Piece, bord: 'marginLeft' | 'marginRight', cle: string) =>
  Math.round((Number(trouver(vue, 'filtres').props?.[bord]) + Number(trouver(vue, `${cle}-fond`).props?.paddingX)) * PX_PAR_COLONNE) + 1

// --- Ce que l'application dessinerait mal, ou que la consigne de dessin refuse ---

const estSimple = (n: Piece) => n.type === 'Button' && dedans(n).length === 0
const estPlein = (n: Piece) => n.type === 'Button' && n.props?.variant === 'primary'
const estPeint = (n: Piece) => ['Text', 'Svg'].includes(n.type ?? '') || (n.type === 'Box' && Boolean(n.props?.backgroundColor ?? n.props?.borderStyle))

// L'application ramène un bouton simple à vingt pixels sous une hauteur chiffrée, sous un défilement, ou près d'une colonne qui n'a pas le sien.
const estEcrase = (n: Piece) => {
  if (n.type !== 'Box' || n.props?.flexDirection === 'column') return false
  const colonnes = dedans(n).filter(x => x.props?.flexDirection === 'column').map(x => tout(x).some(estPlein))
  return ((typeof n.props?.height === 'number' || n.props?.overflowX === 'scroll') && tout(n, true).some(estSimple)) || new Set(colonnes).size > 1
}

const defauts = (vue: Piece): string[] => {
  const partout = tout(vue, true)
  const tous = partout.filter(n => n.type === 'Button')
  const pleines = tous.filter(n => !estSimple(n))
  const dire = (quoi: string, lesquels: Piece[]) => lesquels.map(n => `${quoi} : ${cleDe(n)}`)
  const tailles = new Set(tout(vue).flatMap(n => (n.type === 'Text' ? [n.props?.size] : [])))
  return [
    ...dire('sans étiquette', tous.filter(n => !n.props?.label)),
    ...dire('clé en double', tous.filter((n, i) => tous.findIndex(x => cleDe(x) === cleDe(n)) !== i)),
    ...dire('boutons écrasés', partout.filter(estEcrase)),
    ...dire('rien de peint', pleines.filter(n => !tout(n).slice(1).some(estPeint))),
    ...dire('refusé dans une carte', pleines.filter(n => tout(n, true).some(x => x.props?.position === 'absolute' || x.hover?.display !== undefined))),
    ...dire('un mot dans un dessin', partout.filter(n => n.type === 'Svg' && String(n.props?.source).includes('<text'))),
    ...(tout(vue).filter(estPlein).length > 1 ? ['deux boutons pleins'] : []),
    ...(tailles.size > 3 ? [`${tailles.size} tailles de texte`] : []),
  ]
}

// Chaque vue relue passe au crible : un dessin que l'application abîmerait fait tomber l'essai qui le regarde.
const laVue = async (monte: Monte): Promise<Piece> => {
  await vu(monte)
  const vue = tout((await monte.dessin.drawn()) as Piece).find(n => ['apercus', 'fiche'].includes(cleDe(n)))!
  expect(defauts(vue)).toEqual([])
  return vue
}

test('le crible voit ce qu’il doit voir', () => {
  const boite = (props: Record<string, unknown>, ...children: Piece[]): Piece => ({ type: 'Box', props, children })
  const bouton = (props: Record<string, unknown> = {}, ...children: Piece[]): Piece => ({ type: 'Button', props: { key: 'b', label: 'B', plain: true, ...props }, children })
  const plein = bouton({ variant: 'primary' })
  const colonne = (...x: Piece[]) => boite({ flexDirection: 'column' }, ...x)
  expect(defauts(boite({ key: 'x', height: 2 }, bouton()))).toEqual(['boutons écrasés : x'])
  expect(defauts(boite({ key: 'x' }, colonne(plein), colonne()))).toEqual(['boutons écrasés : x'])
  expect(defauts(boite({ minHeight: 1.4 }, colonne(plein)))).toEqual([])
  expect(defauts(bouton({ label: '' }, boite({})))).toEqual(['sans étiquette : b', 'rien de peint : b'])
  expect(defauts(bouton({}, boite({ borderStyle: 'round' }, boite({ position: 'absolute' }))))).toEqual(['refusé dans une carte : b'])
  expect(defauts(colonne(plein, plein))).toEqual(['clé en double : b', 'deux boutons pleins'])
})

// --- La grille ---

essai('la grille : huit livrables d’ici, le reste à la page suivante, et on revient au début', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, { registre: DIX })
  const une = await laVue(monte)
  expect(cartes(une)).toEqual([PAGE, ...sites.map(s => `ouvrir-vol:${s.nom}`)])
  expect(textes(une)).toContain('1/2')
  await appuyer(monte, 'page-apres')
  expect(cartes(await laVue(monte)).sort()).toEqual(['ouvrir-vol:Réservation', 'ouvrir-vol:Vieux site'])
  await appuyer(monte, 'page-apres')
  expect(cartes(await laVue(monte))).toHaveLength(8)
  await appuyer(monte, 'page-avant')
  expect(textes(await laVue(monte))).toContain('2/2')
  expect(monde.champ).toMatchObject({ texte: '', envois: 0 })
})

essai('rien d’une autre discussion n’entre dans « Ici »', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: DIX })
  const dit = JSON.stringify(await laVue(monte))
  expect(dit).toContain(marque('ballon'))
  for (const nom of ['Vitrine ardoise', 'Vitrine du couvreur', marque('vitrine')]) expect(dit.includes(nom)).toBe(false)
  expect(intrus(dit, 'demos')).toEqual([])
})

essai('les noms se raccourcissent ensemble ; l’étiquette et le survol gardent le nom entier', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: DIX })
  const vue = await laVue(monte)
  for (const nom of [...VILLES, 'Page de vente']) expect(textes(vue)).toContain(nom)
  expect(etiquettes(vue)['ouvrir-vol:Site Montgolfière Annecy']).toMatch(/^Site Montgolfière Annecy, /)
  expect(textes(vue, true)).toContain('Site Montgolfière Annecy')
})

essai('un filtre par état présent, son compte, et la grille qui suit', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: DIX })
  const vue = await laVue(monte)
  expect(ecartAuBord(vue, 'marginLeft', 'filtre-tout')).toBe(0)
  const filtres = Object.entries(etiquettes(vue)).filter(([cle]) => cle.startsWith('filtre-'))
  expect(filtres).toEqual([
    ['filtre-tout', 'Tout : 10 créations'],
    ['filtre-toi', 'À toi : 1 création'],
    ['filtre-en-cours', 'En cours : 7 créations'],
    ['filtre-developpe', 'Prêt : 1 création'],
    ['filtre-deploye', 'En ligne : 1 création'],
  ])
  await appuyer(monte, 'page-apres')
  await appuyer(monte, 'filtre-en-cours')
  expect(cartes(await laVue(monte))).toEqual(sites.map(s => `ouvrir-vol:${s.nom}`))
  await appuyer(monte, 'filtre-toi')
  expect(cartes(await laVue(monte))).toEqual(['ouvrir-vol:Réservation'])
  await appuyer(monte, 'filtre-tout')
  expect(cartes(await laVue(monte))).toHaveLength(8)
})

essai('en étroit : six par page, et les états de trop passent un à un', async ($, on) => {
  const long = avec(siens => siens.push(...sites, { nom: 'Épisode 1 : Apprendre à voler', etat: 'fait', lien: 'C:/projet vol/episode.mp4', apercu: 'C:/a/film.png', etatLe: ilYA(3500), maj: ilYA(3500) }))
  const { monte } = await ouvrir($, on, { registre: long }, ETROIT)
  const vue = await laVue(monte)
  expect(cartes(vue)).toHaveLength(6)
  expect(textes(vue)).toContain('1/2')
  // Quand la place manque, ce qui attend un regard passe d'abord.
  expect(filtresDe(vue)).toEqual(['filtre-tout', 'filtre-toi', 'filtre-developpe', 'filtres-suite'])
  await appuyer(monte, 'filtres-suite')
  const enCours = await laVue(monte)
  expect(cartes(enCours)).toEqual(sites.slice(0, 6).map(s => `ouvrir-vol:${s.nom}`))
  const vus = new Set(filtresDe(enCours))
  for (let i = 0; i < 3; i += 1) {
    await appuyer(monte, 'filtres-suite')
    for (const cle of filtresDe(await laVue(monte))) vus.add(cle)
  }
  for (const etat of ['toi', 'en-cours', 'developpe', 'deploye', 'fait']) expect([...vus]).toContain(`filtre-${etat}`)
})

// Deux images voisines gardent assez d'air pour que la note de l'une ne se lise pas avec la suivante ; l'arrondi ajoute au plus deux pixels.
for (const colonnes of [ETROIT, 60, 76, GRAND, 140])
  essai(`à ${colonnes} colonnes, les images remplissent la rangée sans déborder`, async ($, on) => {
    const { monte } = await ouvrir($, on, { registre: DIX }, colonnes)
    const images = dedans(tout(await laVue(monte)).find(n => cleDe(n) === 'rangee-0')!).map(n => Number(n.props?.width))
    const gouttiere = (largeurPleine(colonnes) - images.reduce((t, l) => t + l, 0) * PX_PAR_COLONNE) / (images.length - 1)
    expect([gouttiere >= 12, gouttiere < 17]).toEqual([true, true])
  })

essai('en portée projet : ceux d’ici d’abord, puis les voisins, avec leur discussion', async ($, on) => {
  const { monte } = await ouvrir($, on)
  await appuyer(monte, 'onglet-dossier')
  await appuyer(monte, 'montrer-grille')
  const vue = await laVue(monte)
  expect(cartes(vue).slice(0, 3).every(cle => cle.startsWith('ouvrir-vol:'))).toBe(true)
  expect(cartes(vue)[3]).toBe('ouvrir-vitrine:Vitrine ardoise')
  for (const dit of ['Ici', 'Vitrine du couvreur']) expect(textes(vue)).toContain(dit)
  expect(intrus(JSON.stringify(vue), 'demos')).toEqual([])
})

essai('rien au suivi, mais des images créées : elles se montrent et s’ouvrent', async ($, on) => {
  const neuve = contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger')
  const creation = { nom: 'affiche du soir', type: 'image', fichier: 'C:/projet vol/affiche.png', ts: MAINTENANT - 60_000, png: 'C:/a/affiche.png' }
  const { monde, monte } = await ouvrir($, on, { id: SESSIONS.neuve, contexte: { ...neuve, apercus: [creation, { ...creation, nom: 'affiche du matin', fichier: 'C:/projet vol/matin.png', png: 'C:/a/matin.png' }] } })
  const vue = await laVue(monte)
  expect(textes(vue)).toEqual(['Créé ici', 'Vitrine', 'Grille', 'Affiche du soir', 'Affiche du matin'])
  await appuyer(monte, 'creee-0')
  expect(monde.lances.join('\n')).toContain('affiche.png')
  expect(monde.champ.envois).toBe(0)
})

essai('un refusé quitte la grille, garde sa raison, et ne propose que d’être repris', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: REFUS })
  const vue = await laVue(monte)
  expect(cartes(vue)).toHaveLength(3)
  expect(textes(vue)).toContain('Refusées · 1')
  expect(ecartAuBord(vue, 'marginRight', 'filtre-refuse')).toBe(0)
  // Au survol, son nom et de quoi le reprendre.
  expect(textes(vue, true)).toContain('Affiche rose')
  expect(tout(vue, true).map(cleDe)).toContain('reprendre-0')
  await appuyer(monte, 'filtre-refuse')
  expect(cartes(await laVue(monte))).toEqual(['ouvrir-vol:Affiche rose'])
  await appuyer(monte, 'ouvrir-vol:Affiche rose')
  const fiche = await laVue(monte)
  for (const mot of ['Raison', 'Trop rose']) expect(textes(fiche)).toContain(mot)
  expect(boutons(fiche).map(cleDe).sort()).toEqual(['fiche-fermer', 'reprendre'])
})

essai('en étroit, les refusés rejoignent la liste des états et se reprennent de là', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: REFUS }, ETROIT)
  const vue = await laVue(monte)
  expect(filtresDe(vue)).toEqual(['filtre-tout', 'filtre-toi', 'filtre-developpe', 'filtre-deploye', 'filtres-suite'])
  expect(etiquettes(vue)['filtres-suite']).toBe('Autres états : Refusés')
  await appuyer(monte, 'filtres-suite')
  expect(cartes(await laVue(monte))).toEqual(['ouvrir-vol:Affiche rose'])
  await appuyer(monte, 'ouvrir-vol:Affiche rose')
  expect(boutons(await laVue(monte)).map(cleDe)).toContain('reprendre')
})

// --- La fiche ouverte ---

essai('la fiche dit l’état et ce qui est fait ; ses gestes déposent la bonne phrase, ou ouvrent la page', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, PAGE)
  const fiche = await laVue(monte)
  for (const mot of ['Page de vente', 'Fait', 'Prête à relire', 'Note']) expect(textes(fiche)).toContain(mot)
  expect(textes(fiche).some(t => t.startsWith('Prêt · '))).toBe(true)
  await appuyer(monte, 'geste')
  expect(monde.champ.texte).toBe("À corriger sur « Page de vente » (C:/projet vol/index.html) : \nNe touche à rien d'autre. Montre-moi le résultat sur ordinateur et sur téléphone.")
  monde.champ.texte = ''
  await appuyer(monte, 'fiche-noter')
  expect(monde.champ.texte).toBe('Fais évaluer « Page de vente » (« Site de vols en ballon ») par un regard indépendant : une note sur 10, ce qui tient, trois améliorations concrètes. Range la note au suivi avec « demande.mjs avis ».')
  for (const cle of ['ouvrir', 'fiche-image']) await appuyer(monte, cle)
  expect(monde.lances.filter(x => x.includes('file:///C:/projet%20vol/index.html'))).toHaveLength(2)
  expect(monde.champ.envois).toBe(0)
  await appuyer(monte, 'fiche-fermer')
  expect(cartes(await laVue(monte))).toHaveLength(3)
})

essai('plusieurs vues : on les fait défiler en boucle, et on corrige celle qu’on regarde', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, PAGE)
  expect(boutons(await laVue(monte)).map(cleDe).filter(cle => cle.startsWith('vue-'))).toEqual(['vue-0', 'vue-1'])
  await appuyer(monte, 'fiche-apres')
  expect(etiquettes(await laVue(monte))).toMatchObject({ geste: 'Corriger cette vue', 'vue-1': 'Téléphone' })
  await appuyer(monte, 'geste')
  expect(monde.champ.texte).toBe("À corriger sur « Page de vente », vue « Téléphone » (C:/projet vol/index.html) : \nNe touche à rien d'autre. Montre-moi cette vue avant et après.")
  monde.champ.texte = ''
  await appuyer(monte, 'fiche-apres')
  await appuyer(monte, 'geste')
  expect(monde.champ.texte).toContain('vue « Haut »')
  await appuyer(monte, 'fiche-avant')
  await laVue(monte)
  expect(monde.champ.envois).toBe(0)
})

essai('la note, son juge et ses pistes ; une version d’avant se regarde, se compare et se reprend', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, NOTEE)
  expect(etiquettes(await laVue(monte))[PAGE]).toBe('Page de vente, Prêt, 8,2 sur 10')
  await appuyer(monte, PAGE)
  const fiche = await laVue(monte)
  for (const mot of ['Mieux', 'Prix visibles sans défiler', "Une photo de l'équipe", 'Avant']) expect(textes(fiche)).toContain(mot)
  expect([textes(fiche).includes('8,2/10'), textes(fiche).some(t => t.startsWith('Astra'))]).toEqual([true, true])
  expect(etiquettes(fiche)).toMatchObject({ 'ameliorer-0': 'Améliorer : Prix visibles sans défiler', valider: 'Valider', geste: 'Corriger', refuser: 'Refuser' })
  // La plus récente d'abord ; son survol dit ce qui a changé depuis elle.
  await appuyer(monte, 'version-0')
  const avant = await laVue(monte)
  expect(textes(avant).some(t => t.startsWith("Version d'avant · jusqu'"))).toBe(true)
  expect(textes(avant)).toContain('Nouvelle image, nouvelle adresse, En cours → Prêt')
  expect(await existe(monte, 'ameliorer-0')).toBe(false)
  await appuyer(monte, 'reprendre-version')
  expect(monde.champ.texte).toMatch(/^Reprends la version d'avant de « Page de vente », celle qu'on voyait jusqu'.+ Elle vivait ici : https:\/\/avant\.vercel\.app Sa note : « Sans la réservation\. »\nGarde celle d'aujourd'hui de côté : ne supprime rien\./)
  await appuyer(monte, 'actuelle')
  expect(await existe(monte, 'ameliorer-0')).toBe(true)
  expect(monde.champ.envois).toBe(0)
})

essai('une seule vue et beaucoup à dire : l’image reste entière, au format des captures', async ($, on) => {
  const { monte } = await ouvrir($, on, { ...NOTEE, registre: avec(([page]) => Object.assign(page!, { vues: 1, versions: VERSIONS })) })
  await appuyer(monte, PAGE)
  const fiche = await laVue(monte)
  for (const mot of ['Mieux', 'Avant']) expect(textes(fiche)).toContain(mot)
  expect(formatDe(fiche)).toBe('320 × 200')
})

// Le même format quand la place manque ; ce qu'un clic vient de faire se dit au-dessus, et l'image lui cède sa hauteur.
for (const colonnes of [ETROIT, 60, 76])
  essai(`à ${colonnes} colonnes, l’image de la fiche reste entière`, async ($, on) => {
    const { monte } = await ouvrir($, on, NOTEE, colonnes)
    await appuyer(monte, PAGE)
    expect(formatDe(await laVue(monte))).toBe('224 × 140')
    await appuyer(monte, 'geste')
    expect(formatDe(await laVue(monte))).toBe('160 × 100')
  })

// L'idée entière quand elle tient, sinon jusqu'à un mot plein ; le reste au survol.
const IDEES = 'Ouverture et contenu refaits le 24/12, contrôlés sans défaut ; à regarder puis à rejuger à la reprise avec les trois photos de la terrasse'
const D_UN_SOUFFLE = 'Textes relus photos remplacées prix vérifiés adresses contrôlées formulaires essayés vitesse mesurée images allégées'
for (const [colonnes, note, lu] of [
  [GRAND, IDEES, /^Ouverture et contenu refaits le 24\/12, contrôlés sans défaut$/],
  [ETROIT, IDEES, /^Ouverture et contenu refaits le 24\/12, contrôlés sans défaut$/],
  [ETROIT, D_UN_SOUFFLE, /^Textes relus photos .*(?:adresses|contrôlées|formulaires|essayés|vitesse|mesurée|images)$/],
] as const)
  essai(`à ${colonnes} colonnes, ce qui est fait ne se coupe jamais au milieu d’un mot : ${note.slice(0, 12)}`, async ($, on) => {
    const { monte } = await ouvrir($, on, { registre: avec(([page]) => Object.assign(page!, { note })) }, colonnes)
    await appuyer(monte, PAGE)
    const fiche = await laVue(monte)
    expect(textes(fiche).some(dit => lu.test(dit))).toBe(true)
    expect(textes(fiche, true)).toContain(note)
  })

essai('sans image, la fiche tient debout ; elle ne demande une note que pour ce qui est prêt', async ($, on) => {
  const { monte } = await ouvrir($, on)
  await appuyer(monte, 'ouvrir-vol:Réservation')
  const fiche = await laVue(monte)
  for (const mot of ['À toi', 'Attend ton accord sur le prix', 'Pas encore']) expect(textes(fiche)).toContain(mot)
  expect(etiquettes(fiche)).toMatchObject({ geste: 'Dire oui', refuser: 'Refuser' })
  for (const cle of ['fiche-noter', 'fiche-image', 'fiche-apres', 'ouvrir']) expect(await existe(monte, cle)).toBe(false)
})

essai('la fiche en étroit : les vues se comptent, les versions restent pour le grand écran', async ($, on) => {
  const { monte } = await ouvrir($, on, NOTEE, ETROIT)
  await appuyer(monte, PAGE)
  const fiche = await laVue(monte)
  for (const mot of ['Page de vente', '1/2', 'Fait', 'Prix visibles sans défiler']) expect(textes(fiche)).toContain(mot)
  expect(textes(fiche).some(t => t.startsWith('8,2/10'))).toBe(true)
  for (const mot of ['Avant', "Une photo de l'équipe"]) expect(textes(fiche).includes(mot)).toBe(false)
  await appuyer(monte, 'fiche-apres')
  expect(textes(await laVue(monte))).toContain('2/2')
})
