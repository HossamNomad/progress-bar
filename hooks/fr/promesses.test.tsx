// Ce que la barre promet partout, dans chaque vue, à chaque largeur et à chaque hauteur : rien ne se tranche sans avoir été lu,
// les mêmes choses se comptent pareil d'une vue à l'autre, et chaque flèche fait ce qu'elle dit.
import { expect, test } from 'claude-code/testing'

import { pesLourd } from './gps'
import { BASE, SESSIONS, aLEcran, app, appuyer, essai, etapes, existe, ilYA, lu, monterBarre, ouvrirMonde, registre } from './monde'
import type { Monte } from './monde'

const VUES = ['retour', 'liste', 'kanban', 'galerie', 'carte'] as const
const NIVEAUX = ['tout', 'detail'] as const
const LARGEURS = [88, 48]
const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`

const regle = (disposition: string, niveau = 'tout') => ({ [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition, niveau }) })
const creation = (nom: string, etat = 'en-cours', suite: object = {}) => ({ nom, etat, etatLe: ilYA(3000), maj: ilYA(3000), ...suite })
const avec = (projets: object[], plus: object = {}) => {
  const r = registre() as unknown as { demandes: object[] }
  Object.assign(r.demandes[0]!, plus, { projets })
  return r
}
const dits = (fin: string) => [
  { role: 'user', text: 'Fais la page' },
  { role: 'assistant', text: `La page est prête.\n\n${fin}` },
]

// Un geste qui tranche d'un clic. « Lire » et « Répondre » n'en sont pas : ils montrent, ou laissent écrire.
const tranche = (textes: string[]) => textes.filter(x => /^(Dire oui|C[’']est fait|Oui|Non)\b/.test(x))

// Chaque largeur et chaque onglet qu'une vue propose.
const partout = async (monter: (colonnes: number) => Promise<Monte>, faire: (ou: string, monte: Monte) => Promise<void>) => {
  for (const colonnes of LARGEURS) {
    const monte = await monter(colonnes)
    await faire(`${colonnes}, ici`, monte)
    if (!(await existe(monte, 'onglet-dossier'))) continue
    await appuyer(monte, 'onglet-dossier')
    await faire(`${colonnes}, projet`, monte)
  }
}

// --- Rien ne se tranche sans avoir été lu ---

const FIN = 'à partir de lundi prochain.'
const LONGUE = `Attend ton accord pour publier la nouvelle page du vol avec les photos de Paul et les tarifs de la saison prochaine, revus hier soir après son appel, sachant que la mise en ligne remplace l'ancienne page, coupe la réservation pendant deux jours et coûte 400 euros par mois ${FIN}`

for (const vue of VUES)
  for (const niveau of NIVEAUX)
    essai(`${vue}, ${niveau} : aucun « oui » tout fait sous une note qui n’est pas montrée en entier`, async ($, on) => {
      const monde = ouvrirMonde(on, { registre: avec([creation('Page', 'developpe', { attend: 'toi', note: LONGUE, apercu: 'C:/a/ballon.png' })]), fichiers: regle(vue, niveau) })
      await partout(
        colonnes => monterBarre($, monde, colonnes),
        async (ou, monte) => {
          const textes = await aLEcran(monte)
          if (!textes.join(' ').includes(FIN)) expect([ou, ...tranche(textes)]).toEqual([ou])
        },
      )
    })

essai('« Lire » ouvre la fiche : la note y est entière, et c’est là qu’on répond', async ($, on) => {
  const monde = ouvrirMonde(on, { registre: avec([creation('Page', 'developpe', { attend: 'toi', note: LONGUE })]) })
  const monte = await monterBarre($, monde)
  expect(await aLEcran(monte, 'decision')).toContain('Lire')
  await appuyer(monte, 'decision-geste')
  expect([monde.champ.texte, monde.champ.envois]).toEqual(['', 0])
  // Une seule phrase se lit sans son point final. Lue en entier, elle se tranche d'un clic, sans que rien ne parte.
  expect((await aLEcran(monte)).join(' ')).toContain(FIN.replace('.', ''))
  await appuyer(monte, 'geste')
  expect(monde.champ.texte).toContain('Page')
  expect(monde.champ.envois).toBe(0)
})

for (const vue of VUES)
  essai(`${vue} : un choix se répond avec ses mots, jamais par un « oui »`, async ($, on) => {
    const monde = ouvrirMonde(on, { registre: avec([creation('Logo', 'developpe', { attend: 'toi', note: 'Attend ton choix entre le logo bleu et le logo rouge.' })]), fichiers: regle(vue) })
    await partout(
      colonnes => monterBarre($, monde, colonnes),
      async (ou, monte) => expect([ou, ...tranche(await aLEcran(monte))]).toEqual([ou]),
    )
  })

// Le prix, la suppression, la coupure se disent souvent juste avant la question.
const ENGAGEANTE = "Elle remplace l'ancienne et coupe les réservations deux jours. Cela coûte 400 euros par mois. Je la publie ?"
for (const niveau of NIVEAUX)
  essai(`${niveau} : « Oui » ne s’offre que là où le prix et la coupure se lisent aussi`, async ($, on) => {
    const monde = ouvrirMonde(on, { registre: avec([creation('Alpha')]), messages: dits(ENGAGEANTE), fichiers: regle('retour', niveau) })
    for (const colonnes of LARGEURS) {
      const monte = await monterBarre($, monde, colonnes)
      for (const vue of VUES) {
        if (await existe(monte, `vue-${vue}`)) await appuyer(monte, `vue-${vue}`)
        const textes = await aLEcran(monte)
        const estLue = textes.join(' ').includes('coupe les réservations deux jours') && textes.join(' ').includes('400 euros par mois')
        if (!estLue) expect([colonnes, vue, ...tranche(textes)]).toEqual([colonnes, vue])
      }
    }
  })

const VOIES = ['Publier la page tout de suite avec les anciens tarifs', 'Attendre les nouveaux tarifs de Paul', 'Supprimer définitivement la page']
essai('un choix montre le nom entier de chaque voie, ou laisse écrire : jamais un début qui dit autre chose', async ($, on) => {
  const lignes = `Voici les options :\n\nA. **${VOIES[0]!}** : les clients la voient ce soir\nB. **${VOIES[1]!}** : lundi au plus tôt\nC. **${VOIES[2]!}** : on perd les réservations\n\nLaquelle tu préfères ?`
  const monde = ouvrirMonde(on, { messages: dits(lignes) })
  for (const colonnes of LARGEURS) {
    const monte = await monterBarre($, monde, colonnes)
    for (const vue of VUES) {
      if (await existe(monte, `vue-${vue}`)) await appuyer(monte, `vue-${vue}`)
      const debuts = (await aLEcran(monte)).filter(x => x.length > 1 && VOIES.some(voie => voie.startsWith(x.trim()) && voie !== x))
      expect([colonnes, vue, ...debuts]).toEqual([colonnes, vue])
    }
  }
})

const LONGUES = [...VOIES, 'Repousser la mise en ligne au mois prochain pour refaire toutes les photos']
const ENGAGE = 'La mise en ligne coupe les réservations pendant deux jours et coûte quarante euros par mois, à partir de lundi prochain. '
for (const [ou, avant] of [['une question courte', ''], ['une question avec ce qu’elle engage', ENGAGE]] as const)
  for (const combien of [2, 3, 4])
    essai(`${combien} voies écrites sous ${ou} se montrent toutes, ou se comptent`, async ($, on) => {
      const lignes = LONGUES.slice(0, combien).map((nom, i) => `${'ABCD'[i]!}. ${nom}`)
      const monde = ouvrirMonde(on, { messages: dits(`${avant}Laquelle je prends ?\n${lignes.join('\n')}`) })
      for (const colonnes of LARGEURS) {
        const textes = await aLEcran(await monterBarre($, monde, colonnes))
        const vues = textes.filter(x => /^[ABCD]$/.test(x)).join('')
        const comptees = Number(textes.map(x => /^\+ (\d) autres? voies?$/.exec(x)?.[1]).find(Boolean) ?? 0)
        expect([colonnes, vues, vues.length + comptees]).toEqual([colonnes, 'ABCD'.slice(0, vues.length), combien])
        // Jusqu'à trois, aucune ne se cache.
        if (combien <= 3) expect([colonnes, comptees]).toEqual([colonnes, 0])
      }
    })

essai('quatre voies se nomment toutes les quatre', async ($, on) => {
  const monde = ouvrirMonde(on, { messages: dits('Pour la suite, tu veux le bleu, le rouge, le vert ou le jaune ?') })
  const monte = await monterBarre($, monde)
  const textes = await aLEcran(monte)
  expect(textes.filter(x => /^[ABCD]$/.test(x))).toEqual([])
  for (const voie of ['bleu', 'rouge', 'vert', 'jaune']) expect(textes.some(x => x.toLowerCase().includes(voie))).toBe(true)
})

// --- Les mêmes choses, dites et comptées pareil partout ---

for (const vue of VUES)
  essai(`${vue} : cent pour cent en cours n’est pas « terminé »`, async ($, on) => {
    const monde = ouvrirMonde(on, { registre: avec([creation('Alpha', 'en-cours', { pct: 100 }), creation('Bêta', 'en-cours', { pct: 480 })]), fichiers: regle(vue) })
    await partout(
      colonnes => monterBarre($, monde, colonnes),
      async (ou, monte) => expect([ou, ...(await aLEcran(monte)).filter(x => /termin|480/i.test(x))]).toEqual([ou]),
    )
  })

// Toutes les étapes cochées, deux créations encore en cours : rien ne dit « fini », et chaque vue compte les mêmes cinq points.
const COCHEES = () => avec([creation('Plans de nuit', 'en-cours', { note: 'Deux plans refaits ce soir' }), creation('Musique', 'en-cours')], { etapes: etapes('Choix des plans de nuit*', 'Montage*', 'Relecture*') })
for (const colonnes of LARGEURS)
  essai(`${colonnes} colonnes : toutes les étapes cochées, ce qui reste à créer se compte encore`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, { registre: COCHEES() }), colonnes)
    // En large, le tableau compte par état : trois faits et deux en cours, donc toujours cinq.
    const attendu: Record<string, string[]> = { retour: colonnes === 88 ? ['3 faits', '2 en cours'] : ['3 sur 5'], liste: ['3 étapes sur 5'], kanban: ['3 étapes sur 5 · 73 %'] }
    for (const vue of Object.keys(attendu)) {
      await appuyer(monte, `vue-${vue}`)
      const textes = await aLEcran(monte)
      expect([vue, ...attendu[vue]!.filter(dit => !textes.some(x => x.startsWith(dit)))]).toEqual([vue])
      expect([vue, ...textes.filter(x => /(?:^|\s)3(?:\/| étapes sur | sur )3(?:\s|$)|Tout est fait/.test(x))]).toEqual([vue])
    }
  })

essai('Kanban : une création en cours dont les étapes sont cochées dit où elle en est, sans « 3/3 »', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { registre: COCHEES(), fichiers: regle('kanban') }))
  // Le dedans d'une carte est un bouton : il se lit dans le dessin brut.
  const brut = JSON.stringify(await monte.dessin.drawn())
  expect(brut.match(/"(\d+)\/\1"/g)).toBe(null)
  expect(brut).toContain('Deux plans refaits')
})

essai('un nom écrit autrement qu’en lettres latines se lit aussi', async ($, on) => {
  const monde = ouvrirMonde(on, { registre: avec([creation('مرحبا', 'bloque')], { etapes: etapes('Page*', 'שלום', '😀') }) })
  const monte = await monterBarre($, monde)
  for (const vue of ['kanban', 'liste']) {
    await appuyer(monte, `vue-${vue}`)
    const textes = (await aLEcran(monte)).join(' ')
    for (const nom of ['مرحبا', 'שלום', '😀']) expect([vue, nom, textes.includes(nom)]).toEqual([vue, nom, true])
  }
})

const NOMS = ['Invitation à la retraite de Versailles en janvier', 'Présentation du séminaire professionnel de printemps', 'Bibliothèque des photographies du voyage']
for (const vue of VUES)
  for (const niveau of NIVEAUX)
    essai(`${vue}, ${niveau} : un nom trop long perd des mots entiers, jamais un morceau de mot`, async ($, on) => {
      const monde = ouvrirMonde(on, { registre: avec(NOMS.map((nom, i) => creation(nom, i ? 'en-cours' : 'developpe'))), fichiers: regle(vue, niveau) })
      for (const colonnes of LARGEURS) {
        const textes = await aLEcran(await monterBarre($, monde, colonnes))
        const coupes = textes.filter(x => x.length > 6 && NOMS.some(nom => nom !== x && nom.startsWith(x) && nom[x.length] !== ' '))
        expect([colonnes, ...coupes]).toEqual([colonnes])
      }
    })

test('le crédit ne passe à l’orange que si la semaine se tend', () => {
  expect([pesLourd(12, 60), pesLourd(2, 95), pesLourd(12, 85)]).toEqual([false, false, true])
})

// --- Naviguer : on garde sa place, et chaque flèche fait ce qu'elle dit ---

essai('agrandir puis réduire, changer d’onglet puis revenir : chaque vue se retrouve telle quelle', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  const dessin = async () => JSON.stringify(await aLEcran(monte))
  const perdues: string[] = []
  for (const vue of VUES) {
    await appuyer(monte, `vue-${vue}`)
    const avant = await dessin()
    for (const allerRetour of [['plus', 'moins'], ['onglet-dossier', 'onglet-ici'], ['onglet-atoi', 'onglet-ici']]) {
      for (const cle of allerRetour) await appuyer(monte, cle)
      if ((await dessin()) !== avant) perdues.push(`${vue} : ${allerRetour.join(' puis ')}`)
    }
  }
  expect(perdues).toEqual([])
})

essai('agrandir ou réduire le projet laisse dans le projet, à chaque vue', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  const estLeProjet = async () => (await aLEcran(monte)).some(x => /Vitrine ardoise|Vitrine du couvreur/.test(x))
  await appuyer(monte, 'onglet-dossier')
  const vues: string[] = []
  for (const vue of VUES) {
    // Le Kanban n'est pas offert ici : dans ce projet, toutes les demandes en sont au même point.
    if (!(await existe(monte, `vue-${vue}`))) continue
    vues.push(vue)
    await appuyer(monte, `vue-${vue}`)
    const suivi = [await estLeProjet()]
    for (const cle of ['plus', 'moins']) {
      await appuyer(monte, cle)
      suivi.push(await estLeProjet())
    }
    expect([vue, ...suivi]).toEqual([vue, true, true, true])
  }
  expect(vues).toEqual(['retour', 'liste', 'galerie', 'carte'])
})

essai('une fiche ouverte se referme d’abord ; la barre ne se réduit qu’au clic suivant', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  const avant = JSON.stringify(await aLEcran(monte))
  await appuyer(monte, 'ouvrir-vol:Réservation')
  expect(await existe(monte, 'fiche-fermer')).toBe(true)
  await appuyer(monte, 'moins')
  expect(JSON.stringify(await aLEcran(monte))).toBe(avant)
  expect(lu(monde, REGLAGE)).toBe(undefined)
  await appuyer(monte, 'moins')
  expect(lu(monde, REGLAGE)).toEqual({ niveau: 'ligne' })
})

essai('le Kanban du projet dit combien il cache, et le montre sans quitter le projet', async ($, on) => {
  const r = registre() as unknown as { demandes: Record<string, unknown>[] }
  for (let i = 0; i < 12; i++) r.demandes.push({ ...r.demandes[1], id: `x${i}`, titre: `Démo numéro ${i}`, pct: 40, session: SESSIONS.vitrine, projets: [creation(`P${i}`)] })
  const monte = await monterBarre($, ouvrirMonde(on, { registre: r, fichiers: regle('kanban') }))
  await appuyer(monte, 'onglet-dossier')
  const reste = []
  for (const etat of ['a-faire', 'en-cours', 'toi', 'pret', 'fait', 'bloque']) if (await existe(monte, `kanban-reste-${etat}`)) reste.push(etat)
  expect(reste.length > 0).toBe(true)
  const avant = (await aLEcran(monte)).filter(x => /^Démo numéro/.test(x)).length
  await appuyer(monte, `kanban-reste-${reste[0]!}`)
  expect((await aLEcran(monte)).filter(x => /^Démo numéro/.test(x)).length > avant).toBe(true)
})

essai('un compte ouvre le Kanban, là où chaque chose est rangée', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  await appuyer(monte, 'compte-fait-ouvrir')
  expect([await existe(monte, 'retour'), await existe(monte, 'kanban-vol:Page de vente')]).toEqual([false, true])
})
