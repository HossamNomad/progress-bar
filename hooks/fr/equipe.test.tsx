// La vue « Équipe » : qui a été lancé, ce qui lui a été demandé, ce qu'il a fait et rendu ; et les vues proposées quand elles ont quelque chose à montrer.
import { expect } from 'claude-code/testing'

import type { AgentVu, Equipe } from '../../types'
import { TAILLES, choisie, cleAgent, cleEquipe, colonnesDe, discussionsAEquipes, ditDe, enOrdre, estUnRefus, etapesDe, lireEquipes, ouEnEst, ouEnEstLeProjet, tailleDe } from './equipe-modele'
import { BASE, MAINTENANT, SESSIONS, aLEcran, app, appuyer, auSurvol, commander, contexte, essai, etapes, existe, imagesALEcran, intrus, marque, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'
import { heure } from './regle'

const [LARGE, ETROIT] = [88, 48]
const ilYa = (minutes: number) => MAINTENANT - minutes * 60_000

// --- Un café qui ouvre, et ses équipes ---

const agent = (id: string, nom: string, suite: Partial<AgentVu> = {}): AgentVu => ({
  id,
  nom,
  genre: 'general-purpose',
  phase: null,
  parent: null,
  etat: 'fini',
  debut: ilYa(40),
  fin: ilYa(30),
  touche: ilYa(30),
  mission: `Mission : ${nom.toLowerCase()}.`,
  actions: 12,
  dernieres: [{ quand: ilYa(33), texte: `Lit les notes de ${id}` }, { quand: ilYa(31), texte: `Écrit la page de ${id}`, fois: 3 }],
  obtenu: `Rendu de ${id}.`,
  note: null,
  raison: null,
  fichiers: [],
  vues: [],
  modele: null,
  jetons: 4000,
  complet: true,
  ...suite,
})
const equipe = (id: string, titre: string | null, agents: AgentVu[], suite: Partial<Equipe> = {}): Equipe => ({
  id,
  genre: 'envoi',
  titre,
  phases: [],
  etat: agents.some(a => a.etat === 'encours') ? 'encours' : 'fini',
  debut: Math.min(...agents.map(a => a.debut)),
  fin: agents.some(a => a.etat === 'encours') ? null : Math.max(...agents.map(a => a.fin ?? a.touche)),
  agents,
  ...suite,
})
const enCours = { etat: 'encours', fin: null, touche: MAINTENANT - 20_000, obtenu: null } as const

const MENU = equipe('menu', 'La carte du café', [
  agent('plats', 'Écrire les plats', { vues: [{ png: 'C:/a/plats.png', nom: 'Carte des plats', fichier: null, quand: ilYa(30) }] }),
  agent('prix', 'Vérifier les prix', { debut: ilYa(39), fin: ilYa(34) }),
  agent('photos', 'Choisir les photos', { debut: ilYa(38), fin: ilYa(25) }),
])
const SITE = equipe('site', 'Le site du café', [agent('page', "Construire l'accueil", { debut: ilYa(12), ...enCours }), agent('textes', 'Écrire les textes', { debut: ilYa(12), fin: ilYa(5) })])
const SEUL = equipe('seul', null, [agent('relire', 'Relire le contrat', { mission: 'Relis le contrat du local et dis ce qui engage le café plus de trois ans.', obtenu: 'Deux clauses à revoir : la durée et le loyer.' })])
const PHASES = [{ nom: 'Chercher', detail: 'Trois quartiers comparés' }, { nom: 'Juger', detail: null }, { nom: 'Décider', detail: null }]
const LOCAL = equipe(
  'local',
  'Trouver le local',
  [
    agent('centre', 'Regarder le centre', { phase: 'Chercher', debut: ilYa(60), fin: ilYa(50) }),
    agent('port', 'Regarder le port', { phase: 'Chercher', debut: ilYa(60), fin: ilYa(48) }),
    agent('juge', 'Comparer les deux', { phase: 'Juger', debut: ilYa(47), ...enCours }),
  ],
  { phases: PHASES },
)
const nombreux = (n: number) => equipe('foule', 'Appeler les fournisseurs', Array.from({ length: n }, (_, i) => agent(`f${i}`, `Fournisseur ${i + 1}`, { debut: ilYa(40 - i / 10) })))

const releve = (equipes: Equipe[], suite: object = {}) => JSON.stringify({ id: 'x', maj: MAINTENANT, dossiers: [], suite: false, plusAnciennes: 0, equipes, ...suite })
const DEPART = { [`${BASE}/affichages/defaut.json`]: '{"disposition":"equipe"}' }
const avec = (...equipes: Equipe[]): Cas => ({ fichiers: { ...DEPART, [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve(equipes) } })
const ouvrir = async ($: Moteur, on: Sur, cas: Cas, colonnes = LARGE): Promise<Monte> => monterBarre($, ouvrirMonde(on, cas), colonnes)

type Noeud = { type?: string; props?: Record<string, unknown>; children?: unknown }
const noeuds = (n: unknown): Noeud[] => (Array.isArray(n) ? n.flatMap(noeuds) : n && typeof n === 'object' ? [n as Noeud, ...noeuds((n as Noeud).children)] : [])
const clesDe = async (monte: Monte) => noeuds(await monte.dessin.drawn()).flatMap(n => (typeof n.props?.key === 'string' ? [n.props.key] : []))
const textes = (n: unknown): string[] => (typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(textes) : n && typeof n === 'object' ? textes((n as Noeud).children) : [])
// Ce qui s'écrit vraiment dans une ligne : l'étiquette d'un bouton redit le nom entier, même quand la ligne le coupe.
const dansLaLigne = async (monte: Monte, cle: string) => textes(noeuds(await monte.dessin.drawn()).filter(n => n.props?.key === cle).map(n => n.children)).join(' | ')
const icones = async (monte: Monte) => (await clesDe(monte)).filter(k => /^vue-(retour|liste|kanban|galerie|carte|equipe)$/.test(k))

// --- Le relevé, lu sans confiance ---

essai('un relevé abîmé ne casse rien : ce qui se lit reste, le reste s’ignore', async () => {
  expect(lireEquipes(null)).toBe(null)
  expect(lireEquipes('rien')).toBe(null)
  const lues = lireEquipes(JSON.parse(releve([MENU, { ...SITE, agents: [{ ...SITE.agents[0]!, id: 'pas un nom / sûr' }] }])))!
  expect(lues.equipes.map(x => x.id)).toEqual(['menu'])
  const [un] = lireEquipes({ id: 'x', maj: 1, equipes: [{ ...MENU, etat: 'autre', agents: [{ ...MENU.agents[0]!, etat: 'perdu', nom: 7, vues: 'non' }] }] })!.equipes
  expect([un!.etat, un!.agents[0]!.etat, un!.agents[0]!.nom, un!.agents[0]!.vues.length]).toEqual(['arrete', 'arrete', 'Agent', 0])
})

// --- Qui a attendu qui ---

essai('une étape ne vient après une autre que si elle l’a attendue', async () => {
  expect(colonnesDe(LOCAL).map(c => [c.phases.map(p => p.nom).join('+'), c.agents.length, c.estAVenir])).toEqual([['Chercher', 2, false], ['Juger', 1, false], ['Décider', 0, true]])
  const ensemble = { ...LOCAL, agents: LOCAL.agents.map(a => ({ ...a, debut: ilYa(60) })) }
  expect(colonnesDe(ensemble).map(c => c.agents.length)).toEqual([3, 0]) // partis ensemble : une seule colonne, et ce qui reste à venir
  expect(colonnesDe({ ...LOCAL, etat: 'fini' }).some(c => c.estAVenir)).toBe(false) // finie, plus rien n'est à venir
  const longue = { ...MENU, agents: Array.from({ length: 6 }, (_, i) => agent(`a${i}`, `Étape ${i}`, { phase: `p${i}`, debut: ilYa(60 - i * 10), fin: ilYa(55 - i * 10) })) }
  expect(colonnesDe(longue).length).toBe(1) // trop de colonnes ne se liraient plus
})

essai('de un à trente-quatre agents, tout tient dans la place, et ceux qu’il faut voir passent devant', async () => {
  for (let n = 1; n <= 34; n++) {
    const { taille, montres } = tailleDe(n, 230)
    const reste = montres < n ? 20 + taille.entre : 0
    expect(montres * taille.hauteur + (montres - 1) * taille.entre + reste <= 230).toBe(true)
  }
  expect(TAILLES.indexOf(tailleDe(3, 230).taille)).toBe(0)
  const foule = nombreux(20).agents.map((a, i) => (i === 17 ? { ...a, etat: 'echec' as const } : i === 12 ? { ...a, ...enCours } : a))
  expect(enOrdre(foule, 8).slice(0, 2).map(a => a.id)).toEqual(['f17', 'f12'])
  expect(enOrdre(foule, 20)[0]!.id).toBe('f0') // tous montrés : l'ordre de départ reste
})

essai('l’état d’une équipe se dit en deux mots justes', async () => {
  expect(ouEnEst(MENU, MAINTENANT)).toEqual({ mot: 'Tous finis', suite: 'en 15 min', ton: 'bien' })
  expect(ouEnEst(SITE, MAINTENANT).mot).toBe('1 en cours')
  expect(ouEnEst(SITE, MAINTENANT).suite).toBe('1 fini')
  const ratee = { ...MENU, agents: MENU.agents.map((a, i) => (i === 1 ? { ...a, etat: 'echec' as const } : a)) }
  expect([ouEnEst(ratee, MAINTENANT).mot, ouEnEst(ratee, MAINTENANT).ton]).toEqual(['1 en échec', 'mal'])
  const coupee = { ...MENU, agents: MENU.agents.map((a, i) => (i > 0 ? { ...a, etat: 'arrete' as const } : a)) }
  expect(ouEnEst(coupee, MAINTENANT).mot).toBe('2 arrêtés')
})

essai('celle qui travaille se montre d’abord ; un choix effacé n’en laisse pas une vide', async () => {
  expect(choisie([MENU, SITE], null, MAINTENANT).equipe!.id).toBe('site')
  expect(choisie([MENU, SITE], cleAgent(MENU, MENU.agents[0]!), MAINTENANT).agent!.id).toBe('plats')
  expect(choisie([MENU], 'equipe:disparue', MAINTENANT).equipe!.id).toBe('menu')
  expect(choisie([SEUL], null, MAINTENANT).agent!.id).toBe('relire') // un agent seul se montre tout de suite en grand
})

// --- À l'écran ---

essai('une équipe se lit d’un coup d’œil : d’où elle part, qui en est, ce que chacun a rendu', async ($, on) => {
  const monte = await ouvrir($, on, avec(MENU))
  const mots = await vu(monte)
  for (const x of ['La carte du café', 'Cette discussion', 'Tous finis', 'Écrire les plats', 'Rendu de plats.', 'Vérifier les prix', 'Choisir les photos']) expect(mots).toContain(x)
  for (const a of MENU.agents) expect(await existe(monte, `agent-${a.id}`)).toBe(true)
  expect(await imagesALEcran(monte)).toContain(marque('plats'))
  expect(intrus(await vu(monte), 'demos')).toEqual([])
})

essai('un clic sur un agent montre sa mission, ce qu’il a fait et ce qu’il a rendu ; un autre ramène à l’équipe', async ($, on) => {
  const monte = await ouvrir($, on, avec(MENU))
  await appuyer(monte, 'agent-plats')
  const mots = (await aLEcran(monte)).join(' | ')
  for (const x of ['Mission', 'écrire les plats.', 'Fait', 'Lit les notes de plats', 'Écrit la page de plats', 'Obtenu', 'Rendu de plats.', "Toute l'équipe"]) expect(mots).toContain(x)
  expect(mots).not.toContain('Vérifier les prix')
  await appuyer(monte, 'equipe-toute')
  expect((await aLEcran(monte)).join(' | ')).toContain('Vérifier les prix')
})

essai('un agent seul s’ouvre en grand, sans équipe à retrouver', async ($, on) => {
  const monte = await ouvrir($, on, avec(SEUL))
  const mots = (await aLEcran(monte)).join(' | ')
  for (const x of ['Relire le contrat', 'Mission', 'plus de trois ans', 'Obtenu', 'Deux clauses à revoir']) expect(mots).toContain(x)
  expect(mots).not.toContain("Toute l'équipe")
})

essai('au travail, on voit le dernier geste, et depuis quand', async ($, on) => {
  const monte = await ouvrir($, on, avec(SITE))
  const mots = await vu(monte)
  for (const x of ['Le site du café', 'depuis 12 min', '1 en cours', 'Écrit la page de page']) expect(mots).toContain(x)
  await appuyer(monte, 'agent-page')
  expect((await aLEcran(monte)).join(' | ')).toContain('En cours')
})

essai('les étapes qui se sont attendues se suivent, et ce qui vient se montre pâle', async ($, on) => {
  const monte = await ouvrir($, on, avec(LOCAL))
  const mots = await aLEcran(monte)
  const places = ['Chercher', 'Juger', 'Décider'].map(x => mots.findIndex(m => m.startsWith(x)))
  expect(places.every((p, i) => p >= 0 && (i === 0 || p > places[i - 1]!))).toBe(true)
  expect(mots.join(' | ')).toContain('À venir')
})

essai('dans une colonne étroite, un nom long passe à la ligne au lieu de se couper, et l’aperçu reste', async ($, on) => {
  const nom = 'Comparer avec trois cafés du quartier'
  const plan = { png: 'C:/a/port.png', nom: 'Plan du port', fichier: null, quand: ilYa(48) }
  const monte = await ouvrir($, on, avec({ ...LOCAL, agents: LOCAL.agents.map(a => (a.id === 'juge' ? { ...a, nom } : a.id === 'port' ? { ...a, vues: [plan] } : a)) }))
  expect(await dansLaLigne(monte, 'agent-juge')).toContain(nom)
  expect(await dansLaLigne(monte, 'agent-port')).toContain('Regarder le port')
  expect(await imagesALEcran(monte)).toContain(marque('port'))
})

essai('un échec dit pourquoi : sur sa ligne, au survol, et ouvert en grand', async ($, on) => {
  const ratee = { ...MENU, agents: MENU.agents.map((a, i) => (i === 1 ? { ...a, etat: 'echec' as const, obtenu: null, raison: 'Connexion coupée' } : a)) }
  const monte = await ouvrir($, on, avec(ratee))
  expect(await dansLaLigne(monte, 'agent-prix')).toContain('En échec · Connexion coupée')
  expect((await auSurvol(monte, 'zone-agent-prix')).join(' ')).toContain('Connexion coupée')
  await appuyer(monte, 'agent-prix')
  expect((await aLEcran(monte)).join(' | ')).toContain('En échec · Connexion coupée')
})

for (const [mot, colonnes] of [['large', LARGE], ['étroit', ETROIT]] as const)
  essai(`ouvert en grand, le nom de l’agent garde sa ligne quand le reste est long, en ${mot}`, async ($, on) => {
    const nom = colonnes === LARGE ? 'Brancher la réservation avec le téléphone du café et la caisse' : 'Brancher la réservation'
    const monte = await ouvrir($, on, avec({ ...MENU, agents: MENU.agents.map((a, i) => (i === 1 ? { ...a, nom, etat: 'echec' as const, obtenu: null, raison: 'Connexion coupée' } : a)) }), colonnes)
    await appuyer(monte, 'agent-prix')
    const rangees = noeuds(await monte.dessin.drawn()).map(n => textes(n).join(' | ')).filter(x => x.includes(nom) && x.includes("Toute l'équipe"))
    const sienne = rangees.sort((a, b) => a.length - b.length)[0] ?? ''
    expect(sienne).toContain(nom)
    expect(sienne).not.toContain('Connexion coupée')
    expect((await aLEcran(monte)).join(' | ')).toContain('Connexion coupée')
  })

essai('un échec se dit en toutes lettres', async ($, on) => {
  const ratee = { ...MENU, agents: MENU.agents.map((a, i) => (i === 1 ? { ...a, etat: 'echec' as const, obtenu: 'Le tableau des prix est introuvable.' } : a)) }
  const mots = await vu(await ouvrir($, on, avec(ratee)))
  expect(mots).toContain('1 en échec')
  expect(mots).toContain('En échec · Le tableau des prix est introuvable.')
})

essai('sans aperçu, aucune case vide ne tient sa place', async ($, on) => {
  const monte = await ouvrir($, on, avec({ ...MENU, agents: MENU.agents.map(a => ({ ...a, vues: [] })) }))
  expect((await clesDe(monte)).filter(k => /vue-(plats|prix|photos)/.test(k))).toEqual([])
  expect(await imagesALEcran(monte)).not.toContain(marque('plats'))
})

essai('ce qui se coupe sur la ligne se lit en entier au survol', async ($, on) => {
  const long = 'Les trois quartiers ont été comparés rue par rue, avec le passage du matin, celui du soir, les loyers demandés, les travaux à prévoir et les voisins déjà installés.'
  const monte = await ouvrir($, on, avec({ ...MENU, agents: MENU.agents.map((a, i) => (i === 0 ? { ...a, obtenu: long } : a)) }))
  expect((await auSurvol(monte, 'zone-agent-plats')).join(' ')).toContain('les voisins déjà installés')
  await appuyer(monte, 'agent-plats')
  const [ecran, survol] = [(await aLEcran(monte)).join(' '), (await auSurvol(monte, 'zone-Obtenu-plats')).join(' ')]
  expect(ecran.includes('les voisins déjà installés') || survol.includes('les voisins déjà installés')).toBe(true)
})

essai('une foule se replie, et le reste se lit au survol', async ($, on) => {
  const monte = await ouvrir($, on, avec(nombreux(30)))
  const montres = (await clesDe(monte)).filter(k => /^agent-f\d+$/.test(k))
  expect(montres.length > 5 && montres.length < 30).toBe(true)
  const reste = (await clesDe(monte)).find(k => k.startsWith('reste-'))!
  expect((await aLEcran(monte, reste)).join(' ')).toContain(String(30 - montres.length))
  const suite = (await auSurvol(monte, reste)).join(' ')
  expect(suite).toContain(`Fournisseur ${montres.length + 1}`)
  expect(suite).toContain('de plus')
})

essai('plusieurs équipes : un clic passe de l’une à l’autre, la vue entière les empile toutes', async ($, on) => {
  const monte = await ouvrir($, on, avec(MENU, LOCAL, SEUL))
  expect((await aLEcran(monte)).join(' | ')).toContain('Trouver le local')
  await appuyer(monte, 'equipe:menu')
  expect((await aLEcran(monte)).join(' | ')).toContain('Écrire les plats')
  await commander($, 'détail')
  await monte.monde.horloge.advance(700)
  const entiere = await monterBarre($, monte.monde, LARGE)
  const mots = (await aLEcran(entiere)).join(' | ')
  for (const x of ['La carte du café', 'Trouver le local', 'Relire le contrat']) expect(mots).toContain(x)
  const boutons = noeuds(await entiere.dessin.drawn()).filter(n => n.type === 'Button').map(n => n.props?.key)
  expect(boutons.length).toBe(new Set(boutons).size)
})

essai('en étroit, tout reste lisible et touchable', async ($, on) => {
  const monte = await ouvrir($, on, avec(MENU), ETROIT)
  const mots = (await aLEcran(monte)).join(' | ')
  for (const x of ['La carte du café', 'Écrire les plats', 'Choisir les photos']) expect(mots).toContain(x)
  await appuyer(monte, 'agent-prix')
  expect((await aLEcran(monte)).join(' | ')).toContain('Mission')
})

// --- Le projet entier ---

const VITRINE = app(SESSIONS.vitrine)
const auProjet = (voisine: Equipe[] | null): Cas => ({
  fichiers: {
    ...DEPART,
    [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([MENU]),
    ...(voisine ? { [`${BASE}/equipes/voisines/${SESSIONS.vitrine}.json`]: releve(voisine) } : {}),
  },
})

essai('dans le projet, celles qui travaillent passent devant', async () => {
  const [ici, autre] = [{ cle: 'ici', app: null, nom: 'Ici', estIci: true, equipes: [MENU] }, { cle: 'b', app: 'local_b', nom: 'Autre', estIci: false, equipes: [SITE] }]
  expect(discussionsAEquipes([ici, autre, { ...autre, cle: 'c', equipes: [] }]).map(v => v.cle)).toEqual(['b', 'ici'])
  expect(ouEnEstLeProjet([ici, autre]).mot).toBe('1 au travail')
  expect(ouEnEstLeProjet([ici]).mot).toBe('Au repos')
})

essai('les agents des autres discussions ne se cherchent que quand on regarde le projet', async ($, on) => {
  const monte = await ouvrir($, on, auProjet([SITE]))
  await monte.monde.horloge.advance(130_000)
  expect(monte.monde.releves.some(x => x.includes('voisines'))).toBe(false)
  await appuyer(monte, 'onglet-dossier')
  await monte.monde.horloge.advance(5_000)
  expect(monte.monde.releves.filter(x => x.includes('voisines')).length > 0).toBe(true)
  const avant = monte.monde.releves.filter(x => x.includes('voisines')).length
  await monte.monde.horloge.advance(20_000)
  expect(monte.monde.releves.filter(x => x.includes('voisines')).length - avant <= 1).toBe(true)
})

essai('dans le projet, chaque discussion a sa ligne, et un clic y mène sans rien écrire', async ($, on) => {
  const monte = await ouvrir($, on, auProjet([SITE]))
  await appuyer(monte, 'onglet-dossier')
  await monte.monde.horloge.advance(5_000)
  const dessin = await vu(monte)
  for (const mot of ['1 au travail', '5 agents', 'Vitrine du couvreur']) expect(dessin).toContain(mot)
  expect(await existe(monte, 'discussion-ici')).toBe(true)
  await appuyer(monte, `discussion-${VITRINE}`)
  expect(monte.monde.lances.filter(l => l.endsWith(`claude://claude.ai/epitaxy/${VITRINE}`))).toHaveLength(1)
  expect(monte.monde.champ).toMatchObject({ texte: '', envois: 0 })
})

// --- Quand le relevé se refait ---

const rendre = ($: Moteur, agentId = 'plats') => $.turn.complete({ answer: 'Fini.', durationMs: 1_000, isAborted: false, turnId: 't9', reason: 'answer', agentId } as never)

essai('un agent qui rend son travail relance le relevé aussitôt ; au repos, rien ne se relit', async ($, on) => {
  const monte = await ouvrir($, on, avec(MENU))
  await monte.monde.horloge.advance(5_000)
  const avant = monte.monde.releves.length
  await monte.monde.horloge.advance(60_000)
  expect(monte.monde.releves).toHaveLength(avant)
  await rendre($)
  await monte.monde.horloge.advance(2_000)
  expect(monte.monde.releves).toHaveLength(avant + 1)
})

// --- Une vue ne se propose que si elle a quelque chose à montrer ---

const vide = (): Cas => ({ registre: { demandes: [] }, commun: null as never, fichiers: {} })

essai('une conversation qui n’a rien fait encore n’a que son tableau, sans rangée d’icônes', async ($, on) => {
  const monte = await ouvrir($, on, vide())
  expect(await icones(monte)).toEqual([])
})

essai('chaque icône mène à quelque chose ; la vue Équipe n’apparaît qu’avec des agents', async ($, on) => {
  const sans = await ouvrir($, on, {})
  const proposees = await icones(sans)
  expect(proposees).toContain('vue-retour')
  expect(proposees).toContain('vue-liste')
  expect(proposees).not.toContain('vue-equipe')
})

essai('avec des agents, l’icône est là, et elle ouvre la vue', async ($, on) => {
  const monte = await ouvrir($, on, { fichiers: { [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([MENU]) } })
  expect(await icones(monte)).toContain('vue-equipe')
  await appuyer(monte, 'vue-equipe')
  expect((await aLEcran(monte)).join(' | ')).toContain('Écrire les plats')
})

essai('une équipe au travail se voit depuis les autres vues : l’icône prend son bleu, le survol compte les agents', async ($, on) => {
  const monte = await ouvrir($, on, { fichiers: { [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([SITE, MENU]) } })
  expect(await auSurvol(monte, 'zone-vue-equipe')).toEqual(['Équipe · 1 agent au travail'])
})

essai('une équipe qui a fini ne réclame rien : l’icône reste sobre', async ($, on) => {
  const monte = await ouvrir($, on, { fichiers: { [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([MENU]) } })
  expect(await auSurvol(monte, 'zone-vue-equipe')).toEqual(['Équipe'])
})

essai('choisie mais vide, la vue laisse la place au tableau, et revient dès qu’il y a de quoi', async ($, on) => {
  let equipes: Equipe[] = []
  const monte = await ouvrir($, on, { fichiers: { ...DEPART }, programmes: mots => (mots.includes('equipe') ? releve(equipes) : null) })
  expect([await existe(monte, 'agent-plats'), await existe(monte, 'vue-equipe')]).toEqual([false, false])
  equipes = [MENU]
  await rendre($)
  await monte.monde.horloge.advance(2_000)
  expect([await existe(monte, 'agent-plats'), await existe(monte, 'vue-equipe')]).toEqual([true, true])
})

essai('le menu nomme les vues qui n’ont rien encore à montrer', async ($, on) => {
  expect(await vu(await ouvrir($, on, {}))).toContain('Rien encore à montrer : Équipe')
})

essai('des cartes toutes au même stade ne font pas un kanban', async ($, on) => {
  const r = registre()
  const pareilles = { demandes: [{ ...r.demandes[0]!, etapes: etapes('Un').map(e => ({ ...e, pct: 0 })), projets: [] }] }
  const monte = await ouvrir($, on, { registre: pareilles })
  const proposees = await icones(monte)
  expect(proposees).toContain('vue-liste')
  expect(proposees).not.toContain('vue-kanban')
})

// --- Vu sur les vraies conversations, le 31/12/2026 ---

essai('une étape déjà dite par le nom de l’agent ne se répète pas dessous', async ($, on) => {
  const rejuger = equipe('rejuger', 'Le nouveau texte', [
    agent('un', 'Rejuger : la carte', { phase: 'Rejuger', debut: ilYa(20), ...enCours }),
    agent('deux', 'Vérifier les prix', { phase: 'Rejuger', debut: ilYa(20), ...enCours }),
  ])
  const monte = await ouvrir($, on, { fichiers: { ...DEPART, [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([rejuger]) } })
  expect((await dansLaLigne(monte, 'agent-un')).match(/Rejuger/g)).toHaveLength(1)
})

// --- L'en-tête : le nom de la discussion d'abord ---

const NOM_LONG = "Préparer l'ouverture du café et trouver les fournisseurs du quartier"
const TOUTES_LES_VUES: Cas = {
  contexte: contexte(SESSIONS.ballon, NOM_LONG, 'demos'),
  fichiers: {
    [`${BASE}/equipes/${SESSIONS.ballon}.json`]: releve([MENU]),
    [`${BASE}/conso.json`]: JSON.stringify({ maj: MAINTENANT, semaine: 40, parPourcent: 10, sessions: { [SESSIONS.ballon]: { usd: 87, jour: [], app: app(SESSIONS.ballon) } } }),
    [`${BASE}/familles.json`]: JSON.stringify({ maj: MAINTENANT, rameaux: [{ app: app(SESSIONS.ballon), titre: NOM_LONG, parent: null, rapport: '', vu: MAINTENANT, estArchivee: false }, { app: 'local_00000000-0000-4000-8000-000000000001', titre: 'Page des tarifs', parent: app(SESSIONS.ballon), rapport: '', vu: MAINTENANT, estArchivee: false }] }),
  },
}
const nomAffiche = async (monte: Monte) => (await dansLaLigne(monte, 'onglet-ici')).split(' | ')[0]!

essai('six vues, un prix et un crédit : le nom de la discussion garde ses mots', async ($, on) => {
  const monte = await ouvrir($, on, TOUTES_LES_VUES)
  expect(await icones(monte)).toHaveLength(6)
  const nom = await nomAffiche(monte)
  expect(NOM_LONG.startsWith(nom)).toBe(true)
  expect(nom.length).toBeGreaterThanOrEqual(18)
  // Le prix cède sa place avant lui.
  expect(await dansLaLigne(monte, 'entete')).not.toContain('87 $')
})

essai('à l’étroit, le nom reste, et les vues qui ne tiennent pas passent dans le menu, où elles s’ouvrent', async ($, on) => {
  const monte = await ouvrir($, on, TOUTES_LES_VUES, 48)
  expect((await nomAffiche(monte)).length).toBeGreaterThan(5)
  // Rangées ou non, les six vues gardent chacune une seule clé.
  expect([...new Set(await icones(monte))]).toHaveLength(6)
  expect(await icones(monte)).toHaveLength(6)
  await appuyer(monte, 'vue-equipe')
  expect((await aLEcran(monte)).join(' | ')).toContain('Écrire les plats')
})

// --- Ce que la relecture a trouvé ---

const couleursDe = async (monte: Monte, mot: string) =>
  noeuds(await monte.dessin.drawn()).filter(n => typeof n.props?.color === 'string' && textes(n.children).join('').includes(mot)).map(n => n.props?.color)

essai('« Fait » sous une coche verte ne dit rien : la ligne dit son dernier geste', async () => {
  expect(ditDe(agent('page', 'Écrire', { obtenu: 'Fait.' }))).toBe('Écrit la page de page')
  expect(ditDe(agent('page', 'Écrire', { obtenu: 'Fait en trois versions' }))).toBe('Fait en trois versions')
})

essai('un verdict négatif se voit : en rouge sur sa ligne et ouvert en grand, sans passer pour un échec', async ($, on) => {
  for (const x of ['À corriger : deux prix manquent', 'Pas encore montrable', 'Refusée : trop chargée', 'BLOQUANT, le lien est mort']) expect([x, estUnRefus(agent('a', 'Juger', { obtenu: x }))]).toEqual([x, true])
  for (const x of ['Montrable', 'Refusait hier, accepte ce matin', 'Mélangeur commandé', null]) expect([x, estUnRefus(agent('a', 'Juger', { obtenu: x }))]).toEqual([x, false])
  const monte = await ouvrir($, on, avec(equipe('juges', 'Relire la carte', [agent('oeil', 'Relire les prix', { obtenu: 'À corriger : deux prix manquent' }), agent('mots', 'Relire les mots', { obtenu: 'Rien à redire' })])))
  expect([...new Set(await couleursDe(monte, 'À corriger'))]).toEqual(['error'])
  expect((await couleursDe(monte, 'Rien à redire')).includes('error')).toBe(false)
  expect(await dansLaLigne(monte, 'agent-oeil')).not.toContain('En échec')
  await appuyer(monte, 'agent-oeil')
  expect([...new Set(await couleursDe(monte, 'À corriger'))]).toEqual(['error'])
})

essai('un agent parti seul après coup ne cache pas l’équipe du même jour', async () => {
  const lointaine = equipe('hier', 'La carte d’hier', MENU.agents.map(a => ({ ...a, debut: ilYa(3000), fin: ilYa(2900), touche: ilYa(2900) })))
  expect(choisie([SEUL, MENU], null, MAINTENANT).equipe!.id).toBe('menu')
  expect(choisie([SEUL, lointaine], null, MAINTENANT).equipe!.id).toBe('seul') // deux jours plus tard, c'est lui le sujet
  expect(choisie([SEUL, lointaine], null, MAINTENANT + 3 * 24 * 3600_000).equipe!.id).toBe('hier') // laissée depuis trois jours, elle se rouvre sur son équipe
  expect(choisie([SEUL, MENU], cleEquipe(SEUL), MAINTENANT).equipe!.id).toBe('seul')
  const auTravail = equipe('releve', null, [agent('releve', 'Relever les prix', { debut: ilYa(3), ...enCours })])
  expect(choisie([auTravail, MENU], null, MAINTENANT).equipe!.id).toBe('releve')
})

essai('ouvert en grand, une heure ne s’écrit qu’une fois par groupe de gestes', async ($, on) => {
  const dernieres = [33, 33, 33, 31].map((m, i) => ({ quand: ilYa(m), texte: `Relève le prix ${i + 1}` }))
  const monte = await ouvrir($, on, avec(equipe('seul', null, [agent('prix', 'Relever les prix', { dernieres })])))
  const mots = await aLEcran(monte)
  for (const i of [1, 2, 3, 4]) expect(mots).toContain(`Relève le prix ${i}`)
  expect(mots.filter(m => m === heure(ilYa(33)))).toHaveLength(1)
  expect(mots.filter(m => m === heure(ilYa(31)))).toHaveLength(1)
})

essai('en étroit, chaque étape garde son nom et ce qui vient se nomme', async ($, on) => {
  const monte = await ouvrir($, on, avec(LOCAL), ETROIT)
  const mots = await aLEcran(monte)
  const places = ['Chercher · ', 'Regarder le centre', 'Juger · ', 'Comparer les deux', 'Décider · à venir'].map(x => mots.findIndex(m => m.startsWith(x)))
  expect(places.includes(-1)).toBe(false)
  expect(places).toEqual([...places].sort((a, b) => a - b))
})

essai('plus de quatre étapes : elles se suivent de haut en bas, sans perdre celles qui viennent', async ($, on) => {
  const noms = ['Chercher', 'Visiter', 'Comparer', 'Négocier', 'Signer']
  const longue = equipe('bail', 'Trouver le local', noms.slice(0, 3).map((phase, i) => agent(`b${i}`, `Local ${i + 1}`, { phase, debut: ilYa(60 - i * 15), fin: i < 2 ? ilYa(50 - i * 15) : null, touche: ilYa(1), ...(i === 2 ? enCours : {}) })), { phases: noms.map(nom => ({ nom, detail: null })) })
  expect([etapesDe(longue).length, colonnesDe(longue).length]).toEqual([5, 1])
  const mots = await aLEcran(await ouvrir($, on, avec(longue)))
  for (const x of ['Chercher · ', 'Visiter · ', 'Comparer · ', 'Négocier et Signer · à venir']) expect(mots.some(m => m.startsWith(x))).toBe(true)
})

const DIX = Array.from({ length: 10 }, (_, i) => equipe(`e${i}`, `Équipe ${i + 1}`, MENU.agents.map(a => ({ ...a, id: `${a.id}-${i}` }))))
for (const [mot, equipes, attendu] of [['deux', [MENU, LOCAL], /^Équipes$/], ['dix', DIX, /^\+ \d+ équipes?$/], ['une seule', [MENU], null]] as [string, Equipe[], RegExp | null][])
  essai(`un mot dit ce que sont les points de l’en-tête : ${mot}`, async ($, on) => {
    const mots = await aLEcran(await ouvrir($, on, avec(...equipes)))
    expect(mots.filter(m => /^(?:Équipes|\+ \d+ équipes?)$/.test(m))).toHaveLength(attendu ? 1 : 0)
    if (attendu) expect(mots.some(m => attendu.test(m))).toBe(true)
  })

essai('dans le projet, une ligne compte les agents de toutes ses équipes, comme le total', async ($, on) => {
  const monte = await ouvrir($, on, auProjet([SITE, MENU]))
  await appuyer(monte, 'onglet-dossier')
  await monte.monde.horloge.advance(5_000)
  expect(await dansLaLigne(monte, `discussion-${VITRINE}`)).toContain('5 agents')
  expect(await dansLaLigne(monte, 'discussion-ici')).toContain('3 agents')
  expect(await vu(monte)).toContain('8 agents')
})

for (const [mot, programmes] of [['répond', () => null], ['échoue', () => { throw new Error('trop long') }]] as [string, Cas['programmes']][])
  essai(`tant que les autres discussions se lisent, la vue choisie reste et le dit ; quand la lecture ${mot}, plus d’attente`, async ($, on) => {
    const monte = await ouvrir($, on, { fichiers: { ...DEPART }, programmes })
    await appuyer(monte, 'onglet-dossier')
    expect(await vu(monte)).toContain('Je lis aussi les autres discussions')
    await monte.monde.horloge.advance(5_000)
    expect(await vu(monte)).not.toContain('Je lis aussi')
    expect(await existe(monte, 'vue-equipe')).toBe(false)
  })
