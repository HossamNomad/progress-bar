// La vue « Liste » : à gauche ce qui se construit, en images ; à droite ce qui reste à cocher ; au-dessus, où l'on en est ; dessous,
// le reste de cette discussion et ce qu'elle change dans son projet. Tout tient dans la hauteur donnée : quand une décision prend
// sa place, les images baissent et le bas se resserre, dans cet ordre.
import type { Demande, Projet } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { LARGEUR_FICHE, SANS_BORD, avecFiche, barreImpact, bouton, cliquable, dire, enLignes, ficheDemande, fixe, image, largeurUtile, pastilleImpact, souple } from './briques'
import type { Outils } from './briques'
import { FONDS, SUR_PHOTO, boite, ecrire, esquisse, largeurTexte, lecture, lisere, photoDans, svg, tuile } from './dessin'
import { bougeLe, cleLivrable, decisionsDe, demandesDIci, livrablesDIci, origineDe } from './discussion'
import type { Livrable } from './discussion'
import { nomNet } from './familles'
import { ficheEtapes, ficheLivrable } from './fiches'
import { sorteDe, vignette } from './icones'
import type { Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, majuscule, motsQuiTiennent } from './lettres'
import { NEUTRE, TEINTE, corps, empile, enColonnes, enEcart, etatDit, feuille, fort, iconeDe, legende, ligneDite, point, rang, rangGestes, titre, trace, zone } from './lignes'
import { lienDe, verbeBref, verbeOuvrir } from './phrases'
import { etatDemande, projetIci, siens } from './projet'
import { accorder, attendToi, compteDossier, depuis, direImpact, direPart, estAToi, estArretee, estConversation, estFilm, estFinie, etapeCourante, nomCreation, parAvancee, partsImpact, pourcent, pourcentProjet } from './regle'
import type { Impact, Segment } from './regle'
import { SURFACE, anneauDe, barreRelief, caseDe, comptesDe, compteurs, direCochees, estLeMeme, etatDeJauge, jaugeRelief, largeurDesComptes, ligneACocher, pctDeJauge, pointsALire, pointsDuTravail, puceTon, tuileDe } from './relief'
import type { Case } from './relief'
import { decisionEnHaut, estEtroit } from './tableau'

const PERMIS = { large: 284, etroit: 288, detail: 900 }
const mesure = (o: Outils) => (estEtroit(o) ? 'etroit' : 'large')
const airDe = (o: Outils) => (estEtroit(o) ? SERRE : AIR)
const CONFIRMATION = 48 // ce qu'un clic vient de faire se dit au-dessus
const TETE = { large: 44, etroit: 38 }
const ZONE_BARRE = { large: 14, etroit: 10 }
const AIR = 8
const SERRE = 6 // en étroit, chaque pixel gagné va aux points
const GOUTTIERE = 16

// --- Les points de la liste ---

// La fenêtre autour du point en cours : un point coché la précède quand il y a la place, ce qui reste la suit.
export const fenetre = (cases: Case[], max: number): Case[] => {
  if (cases.length <= max) return cases
  const faits = cases.filter(x => x.etat === 'fait')
  const restants = cases.filter(x => x.etat !== 'fait')
  const nFaits = Math.min(faits.length, Math.max(max >= 4 ? 1 : 0, max - restants.length))
  const vus = new Set([...faits.slice(faits.length - nFaits), ...pointsALire(restants, max - nFaits)])
  return cases.filter(x => vus.has(x))
}

const direReste = (caches: Case[]) => {
  const [faits, prets] = (['fait', 'pret'] as const).map(etat => caches.filter(x => x.etat === etat).length) as [number, number]
  const autres = caches.length - faits - prets
  return `+ ${[faits > 0 && accorder(faits, 'fait', 'faits'), prets > 0 && accorder(prets, 'prêt', 'prêts'), autres > 0 && `${autres} à faire`].filter(Boolean).join(' · ')}`
}

// --- Les livrables, les plus utiles d'abord : ce qui attend la personne, ce qui bloque, ce qui avance, ce qui vient de sortir ---

const utilite = (p: Projet) => (p.etat === 'a-faire' ? 4 : p.etat === 'bloque' ? 1 : attendToi(p) ? 0 : p.etat === 'en-cours' ? 2 : 3)
export const utilesDAbord = (livrables: Livrable[]) => [...livrables].sort((a, b) => utilite(a.projet) - utilite(b.projet) || bougeLe(b.projet) - bougeLe(a.projet))

// --- L'image d'un livrable, et la pastille blanche qui dit que son lien s'ouvre ---

const HAUT_LISIBLE = 50 // en dessous, une pastille cacherait l'image

const pastilleLien = (mot: string) => {
  const l = largeurTexte(mot, 11) + 33
  return (
    `${boite(5, 5, l + 2, 23, 11.5, '#000', 0.18)}${boite(6, 6, l, 21, 10.5, '#FFFFFF')}${ecrire(16, 20.4, mot, { corps: 11, couleur: '#14161B', graisse: 600 })}` +
    `<path d="M${l - 11} 20l6.5-6.5m-5 0h5v5" fill="none" stroke="#14161B" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
  )
}

const apercu = (o: Outils, p: Projet, l: number, h: number, mot: string | null, estGrande: boolean) => {
  const photo = estGrande ? o.photos.vignette(p.apercu) : o.photos.petite(p.apercu)
  // Rien n'est commencé : une tuile claire, qui n'attire pas l'œil comme le ferait un aplat sombre.
  if (!photo && p.etat === 'a-faire') return image(o, vignette(null, l, h, iconeDe(p), 7), p.nom, l, h)
  return image(
    o,
    svg(
      l,
      h,
      (photo ? photoDans(photo, 0, 0, l, h, 'c', 7, p.etat) : boite(0, 0, l, h, 7, FONDS[p.etat]) + esquisse(sorteDe(iconeDe(p)), l / 2, h / 2, h * 0.5, SUR_PHOTO[p.etat])) +
        lisere(0, 0, l, h, 7) +
        (mot && h >= HAUT_LISIBLE ? pastilleLien(mot) : '') +
        (photo && estFilm(p) && h >= HAUT_LISIBLE ? lecture(l - 16, h - 16, 9) : ''),
    ),
    p.nom,
    l,
    h,
  )
}

// --- Une carte : l'image, le nom, l'état et sa jauge, sur un fond à la couleur de l'état ---

const BORD_CARTE = 5 // sa marge et son trait
const TEXTE_CARTE = 40 // deux lignes, et ce qui les entoure
const DEBOUT_MIN = 108 // en dessous, l'image se couche à côté du nom
const COUCHEE = 46
const JAUGE_CARTE = 48
const PHOTOS_NETTES = 8

const carte = (o: Outils, c: CommandesBandeau, l: Livrable, i: number, largeur: number, hauteur: number) => {
  const { Box } = o.el
  const { projet: p, demande: d } = l
  const etat = etatDit(p)
  const estDebout = hauteur >= DEBOUT_MIN
  const lien = estDebout && p.etat !== 'a-faire' ? lienDe(p) : null
  const dedans = largeur - 2 * BORD_CARTE
  const cote = estDebout ? { l: dedans, h: hauteur - 2 * BORD_CARTE - TEXTE_CARTE - 4 } : { l: 58, h: 36 }
  const place = (estDebout ? dedans : dedans - cote.l - AIR) - 8
  const jauge = Math.min(JAUGE_CARTE, place - largeurDe(etat.mot, LETTRE.point) - 24)
  const photo = apercu(o, p, cote.l, cote.h, lien && verbeBref(lien), i < PHOTOS_NETTES && cote.l > 96)
  const texte = zone(
    o,
    `fiche-${cleLivrable(l)}`,
    `${p.nom}, ${etat.mot}`,
    () => c.ouvrirFiche(d, p),
    <Box flexDirection="column" height={enLignes(estDebout ? TEXTE_CARTE - 2 : 34)} justifyContent="center">
      {dire(o, dansLaPlace(p.nom, place, LETTRE.point), { taille: 'caption', graisse: 'medium' })}
      {rang(o, [point(o, etat.ton, etat.estCreux), souple(o, dire(o, etat.mot, { taille: 'caption', graisse: 'medium', couleur: TEINTE[etat.ton] })), jauge >= 20 && p.etat !== 'a-faire' && jaugeRelief(o, pctDeJauge(p), etatDeJauge(p), jauge, 5)], { ecart: 5, hauteur: 17 })}
    </Box>,
    { marge: 3 },
  )
  const vue = cliquable(o, lien ? `lien-${cleLivrable(l)}` : `image-${cleLivrable(l)}`, lien ? `${verbeOuvrir(lien)} : ${p.nom}` : `Voir ${p.nom}`, () => (lien ? c.ouvrir(lien) : c.ouvrirFiche(d, p)), photo)
  return avecFiche(
    o,
    `livrable-${cleLivrable(l)}`,
    <Box flexDirection="column" borderStyle="round" borderColor={SURFACE[etat.ton].bord} backgroundColor={SURFACE[etat.ton].fond} padding={0} paddingX={enColonnes(BORD_CARTE - 1)} paddingY={enEcart(BORD_CARTE - 1)}>
      {estDebout ? empile(o, [vue, texte], 4) : rang(o, [fixe(o, vue), souple(o, texte)], { ecart: AIR })}
    </Box>,
    () => ficheLivrable(o, c, `survol-${i}`, l),
    { width: enColonnes(largeur), flexShrink: 0 },
  )
}

// Ce qui ne tient pas en grand : de petites images à la couleur de leur état, et leur nombre. Un clic mène aux Aperçus.
const RESTE = { l: 44, h: 27 }

const mini = (o: Outils, p: Projet, l = RESTE.l, h = RESTE.h) => image(o, tuile({ photo: o.photos.timbre(p.apercu), etat: p.etat, pct: pourcentProjet(p), sorte: sorteDe(iconeDe(p)) }, l, h), p.nom, l, h)

const lesAutres = (o: Outils, c: CommandesBandeau, caches: Livrable[], hauteur: number) => {
  const { Box } = o.el
  const n = Math.max(1, Math.min(caches.length, Math.floor((hauteur - 17) / (RESTE.h + 5))))
  return avecFiche(
    o,
    'autres-livrables',
    cliquable(
      o,
      'tous-les-apercus',
      `Voir ${accorder(caches.length, 'autre création', 'autres créations')}`,
      () => c.voir('galerie'),
      <Box key="autres-fond" flexDirection="column" alignItems="center" justifyContent="space-between" height={enLignes(hauteur)} borderStyle="round" borderColor={SANS_BORD} padding={0} hover={{ backgroundColor: NEUTRE.survol }}>
        {empile(o, caches.slice(0, n).map(l => mini(o, l.projet)), 5)}
        {caches.length > n ? dire(o, `+ ${caches.length - n}`, { taille: 'caption', graisse: 'medium' }) : null}
      </Box>,
    ),
    () => feuille(o, accorder(caches.length, 'autre création', 'autres créations'), '', [empile(o, caches.slice(0, 7).map(({ projet: p }) => ligneDite(o, { photo: mini(o, p), texte: p.nom, droite: etatDit(p).mot, ton: etatDit(p).ton })), 6)]),
    { width: enColonnes(RESTE.l + 2), flexShrink: 0 },
  )
}

// Une rangée de cartes d'un bord à l'autre ; ce qui n'y tient pas se compte au bout.
const cartes = (o: Outils, c: CommandesBandeau, livrables: Livrable[], place: number, hauteur: number, max: number, avecReste = true) => {
  const vus = livrables.slice(0, max)
  const caches = avecReste ? livrables.slice(max) : []
  const utile = place - (caches.length > 0 ? RESTE.l + 2 + AIR : 0)
  const largeur = Math.floor((utile - AIR * (vus.length - 1)) / vus.length)
  return rang(o, [...vus.map((l, i) => carte(o, c, l, i, largeur, hauteur)), caches.length > 0 && lesAutres(o, c, caches, hauteur)], { ecart: AIR, aligne: 'flex-start', reste: { justifyContent: 'space-between' } })
}

// Aucun livrable au suivi : les images et les pages créées dans cette discussion, si elle en a.
const creees = (o: Outils, e: EtatBandeau, c: CommandesBandeau, place: number, haut: number) => {
  const vues = e.vue.estSuivie ? [] : (e.contexte?.apercus ?? []).slice(0, 3)
  if (vues.length === 0 || haut < 60) return null
  const l = Math.min(200, Math.floor((place - AIR * (vues.length - 1)) / vues.length))
  return rang(
    o,
    vues.map((v, i) => {
      const nom = majuscule(nomCreation(v))
      const photo = o.photos.vignette(v.png)
      return cliquable(o, `creee-${i}`, nom, () => c.ouvrir(v.fichier), empile(o, [image(o, svg(l, haut - 21, (photo ? photoDans(photo, 0, 0, l, haut - 21, 'c', 7) : boite(0, 0, l, haut - 21, 7, FONDS['a-faire'])) + lisere(0, 0, l, haut - 21, 7)), nom, l, haut - 21), dire(o, dansLaPlace(nom, l, LETTRE.point), { taille: 'caption', graisse: 'medium' })], 4))
    }),
    { ecart: AIR, aligne: 'flex-start' },
  )
}

// --- La liste à faire ---

const LIGNE = 20
const BORD_LISTE = 4

// Au bout de la ligne : la part faite, ou ce que sa création attend.
const auBout = (x: Case, l: Livrable | undefined): [Ton, string] | null => {
  if (x.etat === 'bloque') return ['mal', 'Bloqué']
  if (x.etat === 'fait') return null
  if (x.attend || (l && attendToi(l.projet))) return ['toi', 'À toi']
  if (x.etat === 'pret') return ['autre', 'Prêt']
  return x.etat === 'ici' && x.pct > 0 ? ['encours', `${Math.round(x.pct)} %`] : null
}

const MOT_DE: Record<Case['etat'], [Ton, string]> = { fait: ['bien', 'Fait'], pret: ['autre', 'Prêt'], ici: ['encours', 'En cours'], bloque: ['mal', 'Bloqué'], avenir: ['calme', 'À faire'] }

const fichePointAFaire = (o: Outils, c: CommandesBandeau, x: Case, i: number, d: Demande | null) => {
  const [ton, mot]: [Ton, string] = x.attend ? ['toi', 'À toi'] : MOT_DE[x.etat]
  return feuille(o, x.nom, '', [
    rang(o, [point(o, ton, x.etat === 'avenir'), legende(o, x.etat === 'ici' && x.pct > 0 ? `${mot}, ${Math.round(x.pct)} %` : mot, ton)], { ecart: 6 }),
    d && x.etat === 'avenir' && rangGestes(o, [bouton(o, `point-${i}-lancer`, 'Lancer', () => c.lancerEtape(d, x.nom), 'borde')]),
  ])
}

type Points = { cases: Case[]; livrables: Livrable[]; demande: Demande | null; ailleurs?: number } // ailleurs : les livrables que les cartes n'ont pas pu compter ; la demande : seulement quand ses étapes se lancent d'ici

const ligneDuPoint = (o: Outils, c: CommandesBandeau, p: Points, x: Case, i: number, largeur: number) => {
  const { Box } = o.el
  const l = p.livrables.find(y => estLeMeme(y.projet.nom, x.nom))
  const dit = auBout(x, l)
  const estCourant = x === p.cases.find(y => y.etat === 'ici') // un seul point ressort : celui qui se fait, en bleu, ou qui attend la personne, en ambre
  const fond = estCourant ? SURFACE[x.attend ? 'toi' : 'encours'].fort : x.etat === 'bloque' ? SURFACE.mal.fond : SANS_BORD
  const contenu = (
    <Box key={`point-${i}-fond`} flexDirection="column" justifyContent="center" height={enLignes(LIGNE)} borderStyle="round" borderColor={SANS_BORD} backgroundColor={fond} padding={0} paddingX={enColonnes(5)} {...(l && fond === SANS_BORD ? { hover: { backgroundColor: NEUTRE.survol } } : {})}>
      {ligneACocher(o, x, dit && dire(o, dit[1], { taille: 'caption', graisse: 'medium', couleur: TEINTE[dit[0]] }), 'caption', largeur - 12 - (dit ? largeurDe(dit[1], LETTRE.point) + 8 : 0))}
    </Box>
  )
  return avecFiche(
    o,
    `point-${i}`,
    l ? cliquable(o, `point-${i}-fiche`, `${x.nom}, ${MOT_DE[x.etat][1].toLowerCase()}`, () => c.ouvrirFiche(l.demande, l.projet), contenu) : contenu,
    () => (l ? ficheLivrable(o, c, `point-${i}-survol`, l) : fichePointAFaire(o, c, x, i, p.demande)),
  )
}

const ligneReste = (o: Outils, c: CommandesBandeau, caches: Case[], nLivrables: number) => {
  const { Box } = o.el
  const points = avecFiche(
    o,
    'points-caches',
    zone(
      o,
      'tous-les-points',
      `Voir tout : ${direReste(caches)}`,
      () => c.plus(),
      <Box flexDirection="column" justifyContent="center" height={enLignes(LIGNE - 2)}>
        {legende(o, direReste(caches))}
      </Box>,
      { marge: 5, reste: { paddingLeft: enColonnes(27) } },
    ),
    () => feuille(o, direReste(caches), '', [empile(o, caches.slice(0, 10).map(x => ligneACocher(o, x, null, 'footnote', LARGEUR_FICHE)), 2)]),
  )
  if (nLivrables === 0) return points
  const lien = zone(
    o,
    'tous-les-apercus',
    `Voir ${accorder(nLivrables, 'autre création', 'autres créations')}`,
    () => c.voir('galerie'),
    <Box flexDirection="column" justifyContent="center" height={enLignes(LIGNE - 2)}>
      {legende(o, `+ ${accorder(nLivrables, 'création', 'créations')}`)}
    </Box>,
    { marge: 5 },
  )
  return rang(o, [souple(o, points), fixe(o, lien)])
}

const listeAFaire = (o: Outils, c: CommandesBandeau, p: Points, hauteur: number, colonnes: number, largeur: number) => {
  const { Box } = o.el
  const colonne = (largeur - 2 * BORD_LISTE - AIR * (colonnes - 1)) / colonnes
  const lignes = Math.max(1, Math.floor((hauteur - 2 * BORD_LISTE) / LIGNE))
  const places = lignes * colonnes
  const vus = p.cases.length <= places ? p.cases : fenetre(p.cases, places - 1)
  const caches = p.cases.filter(x => !vus.includes(x))
  const rangees = [...vus.map(x => ligneDuPoint(o, c, p, x, p.cases.indexOf(x), colonne)), ...(caches.length > 0 ? [ligneReste(o, c, caches, p.ailleurs ?? 0)] : [])]
  const parColonne = Math.ceil(rangees.length / colonnes)
  // Une hauteur minimale, jamais fixe : le « Lancer » d'une fiche au survol y perdrait la sienne.
  return (
    <Box key="liste" flexDirection="row" alignItems="flex-start" columnGap={enColonnes(AIR)} minHeight={enLignes(hauteur)} borderStyle="round" borderColor={SURFACE.calme.bord} backgroundColor={SURFACE.calme.fond} padding={0} paddingX={enColonnes(BORD_LISTE - 1)} paddingY={enEcart(BORD_LISTE - 1)}>
      {Array.from({ length: Math.ceil(rangees.length / parColonne) }, (_, i) => souple(o, empile(o, rangees.slice(i * parColonne, (i + 1) * parColonne), 0)))}
    </Box>
  )
}
const hautDeListe = (n: number, colonnes: number) => Math.ceil(n / colonnes) * LIGNE + 2 * BORD_LISTE

// --- La tête : la part faite, de quoi il s'agit, ce qui se fait en ce moment, les comptes ---

type Tete = { titre: string; pct: number; ton: Ton; compte: string; moment: string; estFini: boolean }

const tete = (o: Outils, t: Tete, segments: Segment[], fiche: () => JSX.Element) => {
  const comptes = comptesDe(segments)
  const px = largeurUtile(o)
  const avecMots = !estEtroit(o)
  const cote = TETE[mesure(o)]
  const place = px - cote - 12 - (comptes.length > 0 ? largeurDesComptes(comptes, avecMots) + 12 : 0)
  const devant = [t.compte, avecMots && t.moment && 'En ce moment :'].filter(Boolean).join(' · ')
  const placeDuMoment = place - largeurDe(devant, LETTRE.point) - 8
  return avecFiche(
    o,
    'tete',
    rang(
      o,
      [
        anneauDe(o, t.pct, t.ton, cote),
        souple(o, empile(o, [titre(o, dansLaPlace(t.titre, place, 15), 1), rang(o, [devant && fixe(o, legende(o, devant, t.estFini ? 'bien' : 'calme')), t.moment && souple(o, dire(o, dansLaPlace(t.moment, placeDuMoment, LETTRE.point), { taille: 'caption', graisse: 'medium', couleur: TEINTE[segments.some(estAToi) ? 'toi' : 'encours'] }))], { ecart: 5, hauteur: 17 })], avecMots ? 2 : 0)),
        comptes.length > 0 && compteurs(o, comptes, avecMots),
      ],
      { ecart: 12, hauteur: cote },
    ),
    fiche,
  )
}

// --- Le bas : le reste de cette discussion, et ce qu'elle change dans son projet ---

const VIGNETTE = { l: 42, h: 26 }
const HAUT_AUTRE = 28
const HAUT_IMPACT = 20
const POUR_CENT = 38

const tonDe = (d: Demande): Ton => (estFinie(d) ? 'bien' : estArretee(d) ? 'calme' : 'encours')
const jaugeDe = (o: Outils, d: Demande, largeur: number, estBloquee = false) => jaugeRelief(o, pourcent(d), estFinie(d) ? 'fait' : estBloquee ? 'bloque' : estArretee(d) || pourcent(d) === 0 ? 'a-faire' : 'en-cours', largeur, 7)
const partDite = (o: Outils, d: Demande, ton: Ton) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" justifyContent="flex-end" width={enColonnes(POUR_CENT)} flexShrink={0}>
      {dire(o, `${pourcent(d)} %`, { taille: 'caption', graisse: 'medium', couleur: TEINTE[ton] })}
    </Box>
  )
}

const autreDemande = (o: Outils, c: CommandesBandeau, d: Demande, largeur: number) => {
  const projets = siens(d)
  const n = Math.min(projets.length, largeur > 500 ? 4 : largeur > 380 ? 2 : 1)
  const barre = largeur > 500 ? 200 : 64
  const place = largeur - 6 - n * (VIGNETTE.l + 4) - barre - POUR_CENT - 3 * 10
  return avecFiche(
    o,
    `autre-${d.id}`,
    zone(
      o,
      `autre-${d.id}-montrer`,
      `${d.titre}, ${pourcent(d)} %`,
      () => c.remonter(d),
      rang(o, [n > 0 && fixe(o, rang(o, projets.slice(0, n).map(p => mini(o, p, VIGNETTE.l, VIGNETTE.h)), { ecart: 4 })), souple(o, fort(o, dansLaPlace(nomNet(d.titre), place, LETTRE.nom))), jaugeDe(o, d, barre), partDite(o, d, tonDe(d))], { ecart: 10, hauteur: HAUT_AUTRE - 2 }),
    ),
    () => ficheDemande(o, c, d, projets),
    { width: enColonnes(largeur), flexShrink: 0 },
  )
}

const ficheImpact = (o: Outils, i: Impact) =>
  feuille(o, `Impact sur ${i.nom}`, '', [
    corps(o, direPart(i), 2),
    rang(o, [barreImpact(o, i)], { hauteur: 10 }),
    empile(o, partsImpact(i).map(({ part, texte }) => rang(o, [pastilleImpact(o, part), souple(o, corps(o, texte)), fixe(o, legende(o, `${Math.round(i[part])} %`))], { hauteur: 20 })), 0),
    i.phrases[0] && corps(o, i.phrases[0], 3),
    ...i.debloque.slice(0, 2).map(d => ligneDite(o, { icone: 'suite', texte: d.titre, detail: 'Attend cette discussion' })),
  ])

const ligneImpact = (o: Outils, c: CommandesBandeau, i: Impact, largeur: number) =>
  avecFiche(
    o,
    'impact',
    zone(o, 'impact-projet', `Impact sur ${i.nom} : ${direImpact(i)}`, () => c.allerA('dossier'), rang(o, [fixe(o, legende(o, `Impact sur ${i.nom}`)), barreImpact(o, i), fixe(o, dire(o, direImpact(i, largeur < 600), { taille: 'caption', graisse: 'medium' }))], { ecart: 10, hauteur: HAUT_IMPACT - 2 })),
    () => ficheImpact(o, i),
    { width: enColonnes(largeur), flexShrink: 0 },
  )

type Bas = { hauteur: number; dessin: JSX.Element | null }

// Du plus complet au plus serré : la première version qui laisse assez de place au corps l'emporte.
const basPossibles = (o: Outils, e: EtatBandeau, c: CommandesBandeau, px: number): Bas[] => {
  const { Box } = o.el
  const autres = e.reglages.blocs.demandes ? demandesDIci(e.vue).slice(1) : []
  const i = e.reglages.blocs.impact && !e.vue.estSuivie && e.vue.impact && e.vue.impact.siennes > 0 ? e.vue.impact : null
  const moitie = Math.floor((px - GOUTTIERE) / 2)
  const estLarge = !estEtroit(o)
  const vues = autres.slice(0, estLarge ? 2 : 1)
  const enRangee = vues.length > 0 && rang(o, vues.map(d => autreDemande(o, c, d, vues.length === 2 ? moitie : px)), { ecart: GOUTTIERE })
  const impact = i && ligneImpact(o, c, i, px)
  const tout = [enRangee, impact].filter((x): x is JSX.Element => Boolean(x))
  const possibles: Bas[] = []
  if (tout.length > 0) possibles.push({ hauteur: (enRangee ? HAUT_AUTRE : 0) + (impact ? HAUT_IMPACT : 0) + (tout.length - 1) * 4, dessin: empile(o, tout, 4) })
  if (estLarge && enRangee && i) possibles.push({ hauteur: HAUT_AUTRE, dessin: <Box flexDirection="row" alignItems="center" columnGap={enColonnes(GOUTTIERE)}>{[autreDemande(o, c, vues[0]!, moitie), ligneImpact(o, c, i, moitie)]}</Box> })
  if (!estLarge && enRangee) possibles.push({ hauteur: HAUT_AUTRE, dessin: enRangee })
  return [...possibles, { hauteur: 0, dessin: null }]
}

// --- Cette discussion ---

// En étroit, les images debout passent avant le bas de la vue.
const CORPS_MIN = { large: 112, etroit: DEBOUT_MIN + SERRE + 4 * LIGNE + 2 * BORD_LISTE }
const IMAGES = { haut: 150, seule: 190 }
const LARGEUR_LISTE = 226
const SEULE_ETROITE = 176

const corpsLarge = (o: Outils, c: CommandesBandeau, p: Points, livrables: Livrable[], px: number, dispo: number) => {
  if (livrables.length === 0) return listeAFaire(o, c, p, Math.min(dispo, hautDeListe(p.cases.length, 2)), 2, px)
  const max = livrables.length === 1 ? IMAGES.seule : IMAGES.haut
  if (p.cases.length === 0) return cartes(o, c, livrables, livrables.length === 1 ? 300 : px, Math.min(dispo, max), 4)
  const hauteur = Math.min(dispo, Math.max(max, livrables.length === 1 ? 0 : hautDeListe(Math.min(p.cases.length, 8), 1)))
  const liste = livrables.length === 1 ? px - GOUTTIERE - 300 : LARGEUR_LISTE
  const place = px - liste - GOUTTIERE
  return rang(o, [fixe(o, cartes(o, c, livrables, place, hauteur >= DEBOUT_MIN ? hauteur : COUCHEE, hauteur >= DEBOUT_MIN ? 3 : 2)), souple(o, listeAFaire(o, c, p, hauteur, 1, liste))], { ecart: GOUTTIERE, aligne: 'flex-start' })
}

const corpsEtroit = (o: Outils, c: CommandesBandeau, p: Points, livrables: Livrable[], px: number, dispo: number) => {
  if (livrables.length === 0) return listeAFaire(o, c, p, Math.min(dispo, hautDeListe(p.cases.length, 1)), 1, px)
  if (p.cases.length === 0) return cartes(o, c, livrables, px, Math.min(dispo, IMAGES.haut), 2)
  // Un seul livrable : une grande image, et la liste entière à côté.
  if (livrables.length === 1) {
    const hauteur = Math.min(dispo, Math.max(DEBOUT_MIN + 20, hautDeListe(Math.min(p.cases.length, 8), 1)))
    return rang(o, [fixe(o, cartes(o, c, livrables, SEULE_ETROITE, hauteur, 1)), souple(o, listeAFaire(o, c, p, hauteur, 1, px - SEULE_ETROITE - AIR))], { ecart: AIR, aligne: 'flex-start' })
  }
  // Les images restent debout tant que quatre points se lisent dessous ; sinon elles se couchent, et leur compte passe dans la liste.
  const cinq = hautDeListe(Math.min(p.cases.length, 5), 1)
  const quatre = hautDeListe(Math.min(p.cases.length, 4), 1)
  const liste = dispo - SERRE - cinq >= DEBOUT_MIN ? cinq : quatre
  const sontDebout = dispo - SERRE - liste >= DEBOUT_MIN
  const images = sontDebout ? Math.min(IMAGES.haut, dispo - SERRE - liste) : COUCHEE
  const lignes = Math.min(p.cases.length, Math.floor((dispo - SERRE - images - 2 * BORD_LISTE) / LIGNE))
  const vus = cartes(o, c, livrables, px, images, 2, sontDebout)
  return lignes < 1 ? vus : empile(o, [vus, listeAFaire(o, c, sontDebout ? p : { ...p, ailleurs: Math.max(0, livrables.length - 2) }, hautDeListe(lignes, 1), 1, px)], SERRE)
}

const CARTE_DETAIL = { large: 150, etroit: 122 }
const LIVRABLES_MAX = { large: 12, etroit: 6 }

// Déployée : toutes les étapes, tous les livrables, toutes les autres demandes, et l'impact expliqué.
const deployee = (o: Outils, e: EtatBandeau, c: CommandesBandeau, p: Points, livrables: Livrable[], px: number) => {
  const parRang = estEtroit(o) ? 2 : 4
  const max = LIVRABLES_MAX[mesure(o)]
  const largeur = Math.floor((px - AIR * (parRang - 1)) / parRang)
  const vus = livrables.slice(0, max)
  const rangs = Array.from({ length: Math.ceil(vus.length / parRang) }, (_, r) => vus.slice(r * parRang, (r + 1) * parRang))
  const autres = e.reglages.blocs.demandes ? demandesDIci(e.vue).slice(1) : []
  const i = e.reglages.blocs.impact && !e.vue.estSuivie && e.vue.impact && e.vue.impact.siennes > 0 ? e.vue.impact : null
  const caches = livrables.length - vus.length
  const entete = (mot: string, n: number, droite: JSX.Element | false = false) => rang(o, [souple(o, rang(o, [fixe(o, fort(o, mot)), legende(o, String(n))], { ecart: 6 })), droite], { hauteur: 20 })
  return [
    p.cases.length > 0 && listeAFaire(o, c, p, hautDeListe(Math.min(p.cases.length, 24), estEtroit(o) ? 1 : 2), estEtroit(o) ? 1 : 2, px),
    vus.length > 0 && empile(o, [
      entete('Créations', livrables.length, caches > 0 && fixe(o, zone(o, 'tous-les-apercus', `Voir ${accorder(caches, 'autre création', 'autres créations')}`, () => c.voir('galerie'), legende(o, `+ ${caches}`), { marge: 6 }))),
      ...rangs.map((rangee, r) => rang(o, rangee.map((l, n) => carte(o, c, l, r * parRang + n, largeur, CARTE_DETAIL[mesure(o)])), { ecart: AIR, aligne: 'flex-start' })),
    ], AIR),
    autres.length > 0 && empile(o, [entete('Autres demandes', autres.length), ...autres.slice(0, 5).map(d => autreDemande(o, c, d, px))], 4),
    i && empile(o, [ligneImpact(o, c, i, px), rang(o, partsImpact(i).map(({ part, texte }) => fixe(o, rang(o, [pastilleImpact(o, part), legende(o, texte)], { ecart: 5 }))), { ecart: 12, hauteur: 17 }), i.phrases[0] && corps(o, i.phrases[0], 2)], 4),
  ]
}

const rienEncore = (o: Outils) => rang(o, [tuileDe(o, 'liste', 'calme', 24), fixe(o, fort(o, 'Rien à cocher')), souple(o, legende(o, estEtroit(o) ? 'Étapes et créations ici' : 'Étapes et créations de cette discussion se rangent ici'))], { ecart: 10, hauteur: 28 })

const ici = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const { tete: d, plan } = e.vue
  const px = largeurUtile(o)
  const estDetail = e.reglages.niveau === 'detail'
  const tous = livrablesDIci(e)
  const siensIci = tous.filter(l => l.demande.id === d?.id)
  const livrables = !e.reglages.blocs.images ? [] : utilesDAbord(estDetail || siensIci.length === 0 ? tous : siensIci)
  const segments = e.reglages.blocs.etapes ? pointsDuTravail(d, siensIci.map(l => l.projet), plan) : []
  const decisions = e.confirmation ? [] : decisionsDe(e, o.maintenant)
  const enHaut = decisionEnHaut(o, c, decisions)
  const imagesCreees = (haut: number) => (livrables.length === 0 && e.reglages.blocs.images ? creees(o, e, c, px, haut) : null)
  if (!d && !plan) {
    const vues = imagesCreees(130)
    return [enHaut?.dessin, vues ?? (enHaut ? null : rienEncore(o))].filter((x): x is JSX.Element => Boolean(x))
  }

  const faites = segments.filter(s => s.etat === 'fait').length
  const estFini = d ? estFinie(d) : plan !== null && !plan.courante && plan.faites === plan.etapes.length
  const courante = segments.find(s => s.etat === 'en-cours')?.nom ?? segments.find(s => s.etat === 'bloque')?.nom ?? ''
  const moment = !d || estFini || estArretee(d) ? '' : ((e.travaille ? plan?.courante : undefined) ?? courante) // sans demande, il est déjà le titre
  const compte = [e.vue.estSuivie && 'Suivi ailleurs', d && estArretee(d) ? 'Arrêtée' : '', segments.length > 0 ? (d && !d.etapes?.length ? `${accorder(faites, 'création', 'créations')} sur ${segments.length}` : direCochees(segments)) : estFini && 'Tout est fait'].filter(Boolean).join(' · ')
  const dite: Tete = {
    titre: d ? nomNet(d.titre) : (plan?.courante ?? (estFini ? 'Tout est fait' : nomNet(e.vue.titre))),
    pct: d ? pourcent(d) : plan ? (100 * plan.faites) / plan.etapes.length : 0,
    ton: estFini ? 'bien' : d && estArretee(d) ? 'calme' : 'encours',
    compte,
    moment,
    estFini,
  }
  const lancable = d && !e.vue.estSuivie && !estFinie(d) ? d : null
  const points: Points = { cases: segments.map(caseDe), livrables: siensIci, demande: lancable }
  const fiche = () => ficheEtapes(o, c, dite.titre, segments, lancable, '', e.vue.estSuivie ? null : origineDe(d, e.famille, o.app))
  const dessus = [enHaut?.dessin, tete(o, dite, segments, fiche), segments.length > 0 && barreRelief(o, 'barre', parAvancee(segments).flatMap(x => x.segments), px, 8, ZONE_BARRE[mesure(o)])]
  const air = airDe(o)
  const enPile = (contenu: (JSX.Element | null | undefined | false)[], ecart = air) => [empile(o, contenu, ecart, { key: 'liste-ici', width: enColonnes(px) })] // une seule largeur : tout finit au même bord
  if (estDetail) return enPile([...dessus, ...deployee(o, e, c, points, livrables, px)], 12)

  const pris = (enHaut ? enHaut.hauteur + air : 0) + (e.confirmation ? CONFIRMATION : 0) + TETE[mesure(o)] + air + (segments.length > 0 ? ZONE_BARRE[mesure(o)] + air : 0)
  const reste = PERMIS[mesure(o)] - pris
  const aUnCorps = livrables.length > 0 || points.cases.length > 0
  const voulu = !aUnCorps ? 0 : livrables.length === 0 ? hautDeListe(Math.min(points.cases.length, 8), estEtroit(o) ? 1 : 2) : CORPS_MIN[mesure(o)]
  const possibles = basPossibles(o, e, c, px)
  const bas = possibles.find(b => reste - (b.hauteur > 0 ? b.hauteur + air : 0) >= voulu) ?? possibles[possibles.length - 1]!
  const dispo = reste - (bas.hauteur > 0 ? bas.hauteur + air : 0)
  const milieu = aUnCorps ? (estEtroit(o) ? corpsEtroit : corpsLarge)(o, c, points, livrables, px, dispo) : imagesCreees(Math.min(130, dispo))
  return enPile([...dessus, milieu, bas.dessin])
}

// --- Le projet : ses demandes, celles d'ici d'abord ---

const HAUT_DEMANDE = 38
const estDIci = (o: Outils, e: EtatBandeau, d: Demande) => e.ici.some(x => x.id === d.id) || (d.app !== undefined && d.app === o.app)

const ligneDemande = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande, px: number) => {
  const { Box } = o.el
  const estIci = estDIci(o, e, d)
  const etat = etatDemande(d, e.aToi)
  const estLarge = !estEtroit(o)
  const creneau = estLarge ? 2 : 1
  const projets = [...siens(d)].sort((a, b) => utilite(a) - utilite(b) || Number(Boolean(b.apercu)) - Number(Boolean(a.apercu))).slice(0, creneau)
  const barre = estLarge ? 140 : 46
  const place = px - 12 - creneau * (VIGNETTE.l + 4) - barre - POUR_CENT - 14 - 4 * 10 - (estIci ? 36 : 0)
  const sous = [estIci ? '' : estLarge ? 'Autre discussion' : 'Ailleurs', depuis(d, o.maintenant)].filter(Boolean).join(' · ')
  const moment = etapeCourante(d) ?? ''
  const montrer = () => (estIci ? c.remonter(d) : estConversation(d.app) ? c.aller(d.app, d.titre) : c.tableau({ onglet: 'projets', parDemande: true, recherche: d.titre }))
  return avecFiche(
    o,
    `demande-${d.id}`,
    zone(
      o,
      `demande-${d.id}-montrer`,
      `${d.titre}, ${estIci ? 'ici' : 'dans une autre discussion'}, ${etat.mot}, ${pourcent(d)} %`,
      montrer,
      rang(
        o,
        [
          <Box flexDirection="row" alignItems="center" columnGap={enColonnes(4)} width={enColonnes(creneau * (VIGNETTE.l + 4) - 4)} flexShrink={0}>
            {projets.length > 0 ? projets.map(p => mini(o, p, VIGNETTE.l, VIGNETTE.h)) : tuileDe(o, 'discussions', 'calme', 26)}
          </Box>,
          souple(o, empile(o, [rang(o, [dire(o, dansLaPlace(nomNet(d.titre), place, LETTRE.nom), { graisse: 'medium' }), estIci && puceTon(o, 'calme', 'Ici')], { hauteur: 19 }), rang(o, [fixe(o, dire(o, etat.mot, { taille: 'caption', graisse: 'medium', couleur: TEINTE[etat.ton] })), souple(o, legende(o, motsQuiTiennent([estLarge ? moment : '', sous].filter(Boolean).join(' · '), place + (estIci ? 36 : 0) - largeurDe(etat.mot, LETTRE.point) - 6)))], { ecart: 6, hauteur: 16 })], 0)),
          jaugeDe(o, d, barre, etat.ton === 'mal'),
          partDite(o, d, etat.ton === 'mal' ? 'mal' : tonDe(d)),
          <Box width={enColonnes(14)} flexShrink={0}>{estIci ? null : trace(o, 'suite', null, 14)}</Box>,
        ],
        { hauteur: HAUT_DEMANDE - 2, ecart: 10 },
      ),
      { marge: 5, choisie: estIci },
    ),
    () => ficheDemande(o, c, d, siens(d)),
  )
}

const duProjet = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const { dossier, impact, ouvertes } = e.vue
  // Projet inconnu, ou rien d'ouvert : la vue du projet sait déjà le demander ou le dire.
  if ((!e.vue.estDossierConnu && e.reglages.portee !== 'tous') || ouvertes.length === 0) return projetIci(o, e, c)
  const px = largeurUtile(o)
  const estLarge = !estEtroit(o)
  const etats = ouvertes.map(d => etatDemande(d, e.aToi))
  const compter = (ton: Ton) => etats.filter(x => x.ton === ton).length
  const puces = ([['toi', `${compter('toi')} à toi`], ['mal', accorder(compter('mal'), 'bloquée', 'bloquées')], ['encours', `${compter('encours')} en cours`], ['bien', accorder(dossier.finies, 'finie', 'finies')]] as [Ton, string][]).filter(([, mot]) => !mot.startsWith('0'))
  const tetiere = rang(
    o,
    [
      anneauDe(o, dossier.pct, 'encours', TETE.large),
      souple(o, empile(o, [titre(o, dossier.nom, 1), legende(o, estLarge ? compteDossier(dossier) : compteDossier(dossier, true))], 2)),
      estLarge && fixe(o, rang(o, puces.map(([ton, mot]) => puceTon(o, ton, mot)), { ecart: 4 })),
    ],
    { ecart: 12, hauteur: TETE.large },
  )
  const avecImpact = e.reglages.blocs.impact && impact !== null && impact.siennes > 0
  const permis = e.reglages.niveau === 'detail' ? PERMIS.detail : estLarge ? PERMIS.large : PERMIS.etroit
  const dispo = permis - (e.confirmation ? CONFIRMATION : 0) - TETE.large - AIR - (avecImpact ? HAUT_IMPACT + AIR : 0)
  const places = Math.max(1, Math.floor((dispo + 2) / (HAUT_DEMANDE + 2)))
  const vues = ouvertes.slice(0, ouvertes.length > places ? Math.floor((dispo - 18) / (HAUT_DEMANDE + 2)) : places)
  const caches = ouvertes.length - vues.length
  return [
    empile(
      o,
      [
        tetiere,
        avecImpact && avecFiche(o, 'impact', rang(o, [fixe(o, legende(o, 'Fait ici')), barreImpact(o, impact, 0.4), fixe(o, dire(o, direImpact(impact, !estLarge), { taille: 'caption', graisse: 'medium' }))], { ecart: 10, hauteur: HAUT_IMPACT }), () => ficheImpact(o, impact)),
        empile(o, [...vues.map(d => ligneDemande(o, e, c, d, px)), caches > 0 && zone(o, 'toutes-les-demandes', `Voir ${accorder(caches, 'autre demande', 'autres demandes')}`, () => c.tableau({ onglet: 'projets', parDemande: true, dossier: e.vue.estDossierConnu ? dossier.cle : null }), legende(o, `+ ${accorder(caches, 'autre demande', 'autres demandes')}`), { marge: 5 })], 2),
      ],
      AIR,
      { key: 'liste-ici', width: enColonnes(px) },
    ),
  ]
}

// Au moins une ligne à lire : une étape, une création ; dans le projet, une demande ouverte.
export const aDesLignes = (e: EtatBandeau, estProjet: boolean) => {
  const { tete: d, plan, ouvertes, estDossierConnu } = e.vue
  const { blocs, portee } = e.reglages
  if (estProjet) return ouvertes.length > 0 && (estDossierConnu || portee === 'tous')
  if (!d && !plan) return false
  const siens = livrablesDIci(e).filter(l => l.demande.id === d?.id).map(l => l.projet)
  return (blocs.etapes && pointsDuTravail(d, siens, plan).length > 0) || (blocs.images && siens.length > 0)
}

export const liste = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => (estProjet ? duProjet(o, e, c) : ici(o, e, c))
