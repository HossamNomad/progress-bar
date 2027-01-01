// « À toi » : ce qui attend une décision, ce qui se délègue à Skydive, et ce que chaque bouton dépose vraiment.
import { expect, test } from 'claude-code/testing'

import { largeurDe, lignesDe, lireMission, nomCourt, tenir } from './atoi'
import { REGLES } from './missions'
import type { MissionVue } from './missions'
import { BASE, MAINTENANT, SESSIONS, aLEcran, app, appuyer, essai, existe, ilYA, intrus, lu, monterBarre, ouvrirMonde, registre, vu } from './monde'
import type { Cas, Monde, Monte, Moteur, Sur } from './monde'
import { direEcheance } from './regle'

const ETROIT = 48 // colonnes
const CALME = { faitA: MAINTENANT, questions: [], sessions: [], credit: null }
const ICI_SEULEMENT = { [`${BASE}/affichages/defaut.json`]: '{"portee":"conversation"}' }

const ouvrir = async ($: Moteur, on: Sur, cas: Cas = {}, colonnes = 85) => {
  const monde = ouvrirMonde(on, cas)
  const monte = await monterBarre($, monde, colonnes)
  await appuyer(monte, 'onglet-atoi')
  return { monde, monte }
}

// Le monde d'essai, avec un autre « Réservation » : le livrable qui attend la personne dans cette conversation.
type Registre = { demandes: { projets: Record<string, unknown>[] }[] }
const avec = (change: object, ...enPlus: object[]) => {
  const r = registre() as unknown as Registre
  Object.assign(r.demandes[0]!.projets.find(p => p.nom === 'Réservation')!, change)
  r.demandes[0]!.projets.push(...(enPlus as Record<string, unknown>[]))
  return r
}
const quiAttend = (nom: string) => ({ nom, etat: 'en-cours', etatLe: ilYA(3000), maj: ilYA(3000), attend: 'toi', note: 'Attend ton accord.' })

const NOTE = 'C:/projet vol/skydive/missions.md'
const noteSkydive = { nom: 'Note Skydive', etat: 'fait', etatLe: ilYA(3000), maj: ilYA(3000), lien: NOTE }
const RETOURS = 'C:\\projet vol\\skydive\\retours.txt'
const MISSIONS = `# Missions

| Mission | Débloque | Quand |
|---|---|---|
| 1. La boîte | **Écrire aux pilotes** | Tout de suite |
| 2. Le secours | Envoyer quand même | Seulement si la mission 1 finit sur « en attente » |

## Règles à coller avant chaque mission

\`\`\`
Ne tape jamais un mot de passe.
Écris ton compte rendu dans ${RETOURS}
\`\`\`

## Mission 1 — Débloquer la boîte

\`\`\`
MISSION 1 : ouvre la messagerie.
Fini quand : le bandeau a disparu.
\`\`\`

## Mission 2 — La boîte de secours

\`\`\`
MISSION 2 : crée la boîte de secours.
\`\`\`

## Mission 3 — Le lien de paiement (5 minutes)

Pourquoi : encaisser l'acompte pendant l'appel.

\`\`\`
MISSION 3 : prépare le lien.
\`\`\`
`
const AVEC_MISSIONS: Cas = { registre: avec({}, noteSkydive), fichiers: { [NOTE]: MISSIONS } }

// Ce que la barre a ouvert hors d'elle : ses relevés de fond n'en sont pas.
const departs = (monde: Monde) => monde.lances.filter(x => /^rundll32|FileProtocolHandler/.test(x))

const poserQuestion = (texte: string): Cas => ({
  registre: avec({ attend: 'rien' }),
  commun: { ...CALME, questions: [{ app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur', projet: 'Démos', texte, depuis: MAINTENANT - 7200_000, type: 'attend' }] },
})

// --- Les mots et leur place ---

test('ce qui ne tient pas se coupe à la fin d’un mot, jamais sur un petit mot', async () => {
  expect(tenir('Site de vols', 200)).toBe('Site de vols')
  const nom = 'Relancer les couvreurs de la région avant vendredi'
  for (const px of [90, 140, 180, 220, 260]) {
    const coupe = tenir(nom, px)
    expect(largeurDe(coupe) <= px).toBe(true)
    expect(nom.startsWith(coupe)).toBe(true)
    expect(nom[coupe.length]).toBe(' ')
    expect(/ (?:les|de|la)$/.test(coupe)).toBe(false)
  }
  expect(lignesDe(tenir(nom, 120, 13, 2), 120)).toBe(2)
  // Une question coupée le dit : il en manque un bout.
  const question = 'Je relance les couvreurs de la région avant vendredi ou lundi ?'
  const coupee = tenir(question, 180)
  expect(coupee.endsWith('…') && question.startsWith(coupee.slice(0, -1)) && largeurDe(coupee) <= 180).toBe(true)
})

test('un titre se dit par son début, quand ce début se suffit', async () => {
  expect(nomCourt('Premières ventes : sites premium, trois niches')).toBe('Premières ventes')
  expect(nomCourt('Cash : nouvelles niches extrêmes')).toBe('Cash : nouvelles niches extrêmes')
})

test('ce qu’une mission fait et ce qu’elle s’interdit se lisent dans le texte qui partira', async () => {
  const mission = { texte: `${REGLES}\n\nMISSION 4 : ouvre la fiche du couvreur\net relève ses horaires.`, titre: 'Horaires' } as MissionVue
  const { acte, interdits } = lireMission(mission)
  expect(acte).toBe('ouvre la fiche du couvreur')
  expect(interdits).toContain('Ne paie rien')
  expect(interdits).toContain('Ne supprime rien')
  expect(interdits).toContain("N'envoie aucun message à personne")
})

// --- Les décisions ---

essai('la première décision s’ouvre, la suivante tient sur une ligne, les missions sont à côté', async ($, on) => {
  const { monte } = await ouvrir($, on, AVEC_MISSIONS)
  const texte = await vu(monte)
  for (const dit of ['À décider', 'Réservation', 'Attend ton accord sur le prix.', 'Je garde la toiture en ardoise ?', 'Vitrine du couvreur', 'À déléguer', 'Skydive', 'Débloquer la boîte']) expect(texte).toContain(dit)
  expect(intrus(texte, 'demos')).toEqual([])
  for (const cle of ['atoi-0-geste', 'atoi-0-plus-tard', 'atoi-1', 'atoi-1-repondre', 'mission-0-lancer']) expect(await existe(monte, cle)).toBe(true)
  expect(lignesSous(await arbre(monte), 'atoi-1', 'Je garde la toiture')).toBe(1)
  // Un seul bouton plein, celui de la première décision.
  expect(pleins(await arbre(monte))).toEqual(['atoi-0-geste'])
})

essai('le premier geste dépose sa phrase exacte, et rien ne part', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'atoi-0-geste')
  expect(monde.champ.texte).toBe('Oui pour « Réservation ». Tu attendais mon accord : « Attend ton accord sur le prix. » Il vaut pour cette seule action. Fais-la, puis confirme-moi le résultat avec une preuve.')
  expect(monde.champ.envois).toBe(0)
  expect(departs(monde)).toEqual([])
})

essai('un message prêt se dépose avec sa place à remplir', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, { registre: avec({ suite: 'Envoie le devis à ▮ avant midi, au prix affiché.' }), commun: CALME })
  expect(monde.champ.texte).toBe('')
  await appuyer(monte, 'atoi-0-geste')
  expect(monde.champ.texte).toBe('Envoie le devis à  avant midi, au prix affiché.')
  expect(monde.champ.envois).toBe(0)
})

essai('« Oui » part dans la conversation qui a posé la question', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, poserQuestion('Je garde la toiture en ardoise ?'))
  await appuyer(monte, 'atoi-0-oui')
  expect(lu(monde, `${BASE}/brouillons/${app(SESSIONS.vitrine)}.json`)).toMatchObject({ texte: 'Oui, vas-y. Je réponds à : « Je garde la toiture en ardoise ? »', sujet: 'Vitrine du couvreur' })
  expect(monde.lances.at(-1)).toContain(`claude://claude.ai/epitaxy/${app(SESSIONS.vitrine)}`)
  expect(monde.champ).toMatchObject({ texte: '', envois: 0 })
})

essai('« Répondre » dépose de quoi écrire, « Non » dit non', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'atoi-1-repondre')
  const brouillon = `${BASE}/brouillons/${app(SESSIONS.vitrine)}.json`
  expect(lu(monde, brouillon)).toMatchObject({ texte: 'Je réponds à : « Je garde la toiture en ardoise ? »\n' })
  await appuyer(monte, 'fiche-atoi-1-non')
  expect(JSON.stringify(lu(monde, brouillon))).toContain('Non, ne le fais pas. Je réponds à : « Je garde la toiture en ardoise ? » Propose-moi une autre voie, en une phrase.')
  expect(monde.champ.envois).toBe(0)
})

// --- La règle de sûreté : « Oui » et « Non » seulement sous une question lue en entier ---

const questionDe = (longueur: number, mot = 'la toiture en ardoise bleue ') => {
  const [debut, fin] = ['Je garde ', ' ?']
  return debut + mot.repeat(60).slice(0, longueur - debut.length - fin.length).replace(/ $/, 'e') + fin
}
const LECTURES: [string, string, boolean, boolean][] = [
  ['160 caractères : lue dans la vue', questionDe(160), true, true],
  ['161 caractères : lue dans la fiche', questionDe(161), false, true],
  ['480 caractères : encore lue dans la fiche', questionDe(480), false, true],
  ['481 caractères : nulle part', questionDe(481), false, false],
  ['plus de douze lignes : nulle part', questionDe(470, 'MAMMOUTH '), false, false],
]
for (const [cas, texte, dansLaVue, dansLaFiche] of LECTURES)
  essai(`« Oui » et « Non » · ${cas}`, async ($, on) => {
    const { monte } = await ouvrir($, on, poserQuestion(texte))
    for (const mot of ['oui', 'non']) {
      expect(await existe(monte, `atoi-0-${mot}`)).toBe(dansLaVue)
      expect(await existe(monte, `fiche-atoi-0-${mot}`)).toBe(dansLaFiche)
    }
    expect(await existe(monte, 'atoi-0-repondre')).toBe(!dansLaVue)
    // Quand le « Oui » est là, la question l'est aussi, entière.
    if (dansLaVue || dansLaFiche) expect(await vu(monte)).toContain(texte.replace(' ?', ' ?'))
  })

essai('un choix entre deux voies se répond par leur nom, jamais par « Oui » ni « Non »', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, poserQuestion("Je garde l'ardoise ou la tuile ?"))
  expect([await existe(monte, 'atoi-0-oui'), await existe(monte, 'atoi-0-non')]).toEqual([false, false])
  await appuyer(monte, 'atoi-0-choix-1')
  expect(JSON.stringify(lu(monde, `${BASE}/brouillons/${app(SESSIONS.vitrine)}.json`))).toContain('Je choisis')
})

// --- Ranger, regarder, rien ---

essai('« Plus tard » range la décision, et la suivante s’ouvre à sa place', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'atoi-0-plus-tard')
  const texte = await vu(monte)
  expect(texte).toContain('Remis à demain, 8 h.')
  expect(await existe(monte, 'atoi-0-oui')).toBe(true)
  expect(await existe(monte, 'atoi-0-geste')).toBe(false)
  expect(monde.champ.texte).toBe('')
})

essai('regarder une question ouvre sa conversation, sans rien y écrire ni rien régler', async ($, on) => {
  const { monde, monte } = await ouvrir($, on)
  await appuyer(monte, 'atoi-1')
  expect(monde.lances.at(-1)).toContain(app(SESSIONS.vitrine))
  expect(JSON.stringify(lu(monde, `${BASE}/brouillons/${app(SESSIONS.vitrine)}.json`))).not.toContain('toiture')
  expect(lu(monde, `${BASE}/affichages/${app(SESSIONS.ballon)}.json`)).toBe(undefined)
})

essai('réglée sur cette conversation, rien d’une autre n’apparaît', async ($, on) => {
  const { monte } = await ouvrir($, on, { fichiers: ICI_SEULEMENT })
  const texte = await vu(monte)
  expect(texte).toContain('Réservation')
  expect(texte).not.toContain('toiture')
  expect(await existe(monte, 'atoi-1')).toBe(false)
})

essai('une échéance passée se dit sur la décision', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec({ echeance: '2026-12-20' }), commun: CALME })
  expect(await vu(monte)).toContain(direEcheance('2026-12-20', MAINTENANT))
})

for (const neuve of [false, true])
  essai(`rien n’attend${neuve ? ', dans une page neuve' : ''} : une ligne, aucun bouton`, async ($, on) => {
    const { monte } = await ouvrir($, on, { registre: avec({ attend: 'rien' }), commun: CALME, neuve })
    const texte = await vu(monte)
    expect(texte).toContain("Rien d'urgent pour toi dans Démos.")
    for (const absent of ['À décider', 'À déléguer']) expect(texte).not.toContain(absent)
    expect(await existe(monte, 'atoi-0')).toBe(false)
  })

// --- Skydive ---

essai('« Lancer » copie la mission avec ses règles et ouvre Skydive ; « C’est fait » ramène son compte rendu', async ($, on) => {
  const { monde, monte } = await ouvrir($, on, AVEC_MISSIONS)
  await appuyer(monte, 'mission-0-lancer')
  expect(monde.copies).toEqual([`Ne tape jamais un mot de passe.\nÉcris ton compte rendu dans ${RETOURS}\n\nMISSION 1 : ouvre la messagerie.\nFini quand : le bandeau a disparu.`])
  expect(monde.lances.at(-1)).toContain('codex://skydive')
  expect(await vu(monte)).toContain('Lancée ')
  expect(await existe(monte, 'mission-0-lancer')).toBe(false)

  await appuyer(monte, 'mission-0-faite')
  expect(monde.champ.texte).toContain(`Skydive a fini la mission « Débloquer la boîte ». Lis son compte rendu dans ${RETOURS}`)
  expect(monde.champ.envois).toBe(0)
  expect(await vu(monte)).toContain('Faite ')
})

essai('une mission qui en attend une autre dit sa condition, sans bouton', async ($, on) => {
  const { monte } = await ouvrir($, on, AVEC_MISSIONS)
  const texte = await vu(monte)
  const lignes = [0, 1, 2]
  expect(texte).toContain('La boîte de secours')
  expect(texte).toContain('Seulement si la mission 1')
  const lances = await Promise.all(lignes.map(i => existe(monte, `mission-${i}-lancer`)))
  expect(lances).toEqual([true, true, false])
  // Ce qu'elle fait, ses règles et quand elle est finie se lisent avant le clic.
  for (const dit of ['Ouvre la messagerie', 'Ne tape jamais un mot de passe', 'Le bandeau a disparu']) expect(texte).toContain(dit)
})

essai('sans mission, les décisions prennent toute la place', async ($, on) => {
  const { monte } = await ouvrir($, on)
  const texte = await vu(monte)
  expect(texte).toContain('À décider')
  for (const dit of ['À déléguer', 'Skydive']) expect(texte).not.toContain(dit)
})

essai('sans décision, les missions prennent toute la place', async ($, on) => {
  const { monte } = await ouvrir($, on, { registre: avec({ attend: 'rien' }, noteSkydive), commun: CALME, fichiers: { [NOTE]: MISSIONS } })
  const texte = await vu(monte)
  expect(texte).toContain('À déléguer')
  expect(texte).not.toContain('À décider')
  expect(pleins(await arbre(monte))).toEqual(['mission-0-lancer'])
})

// --- La place ---

const NOMS = ['Devis', 'Facture', 'Photos', 'Planning', 'Tarifs', 'Avis', 'Mentions']
const PLEIN: Cas = { registre: avec({}, noteSkydive, ...NOMS.map(quiAttend)), commun: CALME, fichiers: { [NOTE]: MISSIONS } }
const combienDe = async (monte: Monte) => (await Promise.all(Array.from({ length: 9 }, (_, i) => existe(monte, `atoi-${i}-geste`)))).filter(Boolean).length

essai('ce qui ne tient pas se compte, et sa liste reste cliquable ; un clic ne fait rien grandir', async ($, on) => {
  const { monte } = await ouvrir($, on, PLEIN)
  const avant = await combienDe(monte)
  expect(avant).toBe(4)
  expect(await vu(monte)).toContain(`+ ${8 - avant} autres`)
  expect(await existe(monte, 'atoi-7')).toBe(true)
  await appuyer(monte, 'atoi-0-geste')
  // Ce que le clic a fait se dit au-dessus : une ligne s'efface pour lui.
  expect(await combienDe(monte)).toBe(avant - 1)
})

essai('en étroit : la première décision, deux autres, puis Skydive', async ($, on) => {
  const { monte } = await ouvrir($, on, PLEIN, ETROIT)
  expect(await combienDe(monte)).toBe(3)
  const texte = await vu(monte)
  expect(texte).toContain('+ 5 autres')
  expect(await existe(monte, 'mission-0-lancer')).toBe(true)
  expect(texte).toContain('Skydive')
})

// --- Le dessin : la règle de l'application, relue dans son code ---

type Noeud = { type?: string; props?: Record<string, unknown>; children?: unknown }
const enfants = (n: Noeud): Noeud[] => [n.children].flat(9).filter((x): x is Noeud => typeof x === 'object' && x !== null)
const tous = (n: Noeud): Noeud[] => [n, ...enfants(n).flatMap(tous)]
const arbre = async ({ dessin }: Monte) => ({ type: 'Box', props: { flexDirection: 'column' }, children: await dessin.drawn() }) as Noeud
const seVoit = (n: Noeud) => n.props?.display !== 'none' && n.props?.position !== 'absolute'
const visibles = (n: Noeud): Noeud[] => [n, ...enfants(n).filter(seVoit).flatMap(visibles)]
const estNatif = (n: Noeud) => n.type === 'Button' && enfants(n).length === 0
const cleDe = (n: Noeud) => String(n.props?.key ?? (n as { key?: unknown }).key ?? n.props?.label)
const motsDe = (n: Noeud): string => [n.children].flat(9).map(x => (typeof x === 'string' ? x : typeof x === 'object' && x !== null ? motsDe(x as Noeud) : '')).join('')
// Le nombre de lignes laissées à un texte, dans une seule carte : la barre le dit parfois ailleurs, plus au large.
const lignesSous = (n: Noeud, cle: string, debut: string) => {
  const texte = tous(n).filter(x => cleDe(x) === cle).flatMap(tous).find(x => x.type === 'Text' && motsDe(x).replaceAll('\u00a0', ' ').startsWith(debut))
  return texte ? Number(texte.props?.maxLines ?? 1) : null
}
const pleins = (n: Noeud) => visibles(n).filter(x => estNatif(x) && x.props?.plain !== true).map(cleDe)

// L'œil tombe d'abord sur ce qu'on lui demande : une seule phrase en grand, et le nom de l'objet en légende au-dessus.
const enGrand = (n: Noeud) => visibles(n).filter(x => x.type === 'Text' && x.props?.size === 'body').map(motsDe)
for (const colonnes of [undefined, ETROIT])
  essai(`ce qu’un livrable demande se lit en grand, son nom au-dessus en gris : ${colonnes ?? 'en grand'}`, async ($, on) => {
    const { monte } = await ouvrir($, on, {}, colonnes)
    const vue = await arbre(monte)
    expect(enGrand(vue)).toEqual(['Attend ton accord sur le prix.'])
    expect(visibles(vue).filter(x => motsDe(x) === 'Réservation' && x.type === 'Text').map(x => x.props?.size)).toEqual(['caption'])
  })

// Un bouton tombe de 28 à 20 pixels sous une hauteur chiffrée, ou à côté d'une colonne quand une seule des deux a un bouton plein.
const estColonne = (n: Noeud) => n.type === 'Box' && n.props?.flexDirection === 'column'
const porteUnPlein = (n: Noeud): boolean => (n.type === 'Box' ? enfants(n).some(e => porteUnPlein(e) && seVoit(e)) : ['Input', 'Select'].includes(n.type ?? '') || (n.type === 'Button' && n.props?.plain !== true))
const ecrase = (n: Noeud) => {
  if (n.type !== 'Box') return false
  const colonnes = estColonne(n) ? [] : enfants(n).filter(estColonne)
  return typeof n.props?.height === 'number' || n.props?.overflowX === 'scroll' || (colonnes.some(porteUnPlein) && !colonnes.every(porteUnPlein))
}
const ecrases = (n: Noeud) => tous(n).filter(ecrase).flatMap(x => tous(x).filter(estNatif).map(cleDe))
// Les vignettes qui se voient sous l'en-tête, sans passer la souris. Les pastilles et les icônes de titre, plus petites, n'en sont pas.
const VIGNETTE = 20 // pixels
const vignettes = (n: Noeud): Noeud[] => (cleDe(n) === 'entete' || !seVoit(n) ? [] : n.type === 'Svg' && Number(n.props?.width) > VIGNETTE ? [n] : enfants(n).flatMap(vignettes))

// Une décision qui parle d'une création montre son image ; les autres portent un petit signe carré, jamais une case grise.
const signes = (n: Noeud): Noeud[] => (cleDe(n) === 'entete' || !seVoit(n) ? [] : n.type === 'Svg' && Number(n.props?.width) === 20 ? [n] : enfants(n).flatMap(signes))
const AVEC_IMAGE = avec({}, noteSkydive, ...NOMS.map((nom, i) => ({ ...quiAttend(nom), ...(i === 0 ? { apercu: 'C:/a/devis.png' } : {}) })))

for (const colonnes of [85, ETROIT])
  for (const images of [true, false])
    essai(`images ${images ? 'montrées' : 'cachées par la personne'} : les mêmes décisions, ${colonnes} colonnes`, async ($, on) => {
      const { monte } = await ouvrir($, on, { ...PLEIN, registre: AVEC_IMAGE, fichiers: { ...PLEIN.fichiers, [`${BASE}/affichages/defaut.json`]: JSON.stringify({ blocs: { images } }) } }, colonnes)
      expect(await combienDe(monte)).toBe(colonnes === ETROIT ? 3 : 4)
      const dessin = await arbre(monte)
      expect([vignettes(dessin).length > 0, signes(dessin).length > 0]).toEqual([images, images])
    })

// Une carte cliquable qui ne peint ni fond, ni bord, ni image se lit comme un bouton de texte nu.
const nues = (n: Noeud) =>
  tous(n)
    .filter(x => x.type === 'Button' && enfants(x).length > 0 && !tous(x).some(y => ['Svg', 'Image'].includes(y.type ?? '') || y.props?.backgroundColor !== undefined || y.props?.borderStyle !== undefined))
    .map(cleDe)

// Sous 640 pixels, une seule colonne : à deux, la seconde ne montrerait que des mots coupés.
const LARGEURS: [number, boolean][] = [[ETROIT, false], [60, false], [76, false], [77, true], [85, true], [140, true]]
for (const vue of ['atoi', 'projet'])
  for (const [colonnes, enDeux] of LARGEURS)
    essai(`aucun bouton écrasé, aucune carte nue · ${vue}, ${colonnes} colonnes`, async ($, on) => {
      const { monte } = await ouvrir($, on, AVEC_MISSIONS, colonnes)
      if (vue === 'projet') await appuyer(monte, (await existe(monte, 'onglet-dossier')) ? 'onglet-dossier' : 'menu-projet')
      const dessin = await arbre(monte)
      expect(tous(dessin).some(n => cleDe(n) === vue)).toBe(enDeux)
      expect(tous(dessin).filter(estNatif).length > 3).toBe(true)
      expect(ecrases(dessin)).toEqual([])
      expect(nues(dessin)).toEqual([])
    })

essai('le compte des missions est celui des lignes montrées, conditions comprises', async ($, on) => {
  const mots = await aLEcran((await ouvrir($, on, AVEC_MISSIONS)).monte)
  expect(mots[mots.indexOf('À déléguer à Skydive') + 1]).toBe('3')
})
