// Le nom de la conversation : ce qu'il dit, et quand il se pose. L'application est imitée : aucun vrai titre n'est touché.
import type { EngineInterface as Dollar } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import type { Demande, PlanVu, Projet } from '../../types'
import { BASE, SESSIONS, app, essai, monterBarre, ouvrirMonde } from './monde'
import type { Cas, Sur } from './monde'
import { nomDe, nommerIci, pourLeNom } from './noms'

const etapes = (...noms: string[]) => noms.map(nom => ({ nom: nom.replace('*', ''), fait: nom.endsWith('*') }))
const demande = (titre: string, suite: Partial<Demande> = {}): Demande => ({ id: titre, titre, session: null, front: null, statut: 'en cours', ...suite })
const plan = (...noms: string[]): PlanVu => ({ etapes: noms.map(nom => ({ nom: nom.replace(/[*>]/, ''), etat: nom.endsWith('*') ? 'fait' : nom.endsWith('>') ? 'en-cours' : 'a-faire' })) })
const nom = (tete: Demande | null, p: PlanVu | null = null) => nomDe({ tete, plan: p })

// --- Ce qu'il dit ---

test('le nom dit le sujet, où on en est et ce qui se fait', () => {
  expect(nom(demande('Refonte du site vitrine', { etapes: etapes('Plan*', 'Textes*', 'Photos', 'En ligne') }))).toBe('Refonte du site vitrine · 3/4 · Photos')
  expect(nom(demande('Refonte du site vitrine', { etapes: etapes('Plan', 'Textes') }))).toBe('Refonte du site vitrine · 1/2 · Plan')
  // Une étape sautée : on compte celles qui sont faites, on nomme celle qui attend, comme la barre.
  expect(nom(demande('Refonte du site vitrine', { etapes: etapes('Plan*', 'Textes', 'Photos*', 'En ligne') }))).toBe('Refonte du site vitrine · 3/4 · Textes')
})

test('un titre s’arrête à sa première respiration, sauf si elle vient trop tôt', () => {
  const attendus: [string, string][] = [
    ['Vitrine du boulanger : page, photos et mise en ligne', 'Vitrine du boulanger'],
    ['Contrat de location, annexes et relance', 'Contrat de location'],
    ['Carnet d’adresses (clients et amis)', 'Carnet d’adresses'],
    ['Affiche du marché – version d’hiver', 'Affiche du marché'],
    ['Cash : nouvelles pistes', 'Cash : nouvelles pistes'],
    ['Loyer : 1 200 €', 'Loyer : 1 200 €'],
    ['**Réserver** le train.', 'Réserver le train'],
    ['Bouton « Mettre à jour »', 'Bouton « Mettre à jour »'],
    ['Retrouver la recette de la tarte aux pommes', 'Retrouver la recette'],
    ['Regarder et trier toutes les photos', 'Regarder et trier'],
    ['Le bouton « Mettre à jour maintenant »', 'Le bouton Mettre à jour'],
    ['Anticonstitutionnellementissimement', 'Anticonstitutionnellementissim'],
  ]
  for (const [titre, court] of attendus) expect(nom(demande(titre))).toBe(`${court} · 0 %`)
})

test('il tient en soixante caractères, en mots entiers, sans rien laisser en suspens', () => {
  const longue = 'Comparer les trois devis reçus avec le notaire, puis répondre à chacun des artisans avant vendredi.'
  const titre = 'Préparer la vente de la maison de campagne et le déménagement des parents'
  for (let faites = 0; faites < 12; faites++) {
    const d = demande(titre, { etapes: Array.from({ length: 12 }, (_, i) => ({ nom: longue.slice(i * 3), fait: i < faites })) })
    const dit = nom(d) ?? ''
    expect(dit.length <= 60).toBe(true)
    expect(dit.startsWith(`Préparer la vente de la maison · ${faites + 1}/12`)).toBe(true)
    expect(/[\s.…,;:(«–-]$| (?:le|la|les|de|des|du|et|avec|à)$/.test(dit)).toBe(false)
    const mots = `${titre} ${longue.slice(faites * 3)}`.split(/[\s,.]+/)
    for (const mot of dit.replace(/ · /g, ' ').split(' ')) expect(mots.includes(mot) || mot === `${faites + 1}/12`).toBe(true)
  }
  // Une étape trop longue s'arrête à sa dernière respiration ; un mot qui ne tient pas ne s'affiche pas en morceaux.
  expect(nom(demande('Refonte du site vitrine', { etapes: etapes('Relire les textes, puis les envoyer au client') }))).toBe('Refonte du site vitrine · 1/1 · Relire les textes')
  expect(nom(demande('Refonte du site vitrine', { etapes: etapes('Anticonstitutionnellementissimement') }))).toBe('Refonte du site vitrine · 1/1')
})

test('sans étapes, il suit la liste de tâches, puis le livrable qui reste', () => {
  const projets: Projet[] = [
    { nom: 'Vieille page', etat: 'deploye' },
    { nom: 'Affiche', etat: 'developpe' },
    { nom: 'Dépliant', etat: 'en-cours', pct: 40 },
  ]
  const d = demande('Campagne de printemps', { projets })
  expect(nom(d, plan('Lire*', 'Écrire>', 'Relire'))).toBe('Campagne de printemps · 2/3 · Écrire')
  expect(nom(d, plan('Lire*', 'Écrire*'))).toBe('Campagne de printemps · 69 % · Dépliant')
  expect(nom(d)).toBe('Campagne de printemps · 69 % · Dépliant')
  // Les étapes de la demande passent avant la liste de tâches, qui change à chaque tour.
  expect(nom({ ...d, etapes: etapes('Budget*', 'Tournée') }, plan('Lire>'))).toBe('Campagne de printemps · 2/2 · Tournée')
  // Toutes ses étapes sont faites, un livrable reste : c'est lui qu'on nomme.
  expect(nom({ ...d, etapes: etapes('Budget*') }, plan('Lire>'))).toBe('Campagne de printemps · 77 % · Dépliant')
})

test('un livrable refusé ne donne jamais son nom à la conversation', () => {
  const refuse: Projet = { nom: 'Logo rose', etat: 'refuse' }
  expect((nom(demande('Campagne de printemps', { pct: 50, projets: [refuse, { nom: 'Affiche', etat: 'a-faire' }] })) ?? '').endsWith('· Affiche')).toBe(true)
  expect((nom(demande('Campagne de printemps', { pct: 50, projets: [refuse] })) ?? '').includes('Logo')).toBe(false)
})

test('rien à nommer : pas de demande, une demande arrêtée, un titre vide', () => {
  expect(nom(null)).toBe(null)
  expect(nom(null, plan('Lire>'))).toBe(null)
  expect(nom(demande('Refonte du site vitrine', { statut: 'arrete' }))).toBe(null)
  expect(nom(demande('Refonte du site vitrine', { note: 'ABANDONNÉE : plus de budget' }))).toBe(null)
  expect(nom(demande('  '))).toBe(null)
})

test('la demande de tête est celle de la barre ; tout fini, le nom dit « fini »', () => {
  const vieille = demande('Ranger le garage', { maj: '2026-12-20T08:00:00Z', etapes: etapes('Trier') })
  const recente = demande('Peindre la chambre', { maj: '2026-12-22T08:00:00Z', etapes: etapes('Enduit*', 'Peinture') })
  const finie = demande('Changer la serrure', { maj: '2026-12-24T08:00:00Z', statut: 'fini' })
  const arretee = demande('Piscine', { maj: '2026-12-25T08:00:00Z', statut: 'arrete' })
  expect(nomDe(pourLeNom([vieille, finie, recente, arretee], null))).toBe('Peindre la chambre · 2/2 · Peinture')
  expect(nomDe(pourLeNom([arretee, finie], null))).toBe('Changer la serrure · fini')
  expect(nomDe(pourLeNom([arretee], null))).toBe(null)
  expect(nomDe(pourLeNom([], null))).toBe(null)
})

// --- Quand il se pose ---

const MINUTE = 60_000
const AUTO = 'auto-generated title'
const AGENT = 'title set by an agent'

// L'application, imitée : une conversation, son titre, et qui l'a choisi (rien de dit : la personne).
const etiquette = (titre: string, par: string) => JSON.stringify({ sessionId: 'local_essai', title: titre, label: `"${titre}"${par ? ` (${par})` : ''}, folder Maison` })
type Reponse = { content: { type: string; text: string }[]; isError: boolean }
function application(titre: string, par: string) {
  const a = {
    titre,
    par,
    lectures: 0,
    noms: [] as string[],
    refuse: false,
    lire: null as null | (() => Reponse),
    magasin: new Map<string, unknown>(),
    $: null as unknown as Dollar,
  }
  const dire = (text: string, isError = false): Reponse => ({ content: [{ type: 'text', text }], isError })
  const call = async (serveur: string, outil: string, args: Record<string, unknown>) => {
    if (serveur !== 'ccd_session_mgmt' || args.session_id !== 'self') throw new Error(`appel inattendu : ${serveur} ${outil}`)
    if (outil === 'get_session') {
      a.lectures++
      return a.lire ? a.lire() : dire(etiquette(a.titre, a.par))
    }
    if (outil !== 'set_session_title') throw new Error(`outil inattendu : ${outil}`)
    if (a.refuse) return dire('refusé', true)
    a.titre = String(args.title)
    a.par = AGENT
    a.noms.push(a.titre)
    return dire('ok')
  }
  // Le magasin rend une copie, comme le vrai.
  const store = {
    get: async (cle: string) => (a.magasin.has(cle) ? JSON.parse(JSON.stringify(a.magasin.get(cle))) : undefined),
    set: async (cle: string, v: unknown) => void a.magasin.set(cle, JSON.parse(JSON.stringify(v))),
  }
  a.$ = { mcp: { call }, store } as unknown as Dollar
  return a
}
// Le module retient l'heure de son dernier geste : chaque essai commence un jour plus tard, avec sa propre demande.
let jour = Date.parse('2027-01-01T08:00:00Z')
const nouveauJour = () => (jour += 24 * 60 * MINUTE)
const tour = (a: { $: Dollar }, tete: Demande, quand: number, conversation = '') => nommerIci(a.$, { tete, plan: null }, quand, conversation)

test('un titre automatique prend le nom de ce qui se fait, une seule fois', async () => {
  const a = application('Question sur le jardin', AUTO)
  const t = nouveauJour()
  const potager = (...e: string[]) => demande('Créer le potager', { etapes: etapes(...e) })
  await tour(a, potager('Plan', 'Semis', 'Arrosage'), t)
  expect(a.noms).toEqual(['Créer le potager · 1/3 · Plan'])
  // Toutes les dix secondes pendant une heure : rien n'a changé, l'application n'est plus dérangée.
  for (let s = 10; s <= 3600; s += 10) await tour(a, potager('Plan', 'Semis', 'Arrosage'), t + s * 1000)
  expect(a.lectures).toBe(1)
  await tour(a, potager('Plan*', 'Semis', 'Arrosage'), t + 61 * MINUTE)
  expect(a.titre).toBe('Créer le potager · 2/3 · Semis')
  expect(a.noms.length).toBe(2)
})

test('deux conversations ouvertes dans le même moteur ont chacune leur nom, et leur propre attente', async () => {
  const une = application('Question sur le verger', AUTO)
  const autre = application('Question sur la haie', AUTO)
  const t = nouveauJour()
  const verger = () => demande('Planter le verger', { etapes: etapes('Plan', 'Trous') })
  // Ouvertes à la même seconde : la seconde n'attend pas que la première ait fini.
  await Promise.all([tour(une, verger(), t, 'conversation-1'), tour(autre, verger(), t, 'conversation-2')])
  expect([une.titre, autre.titre]).toEqual(['Planter le verger · 1/2 · Plan', 'Planter le verger · 1/2 · Plan'])
  await tour(autre, verger(), t + 10_000, 'conversation-2')
  expect([une.lectures, autre.lectures]).toEqual([1, 1])
})

test('des étapes qui défilent ne changent le nom que toutes les cinq minutes', async () => {
  const a = application('Question sur la cave', AUTO)
  const t = nouveauJour()
  const cave = (faites: number) => demande('Ranger la cave', { etapes: Array.from({ length: 400 }, (_, i) => ({ nom: `Caisse ${i + 1}`, fait: i < faites })) })
  for (let n = 0; n <= 180; n++) await tour(a, cave(n), t + n * 10_000)
  // Une demi-heure : au départ, puis une fois toutes les cinq minutes.
  expect(a.noms.length).toBe(7)
  expect(a.titre).toBe('Ranger la cave · 181/400 · Caisse 181')
})

test('le titre choisi par la personne n’est jamais touché', async () => {
  const a = application('Mon coin à moi', '')
  const t = nouveauJour()
  for (let m = 0; m < 180; m++) await tour(a, demande('Trier les vinyles', { etapes: Array.from({ length: 200 }, (_, i) => ({ nom: `Bac ${i + 1}`, fait: i < m })) }), t + m * MINUTE)
  expect(a.noms).toEqual([])
  expect(a.titre).toBe('Mon coin à moi')
  // Trois heures : une lecture par heure, pas plus.
  expect(a.lectures).toBe(3)
  // Elle peut même écrire notre format, ou les mots de l'étiquette : c'est toujours le sien.
  a.titre = 'Trier les vinyles · 3/200 · Bac 3'
  await tour(a, demande('Trier les vinyles', { etapes: etapes('Bac*', 'Autre') }), t + 300 * MINUTE)
  a.titre = `Ma note" (${AUTO})`
  await tour(a, demande('Trier les vinyles', { etapes: etapes('Bac*', 'Autre*', 'Fin') }), t + 400 * MINUTE)
  expect(a.lectures).toBe(5)
  expect(a.noms).toEqual([])
})

test('un nom posé exprès par un agent est gardé, l’avancée s’y ajoute', async () => {
  const a = application('Album de famille · couverture bleue', AGENT)
  const t = nouveauJour()
  const album = (...e: string[]) => demande('Album de famille : maquette et impression', { id: 'album', etapes: etapes(...e) })
  await tour(a, album('Choix', 'Pages'), t)
  expect(a.titre).toBe('Album de famille · couverture bleue · 1/2 · Choix')
  await tour(a, album('Choix*', 'Pages'), t + 10 * MINUTE)
  expect(a.titre).toBe('Album de famille · couverture bleue · 2/2 · Pages')
  // La conversation passe à autre chose, puis y revient : chacune retrouve son nom.
  await tour(a, demande('Cadre du salon', { etapes: etapes('Mesurer') }), t + 20 * MINUTE)
  expect(a.titre).toBe('Cadre du salon · 1/1 · Mesurer')
  await tour(a, album('Choix*', 'Pages*', 'Envoi'), t + 30 * MINUTE)
  expect(a.titre).toBe('Album de famille · couverture bleue · 3/3 · Envoi')
  // Un nouveau nom posé exprès remplace l'ancien.
  a.titre = 'Album pour les grands-parents'
  await tour(a, album('Choix*', 'Pages*', 'Envoi*', 'Merci'), t + 40 * MINUTE)
  expect(a.titre).toBe('Album pour les grands-parents · 4/4 · Merci')
})

test('un nom posé exprès trop long garde ses mots entiers et reste reconnaissable', async () => {
  const a = application('Barrière du jardin : version démontable pour toutes les saisons', AGENT)
  await tour(a, demande('Barrière du jardin', { etapes: etapes('Bois*', 'Charnières') }), nouveauJour())
  expect(a.titre).toBe('Barrière du jardin : version démontable · 2/2 · Charnières')
})

test('« fini » complète le nom venu d’ici, jamais celui d’une vieille conversation', async () => {
  const t = nouveauJour()
  const ici = application('Question sur la porte', AUTO)
  await tour(ici, demande('Réparer la porte', { etapes: etapes('Gonds') }), t)
  await tour(ici, demande('Réparer la porte', { statut: 'fini' }), t + 10 * MINUTE)
  expect(ici.titre).toBe('Réparer la porte · fini')
  const vieille = application('Question sur la fenêtre', AUTO)
  await tour(vieille, demande('Réparer la fenêtre', { statut: 'fini' }), t + 20 * MINUTE)
  await tour(vieille, demande('Réparer la fenêtre', { statut: 'fini' }), t + 90 * MINUTE)
  expect(vieille.noms).toEqual([])
  expect(vieille.lectures).toBe(1)
})

test('un refus laisse l’application tranquille une heure', async () => {
  const a = application('Question sur le vélo', AUTO)
  const t = nouveauJour()
  const velo = demande('Réparer le vélo', { etapes: etapes('Chaîne') })
  a.refuse = true
  for (let m = 0; m < 60; m++) await tour(a, velo, t + m * MINUTE)
  expect(a.lectures).toBe(1)
  a.refuse = false
  await tour(a, velo, t + 60 * MINUTE)
  expect(a.titre).toBe('Réparer le vélo · 1/1 · Chaîne')
})

test('une lecture ratée ou illisible ne renomme rien, et se retente cinq minutes après', async () => {
  const a = application('Question sur le four', AUTO)
  const t = nouveauJour()
  const four = demande('Nettoyer le four', { etapes: etapes('Grille') })
  const pannes: (() => Reponse)[] = [
    () => ({ content: [], isError: true }),
    () => ({ content: [{ type: 'text', text: 'pas du JSON' }], isError: false }),
    () => ({ content: [{ type: 'text', text: 'null' }], isError: false }),
    () => ({ content: [{ type: 'text', text: '{"title":"Sans identifiant"}' }], isError: false }),
    () => {
      throw new Error('application fermée')
    },
  ]
  for (const [i, panne] of pannes.entries()) {
    a.lire = panne
    await tour(a, four, t + i * 5 * MINUTE).catch(() => undefined)
    await tour(a, four, t + i * 5 * MINUTE + 4 * MINUTE).catch(() => undefined)
  }
  expect(a.lectures).toBe(pannes.length)
  expect(a.noms).toEqual([])
  a.lire = null
  await tour(a, four, t + 25 * MINUTE)
  expect(a.titre).toBe('Nettoyer le four · 1/1 · Grille')
})

test('sans étiquette, on ne sait pas qui a choisi le titre : on n’y touche pas', async () => {
  const a = application('Question sur le toit', AUTO)
  a.lire = () => ({ content: [{ type: 'text', text: JSON.stringify({ sessionId: 'local_essai', title: 'Question sur le toit' }) }], isError: false })
  await tour(a, demande('Réparer le toit', { etapes: etapes('Tuiles') }), nouveauJour())
  expect(a.noms).toEqual([])
})

test('deux tours à la fois ne posent qu’un nom', async () => {
  const a = application('Question sur la haie', AUTO)
  const t = nouveauJour()
  const haie = demande('Tailler la haie', { etapes: etapes('Sécateur') })
  await Promise.all([tour(a, haie, t), tour(a, haie, t), tour(a, haie, t + 1000)])
  expect(a.noms).toEqual(['Tailler la haie · 1/1 · Sécateur'])
  expect(a.lectures).toBe(1)
})

// --- Dans la barre ---

// Le monde d'essai refuse tous les outils : ici, les deux qui touchent au titre répondent comme l'application.
type Crochet = (moteur: unknown, e: { tool: string; args: Record<string, unknown> }) => unknown
function ouvrirAvecTitre(on: Sur, titre: string, par: string, cas: Cas = {}) {
  const recu = { titre, lectures: 0, noms: [] as string[] }
  const imiter =
    (sinon: Crochet): Crochet =>
    (moteur, e) => {
      if (e.tool === 'get_session') {
        recu.lectures++
        return { value: { content: [{ type: 'text', text: etiquette(recu.titre, recu.noms.length ? AGENT : par) }], isError: false } }
      }
      if (e.tool !== 'set_session_title') return sinon(moteur, e)
      recu.titre = String(e.args.title)
      recu.noms.push(recu.titre)
      return { value: { content: [], isError: false } }
    }
  const poser = on as unknown as (evenement: string, crochet: Crochet) => unknown
  const avec = (evenement: string, crochet: Crochet) => poser(evenement, evenement === 'mcp.call' ? imiter(crochet) : crochet)
  return { recu, monde: ouvrirMonde(avec as unknown as Sur, cas) }
}

essai('dans l’application, la conversation prend son nom toute seule', async ($, on) => {
  const { recu, monde } = ouvrirAvecTitre(on, 'Question sur les ballons', AUTO)
  await monterBarre($, monde)
  await monde.horloge.advance(30_000)
  await monde.horloge.settle()
  expect(recu.noms).toEqual(['Site de vols en ballon · 3/4 · Revue'])
  expect(recu.lectures).toBe(1)
})

essai('le nom choisi par la personne tient, barre affichée ou non', async ($, on) => {
  const { recu, monde } = ouvrirAvecTitre(on, 'Mes ballons', '')
  await monterBarre($, monde)
  await monde.horloge.advance(60_000)
  await monde.horloge.settle()
  expect(recu.noms).toEqual([])
  expect(recu.lectures).toBe(1)
})

essai('le réglage « noms : non » éteint tout, ici ou partout', async ($, on) => {
  const { recu, monde } = ouvrirAvecTitre(on, 'Question sur les ballons', AUTO, { fichiers: { [`${BASE}/affichages/${app(SESSIONS.ballon)}.json`]: '{"noms":false}' } })
  await monterBarre($, monde)
  await monde.horloge.advance(60_000)
  await monde.horloge.settle()
  expect(recu.lectures).toBe(0)
  expect(recu.noms).toEqual([])
})
