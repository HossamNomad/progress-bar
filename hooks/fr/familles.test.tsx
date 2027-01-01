// La famille d'une discussion : relire les liens sans confiance, remonter à la plus haute connue, ranger ses branches.
import { expect, test } from 'claude-code/testing'

import type { Commun, Demande, Rameau } from '../../types'
import { cheminVers, contient, descendants, familleDe, lireFamilles, nomNet } from './familles'
import type { Conso } from './gps'
import { MAINTENANT, ilYA } from './monde'
import { lireRegistre } from './regle'

const MINUTE = 60_000
const JOUR = 24 * 60 * MINUTE
const autre = (n: number) => `local_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const rameau = (id: string, parent: string | null = null, suite: Partial<Rameau> = {}): Rameau => ({ app: id, titre: `Conversation ${id.slice(-2)}`, parent, rapport: '', vu: MAINTENANT - MINUTE, estArchivee: false, ...suite })
const vivante = (id: string, etat: string, tourne = false, vu = MAINTENANT - MINUTE): Commun['sessions'][number] => ({ app: id, titre: '', etat, tourne, vu, groupe: '' })

type Connu = Parameters<typeof familleDe>[0]
const famille = (rameaux: Rameau[], ici: string | null, suite: Partial<Connu> = {}) => familleDe({ rameaux, app: ici, sessions: [], demandes: [], conso: null, maintenant: MAINTENANT, ...suite })

// --- Relire les liens, sans confiance ---

test('un relevé illisible, vide ou d’une autre forme donne une carte sans famille', () => {
  for (const texte of ['', '{', 'null', '42', '"mot"', '{}', '{"rameaux":5}', '{"rameaux":{}}', '[null,3,"a",[]]']) expect(lireFamilles(texte)).toEqual([])
})

test('une ligne abîmée se saute, les autres se lisent', () => {
  const lus = lireFamilles(
    JSON.stringify({
      maj: 1,
      rameaux: [
        { app: 'pas une conversation', titre: 'A' },
        { app: autre(1), titre: `  Un  titre${' long'.repeat(60)}`, parent: autre(1), vu: 'hier', rapport: 'Livré.⏎Livré.' },
        { app: autre(1), titre: 'Le même, une seconde fois' },
        { app: autre(2), titre: 7, parent: 'ailleurs', vu: 12, estArchivee: 'oui' },
        { app: autre(3), titre: 'Trois', parent: autre(1), vu: 5, estArchivee: true },
      ],
    }),
  )
  expect(lus.map(r => r.app)).toEqual([autre(1), autre(2), autre(3)])
  expect(lus[0]).toMatchObject({ parent: null, vu: 0, rapport: 'Livré.', estArchivee: false })
  expect(lus[0]!.titre.startsWith('Un titre long')).toBe(true)
  expect(lus[0]!.titre.length <= 160).toBe(true)
  expect(lus[1]).toMatchObject({ titre: '', parent: null, vu: 12, estArchivee: false })
  expect(lus[2]).toMatchObject({ parent: autre(1), estArchivee: true })
})

test('un relevé énorme reste borné', () => {
  const beaucoup = Array.from({ length: 3500 }, (_, i) => rameau(autre(i + 1), i > 0 ? autre(1) : null))
  const lus = lireFamilles(JSON.stringify({ rameaux: beaucoup }))
  expect(lus.length).toBe(3000)
  expect(famille(lus, autre(1))!.total <= 400).toBe(true)
  // Une très longue lignée s'arrête aussi.
  const lignee = Array.from({ length: 40 }, (_, i) => rameau(autre(i + 1), i > 0 ? autre(i) : null))
  expect(famille(lignee, autre(1))!.total <= 14).toBe(true)
})

// --- Retrouver d'où tout est parti ---

test('la racine est la plus haute que l’on connaisse', () => {
  const rameaux = [rameau(autre(1), autre(99)), rameau(autre(2), autre(1)), rameau(autre(3), autre(2)), rameau(autre(4), autre(1)), rameau(autre(5))]
  const f = famille(rameaux, autre(3))!
  expect(f.racine.app).toBe(autre(1)) // son propre parent est inconnu : la montée s'arrête là
  expect(f.total).toBe(4)
  expect(cheminVers(f.racine, autre(3)).map(n => n.app)).toEqual([autre(1), autre(2), autre(3)])
  expect(cheminVers(f.racine, autre(3)).at(-1)!.estIci).toBe(true)
  expect(contient(f.racine, autre(4))).toBe(true)
  expect(contient(f.racine, autre(5))).toBe(false)
  expect(descendants(f.racine)).toHaveLength(3)
})

test('sans parent ni enfant connus, pas de famille', () => {
  expect(famille([], null)).toBe(null)
  expect(famille([rameau(autre(1))], null)).toBe(null)
  expect(famille([], autre(1))).toBe(null)
  expect(famille([rameau(autre(1), autre(99)), rameau(autre(2))], autre(1))).toBe(null)
})

test('des parents en rond ne font pas tourner la carte sans fin', () => {
  const rond = [rameau(autre(1), autre(3)), rameau(autre(2), autre(1)), rameau(autre(3), autre(2))]
  for (const ici of [1, 2, 3]) {
    const f = famille(rond, autre(ici))!
    expect(f.total).toBe(3)
    expect([f.racine, ...descendants(f.racine)].filter(n => n.estIci)).toHaveLength(1)
  }
})

test('les branches utiles d’abord : au travail, en attente, en pause, finies, rangées', () => {
  const rameaux = [
    rameau(autre(1)),
    rameau(autre(2), autre(1), { estArchivee: true }),
    rameau(autre(3), autre(1), { rapport: 'Tout est livré.' }),
    rameau(autre(4), autre(1), { vu: MAINTENANT - 3 * JOUR }),
    rameau(autre(5), autre(1), { vu: MAINTENANT - JOUR }),
    rameau(autre(6), autre(1)),
    rameau(autre(7), autre(1)),
    rameau(autre(8), autre(1), { vu: MAINTENANT - 9 * JOUR }),
  ]
  const sessions = [vivante(autre(6), 'needs_input', true), vivante(autre(7), 'working', true), vivante(autre(8), 'needs_input', false, MAINTENANT - 9 * JOUR)]
  const { enfants } = famille(rameaux, autre(1), { sessions })!.racine
  expect(enfants.map(n => n.etat)).toEqual(['travaille', 'attend', 'pause', 'pause', 'pause', 'fini', 'archivee'])
  // À état égal, la plus récente passe devant ; une question vieille de plus de sept jours n'appelle plus.
  expect(enfants.map(n => n.app)).toEqual([7, 6, 5, 4, 8, 3, 2].map(autre))
})

test('une branche porte l’avancée de ses demandes et sa part de la semaine', () => {
  const demandes = lireRegistre({
    demandes: [
      { id: 'a', titre: 'A', front: 'x', app: autre(2), statut: 'en cours', pct: 40, maj: ilYA(10) },
      { id: 'b', titre: 'B', front: 'x', app: autre(2), statut: 'en cours', pct: 60, maj: ilYA(10) },
      { id: 'c', titre: 'C', front: 'x', app: autre(3), statut: 'fini', maj: ilYA(10) },
    ],
  }) as Demande[]
  const conso: Conso = { maj: 1, semaine: 30, debut: null, retour: null, parPourcent: 10, plan: null, codex: null, sessions: { u: { usd: 25, jour: [], app: autre(2) }, v: { usd: 5, jour: [], app: autre(2) } } }
  const { racine } = famille([rameau(autre(1)), rameau(autre(2), autre(1)), rameau(autre(3), autre(1))], autre(1), { demandes, conso })!
  const [ouverte, finie] = racine.enfants
  expect(ouverte).toMatchObject({ app: autre(2), pct: 50, part: 3 })
  expect(finie).toMatchObject({ app: autre(3), pct: 100, part: null, etat: 'fini' })
})

test('un nom se lit sans son compteur ni sa parenthèse', () => {
  expect(nomNet('Barre de pilotage · 5/9 · Crédits')).toBe('Barre de pilotage')
  // Le nom peut porter un pourcentage à la place des étapes : il part aussi, avec ce qui le suit.
  expect(nomNet('Vitrine du café · 90 % · Une seule')).toBe('Vitrine du café')
  expect(nomNet('Vitrine du café · 90%')).toBe('Vitrine du café')
  // Un pourcentage qui fait partie du sujet reste.
  expect(nomNet('Remise de 20 % sur la carte')).toBe('Remise de 20 % sur la carte')
  expect(nomNet('Vitrine du couvreur (reprise)')).toBe('Vitrine du couvreur')
  expect(nomNet('(essai)')).toBe('(essai)')
  expect(nomNet('')).toBe('Conversation sans nom')
})
