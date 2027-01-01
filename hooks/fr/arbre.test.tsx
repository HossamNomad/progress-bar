// La vue « Discussions » : ce qu'elle montre, où mène chaque clic, et rien d'une autre discussion dans celle-ci.
import { expect, test } from 'claude-code/testing'

import type { Commun, Rameau } from '../../types'
import { ETATS, LETTRE, auMot, boutsDe, colonneDe, combienTiennent, court, hauteurDe, largeurDe, nomEnDeux, nomsCourts } from './arbre-modele'
import { vignette } from './icones'
import { BASE, MAINTENANT, SESSIONS, app, appuyer, contexte, essai, etapes, existe, ilYA, intrus, lu, marque, monterBarre, ouvrirMonde, registre } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'

const [GRAND, MOYEN, ETROIT] = [88, 74, 48]
const ICI = app(SESSIONS.ballon)
const autre = (n: number) => `local_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

// --- Un monde avec une famille ---

const rameau = (id: string, parent: string | null, titre: string, minutes: number, rapport = ''): Rameau => ({ app: id, titre, parent, rapport, vu: MAINTENANT - minutes * 60_000, estArchivee: false })
const enArbre = (rameaux: Rameau[] = [], suite: Record<string, string> = {}) => ({ [`${BASE}/affichages/defaut.json`]: '{"disposition":"carte"}', [`${BASE}/familles.json`]: JSON.stringify({ maj: MAINTENANT, rameaux }), ...suite })

type Livre = { nom: string; etat?: string; attend?: string; note?: string; [cle: string]: unknown }
type Registre = { demandes: { id: string; titre: string; projets?: Livre[]; [cle: string]: unknown }[] }
const avec = (changer: (r: Registre) => void) => {
  const r = registre() as unknown as Registre
  changer(r)
  return r
}
const calmer = (p: Livre) => {
  delete p.attend
  delete p.note
}
const calme = avec(r => r.demandes[0]!.projets!.forEach(calmer))
const silence: Commun = { faitA: MAINTENANT, questions: [], sessions: [], credit: null }
const demander = (id: string, titre: string, texte: string): Commun['questions'][number] => ({ app: id, titre, projet: 'Démos', texte, depuis: MAINTENANT - 3600_000, type: 'attend' })
const auTravail = (id: string): Commun['sessions'][number] => ({ app: id, titre: '', etat: 'working', tourne: true, vu: MAINTENANT - 4 * 60_000, groupe: '' })

const MERE = rameau(autre(90), null, 'Le grand voyage', 120)
const SIENNE = rameau(ICI, autre(90), 'Site de vols en ballon', 0)
const NEES = [rameau(autre(1), ICI, 'Page des tarifs', 40, 'Trois formules posées.'), rameau(autre(2), ICI, 'Film du vol', 4, 'Le montage avance.'), rameau(autre(3), ICI, 'Devis : à deux ou en groupe', 60, 'Deux formules chiffrées.')]
const QUESTION = 'Je garde la formule à deux ?'
const enFamille = (question = QUESTION): Cas => ({
  registre: calme,
  commun: { ...silence, questions: [demander(autre(3), 'Devis', question)], sessions: [auTravail(autre(2))] },
  fichiers: enArbre([MERE, SIENNE, ...NEES]),
})
const nombreuses = (n: number) => Array.from({ length: n }, (_, i) => rameau(autre(i + 1), ICI, `Discussion numéro ${i + 1}`, (i + 1) * 60))

// Une discussion née d'ici, arrêtée par un livrable.
const bloquee: Cas = {
  registre: avec(r => {
    r.demandes[0]!.projets!.forEach(calmer)
    r.demandes.push({ ...r.demandes[1]!, id: 'payer', titre: 'Réserver en ligne', session: 'payer', app: autre(1), projets: [{ nom: 'Paiement', etat: 'bloque', note: 'Clé à créer', etatLe: ilYA(5), maj: ilYA(5) }] })
  }),
  commun: silence,
  fichiers: enArbre([MERE, SIENNE, ...NEES]),
}

const lourde = (usd: number) => ({ [`${BASE}/conso.json`]: JSON.stringify({ maj: MAINTENANT, semaine: 40, parPourcent: 10, sessions: { [SESSIONS.ballon]: { usd, jour: [], app: ICI } } }) })
const deuxDemandes = avec(r => {
  r.demandes[0]!.projets!.forEach(calmer)
  r.demandes.push({ ...r.demandes[0]!, id: 'suite', titre: 'Une page pour les groupes', etapes: etapes('Plan*', 'Texte', 'Photos'), projets: [] })
})

const ouvrir = async ($: Moteur, on: Sur, cas: Cas, colonnes = GRAND) => {
  const monde = ouvrirMonde(on, { fichiers: enArbre(), ...cas })
  return { monde, monte: await monterBarre($, monde, colonnes) }
}

// --- Relire le dessin ---

type Piece = { type?: string; props?: Record<string, unknown>; hover?: Record<string, unknown>; children?: unknown }
const dedans = (n: Piece): Piece[] => (Array.isArray(n.children) ? n.children : []).filter((x): x is Piece => typeof x === 'object' && x !== null)
const estFiche = (n: Piece) => n.props?.display === 'none'
const cleDe = (n: Piece) => String(n.props?.key ?? '')

// Chaque pièce avec celles qui la contiennent ; sans les fiches, il reste ce qui se voit sans survoler.
const pieces = (n: Piece, avecFiches: boolean, dans: Piece[] = []): { piece: Piece; dans: Piece[] }[] =>
  estFiche(n) && !avecFiches ? [] : [{ piece: n, dans }, ...dedans(n).flatMap(x => pieces(x, avecFiches, [...dans, n]))]

// Les rangées de la vue : tout ce que le bandeau pose sous son en-tête.
const vueDe = async (monte: Monte): Promise<Piece> => {
  const barre = pieces((await monte.dessin.drawn()) as Piece, false).find(({ piece }) => dedans(piece).some(x => cleDe(x) === 'entete'))!.piece
  const rangees = dedans(barre)
  return { type: 'Box', props: {}, children: rangees.slice(rangees.findIndex(x => cleDe(x) === 'entete') + 1) }
}
const textes = (n: Piece, avecFiches = false) =>
  pieces(n, avecFiches)
    .filter(({ piece }) => piece.type === 'Text')
    .map(({ piece }) => (piece.children as unknown[]).join('').replaceAll('\u00a0', ' '))
const boutons = (n: Piece, avecFiches = false) => pieces(n, avecFiches).flatMap(({ piece }) => (piece.type === 'Button' ? [cleDe(piece)] : []))
// Les cartes de l'arbre, dans l'ordre où elles se lisent.
const cartes = async (monte: Monte) => boutons(await vueDe(monte)).filter(cle => /^(arbre|aller|montrer|ouvrir)-/.test(cle))
const traits = (n: Piece) => pieces(n, false).flatMap(({ piece }) => (piece.type === 'Svg' && String(piece.props?.source).includes('class="t"') ? [String(piece.props?.source)] : []))
// Combien de coudes sont tracés dans une teinte.
const coudes = (n: Piece, teinte: string) => traits(n).reduce((t, source) => t + (new RegExp(`<path d="([^"]*)"[^>]*stroke="${teinte.replace(/[()]/g, '\\$&')}"`).exec(source)?.[1]?.match(/M/g)?.length ?? 0), 0)

// Les largeurs des colonnes du bout, en pixels : une seule quand tout s'y aligne.
const PIXELS = 8.4
const auBout = (n: Piece) => [...new Set(pieces(n, false).flatMap(({ piece: { props } }) => (props?.minWidth && props.flexShrink === 0 ? [Math.round(Number(props.minWidth) * PIXELS)] : [])))]
// Ce dont les lignes débordent, à gauche et à droite.
const debords = (n: Piece) => {
  const lignes = pieces(n, false).find(({ piece }) => cleDe(piece) === 'branche-0')!.dans.findLast(x => x.props?.marginLeft)!
  return [lignes.props?.marginLeft, lignes.props?.marginRight].map(x => Math.round(Number(x ?? 0) * PIXELS))
}

const va = (monde: { lances: string[] }, id: string) => monde.lances.filter(l => l.endsWith(`claude://claude.ai/epitaxy/${id}`)).length
const depose = (monde: Parameters<typeof lu>[0], id: string) => (lu(monde, `${BASE}/brouillons/${id}.json`) as { texte?: string } | undefined)?.texte

// --- Ce que montre la portée « Ici » ---

essai('une famille se lit comme un chemin : d’où elle vient, où elle en est, ce qui en est parti', async ($, on) => {
  const { monte } = await ouvrir($, on, enFamille())
  expect(await cartes(monte)).toEqual(['arbre-origine', 'arbre-ici', `aller-${autre(3)}`, `aller-${autre(2)}`, `aller-${autre(1)}`])
  const v = await vueDe(monte)
  expect(textes(v).slice(0, 2)).toEqual(['Devis : à deux ou en groupe', QUESTION]) // ce qui attend remonte tout en haut, avec d’où il vient
  const arbre = dedans(v).find(n => cleDe(n) === 'arbre')!
  expect(textes(arbre)).toEqual([
    ...['Origine', '2 h', 'Le grand voyage'],
    ...['Site de vols en ballon', 'En cours · 58 %'],
    ...['Devis', 'Deux formules chiffrées.', 'À toi', '1 h'],
    ...['Film du vol', 'Le montage avance.', 'En cours', '4 min'],
    ...['Page des tarifs', 'Trois formules posées.', 'Fait', '40 min'],
  ])
})

// En grand, ses mots finissent au bord de la vue. En étroit c'est la carte marquée qui le touche : l'origine, elle et les lignes
// s'alignent dedans.
for (const [colonnes, attendus] of [[GRAND, [-7, -7]], [MOYEN, [-7, 0]], [ETROIT, [-7, 0]]] as const)
  essai(`l’état finit au bord, dans une seule colonne large comme son plus long mot, à ${colonnes} colonnes`, async ($, on) => {
    const { monte } = await ouvrir($, on, enFamille(), colonnes)
    const v = await vueDe(monte)
    expect(auBout(v)).toEqual([colonneDe(['En cours'])])
    expect(debords(v)).toEqual(attendus)
  })

essai('dans le projet, la carte d’ici touche le bord et les états s’alignent dedans', async ($, on) => {
  const { monte } = await ouvrir($, on, enFamille())
  await appuyer(monte, 'onglet-dossier')
  const v = await vueDe(monte)
  expect([auBout(v).length, debords(v)]).toEqual([1, [-7, 0]])
})

essai('un long dernier point garde ses mots entiers et va jusqu’à la colonne de l’état', async ($, on) => {
  const rapport = 'Douze fichiers relus hier soir après la dernière version installée chez toi.'
  const { monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([MERE, SIENNE, rameau(autre(1), ICI, 'Relecture du code', 6, rapport)]) })
  const dit = textes(await vueDe(monte)).find(x => x.startsWith('Douze'))!
  const libre = 739 - 168 - 200 - 2 * 24 - 64 - 2 * 12 - colonneDe(['En cours'])
  expect(dit).toBe(auMot(rapport, libre, LETTRE.point))
  expect([dit, dit.includes('…')]).toEqual(['Douze fichiers relus hier soir', false])
})

essai('un dernier point en deux temps s’arrête à la virgule, sans chiffre orphelin', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([MERE, SIENNE, rameau(autre(1), ICI, 'Relecture du code', 6, 'Douze fichiers lus, deux bugs corrigés et quatre essais ajoutés à la suite.')]) })
  expect(textes(await vueDe(monte)).find(x => x.startsWith('Douze'))).toBe('Douze fichiers lus') // « deux bugs » sans « corrigés » dirait le contraire
})

essai('une étape écrite sans majuscule se lit comme une phrase, un nom de fichier garde ses lettres', async ($, on) => {
  const deux = avec(r => {
    r.demandes[0]!.projets!.forEach(calmer)
    for (const [id, etape] of [['un', 'relance validée'], ['deux', 'accueil.html à relire']] as const) r.demandes.push({ ...r.demandes[0]!, id, titre: `Demande ${id}`, etapes: etapes('Plan*', etape), projets: [] })
  })
  const { monte } = await ouvrir($, on, { registre: deux, commun: silence })
  const dits = textes(await vueDe(monte))
  expect([dits.includes('Relance validée'), dits.includes('accueil.html à relire')]).toEqual([true, true])
})

essai('un seul trait est en couleur : celui qui mène à la question', async ($, on) => {
  const { monte } = await ouvrir($, on, enFamille())
  const v = await vueDe(monte)
  expect([coudes(v, 'var(--toi)'), coudes(v, 'var(--mal)')]).toEqual([1, 0])
  expect(coudes(v, '#80808055')).toBe(3) // l'origine, et deux lignes sans rien à régler : sa demande est déjà la carte d'ici
})

essai('un point bloqué remonte en haut, et son trait est rouge', async ($, on) => {
  const { monte } = await ouvrir($, on, bloquee)
  const v = await vueDe(monte)
  expect(textes(v).slice(0, 2)).toEqual(['Page des tarifs · Paiement', 'Clé à créer'])
  expect((await cartes(monte))[2]).toBe(`aller-${autre(1)}`)
  expect([coudes(v, 'var(--toi)'), coudes(v, 'var(--mal)')]).toEqual([0, 1])
})

essai('sans question ni blocage, aucun trait n’est en couleur', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([MERE, SIENNE, ...NEES]) })
  const v = await vueDe(monte)
  expect([coudes(v, 'var(--toi)'), coudes(v, 'var(--mal)')]).toEqual([0, 0])
})

essai('une discussion seule montre ses propres chantiers, le premier à régler devant', async ($, on) => {
  const { monte } = await ouvrir($, on, {})
  expect(await cartes(monte)).toEqual(['arbre-ici', 'ouvrir-vol:Réservation', 'ouvrir-vol:Page de vente', 'ouvrir-vol:Vieux site'])
  expect(JSON.stringify(await vueDe(monte))).toContain(marque('ballon'))
})

essai('quand l’étape en cours attend la personne, la carte d’ici le dit comme la liste du projet', async ($, on) => {
  const attendue = avec(r => {
    r.demandes[0]!.projets!.forEach(calmer)
    r.demandes[0]!.etapes = etapes('Relevé*', 'Ton accord', 'Coupures')
  })
  const { monte } = await ouvrir($, on, { registre: attendue, commun: silence, fichiers: enArbre([MERE, SIENNE, ...NEES]) })
  const arbre = dedans(await vueDe(monte)).find(n => cleDe(n) === 'arbre')!
  const [nom, etat] = textes(arbre).slice(3, 5) // la carte d'ici suit celle d'origine
  expect(nom).toBe('Site de vols en ballon')
  expect(etat).toMatch(/^À toi · /)
})

essai('une discussion neuve n’a rien à relier : le tableau prend la place, jamais un écran blanc', async ($, on) => {
  const id = SESSIONS.neuve
  const { monte } = await ouvrir($, on, { id, commun: silence, contexte: contexte(id, '', null) })
  expect(textes(await vueDe(monte)).at(-1)).toMatch(/^Décris ce que tu veux faire/)
  expect(await existe(monte, 'arbre-ici')).toBe(false)
})

essai('quatorze discussions : quatre se lisent, le reste se compte et se trouve au survol', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([SIENNE, ...nombreuses(14)]) })
  expect(await cartes(monte)).toEqual(['arbre-ici', ...[1, 2, 3, 4].map(n => `aller-${autre(n)}`)])
  const v = await vueDe(monte)
  expect(textes(v).at(-1)).toBe('+ 10 autres')
  expect(boutons(v, true).filter(cle => cle.startsWith('reste-'))).toHaveLength(10)
  await appuyer(monte, `reste-aller-${autre(14)}`)
  expect(va(monde, autre(14))).toBe(1)
})

essai('avec une question en haut et trop de discussions, l’arbre en montre une de moins', async ($, on) => {
  const commun = { ...silence, questions: [demander(autre(9), 'Discussion numéro 9', QUESTION)] }
  const { monte } = await ouvrir($, on, { registre: calme, commun, fichiers: enArbre([SIENNE, ...nombreuses(14)]) })
  expect(await cartes(monte)).toEqual(['arbre-ici', ...[9, 1, 2].map(n => `aller-${autre(n)}`)]) // celle qui attend passe devant
  const v = await vueDe(monte)
  expect(textes(v).at(-1)).toBe('+ 11 autres')
  expect(boutons(v, true).filter(cle => cle.startsWith('reste-'))).toHaveLength(11) // une seule de trop se montre, au lieu de s'annoncer
})

essai('dans la fiche de l’origine, celle-ci porte l’état que dit sa carte', async ($, on) => {
  const soeur = rameau(autre(4), autre(90), 'Carte du vol', 30, 'La carte est dessinée.')
  const { monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([MERE, SIENNE, soeur, ...NEES]) })
  const tout = pieces(await vueDe(monte), true)
  // Le point qui précède un texte, dans l'ordre où la vue se lit.
  const pointDe = (dit: string, enFiche: boolean) => {
    const i = tout.findIndex(({ piece, dans }) => piece.type === 'Text' && (piece.children as unknown[]).join('').replaceAll('\u00a0', ' ') === dit && dans.some(estFiche) === enFiche)
    const { borderColor, backgroundColor } = tout.slice(0, i).findLast(({ piece: { props } }) => props?.borderStyle === 'round' && props.padding === 0)!.piece.props!
    return `${String(borderColor)} ${String(backgroundColor)}`
  }
  expect(pointDe('Site de vols en ballon', true)).toBe(pointDe('En cours · 58 %', false))
  expect(pointDe('Carte du vol', true) === pointDe('Site de vols en ballon', true)).toBe(false) // sa sœur est faite
})

essai('au survol, une longue liste en montre dix et compte la suite', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: calme, commun: silence, fichiers: enArbre([SIENNE, ...nombreuses(20)]) })
  const v = await vueDe(monte)
  expect(boutons(v, true).filter(cle => cle.startsWith('reste-'))).toHaveLength(10)
  expect(textes(v, true).at(-1)).toBe('et 6 de plus')
})

essai('en étroit, une seule colonne : l’origine, celle-ci, puis ce qui en est parti', async ($, on) => {
  const { monte } = await ouvrir($, on, enFamille(), ETROIT)
  expect(await cartes(monte)).toEqual(['arbre-origine', 'arbre-ici', `aller-${autre(3)}`, `aller-${autre(2)}`, `aller-${autre(1)}`])
  const v = await vueDe(monte)
  expect(textes(v).slice(0, 2)).toEqual(['Devis : à deux ou en groupe', QUESTION])
  expect(textes(dedans(v).find(n => cleDe(n) === 'arbre')!)).toEqual([
    ...['Le grand voyage', '2 h'],
    ...['Site de vols en ballon', 'En cours', '58 %'],
    ...['Devis : à deux ou en groupe', 'Deux formules chiffrées.', 'À toi', '1 h'],
    ...['Film du vol', 'Le montage avance.', 'En cours', '4 min'],
    ...['Page des tarifs', 'Trois formules posées.', 'Fait', '40 min'],
  ])
})

essai('images cachées dans les réglages : les mêmes lignes, les mêmes traits, et des icônes à la place', async ($, on) => {
  const reglage = { [`${BASE}/affichages/defaut.json`]: '{"disposition":"carte","blocs":{"images":false}}' }
  const { monte } = await ouvrir($, on, { fichiers: enArbre([], reglage) })
  expect(await cartes(monte)).toEqual(['arbre-ici', 'ouvrir-vol:Réservation', 'ouvrir-vol:Page de vente', 'ouvrir-vol:Vieux site'])
  const auRepos = pieces(await vueDe(monte), false).map(({ piece }) => String(piece.props?.source ?? '')).join('')
  expect([auRepos.includes(marque('ballon')), auRepos.includes('class="t"')]).toEqual([false, true])
})

// --- Rien d'ailleurs ---

essai('rien d’une autre discussion n’entre dans « Ici », même au survol', async ($, on) => {
  const { monte } = await ouvrir($, on, {})
  const ici = JSON.stringify(await vueDe(monte))
  expect(ici).toContain('Page de vente')
  expect(intrus(ici, 'demos')).toEqual([])
  for (const nom of ['Vitrine', 'toiture en ardoise', marque('vitrine')]) expect(ici).not.toContain(nom)
})

const enVerger = (id: string, rameaux: Rameau[] = []): Cas => ({ id, contexte: contexte(id, 'Pages de vente du voyage', 'verger'), fichiers: enArbre(rameaux) })
const LEUR = rameau(app(SESSIONS.verger), app(SESSIONS.neuve), 'Pages de vente du voyage', 30)
const DEUX_VERGER: [string, Cas][] = [
  ['celle qui porte la demande', enVerger(SESSIONS.verger, [rameau(app(SESSIONS.neuve), app(SESSIONS.verger), 'Textes de la retraite', 10)])],
  ['celle d’où elle est née', enVerger(SESSIONS.neuve, [rameau(app(SESSIONS.neuve), null, 'Une autre page', 0), LEUR])],
]
for (const [nom, cas] of DEUX_VERGER)
  essai(`une conversation Verger ne s’illustre jamais d’un livrable de Forge : ${nom}`, async ($, on) => {
    const { monte } = await ouvrir($, on, cas)
    for (const portee of ['discussion', 'projet']) {
      if (portee === 'projet') await appuyer(monte, 'onglet-dossier')
      const texte = JSON.stringify(await vueDe(monte))
      expect(texte).toContain(marque('maroc'))
      expect([portee, intrus(texte, 'verger')]).toEqual([portee, []])
    }
  })

// --- Où mène chaque clic ---

essai('un clic sur une discussion y va, sans rien écrire ni envoyer', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, enFamille())
  for (const [cle, id] of [[`aller-${autre(2)}`, autre(2)], ['arbre-origine', autre(90)], ['branche-2-ouvrir', autre(1)]] as const) {
    await appuyer(monte, cle)
    expect([cle, va(monde, id)]).toEqual([cle, 1])
    expect(depose(monde, id)).toBe(undefined)
  }
  expect(monde.champ).toMatchObject({ texte: '', envois: 0 })
})

essai('un clic sur celle-ci ramène à son tableau', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, enFamille())
  const avant = monde.lances.length
  await appuyer(monte, 'arbre-ici')
  expect(await existe(monte, 'arbre-ici')).toBe(false)
  expect(JSON.stringify(await vueDe(monte))).toContain('Page de vente')
  expect(monde.lances).toHaveLength(avant)
})

essai('un clic sur une demande d’ici ouvre son tableau', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: deuxDemandes, commun: silence })
  await appuyer(monte, 'montrer-suite')
  expect(await existe(monte, 'arbre-ici')).toBe(false)
  expect(JSON.stringify(await vueDe(monte))).toContain('Texte') // l'étape où en est cette demande-là
})

essai('un clic sur un livrable, ou sur son image au survol, ouvre sa fiche', async ($, on) => {
  const { monte } = await ouvrir($, on, {})
  for (const cle of ['ouvrir-vol:Page de vente', 'ici-image-0']) {
    await appuyer(monte, cle)
    expect([cle, await existe(monte, 'arbre-ici')]).toEqual([cle, false])
    expect(JSON.stringify(await vueDe(monte))).toContain('Page de vente')
    await appuyer(monte, 'onglet-ici')
    expect([cle, await existe(monte, 'arbre-ici')]).toEqual([cle, true])
  }
})

const REPONSES = { oui: `Oui, vas-y. Je réponds à : « ${QUESTION} »`, non: `Non, ne le fais pas. Je réponds à : « ${QUESTION} » Propose-moi une autre voie, en une phrase.` }
for (const [mot, attendu] of Object.entries(REPONSES))
  essai(`« ${mot} » au survol dépose la réponse là-bas, sans l’envoyer`, async ($, on) => {
    const { monde, monte } = await ouvrir($, on, enFamille())
    await appuyer(monte, `branche-0-${mot}`)
    expect(depose(monde, autre(3))).toBe(attendu)
    expect(va(monde, autre(3))).toBe(1)
    expect(monde.champ).toMatchObject({ texte: '', envois: 0 })
  })

essai('sous les images d’une fiche, chaque nom se lit en entier ou s’arrête sur un mot', async ($, on) => {
  const projets = ['Relevé des tarifs', 'Page de réservation en ligne, avec le calendrier', 'Affiche'].map(nom => ({ nom, etat: 'en-cours', maj: ilYA(5) }))
  const cas: Cas = { ...bloquee, registre: avec(r => r.demandes.push({ ...r.demandes[1]!, id: 'reserver', titre: 'Réserver en ligne', session: 'reserver', app: autre(1), projets })) }
  const { monte } = await ouvrir($, on, cas)
  const sous = pieces(await vueDe(monte), true).filter(({ piece, dans }) => piece.type === 'Text' && dans.some(x => /^branche-\d-image-/.test(cleDe(x))))
  expect(sous.map(({ piece }) => (piece.children as unknown[]).join(''))).toEqual(expect.arrayContaining(['Relevé des tarifs', 'Page de réservation', 'Affiche']))
  expect(sous.filter(({ piece }) => String(piece.children) === 'Relevé des tarifs').every(({ piece }) => piece.props?.maxLines === 2)).toBe(true)
})

essai('une question ouverte ne se tranche pas par oui ou non : elle prépare la réponse', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, enFamille('Quelle photo en premier ?'))
  expect(await existe(monte, 'branche-0-oui')).toBe(false)
  await appuyer(monte, 'branche-0-repondre')
  expect(depose(monde, autre(3))).toBe('Je réponds à : « Quelle photo en premier ? »\n')
  expect(monde.champ.envois).toBe(0)
})

essai('une question coupée dans la fiche d’une discussion ne propose ni oui ni non', async ($, on) => {
  const longue = `Je remplace ${'la photo du four, celle de la terrasse et celle du jardin, '.repeat(5)}partout ?`
  const { monte } = await ouvrir($, on, enFamille(longue))
  expect([await existe(monte, 'branche-0-oui'), await existe(monte, 'branche-0-non'), await existe(monte, 'branche-0-repondre')]).toEqual([false, false, true])
})

essai('débloquer depuis le survol dépose le geste exact dans la discussion bloquée', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, bloquee)
  await appuyer(monte, 'branche-0-geste')
  expect(depose(monde, autre(1))).toBe("Débloque « Paiement ». Tu avais noté : « Clé à créer » Règle-le toi-même si tu peux. Sinon, dis-moi en une phrase le geste exact que j'ai à faire, avec le lien.")
  expect(monde.champ.envois).toBe(0)
})

// --- « Nouvelle discussion ? » ---

const REPRISE = "Reprends « Une page pour les groupes », à l'étape « Texte ». Dis-moi en trois lignes où ça en est et ce qui bloque, puis avance sur la prochaine étape. N'envoie, ne publie et ne paie rien sans mon accord."
for (const cle of ['arbre-nouvelle', 'nouvelle-ouvrir'])
  essai(`déjà lourde, avec une autre demande ouverte : « ${cle} » prépare la neuve, sans l’envoyer`, async ($, on) => {
    const { monde, monte } = await ouvrir($, on, { registre: deuxDemandes, commun: silence, fichiers: enArbre([], lourde(52)) })
    expect(textes(await vueDe(monte)).slice(-2)).toEqual(['Nouvelle discussion ?', 'Une page pour les groupes'])
    await appuyer(monte, cle)
    expect(monde.lances.filter(l => l.includes(`claude://code/new?q=${encodeURIComponent(REPRISE)}&`))).toHaveLength(1)
    expect(monde.champ).toMatchObject({ texte: '', envois: 0 })
  })

const SANS_RAISON: [string, Cas][] = [
  ['légère', { registre: deuxDemandes, commun: silence, fichiers: enArbre([], lourde(12)) }],
  ['lourde, mais sans autre demande', { registre: calme, commun: silence, fichiers: enArbre([], lourde(52)) }],
]
for (const [nom, cas] of SANS_RAISON)
  essai(`${nom}, elle ne propose rien`, async ($, on) => {
    const { monte } = await ouvrir($, on, cas)
    expect(await existe(monte, 'arbre-nouvelle')).toBe(false)
  })

// --- La portée « Projet » ---

essai('le projet : chaque ligne dit de quelle discussion il s’agit, celle-ci est marquée et devant', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, {})
  await appuyer(monte, 'onglet-dossier')
  expect(await cartes(monte)).toEqual(['arbre-ici', `aller-${app(SESSIONS.vitrine)}`])
  expect(textes(await vueDe(monte))).toEqual([
    ...['Démos', '2 en cours'],
    ...['Site de vols en ballon', 'Ici · Revue', 'À toi', '58 %'],
    ...['Vitrine du couvreur', 'Je garde la toiture en ardoise ?', 'À toi', '70 %'],
  ])
  await appuyer(monte, `aller-${app(SESSIONS.vitrine)}`)
  expect(va(monde, app(SESSIONS.vitrine))).toBe(1)
})

essai('du projet, un clic sur « Ici » revient au tableau de cette discussion, pas à celui du projet', async ($, on) => {
  const { monte } = await ouvrir($, on, {})
  await appuyer(monte, 'onglet-dossier')
  await appuyer(monte, 'arbre-ici')
  const texte = JSON.stringify(await vueDe(monte))
  expect(await existe(monte, 'arbre-ici')).toBe(false)
  expect(texte).toContain('Page de vente')
  expect(texte).not.toContain('Vitrine')
})

const beaucoup = avec(r => {
  for (let i = 1; i <= 6; i++) r.demandes.push({ ...r.demandes[1]!, id: `d${i}`, titre: `Démo numéro ${i}`, session: `s${i}`, app: autre(i), pct: i * 10, projets: [] })
})
for (const [colonnes, entree] of [[GRAND, 'onglet-dossier'], [ETROIT, 'menu-projet']] as const)
  essai(`un projet chargé, à ${colonnes} colonnes : quatre discussions, et le reste compté`, async ($, on) => {
    const { monte } = await ouvrir($, on, { registre: beaucoup }, colonnes)
    await appuyer(monte, entree)
    expect(await cartes(monte)).toHaveLength(4)
    expect(textes(await vueDe(monte)).at(-1)).toBe('+ 4 autres')
  })

essai('un projet où rien n’est ouvert le dit en trois mots', async ($, on) => {
  const id = SESSIONS.neuve
  const { monte } = await ouvrir($, on, { id, commun: silence, contexte: contexte(id, 'Une page vide', 'films') })
  await appuyer(monte, 'onglet-dossier')
  expect(textes(await vueDe(monte)).at(-1)).toBe('Rien en cours')
})

// --- Les pièges du moteur, dans tous les cas et à toutes les largeurs ---

// Un bouton natif sous une hauteur chiffrée, ou empilé avec des frères, s'écrase ; une carte qui ne peint rien montre son étiquette.
const pieges = (v: Piece): string[] =>
  pieces(v, true).flatMap(({ piece, dans }) => {
    if (piece.type !== 'Button') return []
    const [cle, contenu] = [cleDe(piece), dedans(piece)]
    const dit = (faute: string, estVraie: boolean) => (estVraie ? [`${cle} : ${faute}`] : [])
    const sansNom = dit('sans étiquette', !/\p{L}/u.test(String(piece.props?.label ?? '')))
    if (contenu.length === 0) {
      const parent = dans.at(-1)!
      return [...sansNom, ...dit('sous une hauteur chiffrée', dans.some(x => typeof x.props?.height === 'number')), ...dit('empilé', parent.props?.flexDirection === 'column' && dedans(parent).length > 1)]
    }
    const tout = contenu.flatMap(x => pieces(x, true).map(y => y.piece))
    const estPeinte = contenu.some(x => x.props?.borderStyle || x.props?.backgroundColor) || tout.some(x => x.type === 'Svg')
    const deborde = tout.some(x => x.props?.position === 'absolute' || x.hover?.display || Object.entries(x.props ?? {}).some(([nom, v]) => /^(margin|left|top|right|bottom)/.test(nom) && typeof v === 'number' && v < 0))
    return [...sansNom, ...dit('ne peint rien', !estPeinte), ...dit('sort de sa carte', deborde)]
  })

const TOUS: [string, Cas][] = [
  ['une famille', enFamille()],
  ['un point bloqué', bloquee],
  ['une discussion seule', {}],
  ['quatorze discussions', { registre: calme, commun: silence, fichiers: enArbre([SIENNE, ...nombreuses(14)]) }],
  ['une proposition', { registre: deuxDemandes, commun: silence, fichiers: enArbre([], lourde(52)) }],
]
for (const [nom, cas] of TOUS)
  for (const colonnes of [GRAND, MOYEN, ETROIT])
    essai(`${nom}, à ${colonnes} colonnes : boutons entiers, cartes peintes, une clé par geste, un seul bouton plein`, async ($, on) => {
      const { monte } = await ouvrir($, on, cas, colonnes)
      const scruter = async () => {
        const v = await vueDe(monte)
        const cles = boutons(v, true)
        expect(pieges(v)).toEqual([])
        expect(cles.filter((cle, i) => cles.indexOf(cle) !== i)).toEqual([])
        expect(pieces(v, false).filter(({ piece }) => piece.props?.variant === 'primary').length <= 1).toBe(true)
        expect([...new Set(pieces(v, false).flatMap(({ piece }) => (piece.type === 'Text' ? [String(piece.props?.size)] : [])))].filter(x => !['body', 'footnote', 'caption'].includes(x))).toEqual([])
        expect(/undefined|NaN|\[object/.test(JSON.stringify(v))).toBe(false)
      }
      await scruter()
      await appuyer(monte, colonnes === ETROIT ? 'menu-projet' : 'onglet-dossier')
      await scruter()
    })

// --- Les règles, seules ---

test('chaque coude finit au milieu de sa ligne, et « + N autres » a le sien', () => {
  const lignes = [ETATS.attend, ETATS.travaille, ETATS.pause, ETATS.fini].map(etat => ({ etat, arret: 0 }))
  expect(boutsDe(lignes, true, { hauteur: 52, entre: 8 }).map(b => [b.y, b.ton])).toEqual([[26, 'toi'], [86, null], [146, null], [206, null], [250, null]])
  expect(boutsDe(lignes.slice(0, 2), false, { hauteur: 44, entre: 4 }).map(b => b.y)).toEqual([22, 70])
})

test('l’arbre ne dépasse jamais la place qu’on lui donne, et montre tout ce qu’il peut', () => {
  for (const m of [{ hauteur: 52, entre: 8 }, { hauteur: 44, entre: 4 }])
    for (let total = 1; total <= 20; total++)
      for (let place = 80; place <= 288; place++) {
        const n = combienTiennent(total, place, m)
        const suivante = n + 1
        expect(n >= 1 && n <= Math.min(4, total) && hauteurDe(n, n < total, m) <= place).toBe(true)
        expect(suivante <= Math.min(4, total) && hauteurDe(suivante, suivante < total, m) <= place).toBe(false)
      }
})

test('la largeur d’un texte se compte à la lettre : elle suit celle que l’application dessine', () => {
  // Relevé dans la police de l'application, légende de 12 pixels.
  const releves: [string, number][] = [['En cours', 49.3], ['En pause', 51.7], ['Bloqué', 39.5], ['À toi', 26.8], ['Fait', 20.8], ['à l’instant', 54.7], ['40 min', 38.1], ['2 h', 17.5], ['1 j', 13.5]]
  for (const [mot, vraie] of releves) expect([mot, Math.abs(largeurDe(mot, LETTRE.point) - vraie) < 1]).toEqual([mot, true])
  expect(colonneDe(['Fait', '2 h'])).toBe(35)
  expect(colonneDe(['Fait', 'En cours', '4 min'])).toBe(63)
})

test('un texte trop long prend toute sa place, en mots entiers, sans trois points ni petit mot au bout', () => {
  const phrase = 'Douze fichiers lus, deux bugs corrigés et le relevé des couleurs refait.'
  const mots = phrase.split(' ')
  const liaisons = ['et', 'le', 'des', 'deux']
  for (let place = 60; place < 460; place++) {
    const dit = auMot(phrase, place, LETTRE.point)
    expect(largeurDe(dit, LETTRE.point) <= place).toBe(true)
    if (dit === phrase) continue
    const n = dit.split(' ').length
    expect(mots.slice(0, n).join(' ').replace(/[,.]$/, '')).toBe(dit)
    expect(liaisons.includes(mots[n - 1]!)).toBe(false)
    const suivant = mots.findIndex((mot, i) => i >= n && !liaisons.includes(mot))
    expect(largeurDe(mots.slice(0, suivant + 1).join(' '), LETTRE.point) > place).toBe(true)
  }
})

test('sur deux lignes étroites, un nom garde des mots entiers, ou son complément quand il ne resterait qu’un mot', () => {
  const dit = (nom: string) => nomEnDeux(nom, 88, LETTRE.point)
  expect(dit('À lancer sur Skydive')).toBe('À lancer sur Skydive')
  expect(dit('Page de réservation en ligne')).toBe('Page de réservation')
  // Un mot composé passe à la ligne après son trait d'union.
  expect(dit('Vue sous-conversations')).toBe('Vue sous-conversations')
  expect(dit('Carte des sous-conversations')).toBe('Sous-conversations')
  // Rien de mieux à garder : le premier mot reste entier.
  expect(dit('Démonstration multiplateformes')).toBe('Démonstration')
})

test('un nom long se dit par son début, sauf quand deux lignes se diraient pareil', () => {
  const place = 180
  const dits = (...noms: string[]) => nomsCourts(noms.map(nom => ({ nom, place }))).map(n => n.texte)
  expect(dits('Version partageable : installer en un clic', 'Relecture')).toEqual(['Version partageable', 'Relecture'])
  const [a, b] = dits('Version partageable : installer en un clic', 'Version partageable : la page')
  expect(a === b).toBe(false)
})

test('sous une carte qui porte déjà ce début, un nom long se dit par sa suite', () => {
  const [nom, place] = ['Barre de pilotage : le GPS de tes projets', 180]
  expect(nomsCourts([{ nom, place }], 'Relecture')).toEqual([{ texte: 'Barre de pilotage', lignes: 1 }])
  for (const carte of ['Barre de pilotage', nom]) expect(nomsCourts([{ nom, place }], carte)).toEqual([{ texte: 'Le GPS de tes projets', lignes: 1 }])
  expect(nomsCourts([{ nom, place: 400 }], 'Barre de pilotage')).toEqual([{ texte: nom, lignes: 1 }])
  // Deux noms au même début, trop longs pour deux lignes : chacun garde ce qui le distingue.
  const jumeaux = ['Dépliant de la maison : première version avec les photos du matin', 'Dépliant de la maison : deuxième version avec les tarifs de groupe']
  const dits = nomsCourts(jumeaux.map(x => ({ nom: x, place: 150 }))).map(n => n.texte)
  expect([dits[0]!.startsWith('Première version'), dits[1]!.startsWith('Deuxième version')]).toEqual([true, true])
})

test('une durée se lit sans « il y a »', () => {
  expect([4, 40, 180, 60 * 26].map(minutes => court(MAINTENANT - minutes * 60_000, MAINTENANT))).toEqual(['4 min', '40 min', '3 h', '1 j'])
  expect(court(0, MAINTENANT)).toBe('')
})

test('sans image, la case d’une carte prend la teinte de son état ; au repos elle reste grise', () => {
  expect(vignette(null, 64, 40, 'discussions', 6, 'bien')).toContain('var(--t)')
  expect(vignette(null, 64, 40, 'discussions', 6)).not.toContain('var(--t)')
  expect(vignette('data:image/png;base64,AAAA', 64, 40, 'discussions', 6, 'bien')).not.toContain('var(--t)')
})
