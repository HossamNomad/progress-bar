// La fiche ouverte d'un livrable : son image en grand, puis ce qui est fait, comment c'est noté, quoi améliorer, comment c'était avant.
// Structure relevée sur Vercel (un déploiement : l'image à gauche, les faits à droite).
import type { Avis, Demande, Projet, Version } from '../../types'
import type { CommandesBandeau, EtatBandeau, Fiche, Rangees } from './bandeau'
import { PISTE, SANS_BORD, avecFiche, bouton, cliquable, dire, enLignes, fixe, image, souple } from './briques'
import type { Outils } from './briques'
import { largeurTexte, svg } from './dessin'
import { cleLivrable, livrablesDIci } from './discussion'
import { cheminVers, nomNet } from './familles'
import { quand } from './fiches'
import { direQuand, ronde } from './gps'
import { vignette } from './icones'
import type { Icone } from './icones'
import { LETTRE, dansLaPlace, lignesPour, majuscule, motsEntiers } from './lettres'
import { MOTS_ETAT, NEUTRE, TEINTE, corps, direNote, empile, enColonnes, enEcart, etatDit, feuille, iconeDe, large, legende, pile, point, rang, rangGestes, titre, tonNote, trace, zone } from './lignes'
import { abreger, citer, estPressant, gesteDe, lienDe, seValide, verbeOuvrir } from './phrases'
import { attendToi, direEcheance, estConversation, estFilm, estFini, estRefuse, largeurPleine, nomsVues, pagePubliee } from './regle'
import { changementsDe, reprendre } from './versions'

// Le format des captures à toutes les tailles : rien n'y est recadré, qu'il y ait une vue ou plusieurs.
type Cadre = { l: number; h: number }
const GAUCHE: Cadre = { l: 320, h: 200 }
const ETROITE: Cadre = { l: 224, h: 140 }
const RESSERREE: Cadre = { l: 160, h: 100 } // elle cède sa hauteur à ce qu'un clic vient de faire
const DROITE = 340 // ce qu'il faut aux faits, et aux trois gestes sur leur rangée
const PETITE = { l: 56, h: 35 }
const AVANT = { l: 48, h: 30, max: 4 }
const GOUTTIERE = 24
const LIBRE = { large: 284, etroit: 288, confirme: 48 } // ce que le bandeau laisse à une fiche, et ce qu'y prend un geste tout juste fait
const LIGNE_TITRE = 20
const GESTES = 28
const NOTATION = 28 // la rangée « Note », avec l'écart au-dessus d'elle
const SOUS_ENTETE = 6 // avec l'écart du bandeau, douze pixels d'air au-dessus de l'image, autant qu'à sa gauche
const LARGEUR_MOT = 64
const LIGNE = 17 // une ligne de texte

// --- Les traits qui manquent aux icônes communes : fermer, reculer, avancer ---

const TRAITS = { fermer: 'M4.5 4.5l7 7M11.5 4.5l-7 7', avant: 'M9.5 4l-4 4 4 4', apres: 'M6.5 4l4 4-4 4' }
const TRAIT = ':root{--i:rgba(0,0,0,.6)}@media (prefers-color-scheme:dark){:root{--i:rgba(255,255,255,.62)}}'

export const boutonTrait = (o: Outils, cle: string, label: string, nom: keyof typeof TRAITS, presser: () => unknown) => {
  const { Box } = o.el
  const dessin = svg(16, 16, `<path d="${TRAITS[nom]}" fill="none" stroke="var(--i)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`, TRAIT)
  return zone(
    o,
    cle,
    label,
    presser,
    <Box flexDirection="row" alignItems="center" justifyContent="center" width={enColonnes(24)} height={enLignes(22)}>
      {image(o, dessin, label, 16, 16)}
    </Box>,
  )
}

// Un geste discret, à la hauteur d'une ligne : un mot, un bord d'un cheveu.
const pastille = (o: Outils, cle: string, label: string, mot: string, presser: () => unknown) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row">
      {cliquable(
        o,
        cle,
        label,
        presser,
        <Box key={`${cle}-fond`} flexDirection="row" alignItems="center" height={enLignes(20)} borderStyle="round" borderColor={PISTE} backgroundColor={SANS_BORD} hover={{ backgroundColor: NEUTRE.survol }} padding={0} paddingX={enColonnes(8)}>
          {legende(o, mot)}
        </Box>,
      )}
    </Box>
  )
}

// Sans image ni lien, son nom dit encore ce que c'est : mieux qu'une clé à molette partout.
const PAR_SON_NOM: [RegExp, Icone][] = [
  [/\bliens?\b|\badresses?\b|\blinks?\b|\burls?\b/i, 'lien'],
  [/\bpages?\b|\bsites?\b/i, 'page'],
  [/\bfilms?\b|\bvid[ée]os?\b/i, 'film'],
  [/letter|quote|contract|copy|message|courriel|mail|script|texte|note|offre|devis|contrat|fiche|dossier/i, 'document'],
]
export const iconeDuLivrable = (p: Projet): Icone => {
  const connue = iconeDe(p)
  return connue === 'outil' || connue === 'fait' ? (PAR_SON_NOM.find(([sens]) => sens.test(p.nom))?.[1] ?? connue) : connue
}

// --- Ce qu'on regarde : une vue du livrable (0, 1, 2…), ou une version d'avant (-1 : la dernière, -2 : celle d'avant elle) ---

const instant = (iso: string) => Date.parse(iso) || 0
const versionsDe = (p: Projet) => (p.versions ?? []).slice(-AVANT.max).reverse()

// « jusqu'à hier, 14 h 20 », « jusqu'au 24/12 » : une version se date du jour où elle a été remplacée.
const jusque = (o: Outils, v: Version) => {
  const q = ronde(direQuand(instant(v.le), o.maintenant, false))
  return `until ${q}`
}

type Regard = { version: Version | null; i: number }
const regardDe = ({ projet: p, vue }: Fiche): Regard => {
  const version = vue !== null && vue < 0 ? (versionsDe(p)[-vue - 1] ?? null) : null
  return { version, i: version ? -1 : Math.max(0, Math.min(vue ?? 0, (p.vues ?? 1) - 1)) }
}

export const enGrand = (o: Outils, p: Projet, { version, i }: Regard = { version: null, i: 0 }) => {
  if (version) return o.photos.grandes(version.apercu, 1)[0] ?? o.photos.vignette(version.apercu)
  if (!p.vues) return o.photos.vignette(p.apercu)
  return o.photos.grandes(p.apercu, i + 1)[i] ?? (i === 0 ? o.photos.vignette(p.apercu) : (o.photos.petites(p.apercu, i + 1, i + 1)[0] ?? null))
}

// Le bord de ce qu'on regarde : le trait des icônes, jamais une couleur.
const cadree = (source: string, l: number, haut: number, rayon: number) =>
  source.replace('</svg>', `<rect x="1" y="1" width="${l - 2}" height="${haut - 2}" rx="${rayon - 1}" fill="none" stroke="var(--i)" stroke-width="2"/></svg>`)

const imageEntiere = (o: Outils, c: CommandesBandeau, p: Projet, regard: Regard, { l, h: haut }: Cadre) => {
  const lien = lienDe(regard.version ?? p)
  const dessin = image(o, vignette(enGrand(o, p, regard), l, haut, iconeDuLivrable(p)), `Preview of ${p.nom}`, l, haut)
  return lien ? cliquable(o, 'fiche-image', `${verbeOuvrir(lien)}: ${p.nom}`, () => c.ouvrir(lien), dessin) : dessin
}

// D'une vue à la suivante, en boucle. Au bout d'une rangée, les flèches finissent au niveau de la croix ;
// avec leur compte, en début de ligne, leur trait part du même bord que les mots au-dessus.
const tourner = (c: CommandesBandeau, p: Projet, { i }: Regard, pas: 1 | -1) => () => c.choisirVue((i + pas + p.vues!) % p.vues!)
const fleches = (o: Outils, c: CommandesBandeau, p: Projet, regard: Regard, compte = '') =>
  rang(o, [boutonTrait(o, 'fiche-avant', 'Previous view', 'avant', tourner(c, p, regard, -1)), compte && legende(o, compte), boutonTrait(o, 'fiche-apres', 'Next view', 'apres', tourner(c, p, regard, 1))], {
    ecart: 0,
    reste: { flexShrink: 0, ...(compte ? { marginLeft: enColonnes(-10) } : { marginRight: enColonnes(-5) }) },
  })

const petitesVues = (o: Outils, c: CommandesBandeau, p: Projet, regard: Regard) => {
  const { Box } = o.el
  const noms = nomsVues(p)
  const { l, h: haut } = PETITE
  return rang(
    o,
    [
      ...o.photos.petites(p.apercu, p.vues ?? 0).map((photo, k) => {
        const source = vignette(photo, l, haut, iconeDuLivrable(p), 5)
        const nom = noms[k] ?? `View ${k + 1}`
        return avecFiche(o, `zone-vue-${k}`, cliquable(o, `vue-${k}`, nom, () => c.choisirVue(k), image(o, k === regard.i ? cadree(source, l, haut, 5) : source, nom, l, haut)), () => corps(o, nom), { flexShrink: 0 }, nom.length * 7.5 + 4)
      }),
      <Box key="entre" flexGrow={1} />,
      fleches(o, c, p, regard),
    ],
    { hauteur: haut },
  )
}

// --- Les faits : un mot à gauche, toujours au même endroit, sa réponse à droite ---

// La table des largeurs est un peu plus étroite que la police de l'application.
export const CHASSE = 0.92
const tenir = (texte: string, place: number, lignes = 1) => dansLaPlace(texte, place, LETTRE.corps, lignes)

// « haut » : la hauteur de la première ligne de la réponse, pour que le mot soit à son niveau.
// Le mot vit dans une rangée : en colonne à côté d'une réponse qui porte un bouton, l'application écraserait ce bouton.
const ligne = (o: Outils, mot: string, haut: number, contenu: JSX.Element) => {
  const { Box } = o.el
  return rang(
    o,
    [
      <Box key="mot" flexDirection="row" alignItems="center" flexShrink={0} width={enColonnes(LARGEUR_MOT)} height={enLignes(haut)}>
        {legende(o, mot)}
      </Box>,
      souple(o, contenu),
    ],
    { aligne: 'flex-start' },
  )
}

// La note du suivi dit ce qui est fait, ou ce qui manque : son mot suit l'état, pour ne jamais donner un blocage pour du travail fini.
const motDeLaNote = (p: Projet) => (estRefuse(p) ? 'Reason' : p.etat === 'bloque' ? 'Blocker' : attendToi(p) ? 'Your turn' : p.etat === 'a-faire' ? 'Planned' : 'Done')
const texteDeLaNote = (p: Projet, version: Version | null) => {
  const texte = (version ? version.note : estRefuse(p) ? (p.refus?.raison ?? p.note) : p.note) ?? ''
  // Une seule phrase se lit comme un mot-clé : sans son point.
  return majuscule(abreger(texte.replace(/^\s*(?:à toi|your turn)\s*:\s*/i, ''), 600).replace(/^([^.!?]*)\.$/, '$1'))
}

const noteSeLit = (p: Projet, place: number, lignes: number) => (p.note ?? '').length <= 600 && tenir(texteDeLaNote(p, null), place, lignes) === texteDeLaNote(p, null)

// Ce qui attend la personne se lit en entier : sans cela, aucun « oui » tout prêt. La note prend donc autant de lignes qu'il lui en
// faut, dans la hauteur que la fiche lui laisse ; la rangée de la notation s'efface s'il le faut. Le reste tient en deux lignes.
type PlaceDeLaNote = { lignes: number; avecNotation: boolean }
const placeDeLaNote = (p: Projet, version: Version | null, place: number, libre: number): PlaceDeLaNote => {
  if (version || !attendToi(p)) return { lignes: 2, avecNotation: true }
  const max = Math.max(2, Math.floor(libre / LIGNE))
  let lignes = 2
  while (lignes < max && !noteSeLit(p, place, lignes)) lignes++
  return { lignes, avecNotation: lignes === 2 || lignes * LIGNE + NOTATION <= libre }
}

const fait = (o: Outils, p: Projet, version: Version | null, place: number, lignes = 2) => {
  const entier = texteDeLaNote(p, version)
  if (!entier) return null
  const lu = tenir(entier, place, lignes)
  return ligne(o, version ? 'Done' : motDeLaNote(p), LIGNE, lu === entier ? corps(o, lu, lignes) : avecFiche(o, 'fiche-fait', corps(o, lu, lignes), () => corps(o, entier, 14)))
}

// Une version d'avant : ce qui a changé depuis elle. La note et les améliorations jugent l'actuelle, elles se taisent ici.
const depuis = (o: Outils, p: Projet, version: Version, place: number) =>
  ligne(o, 'Since', LIGNE, corps(o, tenir(majuscule(changementsDe(version, p).replace(/^Since\s*:\s*/, '').replace(/\.$/, '')), place, 2), 2))

const faireNoter = (d: Demande, p: Projet) =>
  `Have ${citer(p.nom)} (${citer(d.titre)}) reviewed with a fresh, independent eye: a score out of 10, what works, three concrete improvements. Save the score to the tracking with the progress tool (“avis”).`

const note = (o: Outils, c: CommandesBandeau, d: Demande, p: Projet, avis: Avis | null) => {
  if (!avis) {
    if (estRefuse(p)) return null
    const seNote = estFini(p) || p.etat === 'developpe'
    return ligne(o, 'Note', 20, seNote ? pastille(o, 'fiche-noter', `Get ${p.nom} rated`, 'Get it rated', () => c.recentrer(faireNoter(d, p))) : rang(o, [legende(o, 'Not yet')], { hauteur: 20 }))
  }
  const ton = tonNote(avis.note)
  return ligne(
    o,
    'Note',
    20,
    rang(
      o,
      [
        fixe(o, dire(o, `${direNote(avis.note)}/10`, { graisse: 'semibold', ...(ton === 'calme' ? {} : { couleur: TEINTE[ton] }) })),
        souple(o, legende(o, [avis.par, quand(o, avis.le)].filter(Boolean).join(' · '))),
      ],
      { hauteur: 20 },
    ),
  )
}

const mieux = (o: Outils, c: CommandesBandeau, d: Demande, p: Projet, avis: Avis | null, place: number, max: number) => {
  const { Box } = o.el
  const pistes = (avis?.mieux ?? []).slice(0, max)
  if (pistes.length === 0) return null
  return ligne(
    o,
    'Better',
    22,
    <Box flexDirection="column" marginLeft={enColonnes(-5)}>
      {pistes.map((texte, k) => zone(o, `ameliorer-${k}`, `Improve: ${texte}`, () => c.ameliorer(d, p, texte), rang(o, [trace(o, 'idee', 'autre', 14), souple(o, corps(o, tenir(texte, place - 24)))], { ecart: 6, hauteur: 20 }), { marge: 4 }))}
    </Box>,
  )
}

const revenirA = (o: Outils, c: CommandesBandeau, p: Projet, v: Version) => () => c.recentrer(reprendre(p, v, jusque(o, v)))

const avant = (o: Outils, c: CommandesBandeau, p: Projet, regard: Regard) => {
  const versions = versionsDe(p)
  const { l, h: haut } = AVANT
  if (versions.length === 0) return null
  return ligne(
    o,
    'Before',
    haut,
    rang(
      o,
      versions.map((v, k) => {
        const source = vignette(o.photos.timbre(v.apercu), l, haut, 'versions', 5)
        const dit = majuscule(jusque(o, v))
        const lien = lienDe(v)
        return avecFiche(
          o,
          `zone-version-${k}`,
          cliquable(o, `version-${k}`, `See the previous version, ${jusque(o, v)}`, () => c.choisirVue(v === regard.version ? null : -k - 1), image(o, v === regard.version ? cadree(source, l, haut, 5) : source, dit, l, haut)),
          () =>
            feuille(o, dit, MOTS_ETAT[v.etat], [
              corps(o, changementsDe(v, p), 3),
              v.note ? legende(o, abreger(v.note, 160), 'calme', 3) : null,
              rangGestes(o, [bouton(o, `reprendre-version-${k}`, 'Resume', revenirA(o, c, p, v), 'borde'), lien && bouton(o, `ouvrir-version-${k}`, verbeOuvrir(lien), () => c.ouvrir(lien))]),
            ]),
          { flexShrink: 0 },
          260,
        )
      }),
    ),
  )
}

// Quand la place manque : une seule piste, et les versions d'avant attendent la grande fiche.
const faits = (o: Outils, c: CommandesBandeau, { demande: d, projet: p }: Fiche, regard: Regard, avis: Avis | null, place: number, estEtroite: boolean, { lignes, avecNotation }: PlaceDeLaNote) => {
  // Une demande qui prend plus de deux lignes passe avant les pistes et les versions d'avant.
  const estLongue = lignes > 2
  const versions = estEtroite || estLongue ? null : avant(o, c, p, regard)
  return regard.version
    ? [fait(o, p, regard.version, place), depuis(o, p, regard.version, place), versions]
    : [fait(o, p, null, place, lignes), avecNotation ? note(o, c, d, p, avis) : null, estLongue ? null : mieux(o, c, d, p, avis, place, estEtroite ? 1 : 2), versions]
}

// --- Son nom, et d'où il vient ---

const entete = (o: Outils, c: CommandesBandeau, p: Projet, lignes: number) => {
  const { Box } = o.el
  return rang(
    o,
    [
      souple(o, titre(o, p.nom, lignes)),
      <Box key="fermer" flexShrink={0} marginRight={enColonnes(-5)} marginTop={enEcart(-2)} marginBottom={enEcart(-2)}>
        {boutonTrait(o, 'fiche-fermer', 'Close the card', 'fermer', c.fermerFiche)}
      </Box>,
    ],
    { aligne: 'flex-start' },
  )
}

// « Premières ventes : sites premium vendus en une semaine » : avant les deux-points, c'est déjà son nom.
export const nomCourt = (t: string) => motsEntiers(abreger(t.split(/\s:\s/)[0], 400), 44)

const ailleurs = (o: Outils, e: EtatBandeau, d: Demande) => {
  if (!estConversation(d.app) || d.app === o.app) return ''
  const noeud = e.famille ? cheminVers(e.famille.racine, d.app).at(-1) : undefined
  return noeud ? nomCourt(nomNet(noeud.titre)) : ''
}

// Son état, puis autant de mots-clés que la place en tient, le plus utile d'abord : aucun n'est coupé.
const situation = (o: Outils, e: EtatBandeau, d: Demande, p: Projet, version: Version | null, place: number) => {
  const etat = version ? { ton: 'calme' as const, mot: 'Previous version', estCreux: true } : etatDit(p)
  const avecIcone = !version && estFilm(p)
  const discussion = ailleurs(o, e, d)
  const suite = version ? [jusque(o, version)] : [estFini(p) ? '' : direEcheance(p.echeance, o.maintenant), quand(o, p.etatLe ?? p.maj), nomCourt(d.titre), discussion === nomCourt(d.titre) ? '' : discussion]
  const libre = (place - 13 - (avecIcone ? 20 : 0)) * CHASSE
  const dit = suite.filter(Boolean).reduce((t, mot) => (largeurTexte(`${t} · ${mot}`, 12) <= libre ? `${t} · ${mot}` : t), etat.mot)
  return rang(o, [point(o, etat.ton, etat.estCreux), avecIcone && trace(o, 'film', null, 14), souple(o, legende(o, dit))], { ecart: 6 })
}

// --- Les gestes : le premier foncé quand on l'attend, le refus à l'écart ---

const gestes = (o: Outils, c: CommandesBandeau, { demande: d, projet: p, vue }: Fiche, { version, i }: Regard, estLue: boolean) => {
  const { Box, Link } = o.el
  if (estRefuse(p)) return rangGestes(o, [bouton(o, 'reprendre', 'Resume', () => c.reprendre(d, p), 'borde')])
  // Le dernier geste n'a pas de fond : c'est son mot, pas sa boîte, qui finit au niveau de la croix.
  const deBordABord = (premiers: JSX.Element[], dernier: JSX.Element) => {
    const lien = lienDe(version ?? p)
    // Une page publiée par Claude se lit aussi à côté de la discussion : ce lien-là, c'est l'application qui l'ouvre.
    const aCote = lien && pagePubliee(lien) && fixe(o, <Link key="a-cote" href={lien} label="Open beside" />)
    return rangGestes(o, [...premiers, lien && bouton(o, 'ouvrir', verbeOuvrir(lien), () => c.ouvrir(lien)), aCote || null, <Box key="entre" flexGrow={1} />, dernier], 8, { marginRight: enColonnes(-5) })
  }
  if (version) return deBordABord([bouton(o, 'reprendre-version', 'Go back to this one', revenirA(o, c, p, version), 'borde')], bouton(o, 'actuelle', 'See the current one', () => c.choisirVue(null)))
  // Une vue choisie se corrige seule, sauf quand le livrable attend d'abord une réponse.
  const nom = vue !== null && !attendToi(p) ? nomsVues(p)[i] : undefined
  const seul = !seValide(p) || nom !== undefined
  const geste = bouton(o, 'geste', gesteDe(d, p, nom, estLue).verbe, () => c.geste(d, p, nom, estLue), seul && (estPressant(p) || 'borde'))
  return deBordABord(seul ? [geste] : [bouton(o, 'valider', 'Approve', () => c.valider(d, p), 'borde'), geste], bouton(o, 'refuser', 'Decline', () => c.refuser(d, p)))
}

// --- Le tout ---

// L'image, et ce qui se lit à côté. L'image vit dans une rangée : à côté d'une colonne sans bouton, l'application écraserait
// les boutons de l'autre à 20 px.
const coteACote = (o: Outils, gauche: JSX.Element, droite: Parameters<typeof pile>[1], gouttiere: number, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="stretch" columnGap={enColonnes(gouttiere)} {...reste}>
      <Box key="image" flexDirection="row" flexShrink={0}>
        {gauche}
      </Box>
      {souple(o, empile(o, droite, 12, { flexGrow: 1, justifyContent: 'space-between' }))}
    </Box>
  )
}

// « serre » : ce qu'un clic vient de faire se dit au-dessus. La fiche lui cède une ligne de titre, et un peu d'image en étroit ;
// tout ce qui se clique reste en place.
export const ficheOuverte = (o: Outils, e: EtatBandeau, c: CommandesBandeau, fiche: Fiche): Rangees => {
  const { demande: d, projet: p } = fiche
  const regard = regardDe(fiche)
  const avis = livrablesDIci(e).find(l => cleLivrable(l) === cleLivrable(fiche))?.avis ?? p.avis ?? null
  const serre = e.confirmation !== null
  const aDesVues = (p.vues ?? 0) > 1

  const l = largeurPleine(o.colonnes)
  const place = l - LARGEUR_MOT - 8 // ce que le mot de gauche laisse à la réponse
  const lignesDuNom = (plus: number, large: number) => Math.min(plus, lignesPour(p.nom, large - 24, LETTRE.titre)) * LIGNE_TITRE
  if (l < GAUCHE.l + GOUTTIERE + DROITE) {
    // Ce qu'il reste à la note sous l'image, ou sous le nom quand il descend plus bas qu'elle.
    const laNote = (cadre: Cadre, entre: number) => {
      const nommee = lignesDuNom(serre ? 2 : 3, l - cadre.l - GOUTTIERE / 2) + 2 + LIGNE + (aDesVues && !regard.version ? 12 + 22 : 0)
      return placeDeLaNote(p, regard.version, place, LIBRE.etroit - (serre ? LIBRE.confirme : 0) - 4 - Math.max(cadre.h, nommee) - 2 * entre - GESTES)
    }
    // Une note longue prend un peu d'image : c'est elle qu'on est venu lire.
    const auLarge = laNote(ETROITE, 12)
    const cadre = serre || !auLarge.avecNotation ? RESSERREE : ETROITE
    const entre = cadre === RESSERREE ? 8 : 12
    const mesure = cadre === ETROITE ? auLarge : laNote(cadre, entre)
    const nom = empile(o, [entete(o, c, p, serre ? 2 : 3), situation(o, e, d, p, regard.version, l - cadre.l - GOUTTIERE / 2)], 2)
    const compte = aDesVues && !regard.version ? fleches(o, c, p, regard, `${regard.i + 1}/${p.vues}`) : null
    return [
      empile(
        o,
        [coteACote(o, imageEntiere(o, c, p, regard, cadre), [nom, compte], GOUTTIERE / 2), empile(o, faits(o, c, fiche, regard, avis, place, true, mesure), 8), gestes(o, c, fiche, regard, noteSeLit(p, place, mesure.lignes))],
        entre,
        { key: 'fiche', marginTop: enEcart(4) },
      ),
    ]
  }

  const aDroite = l - GAUCHE.l - GOUTTIERE
  const aCote = place - GAUCHE.l - GOUTTIERE
  const dessus = SOUS_ENTETE + lignesDuNom(serre ? 1 : 2, aDroite) + 2 + LIGNE + 12
  const mesure = placeDeLaNote(p, regard.version, aCote, LIBRE.large - (serre ? LIBRE.confirme : 0) - dessus - 12 - GESTES)
  return [
    coteACote(
      o,
      large(o, GAUCHE.l, empile(o, [imageEntiere(o, c, p, regard, GAUCHE), aDesVues ? petitesVues(o, c, p, regard) : null], 8)),
      [
        empile(o, [empile(o, [entete(o, c, p, serre ? 1 : 2), situation(o, e, d, p, regard.version, aDroite)], 2), empile(o, faits(o, c, fiche, regard, avis, aCote, false, mesure), 8)], 12),
        gestes(o, c, fiche, regard, noteSeLit(p, aCote, mesure.lignes)),
      ],
      GOUTTIERE,
      { key: 'fiche', marginTop: enEcart(SOUS_ENTETE) },
    ),
  ]
}
