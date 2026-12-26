// Les panneaux « Crédit », « Idées », « Versions » et « Réglages » : ce qu'ils disent, ce que font leurs boutons, ce qu'ils taisent.
import { expect, test } from 'claude-code/testing'

import { prevoir } from './credit'
import type { Conso } from './gps'
import { lireConso, tenue } from './gps'
import { depensesDe, lireHiggsfield, lireReponse, partHiggsfield } from './higgsfield'
import { BASE, MAINTENANT, SESSIONS, app, appuyer, contexte, essai, existe, fiche, ilYA, intrus, lu, marque, monterBarre, ouvrirMonde, redessine, registre, vu } from './monde'
import type { Cas, Monde, Monte, Moteur, Sur } from './monde'
import { changementsDe, datesDe } from './versions'

const HEURE = 3_600_000
const JOUR = 24 * HEURE
const GRAND = 88
const ETROIT = 48
const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`
const PARTOUT = `${BASE}/affichages/defaut.json`

// --- Un relevé simple : 10 $ font un pour cent, cette discussion en a pris cinq ---

const heures = (...fin: number[]) => [...Array<number>(24 - fin.length).fill(0), ...fin]
const releve = (suite: object = {}) => ({
  maj: MAINTENANT - 60_000,
  semaine: 40,
  retour: MAINTENANT + 3 * JOUR,
  parPourcent: 10,
  plan: { nom: 'Max', parMois: 200 },
  sessions: {
    [SESSIONS.ballon]: { usd: 50, jour: heures(4, 2, 0), titre: 'Site de vols en ballon', app: app(SESSIONS.ballon), creations: [MAINTENANT - 60 * 60_000] },
    [SESSIONS.vitrine]: { usd: 120, jour: Array<number>(24).fill(4), titre: 'Vitrine du couvreur', app: app(SESSIONS.vitrine) },
  },
  codex: { pourcent: 62, retour: MAINTENANT + 2 * JOUR },
  ...suite,
})
const conso = (suite: object = {}): Conso => lireConso(JSON.stringify(releve(suite)))!
const DEPENSES = { maj: MAINTENANT, solde: 2374, depenses: [{ le: MAINTENANT - 50 * 60_000, credits: 12, quoi: 'Une image' }, { le: MAINTENANT - 20 * 60_000, credits: 5, quoi: 'Un film' }] }

type Registre = { demandes: { idees?: object[]; projets: { nom: string; versions?: object[] }[] }[] }
const avecIdees = (combien: number, r = registre() as unknown as Registre) => {
  r.demandes[0]!.idees = Array.from({ length: combien }, (_, i) => ({ titre: `Piste numéro ${i + 1}`, pourquoi: `Raison ${i + 1}`, effort: 'moyen', par: i === 0 ? 'astra' : 'claude' }))
  return r
}
const avecVersions = (combien = 2) => {
  const r = registre() as unknown as Registre
  const [page, reservation] = r.demandes[0]!.projets
  page!.versions = [
    { le: ilYA(4 * 24 * 60), etat: 'en-cours', lien: 'https://exemple.vercel.app/v1', apercu: 'C:/a/croquis.png' },
    ...Array.from({ length: combien - 1 }, (_, i) => ({ le: ilYA(2 * 24 * 60 - i), etat: 'en-cours', lien: `https://exemple.vercel.app/v${i + 2}`, apercu: 'C:/a/essai.png', note: 'Titre plus court.' })),
  ]
  reservation!.versions = [{ le: ilYA(9 * 24 * 60), etat: 'en-cours', lien: 'https://exemple.vercel.app/r1' }]
  return r
}

// --- Ouvrir un panneau comme on le fait, et lire ce qu'il dit ---

// Le petit monde, dont un essai change une seule réponse : `null` lui laisse la sienne.
type Demandee = { argv?: string[]; tool?: string }
type Crochet = (moteur: unknown, e: Demandee, suite: unknown) => unknown
const enRepondant = (on: Sur, evenement: 'process.run' | 'mcp.call', reponse: (e: Demandee) => unknown): Sur => {
  const poser = on as unknown as (nom: string, crochet: Crochet) => unknown
  return ((nom: string, crochet: Crochet) => poser(nom, nom === evenement ? (moteur, e, suite) => reponse(e) ?? crochet(moteur, e, suite) : crochet)) as unknown as Sur
}

type Contenu = Omit<Cas, 'fichiers'> & { conso?: unknown; higgsfield?: unknown; colonnes?: number }
async function ouvrirPanneau($: Moteur, on: Sur, panneau: 'credit' | 'idees' | 'versions' | 'regler', { conso: c, higgsfield: x, colonnes = GRAND, ...cas }: Contenu = {}): Promise<Monte> {
  const fichiers = { ...(c ? { [`${BASE}/conso.json`]: JSON.stringify(c) } : {}), ...(x ? { [`${BASE}/higgsfield.json`]: JSON.stringify(x) } : {}) }
  const monte = await monterBarre($, ouvrirMonde(on, { ...cas, fichiers }), colonnes)
  await appuyer(monte, `menu-${panneau}`)
  return monte
}

// Ce qui se lit sous une clé, sa fiche au survol comprise ; rien quand elle n'est pas dessinée.
const dit = async ({ dessin }: Monte, cle: string) => ((await dessin.find({ key: cle }))?.text ?? '').replace(/[\u00a0\u202f]/g, ' ')
const etiquette = async ({ dessin }: Monte, cle: string) => String((await dessin.find({ key: cle }))?.props?.label ?? '')
const dernier = (monde: Monde) => decodeURIComponent(monde.lances.at(-1) ?? '')

// Un bouton plein s'écrase sous une hauteur chiffrée ; une carte où rien n'est peint se couvre de son étiquette. L'en-tête a ses règles à lui.
type Noeud = { type?: string; props?: Record<string, unknown>; children?: unknown }
const malDessines = (n: unknown, estSerre = false): string[] => {
  if (Array.isArray(n)) return n.flatMap(x => malDessines(x, estSerre))
  if (!n || typeof n !== 'object') return []
  const { type, props = {}, children } = n as Noeud
  if (props.key === 'entete') return []
  if (type !== 'Button') return malDessines(children, estSerre || typeof props.height === 'number')
  const dedans = JSON.stringify(children ?? [])
  if (!dedans.includes('"type":"Box"')) return estSerre ? [`${String(props.label)} : écrasé`] : []
  return /"type":"(Text|Svg|Image)"|"backgroundColor"|"borderStyle"/.test(dedans) ? [] : [`${String(props.label)} : vide`]
}

// --- Les quatre ensemble ---

const REPERES = {
  credit: ['compteur-discussion', 'compteur-semaine', 'compteur-codex', 'compteur-higgsfield', 'repartir-leger'],
  idees: ['idee-prendre-0', 'idee-ecarter-1', 'idees-claude'],
  versions: ['version-0-0', 'version-0-1', 'version-0-2'],
  reglages: ['disposition-retour', 'portee-projet', 'niveau-tout', 'bloc-images', 'bloc-etapes', 'bloc-atoi', 'noms-oui', 'partout'],
}

for (const colonnes of [ETROIT, GRAND])
  essai(`${colonnes} colonnes : on passe d’un panneau à l’autre, tout y est, et chaque bouton est entier`, async ($, on) => {
    const monte = await ouvrirPanneau($, on, 'regler', { conso: releve({ semaine: 90 }), higgsfield: DEPENSES, registre: avecIdees(2, avecVersions()), colonnes })
    for (const [panneau, reperes] of Object.entries(REPERES)) {
      await appuyer(monte, `panneau-${panneau}`)
      for (const cle of reperes) expect(`${cle} ${await existe(monte, cle)}`).toBe(`${cle} true`)
      expect(malDessines(await monte.dessin.drawn())).toEqual([])
      expect(intrus(await vu(monte), 'demos')).toEqual([])
    }
    await appuyer(monte, 'regler')
    expect(await existe(monte, 'panneau-credit')).toBe(false)
  })

for (const colonnes of [45, GRAND])
  essai(`${colonnes} colonnes : quatre onglets et rien d'autre, leurs comptes se lisent dedans`, async ($, on) => {
    const monte = await ouvrirPanneau($, on, 'credit', { conso: releve(), registre: avecIdees(6, avecVersions(12)), colonnes })
    expect(await dit(monte, 'panneaux')).toBe('CréditIdéesVersionsRéglages')
  })

test('le contrôle des boutons voit ce qu’il doit voir', () => {
  const bouton = (...children: unknown[]) => ({ type: 'Button', props: { label: 'Ouvrir' }, children })
  const boite = (props: object, ...children: unknown[]) => ({ type: 'Box', props, children })
  expect(malDessines(boite({ height: 1.4 }, bouton()))).toEqual(['Ouvrir : écrasé'])
  expect(malDessines(boite({ minHeight: 1.4 }, bouton()))).toEqual([])
  expect(malDessines(bouton(boite({}, boite({ width: 4 }))))).toEqual(['Ouvrir : vide'])
  expect(malDessines(boite({ height: 2 }, bouton(boite({ backgroundColor: '#00000000' }))))).toEqual([])
})

// --- Crédit ---

essai('le crédit : la part de cette discussion et son prix, la semaine, Codex, Higgsfield', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit', { conso: releve(), higgsfield: DEPENSES })
  const attendus: [string, string[]][] = [
    ['compteur-discussion', ['≈ 2,31 $', '5,0 %', 'En 24 h', '0,6 %']],
    ['compteur-semaine', ["Tient jusqu'à", '40 %', '57 % à rythme régulier', 'Vitrine du couvreur', '12 %']],
    ['compteur-codex', ['Repart', '62 %']],
    ['compteur-higgsfield', ['12 crédits ici', 'reste 2 374 crédits', 'toutes discussions', 'Un film']],
  ]
  for (const [cle, mots] of attendus) for (const mot of mots) expect(await dit(monte, cle)).toContain(mot)
  expect(await existe(monte, 'repartir-leger')).toBe(false)
})

essai('dans l’en-tête, ce que cette discussion a coûté : le détail au survol, le reste d’un clic', async ($, on) => {
  const monter = (c: unknown, colonnes = GRAND) => monterBarre($, ouvrirMonde(on, { fichiers: { ...(c ? { [`${BASE}/conso.json`]: JSON.stringify(c) } : {}), [`${BASE}/higgsfield.json`]: JSON.stringify(DEPENSES) } }), colonnes)
  const monte = await monter(releve())
  expect(await etiquette(monte, 'voir-credit')).toBe('Crédit de cette discussion : 5 % de ta semaine')
  for (const mot of ['5 %', '≈ 2 $', 'Cette discussion', '5,0 % · ≈ 2,31 $', 'Ta semaine', '40 % · repart', 'Codex', '62 %', 'Higgsfield', '12 ici · reste 2 374']) expect(await dit(monte, 'zone-credit')).toContain(mot)
  await appuyer(monte, 'voir-credit')
  expect(await existe(monte, 'compteur-discussion')).toBe(true)
})

for (const [quoi, c, colonnes] of [['en étroit', releve(), ETROIT], ['sans mesure', null, GRAND], ['la semaine repartie', releve({ retour: MAINTENANT - HEURE }), GRAND]] as const)
  essai(`${quoi}, l’en-tête ne donne aucun chiffre de crédit`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, { fichiers: c ? { [`${BASE}/conso.json`]: JSON.stringify(c) } : {} }), colonnes)
    expect(await existe(monte, 'voir-credit')).toBe(false)
  })

essai('une semaine qui ne tient pas : un seul geste, repartir léger dans une discussion neuve', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit', { conso: releve({ semaine: 90 }) })
  expect(await dit(monte, 'compteur-semaine')).toContain('Vide demain')
  await appuyer(monte, 'repartir-leger')
  for (const mot of ['claude://code/new?', 'Site de vols en ballon', "l'étape « Revue »", 'sans mon accord']) expect(dernier(monte.monde)).toContain(mot)
  expect(monte.monde.champ.texte).toBe('')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('le détail de la semaine nomme les discussions selon la portée, et compte les autres', async ($, on) => {
  const sessions = { ...releve().sessions, [SESSIONS.verger]: { usd: 230, jour: [], titre: 'Pages de vente du voyage', app: app(SESSIONS.verger) } }
  const monte = await ouvrirPanneau($, on, 'regler', { conso: releve({ sessions }) })
  const noms = ['Vitrine du couvreur', 'Pages de vente du voyage']
  for (const [portee, nommees, reste] of [['conversation', [], '35 %'], ['projet', ['Vitrine du couvreur'], '23 %'], ['tous', noms, '']] as const) {
    await appuyer(monte, `portee-${portee}`)
    await appuyer(monte, 'panneau-credit')
    const semaine = await dit(monte, 'compteur-semaine')
    expect(noms.filter(nom => semaine.includes(nom))).toEqual([...nommees])
    expect(/Toutes les autres(\d+ %)/.exec(semaine)?.[1] ?? '').toBe(reste)
    await appuyer(monte, 'panneau-reglages')
  }
})

essai('sans mesure, le crédit le dit en trois mots, sans inventer de chiffre', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit')
  const texte = await vu(monte)
  expect(texte).toContain('Pas encore mesuré')
  expect(/\b0 %|\d \$/.test(texte)).toBe(false)
  for (const cle of REPERES.credit) expect(await existe(monte, cle)).toBe(false)
})

essai('une mesure d’avant la remise à zéro ne compte plus ; Codex a sa semaine à lui', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit', { conso: releve({ semaine: 96, retour: MAINTENANT - HEURE }) })
  expect(await dit(monte, 'compteur-semaine')).toContain('Vient de repartir')
  expect(await dit(monte, 'compteur-codex')).toContain('62 %')
  expect((await vu(monte)).includes('96 %')).toBe(false)
})

essai('une semaine entamée ce matin ne se compare pas aux dernières 24 heures', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit', { conso: releve({ semaine: 15, debut: MAINTENANT - 3 * HEURE, retour: MAINTENANT + 165 * HEURE }) })
  const texte = await dit(monte, 'compteur-discussion')
  expect(texte).toContain('5,0 %')
  expect(texte.includes('En 24 h')).toBe(false)
})

test('la projection : vide, calme, large ou trop courte', () => {
  expect(prevoir(null, MAINTENANT).tient).toBe(null)
  expect(prevoir(conso({ semaine: null }), MAINTENANT).phrase).toBe("Ta semaine n'est pas encore mesurée.")
  expect(prevoir(conso({ semaine: 100 }), MAINTENANT).phrase).toBe('Ta semaine est vide.')
  expect(prevoir(conso({ sessions: {} }), MAINTENANT).phrase).toBe('Rythme très calme en ce moment.')
  // 102 $ en un jour, soit 0,425 % par heure : il reste 60 %, donc 141 heures, et la remise à zéro arrive dans 72.
  const large = prevoir(conso(), MAINTENANT)
  expect(large.tient).toBe(1)
  expect(large.suite).toContain("29 % d'avance")
  // À 90 %, il en reste pour 24 heures : trop court, et ça se voit.
  const court = prevoir(conso({ semaine: 90 }), MAINTENANT)
  expect(court.estAlerte).toBe(true)
  expect(court.tient! > 0.3 && court.tient! < 0.4).toBe(true)
  // Le même rythme en début de semaine n'est pas encore une alerte.
  expect(prevoir(conso({ semaine: 60, retour: MAINTENANT + 6 * JOUR }), MAINTENANT).estAlerte).toBe(false)
})

test('le rythme se lit sur une journée ; tout près du bout, sur les dernières heures', () => {
  // Une heure folle au milieu de la nuit ne fait pas crier : la journée la dilue.
  const calme = { [SESSIONS.ballon]: { usd: 30, jour: heures(24, 0, 0) } }
  expect(Math.round(tenue(conso({ sessions: calme }))!)).toBe(600)
  // À 97 %, 18 $ en trois heures vident le reste en cinq heures : c'est ce chiffre-là qui compte.
  expect(Math.round(tenue(conso({ semaine: 97 }))!)).toBe(5)
})

test('une semaine toute neuve dit en combien de temps elle est partie', () => {
  const neuve = conso({ semaine: 15, parPourcent: 4, debut: MAINTENANT - 3 * HEURE, retour: MAINTENANT + 165 * HEURE })
  expect(neuve.debut).toBe(MAINTENANT - 3 * HEURE)
  expect(prevoir(neuve, MAINTENANT).phrase).toContain('À ce rythme, ta semaine est vide')
  expect(prevoir(neuve, MAINTENANT).suite).toBe('15 % partis en 3 h, tout compris.')
  // Passé un jour, le manque compte plus que le départ.
  expect(prevoir({ ...neuve, debut: MAINTENANT - 30 * HEURE }, MAINTENANT).suite).toContain('il manque')
})

// --- Idées ---

essai('sans idée, la barre propose ce qu’elle a vu, et le dit', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'idees')
  for (const mot of ['Réponds pour « Réservation »', 'Attend ton accord sur le prix.', 'La barre']) expect(await dit(monte, 'idee-0')).toContain(mot)
  expect(await vu(monte)).toContain('Finis « Revue »')
  expect(await existe(monte, 'idee-ecarter-0')).toBe(false)
  await appuyer(monte, 'idee-prendre-0')
  expect(monte.monde.champ.texte).toContain('Réservation')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('prendre une idée écrit la phrase et la range ; l’écarter la range seulement', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'idees', { registre: avecIdees(2) })
  for (const mot of ['Piste numéro 1', 'Raison 1', 'Moyen', 'Claude']) expect(await dit(monte, 'idee-0')).toContain(mot)
  await appuyer(monte, 'idee-ecarter-1')
  expect(monte.monde.lances.at(-1)).toContain('demande.mjs idee vol Piste numéro 2 --ecartee')
  expect(monte.monde.champ.texte).toBe('')
  await appuyer(monte, 'idee-prendre-0')
  expect(monte.monde.champ.texte).toContain('On prend cette piste pour « Site de vols en ballon » : « Piste numéro 1 ». Raison 1.')
  expect(monte.monde.lances.at(-1)).toContain('demande.mjs idee vol Piste numéro 1 --prise')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('quatre idées à la fois ; les autres au clic, et on revient au début', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'idees', { registre: avecIdees(6) })
  expect(await etiquette(monte, 'panneau-idees')).toBe('Idées')
  expect(await dit(monte, 'panneau-apres')).toBe('+ 2 autres')
  expect(await existe(monte, 'idee-4')).toBe(false)
  await appuyer(monte, 'panneau-apres')
  expect(await dit(monte, 'idee-0')).toContain('Piste numéro 5')
  await appuyer(monte, 'panneau-apres')
  expect(await dit(monte, 'idee-0')).toContain('Piste numéro 1')
})

essai('demander à Claude écrit la demande, sans l’envoyer', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'idees')
  await appuyer(monte, 'idees-claude')
  expect(monte.monde.champ.texte).toContain('trois pistes ingénieuses')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('une discussion neuve n’a pas d’idée : trois mots le disent', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'idees', { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') })
  expect(await vu(monte)).toContain('Aucune idée encore')
  expect(await existe(monte, 'idees-claude')).toBe(false)
})

// --- Versions ---

essai('la frise va de la première version à aujourd’hui ; une image ouvre ce qu’elle montre', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'versions', { registre: avecVersions() })
  const frise = await Promise.all([0, 1, 2].map(k => etiquette(monte, `version-0-${k}`)))
  expect(frise).toEqual(['Page de vente, version du 20/12', 'Page de vente, version du 22/12', "Page de vente, aujourd'hui"])
  for (const nom of ['croquis', 'essai', 'ballon']) expect(await vu(monte)).toContain(marque(nom))
  await appuyer(monte, 'version-0-0')
  expect(dernier(monte.monde)).toContain('https://exemple.vercel.app/v1')
  // Celle d'aujourd'hui ouvre la fiche du livrable, à la place du panneau.
  await appuyer(monte, 'version-0-2')
  expect(await existe(monte, 'panneau-versions')).toBe(false)
  expect(await vu(monte)).toContain('Page de vente')
})

essai('reprendre une version écrit la demande, sans rien supprimer', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'versions', { registre: avecVersions() })
  for (const mot of ["Visible jusqu'", 'Nouvelle image, nouvelle adresse, En cours → ', 'Titre plus court.']) expect(await dit(monte, 'zone-version-0-1')).toContain(mot)
  await appuyer(monte, 'version-0-1-reprendre')
  for (const mot of ['Page de vente', 'https://exemple.vercel.app/v2', 'Titre plus court.', 'ne supprime rien', 'attends mon choix']) expect(monte.monde.champ.texte).toContain(mot)
  expect(monte.monde.champ.envois).toBe(0)
  expect(monte.monde.lances.filter(x => /rundll32|--prise|--ecartee/.test(x))).toEqual([])
})

essai('beaucoup de versions : la première, les dernières, et le compte de celles d’entre-deux', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'versions', { registre: avecVersions(6) })
  const saut = await dit(monte, 'saut-0-1')
  for (const mot of ['+ 3', '3 versions entre les deux', 'Titre plus court.']) expect(saut).toContain(mot)
  expect(await existe(monte, 'version-0-3')).toBe(true)
  expect(await existe(monte, 'version-0-4')).toBe(false)
})

essai('en étroit, un livrable à la fois', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'versions', { registre: avecVersions(), colonnes: ETROIT })
  expect(await dit(monte, 'panneau-apres')).toBe('+ 1 autre création')
  await appuyer(monte, 'panneau-apres')
  expect(await etiquette(monte, 'version-0-0')).toBe('Réservation, version du 15/12')
  await appuyer(monte, 'panneau-apres')
  expect(await etiquette(monte, 'version-0-0')).toBe('Page de vente, version du 20/12')
})

essai('sans version gardée, quelques mots le disent', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'versions')
  expect(await vu(monte)).toContain("Pas encore de version d'avant")
  expect(await existe(monte, 'version-0-0')).toBe(false)
})

test('une version se date et se compare en peu de mots', () => {
  const v = (minutes: number, suite: object = {}) => ({ le: ilYA(minutes), etat: 'en-cours' as const, ...suite })
  const [avant, matin, midi] = datesDe([v(5 * 24 * 60), v(26 * 60), v(25 * 60)], MAINTENANT)
  expect(avant).toBe('19/12')
  expect(/^\d+ h/.test(matin!) && /^\d+ h/.test(midi!)).toBe(true)
  const p = { nom: 'Page', etat: 'deploye' as const, etatLe: ilYA(10), maj: ilYA(10), apercu: 'C:/a/ballon.png', lien: 'https://exemple.vercel.app' }
  expect(changementsDe(v(60, { apercu: 'C:/a/essai.png' }), p)).toBe('Depuis : nouvelle image, première adresse, En cours → En ligne.')
  expect(changementsDe({ ...v(60, { apercu: p.apercu, lien: p.lien }), etat: 'deploye' }, p)).toBe('Depuis : même image, même adresse.')
})

// --- Réglages ---

essai('chaque choix des réglages s’applique tout de suite, pour cette discussion', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'regler')
  expect(await etiquette(monte, 'bloc-images')).toBe('Cacher : Images')
  for (const cle of ['disposition-galerie', 'portee-tous', 'niveau-essentiel', 'bloc-images', 'bloc-etapes', 'bloc-atoi', 'noms-non']) await appuyer(monte, cle)
  expect(lu(monte.monde, REGLAGE)).toEqual({ disposition: 'galerie', portee: 'tous', niveau: 'essentiel', blocs: { images: false, etapes: false, atoi: false }, noms: false })
  expect(await etiquette(monte, 'bloc-images')).toBe('Montrer : Images')
  // Les blocs qui ne pilotent plus rien ne se proposent plus.
  for (const cle of ['bloc-impact', 'bloc-demandes']) expect(await existe(monte, cle)).toBe(false)
})

essai('« Régler » dit la version d’ici, puis celle qui attend', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'regler', { colonnes: ETROIT })
  expect((await dit(monte, 'panneaux')).endsWith('Version 1.0.0')).toBe(true)
  monte.monde.fiche = fiche('1.1.0')
  await monte.monde.horloge.advance(20_000)
  await redessine(monte)
  expect(await dit(monte, 'panneaux')).toContain('Version 1.0.0 → 1.1.0')
})

essai('au survol de la portée, on choisit le travail montré et le projet', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'regler')
  await appuyer(monte, 'suivre-vitrine')
  expect(lu(monte.monde, REGLAGE)).toEqual({ demande: 'vitrine' })
  await appuyer(monte, 'suivre-recent')
  await appuyer(monte, 'projet-forge')
  expect(lu(monte.monde, REGLAGE)).toEqual({ dossier: 'forge' })
})

essai('« Partout » étend les réglages d’ici, « Comme au départ » les efface', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'regler')
  expect(await existe(monte, 'depart')).toBe(false)
  await appuyer(monte, 'portee-tous')
  await appuyer(monte, 'partout')
  expect(lu(monte.monde, PARTOUT)).toMatchObject({ portee: 'tous', niveau: 'tout', noms: true })
  expect(lu(monte.monde, REGLAGE) ?? {}).toEqual({})
  await appuyer(monte, 'depart')
  expect(lu(monte.monde, PARTOUT) ?? {}).toEqual({})
  expect(await existe(monte, 'depart')).toBe(false)
})

// --- Higgsfield ---

test('un relevé Higgsfield abîmé perd ses mauvaises lignes, pas les autres', () => {
  expect(lireHiggsfield('pas du json')).toBe(null)
  expect(lireHiggsfield('{"solde":12}')).toBe(null)
  const releves = lireHiggsfield(JSON.stringify({ maj: 1, solde: 'douze', depenses: [{ le: 5, credits: 2, quoi: 'Une image' }, { le: 'hier', credits: 2 }, { le: 9, credits: -4 }, { le: 7, credits: 3 }, null] }))!
  expect(releves.solde).toBe(null)
  expect(releves.depenses).toEqual([{ le: 7, credits: 3, quoi: '' }, { le: 5, credits: 2, quoi: 'Une image' }])
})

test('la réponse du connecteur : ses dépenses, sans les remboursements', () => {
  expect(lireReponse({ content: [], isError: true })).toBe(null)
  expect(lireReponse({ content: [{ type: 'text', text: 'Voici.' }, { type: 'text', text: '{"credits":12}' }] })).toEqual({ credits: 12 })
  const items = [
    { credits: -7.5, created_at: '2026-12-24T04:00:00Z', display_name: 'Une image', action: 'spend' },
    { credits: 7.5, created_at: '2026-12-24T04:01:00Z', display_name: 'Une image', action: 'refund' },
    { credits: -3, created_at: 'jamais' },
  ]
  expect(depensesDe({ items })).toEqual([{ le: Date.parse('2026-12-24T04:00:00Z'), credits: 7.5, quoi: 'Une image' }])
  expect(depensesDe(null)).toEqual([])
})

test('une dépense revient à la discussion qui vient de créer', () => {
  const hf = lireHiggsfield(JSON.stringify(DEPENSES))
  expect(partHiggsfield(hf, conso(), [SESSIONS.ballon])).toBe(12)
  expect(partHiggsfield(hf, conso(), [SESSIONS.vitrine])).toBe(0)
  expect(partHiggsfield(hf, conso({ sessions: { [SESSIONS.ballon]: { usd: 1, jour: [] } } }), [SESSIONS.ballon])).toBe(null)
  expect(partHiggsfield(null, conso(), [SESSIONS.ballon])).toBe(null)
})

essai('un connecteur qui refuse ne casse rien : la ligne Higgsfield manque, c’est tout', async ($, on) => {
  const monte = await ouvrirPanneau($, on, 'credit', { conso: releve() })
  for (const outil of ['balance', 'transactions']) expect(monte.monde.appels).toContain(outil)
  expect(await existe(monte, 'compteur-codex')).toBe(true)
  expect(await existe(monte, 'compteur-higgsfield')).toBe(false)
})

essai('un connecteur qui répond montre ce que cette discussion a dépensé', async ($, on) => {
  const items = [{ credits: -12.5, created_at: new Date(MAINTENANT - 50 * 60_000).toISOString(), display_name: 'Une image', action: 'spend' }]
  const reponses: Record<string, object> = { balance: { credits: 2374 }, transactions: { items } }
  const connecte = enRepondant(on, 'mcp.call', e => (reponses[e.tool ?? ''] ? { value: { content: [{ type: 'text', text: JSON.stringify(reponses[e.tool ?? '']) }] } } : null))
  const monte = await ouvrirPanneau($, connecte, 'credit', { conso: releve() })
  await redessine(monte)
  expect(await dit(monte, 'compteur-higgsfield')).toContain('12,5 crédits ici · reste 2 374 crédits')
  expect(lireHiggsfield(monte.monde.disque.get(`${BASE}/higgsfield.json`)?.texte ?? '')?.solde).toBe(2374)
})
