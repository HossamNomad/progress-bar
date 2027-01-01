// Le tableau détaillé : toute la discussion d'un seul regard, quand la barre est ouverte en grand. Six panneaux, six questions :
// ce qui se décide, où on en est, ce qui reste, ce qu'il y a à voir, ce qui est suggéré, et le contexte. Un panneau sans matière
// ne se montre pas. Structure relevée sur Programa (cartes de projet), Vercel (état, mot, heure) et Linear (étapes à cocher).
import type { Demande } from '../../types'
import { ETATS } from './arbre-modele'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { AMBRE, GRIS, SANS_BORD, avecFiche, barreImpact, chiffreDe, cliquable, dire, enBoutons, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { cheminDe, direRang } from './chemin'
import { SUR_PHOTO, carte } from './dessin'
import { cleLivrable, decisionsDe, demandesDIci, enfantsDIci, livrablesDIci, origineDe, principalDe, propositionsDe } from './discussion'
import type { Decision, Livrable, Proposition } from './discussion'
import { nomNet } from './familles'
import type { Noeud } from './familles'
import { direDecision, direProposition, ficheLivrable, fichePoint, ficheRetour, signeDuPoint } from './fiches'
import { direCout, direDuree, direPart, mesureDe, partDe, pesLourd } from './gps'
import { sorteDe, vignette } from './icones'
import type { Icone, Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, lignesPour, majuscule, motsQuiTiennent, seLitEn } from './lettres'
import { MOTS_ETAT, NEUTRE, TEINTE, apresNombre, auBordDroit, corps, direNote, empile, enColonnes, etatDit, feuille, iconeDe, jeton, large, legende, lienDit, point, rang, rangGestes, titre, tonNote, trace, zone } from './lignes'
import { lienDe, verbeBref, verbeOuvrir } from './phrases'
import { SEPT_JOURS, accorder, attendToi, direImpact, estArretee, estFilm, estFinie, estOuverte, ilYa, nomCreation, nomsVues, nouvellesDepuis, parAvancee, pourcent, pourcentProjet, regrouper, segmentsEtapes, segmentsPlan, segmentsProjet } from './regle'
import type { GenreNouvelle, Segment } from './regle'
import { SURFACE, anneauDe, barreRelief, caseDe, comptesDe, compteurs, estLeMeme, jaugeRelief, largeurDesComptes, ligneACocher, panneau, pointsALire, pointsDe, pointsDuTravail, pointsTouches, puceTon, tuileDe } from './relief'
import type { Case } from './relief'
import type { GesteDit } from './reponses'
import type { Reponse, Verdict } from './retours'
import { estEtroit } from './tableau'

type Contenu = Parameters<typeof rang>[1]

const ENTRE = 12 // d'un panneau à son voisin
const TOUR = 26 // les marges et le trait d'un panneau
const dedans = (largeur: number) => largeur - TOUR

// En étroit, tout s'empile : quand une décision attend, elle prend la place de ce qui peut se lire ailleurs.
type Place = 'aise' | 'compte' | 'serre'

const VERDICTS: Record<Verdict, [Ton, string]> = { fait: ['bien', 'Fait'], avance: ['encours', 'Ça avance'], valider: ['toi', 'À toi'], bloque: ['mal', 'Bloqué'], info: ['calme', 'À retenir'], pause: ['calme', 'En pause'] }

// --- Le cadre d'un panneau ---

// De largeur connue : dans une même rangée, le plus court s'étire à la hauteur du plus haut.
const cadre = (o: Outils, cle: string, ton: Ton, largeur: number, contenu: Contenu, ecart = 8) =>
  panneau(o, ton, contenu, { air: estEtroit(o) ? 8 : 10, ecart, reste: { key: cle, width: enColonnes(largeur), flexShrink: 0 } })

const entete = (o: Outils, icone: Icone, ton: Ton, nom: string, compte = '', droite: JSX.Element | null = null) =>
  rang(o, [tuileDe(o, icone, ton, 20), fixe(o, dire(o, nom, { graisse: 'semibold' })), souple(o, legende(o, compte)), droite && fixe(o, droite)], { hauteur: 20 })

// --- À décider : chaque question en entier, avec ses gestes ---

const VUE_DECISION = { largeur: 64, hauteur: 40 }
const TOUR_DU_BOUTON = 20
const ENTRE_GESTES = 6

const imageDecision = (o: Outils, d: Decision, ton: Ton) => {
  const p = 'livrable' in d ? d.livrable.projet : null
  const { largeur: l, hauteur: haut } = VUE_DECISION
  if (p) return fixe(o, image(o, vignette(o.photos.petite(p.apercu) ?? o.photos.timbre(p.apercu), l, haut, iconeDe(p), 6), p.nom, l, haut))
  return (
    <o.el.Box flexDirection="row" flexShrink={0} alignItems="center" justifyContent="center" width={enColonnes(l)} height={enLignes(haut)} borderStyle="round" borderColor={SURFACE[ton].bord} backgroundColor={SURFACE[ton].fort} padding={0}>
      {trace(o, d.genre === 'enfant' ? 'discussions' : 'note', ton, 18)}
    </o.el.Box>
  )
}

const largeurGestes = (gestes: GesteDit[]) => gestes.reduce((t, g) => t + largeurDe(g.mot, LETTRE.titre) + TOUR_DU_BOUTON, ENTRE_GESTES * (gestes.length - 1))

const uneDecision = (o: Outils, c: CommandesBandeau, d: Decision, i: number, place: number, avecImages: boolean) => {
  const cle = i === 0 ? 'decision' : `decision-${i}`
  const dit = direDecision(o, c, d, cle)
  const avecImage = avecImages && !estEtroit(o)
  const entiere = place - (avecImage ? VUE_DECISION.largeur + 10 : 18)
  const max = estEtroit(o) ? 4 : 3
  // Une seule décision porte le bouton plein : la première. Les suivantes gardent leurs mots et leurs gestes, sans crier.
  const habiller = (estLue: boolean) =>
    dit.gestes(estLue).map((g): GesteDit => (i === 0 ? g : { ...g, cle: `${g.cle}-${i}`, ...(g.style ? { style: 'borde' as const } : {}) }))
  const ranger = (estLue: boolean) => {
    const gestes = habiller(estLue)
    const aCote = entiere - 10 - largeurGestes(gestes)
    const estDessous = aCote < 150 || lignesPour(dit.titre, aCote, LETTRE.nom) > (estEtroit(o) ? 3 : 2)
    return { gestes, estDessous, place: estDessous ? entiere : aCote }
  }
  const lue = ranger(true)
  // Coupée malgré tout, elle ne se tranche pas d'un clic : il ne reste qu'à écrire.
  const { gestes, estDessous, place: sienne } = seLitEn(dit.titre, max, lue.place, LETTRE.nom) ? lue : ranger(false)
  const texte = empile(o, [dit.origine !== '' && legende(o, motsQuiTiennent(dit.origine, sienne)), dire(o, dit.titre, { graisse: 'medium', lignes: max })], 2)
  const signe = avecImage ? imageDecision(o, d, dit.ton) : <o.el.Box flexDirection="row" alignItems="center" flexShrink={0} height={enLignes(17)}>{point(o, dit.ton)}</o.el.Box>
  const boutons = rangGestes(o, enBoutons(o, gestes), ENTRE_GESTES, { flexShrink: 0 })
  const ligne = rang(o, [signe, souple(o, texte), !estDessous && boutons], { ecart: 10, aligne: avecImage ? 'center' : 'flex-start' })
  return avecFiche(o, cle, estDessous ? empile(o, [ligne, rang(o, [boutons], { reste: { paddingLeft: enColonnes(place - entiere) } })], 4) : ligne, dit.fiche)
}

const aDecider = (o: Outils, c: CommandesBandeau, decisions: Decision[], largeur: number, avecImages: boolean) => {
  if (decisions.length === 0) return null
  const ton = decisions.every(d => d.genre === 'blocage') ? ('mal' as const) : ('toi' as const)
  return cadre(o, 'a-decider', ton, largeur, [entete(o, 'attention', ton, 'À décider', String(decisions.length)), ...decisions.map((d, i) => uneDecision(o, c, d, i, dedans(largeur), avecImages))], estEtroit(o) ? 6 : 8)
}

// --- Où on en est : l'anneau, l'étape, la barre, les comptes, puis le dernier retour ---

type Ou = { pct: number; ton: Ton; etape: string; rangDite: string; segments: Segment[] }

const ouEnEst = (e: EtatBandeau, livrables: Livrable[]): Ou | null => {
  const { tete: d, plan } = e.vue
  const chemin = cheminDe(e.vue)
  if (!d && !plan) return null
  const total = chemin ? chemin.faites.length + (chemin.ici ? 1 : 0) + chemin.avenir.length : 0
  const estFini = d ? estFinie(d) : total > 0 && !chemin?.ici
  const segments = pointsDuTravail(d, d ? livrables.filter(l => l.demande.id === d.id).map(l => l.projet) : [], plan)
  return {
    pct: d ? pourcent(d) : total > 0 ? (100 * (chemin?.faites.length ?? 0)) / total : 0,
    ton: estFini ? 'bien' : d && estArretee(d) ? 'calme' : 'encours',
    etape: estFini ? 'Tout est fait' : (chemin?.ici?.nom ?? d?.titre ?? 'En cours'),
    rangDite: direRang(chemin, segments.length) || (total < 2 ? '' : chemin?.sur ? accorder(total, 'étape', 'étapes') : accorder(total, 'création', 'créations')),
    segments,
  }
}

const situation = (o: Outils, e: EtatBandeau, ou: Ou, place: number, avecTitre: boolean) => {
  const { tete: d } = e.vue
  const cote = estEtroit(o) ? 48 : 64
  const depuis = e.travaille && e.dit?.le ? `depuis ${direDuree(Math.max(0, o.maintenant - e.dit.le))}` : ''
  const comptes = comptesDe(ou.segments)
  const aCote = place - cote - 12
  return empile(
    o,
    [
      rang(
        o,
        [
          anneauDe(o, ou.pct, ou.ton, cote),
          souple(
            o,
            empile(
              o,
              [
                rang(o, [ou.rangDite && fixe(o, dire(o, ou.rangDite, { taille: 'caption', graisse: 'medium', couleur: TEINTE[ou.ton] })), depuis && fixe(o, legende(o, depuis)), e.vue.estSuivie && puceTon(o, 'autre', 'Suivi ailleurs')], { ecart: 6 }),
                titre(o, dansLaPlace(ou.etape, aCote, LETTRE.titre, estEtroit(o) ? 1 : 2)),
                avecTitre && d && d.titre !== ou.etape && legende(o, motsQuiTiennent(d.titre, aCote)),
              ],
              2,
            ),
          ),
        ],
        { ecart: 12 },
      ),
      ou.segments.length > 0 && barreRelief(o, 'progression', parAvancee(ou.segments).flatMap(x => x.segments), place, 10, 14),
      comptes.length > 0 && rang(o, [compteurs(o, comptes, largeurDesComptes(comptes) <= place)], { hauteur: 20 }),
    ],
    8,
  )
}

const POINTS_MAX: Record<Place, number> = { aise: 4, compte: 3, serre: 1 }

const retourLu = (o: Outils, e: EtatBandeau, c: CommandesBandeau, r: Reponse, livrables: Livrable[], place: number, combien: number) => {
  const [ton, mot] = VERDICTS[r.verdict]
  const temps = [r.le ? ilYa(r.le, o.maintenant) : '', r.dureeMs && r.dureeMs >= 60_000 ? `${direDuree(r.dureeMs)} de travail` : ''].filter(Boolean).join(' · ')
  return empile(
    o,
    [
      avecFiche(
        o,
        'retour-dit',
        empile(o, [rang(o, [point(o, ton), fixe(o, dire(o, mot, { taille: 'caption', graisse: 'medium', couleur: TEINTE[ton] })), souple(o, legende(o, temps))], { ecart: 6 }), titre(o, r.resultat)], 2),
        () => ficheRetour(o, c, r, e.dit?.texte ?? '', livrables),
      ),
      empile(
        o,
        r.points.slice(0, combien).map((p, i) => {
          const { icone, ton: t } = signeDuPoint(p)
          const reste = place - 22 - (p.chiffre ? largeurDe(p.chiffre, LETTRE.nom) + 5 : 0)
          const texte = rang(o, [p.chiffre !== '' && fixe(o, dire(o, p.chiffre, { graisse: 'semibold', ...(t === 'calme' ? {} : { couleur: TEINTE[t] }) })), souple(o, corps(o, dansLaPlace(p.chiffre ? apresNombre(p.titre) : p.titre, reste, LETTRE.corps)))], { ecart: 5 })
          return avecFiche(o, `point-${i}`, rang(o, [trace(o, icone, t, 14), souple(o, texte)], { hauteur: 20 }), () => fichePoint(o, c, r, p, i, livrables))
        }),
        2,
      ),
    ],
    6,
  )
}

// Au travail, la demande qui l'occupe prend la place du retour d'avant : il ne parle plus d'elle.
const enTrain = (o: Outils, e: EtatBandeau, avecPlan: boolean, largeur: number) => {
  const dit = e.dit?.texte.replace(/\s+/g, ' ').trim() ?? ''
  const plan = avecPlan && e.vue.plan ? segmentsPlan(e.vue.plan).map(caseDe) : []
  if (!dit && plan.length === 0) return null
  return empile(o, [rang(o, [point(o, 'encours'), legende(o, 'En ce moment', 'encours')], { ecart: 6 }), dit !== '' && dire(o, `« ${dit} »`, { couleur: GRIS, lignes: 2 }), plan.length > 0 && empile(o, pointsALire(plan, 5).map(x => ligneACocher(o, x, null, 'footnote', largeur)), 2)], 6)
}

const trait = (o: Outils) => <o.el.Box height={enLignes(1)} backgroundColor={NEUTRE.filet} />

const ouOnEnEst = (o: Outils, e: EtatBandeau, c: CommandesBandeau, livrables: Livrable[], largeur: number, estLarge: boolean, taille: Place) => {
  const ou = e.reglages.blocs.etapes ? ouEnEst(e, livrables) : null
  const place = dedans(largeur)
  const moitie = (place - 24) / 2
  const auLarge = estLarge && ou !== null
  const retour = e.travaille ? enTrain(o, e, e.vue.tete !== null, auLarge ? moitie : place) : e.reponse ? retourLu(o, e, c, e.reponse, livrables, auLarge ? moitie : place, POINTS_MAX[taille]) : null
  if (!ou && !retour) return null
  const ton = ou?.ton ?? (e.travaille ? 'encours' : e.reponse ? VERDICTS[e.reponse.verdict][0] : 'calme')
  const gauche = ou && situation(o, e, ou, auLarge && retour ? moitie : place, taille !== 'serre')
  return cadre(o, 'ou-on-en-est', ton, largeur, auLarge && retour ? [rang(o, [large(o, moitie, gauche!), large(o, moitie, retour)], { ecart: 24, aligne: 'flex-start' })] : [gauche, gauche && retour && trait(o), retour], 10)
}

// --- Ce qui reste : la liste à cocher, entière ; au bout d'une ligne, le livrable qu'elle touche ---

const VUE_POINT = { largeur: 30, hauteur: 20 }
const HAUT_POINT = 24
const LISTE_LONGUE = 10

type Point = Case & { livrable: Livrable | null }

const pointsAVoir = (e: EtatBandeau, livrables: Livrable[]): Point[] => {
  const { tete: d, plan } = e.vue
  if (!d) return plan ? segmentsPlan(plan).map(s => ({ ...caseDe(s), livrable: null })) : []
  const siens = livrables.filter(l => l.demande.id === d.id)
  const etapes = d.etapes ?? []
  // Le même nom fait le lien ; sinon un mot en commun, avec une création qu'aucune autre étape ne nomme déjà. Sans lui, pas d'image.
  const libres = siens.filter(l => !etapes.some(x => estLeMeme(x.nom, l.projet.nom))).map(l => ({ l, touche: new Set(pointsTouches(d, { ...l.projet, etapes: [] }).map(x => x.nom)) }))
  const tous = pointsDe(segmentsEtapes(d, estFinie(d)), siens.map(l => l.projet))
  const estCoche = tous.length > 0 && tous.every(s => s.etat === 'fait')
  return (estCoche ? pointsDuTravail(d, siens.map(l => l.projet)) : tous).map(s => ({
    ...caseDe(s),
    livrable: siens.find(l => estLeMeme(l.projet.nom, s.nom)) ?? libres.find(x => x.touche.has(s.nom))?.l ?? null,
  }))
}

// La case tombe sous l'icône de l'en-tête : la ligne ne se décale que d'un cheveu, de quoi porter son fond.
const lignePoint = (o: Outils, c: CommandesBandeau, x: Point, i: number, avecImages: boolean, place: number) => {
  const { Box } = o.el
  const { livrable: l } = x
  const dit = l && x.etat !== 'fait' ? etatDit(l.projet) : null
  const etat = dit && dit.mot !== 'À faire' ? dit : null
  const { largeur, hauteur } = VUE_POINT
  // Sans image à montrer, un carré gris ne dirait rien.
  const photo = l && avecImages ? (o.photos.timbre(l.projet.apercu) ?? o.photos.petite(l.projet.apercu)) : null
  const droite = l && (etat || photo) ? rang(o, [etat && legende(o, etat.mot, etat.ton), photo && image(o, vignette(photo, largeur, hauteur, iconeDe(l.projet), 4), l.projet.nom, largeur, hauteur)], { ecart: 6 }) : null
  const pris = droite ? (etat ? largeurDe(etat.mot, LETTRE.point) : 0) + (photo ? largeur : 0) + (etat && photo ? 6 : 0) + 8 : 0
  const fond = x.etat === 'ici' ? SURFACE.encours.fort : x.etat === 'bloque' ? SURFACE.mal.fond : SANS_BORD
  const ligne = (
    <Box key={`ligne-${i}`} flexDirection="column" justifyContent="center" height={enLignes(HAUT_POINT)} borderStyle="round" borderColor={SANS_BORD} backgroundColor={fond} padding={0} paddingX={enColonnes(2)} {...(l && fond === SANS_BORD ? { hover: { backgroundColor: NEUTRE.survol } } : {})}>
      {ligneACocher(o, x, droite, 'footnote', place - 6 - pris)}
    </Box>
  )
  return l ? avecFiche(o, `reste-${i}`, cliquable(o, `reste-voir-${i}`, `${x.nom} : voir ${l.projet.nom}`, () => c.ouvrirFiche(l.demande, l.projet), ligne), () => ficheLivrable(o, c, `reste-fiche-${i}`, l, true)) : ligne
}

// Une autre demande de cette discussion : son nom, sa part faite. Un clic la met en tête.
const ligneDemande = (o: Outils, c: CommandesBandeau, d: Demande, place: number) => {
  const pct = pourcent(d)
  const etat = estFinie(d) ? ('fait' as const) : ('en-cours' as const)
  return zone(
    o,
    `demande-${d.id}`,
    `${d.titre}, ${pct} %`,
    () => c.remonter(d),
    rang(o, [trace(o, 'liste', null, 14), souple(o, corps(o, dansLaPlace(d.titre, place - 4 - 14 - 44 - largeurDe(`${pct} %`, LETTRE.point) - 3 * 8, LETTRE.corps))), jaugeRelief(o, pct, etat, 44), fixe(o, dire(o, `${pct} %`, { taille: 'caption', graisse: 'medium', couleur: TEINTE[etat === 'fait' ? 'bien' : 'encours'] }))], { hauteur: HAUT_POINT }),
    { marge: 2 },
  )
}

const AUTRES_MAX = 3
const MONTRES: Record<Place, number> = { aise: 24, compte: 4, serre: 3 } // en étroit, ce qui avance et ce qui suit ; le reste s'ouvre d'un clic

const ceQuiReste = (o: Outils, e: EtatBandeau, c: CommandesBandeau, points: Point[], largeur: number, taille: Place) => {
  const autres = e.reglages.blocs.demandes ? e.vue.autres.filter(estOuverte).slice(0, AUTRES_MAX) : []
  if (points.length === 0 && autres.length === 0) return null
  const restent = points.filter(x => x.etat !== 'fait')
  const faits = points.length - restent.length
  const avecImages = e.reglages.blocs.images
  const montres = MONTRES[taille]
  const vus = points.length <= montres + 1 ? points : estEtroit(o) ? restent.slice(0, montres) : points.slice(Math.max(0, Math.min(faits - 4, points.length - montres))).slice(0, montres)
  const estEntiere = vus.length === points.length || (estEtroit(o) && vus.length === restent.length)
  const enDeux = !estEtroit(o) && points.length >= LISTE_LONGUE
  const colonne = (dedans(largeur) - 24) / 2
  const lignes = vus.map((x, i) => lignePoint(o, c, x, i, avecImages, enDeux ? colonne : dedans(largeur)))
  const mi = Math.ceil(lignes.length / 2)
  const compte = restent.length === 0 ? 'tout est coché' : `${restent.length} sur ${points.length}`
  return cadre(
    o,
    'ce-qui-reste',
    'calme',
    largeur,
    [
      entete(o, 'liste', restent.length === 0 && points.length > 0 ? 'bien' : 'encours', 'Ce qui reste', points.length > 0 ? compte : '', !estEntiere ? auBordDroit(o, lienDit(o, 'reste-tout', 'Tout voir', () => c.voir('liste'))) : faits > 0 ? puceTon(o, 'bien', accorder(faits, 'fait', 'faits')) : null),
      points.length > 0 && (enDeux ? rang(o, [large(o, colonne, empile(o, lignes.slice(0, mi), 0)), large(o, colonne, empile(o, lignes.slice(mi), 0))], { ecart: 24, aligne: 'flex-start' }) : empile(o, lignes, 0)),
      autres.length > 0 && points.length > 0 && trait(o),
      autres.length > 0 && empile(o, autres.map(d => ligneDemande(o, c, d, dedans(largeur))), 0),
    ],
    6,
  )
}

// --- À voir : ce qui a été créé, en grand ; ce qui se consulte et ce qui se regarde portent chacun leur signe ---

const VUS_MAX = 8
const ENTRE_CARTES = 10

// Le lien d'abord : un carnet illustré qui s'ouvre se consulte, même si son aperçu est une image.
const signeDuGenre = ({ projet: p }: Livrable): Icone => {
  const lien = lienDe(p)
  const verbe = lien && verbeBref(lien)
  return verbe === 'Lire' ? 'document' : verbe === 'Ouvrir' ? 'page' : iconeDe(p)
}
const REGARDES: ReadonlySet<Icone> = new Set<Icone>(['film', 'image'])
const seRegarde = (l: Livrable) => REGARDES.has(signeDuGenre(l))

// Le film a déjà son triangle : les autres reçoivent le leur au même endroit, dans la même pastille sombre.
const SIGNES: Partial<Record<Icone, string>> = {
  page: '<rect x="-5" y="-3.8" width="10" height="7.6" rx="1.4"/><path d="M-5 -1.3h10"/>',
  image: '<rect x="-5" y="-3.8" width="10" height="7.6" rx="1.4"/><path d="m-4.2 2.8 2.6-2.5 1.6 1.4 1.8-2 2.6 2.7"/>',
  document: '<path d="M-3.4 -4.6h4.4l2.6 2.6v6.6h-7zM-1.4 .4h3M-1.4 2.4h2"/>',
}
const avecSigne = (source: string, nom: Icone, largeur: number) => {
  const signe = SIGNES[nom]
  return signe ? source.replace(/<\/svg>$/, `<circle cx="${largeur - 18}" cy="18" r="9" fill="#000" fill-opacity=".55"/><g transform="translate(${largeur - 18} 18)" fill="none" stroke="#fff" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${signe}</g></svg>`) : source
}

const uneCarte = (o: Outils, c: CommandesBandeau, l: Livrable, i: number, largeur: number, haut: number) => {
  const { projet: p, avis } = l
  const lien = lienDe(p)
  const { mot } = etatDit(p)
  const note = avis ? `${direNote(avis.note)}/10` : ''
  const source = carte({
    largeur,
    hauteur: haut,
    photo: o.photos.vignette(p.apercu),
    nom: p.nom,
    etat: p.etat,
    mot: attendToi(p) && p.etat !== 'bloque' ? 'À toi' : MOTS_ETAT[p.etat],
    chiffre: note || chiffreDe(p),
    couleurChiffre: avis && tonNote(avis.note) !== 'calme' ? SUR_PHOTO[tonNote(avis.note) === 'bien' ? 'fait' : 'bloque'] : undefined,
    sorte: sorteDe(iconeDe(p)),
    segments: segmentsProjet(p),
    pct: pourcentProjet(p),
    ouvre: lien && verbeBref(lien),
    film: estFilm(p),
  })
  const dessin = image(o, p.apercu ? avecSigne(source, signeDuGenre(l), largeur) : source, p.nom, largeur, haut)
  const label = [lien ? `${verbeOuvrir(lien)} : ${p.nom}` : p.nom, mot, note].filter(Boolean).join(', ')
  return avecFiche(o, `voir-${i}`, cliquable(o, `apercu-${cleLivrable(l)}`, label, () => (lien ? c.ouvrir(lien) : c.ouvrirFiche(l.demande, p)), dessin), () => ficheLivrable(o, c, `voir-fiche-${i}`, l), { width: enColonnes(largeur), flexShrink: 0 })
}

// Seul, il prend toute la largeur : sa grande image, et à côté ses points et ses autres vues.
const seulLivrable = (o: Outils, c: CommandesBandeau, l: Livrable, place: number) => {
  const { projet: p } = l
  const largeur = estEtroit(o) ? place : 320
  const haut = estEtroit(o) ? 148 : 200
  const cote = estEtroit(o) ? place : place - largeur - 16
  const noms = nomsVues(p)
  const photos = estEtroit(o) ? [] : o.photos.petites(p.apercu, p.vues ?? 0, 2).slice(0, 3).flatMap((photo, i) => (photo ? [{ photo, nom: noms[i + 1] || p.nom }] : []))
  const mini = Math.min(190, Math.floor((cote - 8 * (photos.length - 1)) / Math.max(1, photos.length)))
  const hautMini = Math.min(104, Math.round(mini * 0.6))
  const vues = photos.map(x => image(o, vignette(x.photo, mini, hautMini, 'image', 6), x.nom, mini, hautMini))
  const points = estEtroit(o) ? [] : pointsALire(pointsTouches(l.demande, p), 4)
  const a = empile(
    o,
    [
      p.note && !estEtroit(o) && dire(o, p.note, { graisse: 'medium', lignes: 2 }),
      points.length > 0 && empile(o, points.map(x => ligneACocher(o, x, null, 'footnote', cote)), 2),
      vues.length > 0 && rang(o, vues, { ecart: 8 }),
    ],
    8,
  )
  const grande = uneCarte(o, c, l, 0, largeur, haut)
  return estEtroit(o) ? grande : rang(o, [grande, large(o, cote, a)], { ecart: 16, aligne: 'flex-start' })
}

// Jamais un trou au bout d'une rangée : cinq images font deux puis trois, sept font trois puis quatre.
export const enRangees = (n: number, max: number): number[] => (n <= max ? [n] : n <= 2 * max ? [Math.floor(n / 2), Math.ceil(n / 2)] : [max, ...enRangees(n - max, max)])
const HAUTEURS: Record<number, number> = { 2: 168, 3: 136, 4: 112 }

const aVoir = (o: Outils, e: EtatBandeau, c: CommandesBandeau, livrables: Livrable[], largeur: number) => {
  const place = dedans(largeur)
  if (livrables.length === 0) return creeIci(o, e, c, largeur)
  const principal = principalDe(livrables, `${e.vue.titre ?? ''} ${e.vue.tete?.titre ?? ''}`)?.livrable
  const presse = ({ projet: p }: Livrable) => attendToi(p) || p.etat === 'bloque'
  const autres = livrables.filter(l => l !== principal)
  const ranges = [...(principal ? [principal] : []), ...autres.filter(presse), ...autres.filter(l => !presse(l))]
  const vus = ranges.slice(0, estEtroit(o) ? 2 : VUS_MAX)
  const aRegarder = ranges.filter(seRegarde).length
  const signes = rang(o, [!estEtroit(o) && ranges.length > aRegarder && rang(o, [trace(o, 'page', null, 14), legende(o, `${ranges.length - aRegarder} à lire ou essayer`)], { ecart: 4 }), !estEtroit(o) && aRegarder > 0 && rang(o, [trace(o, 'film', null, 14), legende(o, accorder(aRegarder, 'image ou film', 'images et films'))], { ecart: 4 }), ranges.length > vus.length && auBordDroit(o, lienDit(o, 'tout-voir', `Tout voir`, () => c.voir('galerie')))], { ecart: 14 })
  const tete = entete(o, 'voir', 'encours', 'À voir', String(ranges.length), signes)
  if (!e.reglages.blocs.images) return cadre(o, 'a-voir', 'calme', largeur, [tete, empile(o, vus.map(l => sansImage(o, c, l)), 0)])
  if (ranges.length === 1) return cadre(o, 'a-voir', 'calme', largeur, [tete, seulLivrable(o, c, ranges[0]!, place)])
  const parRang = enRangees(vus.length, estEtroit(o) ? 2 : 4)
  let i = 0
  const rangees = parRang.map(n => {
    const l = Math.floor((place - ENTRE_CARTES * (n - 1)) / n)
    const haut = estEtroit(o) ? 100 : parRang.length > 1 ? HAUT_A_DEUX : (HAUTEURS[n] ?? 112)
    return rang(o, vus.slice(i, (i += n)).map((x, k) => uneCarte(o, c, x, i - n + k, l, haut)), { ecart: ENTRE_CARTES, aligne: 'flex-start' })
  })
  return cadre(o, 'a-voir', 'calme', largeur, [tete, ...rangees], ENTRE_CARTES)
}
const HAUT_A_DEUX = 98

// Les images éteintes, à la demande de la personne : les mêmes livrables, nommés, les mêmes gestes.
const sansImage = (o: Outils, c: CommandesBandeau, l: Livrable) => {
  const { projet: p } = l
  const etat = etatDit(p)
  const lien = lienDe(p)
  return zone(o, `apercu-${cleLivrable(l)}`, `${p.nom}, ${etat.mot}`, () => (lien ? c.ouvrir(lien) : c.ouvrirFiche(l.demande, p)), rang(o, [trace(o, iconeDe(p), null, 14), souple(o, corps(o, p.nom)), fixe(o, legende(o, etat.mot, etat.ton)), lien && fixe(o, legende(o, verbeBref(lien)))], { hauteur: HAUT_POINT }), { marge: 2 })
}

// Aucun livrable au suivi : les images et les pages créées dans cette discussion, si elle en a.
const creeIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau, largeur: number) => {
  const vues = e.vue.estSuivie || !e.reglages.blocs.images ? [] : (e.contexte?.apercus ?? []).slice(0, estEtroit(o) ? 2 : 4)
  if (vues.length === 0) return null
  const place = dedans(largeur)
  const l = Math.min(260, Math.floor((place - ENTRE_CARTES * (vues.length - 1)) / vues.length))
  const haut = Math.round(l * 0.6)
  return cadre(o, 'a-voir', 'calme', largeur, [
    entete(o, 'voir', 'encours', 'Créé ici', String(vues.length)),
    rang(
      o,
      vues.map((v, i) => {
        const nom = majuscule(nomCreation(v))
        return cliquable(o, `creee-${i}`, nom, () => c.ouvrir(v.fichier), empile(o, [image(o, vignette(o.photos.vignette(v.png), l, haut, v.type === 'page' ? 'page' : 'image'), nom, l, haut), legende(o, motsQuiTiennent(nom, l))], 4))
      }),
      { ecart: ENTRE_CARTES, aligne: 'flex-start' },
    ),
  ])
}

// --- Suggestions : ce que la barre propose ensuite, dit en entier, avec son geste ---

const SUGGESTIONS_MAX: Record<Place, number> = { aise: 4, compte: 2, serre: 1 }

// Une par genre d'abord, puis les autres idées gardées au suivi, tant qu'il y a la place.
const suggestionsDe = (e: EtatBandeau): Proposition[] => {
  const premieres = propositionsDe(e)
  const prises = new Set(premieres.flatMap(p => (p.genre === 'idee' ? [p.idee.titre] : [])))
  const idees = demandesDIci(e.vue).filter(estOuverte).flatMap(demande => (demande.idees ?? []).filter(x => !x.statut && !prises.has(x.titre)).map(idee => ({ genre: 'idee' as const, demande, idee })))
  return [...premieres, ...idees]
}

const direSuggestion = (p: Proposition, sujet: string, mot: string): { geste: string; titre: string; sous: string } => {
  switch (p.genre) {
    case 'suite':
      return { geste: 'Continuer', titre: p.texte.replace(/\s+/g, ' ').replace(/▮/g, '…').trim().replace(/\.$/, ''), sous: 'La suite' }
    case 'etape':
      return { geste: mot, titre: p.nom, sous: 'Prochaine étape' }
    case 'skydive':
      return { geste: 'Lancer', titre: sujet, sous: 'À déléguer à Skydive' }
    case 'relier':
      return { geste: 'Relier', titre: sujet, sous: 'Déjà fait sur le même sujet' }
    case 'ameliorer':
      return { geste: mot, titre: p.mieux, sous: p.livrable.projet.nom }
    case 'idee':
      return { geste: 'Prendre', titre: sujet, sous: `Idée${p.idee.effort ? ` · effort ${p.idee.effort}` : ''}` }
  }
}

const uneSuggestion = (o: Outils, c: CommandesBandeau, p: Proposition, i: number, seconde: boolean, place: number) => {
  const dit = direProposition(o, c, p)
  const { geste, titre: nom, sous } = direSuggestion(p, dit.sujet, dit.mot)
  const aDroite = largeurDe(geste, LETTRE.titre) + 42
  const texte = empile(o, [dire(o, dansLaPlace(nom, place - 18 - 20 - aDroite, LETTRE.nom, 2), { graisse: 'medium', lignes: 2 }), legende(o, sous)], 0)
  const ligne = rang(o, [trace(o, dit.icone, 'autre', 16), souple(o, texte), fixe(o, jeton(o, `suggestion-${i}`, `${geste} : ${nom}`, { nom: 'suite', ton: 'autre', mot: geste }, dit.faire))], { ecart: 10 })
  // Deux idées ouvriraient deux fiches aux mêmes boutons : la seconde ne montre que son pourquoi.
  const fiche = seconde && p.genre === 'idee' ? () => feuille(o, p.idee.titre, 'Idée', [p.idee.pourquoi ? corps(o, p.idee.pourquoi, 4) : null]) : dit.fiche
  return avecFiche(o, `suggestion-zone-${i}`, ligne, fiche)
}

const suggestions = (o: Outils, c: CommandesBandeau, propositions: Proposition[], largeur: number, combien: number) => {
  if (propositions.length === 0) return null
  const vues = propositions.slice(0, combien)
  const premiereIdee = vues.findIndex(p => p.genre === 'idee')
  return cadre(o, 'suggestions', 'autre', largeur, [entete(o, 'idee', 'autre', 'Suggestions', String(vues.length)), ...vues.map((p, i) => uneSuggestion(o, c, p, i, i !== premiereIdee, dedans(largeur)))])
}

// --- Le contexte : d'où elle vient, ce qui en est né, ce qu'elle change, ce qui vient de bouger, ce qu'elle coûte ---

const MOT = 74 // la colonne des mots-clés : les valeurs s'alignent sur un même bord
const HAUT_LIGNE = 22

const ligneContexte = (o: Outils, icone: Icone, mot: string, contenu: JSX.Element) =>
  rang(o, [mot ? trace(o, icone, null, 14) : large(o, 14, <o.el.Text> </o.el.Text>), large(o, MOT, legende(o, motsQuiTiennent(mot, MOT))), souple(o, contenu)], { hauteur: HAUT_LIGNE, ecart: 6 })

const ligneEnfant = (o: Outils, c: CommandesBandeau, n: Noeud, place: number) => {
  const { ton, mot, estCreux } = ETATS[n.etat]
  return zone(o, `enfant-${n.app}`, `${nomNet(n.titre)}, ${mot}`, () => c.aller(n.app, n.titre), rang(o, [point(o, ton, estCreux), souple(o, corps(o, dansLaPlace(nomNet(n.titre), place - 10 - 8 - largeurDe(mot, LETTRE.point) - 12, LETTRE.corps))), fixe(o, legende(o, mot, ton))], { hauteur: HAUT_LIGNE - 2, ecart: 6 }))
}

const MOTS_NOUVELLE: Record<GenreNouvelle, [Ton, string]> = { finie: ['bien', 'finie'], deploye: ['bien', 'en ligne'], fait: ['bien', 'fait'], developpe: ['autre', 'prêt'], bloque: ['mal', 'bloqué'], etape: ['bien', 'étape faite'] }

const contexte = (o: Outils, e: EtatBandeau, c: CommandesBandeau, largeur: number, taille: Place, presse: boolean) => {
  const origine = e.vue.estSuivie && e.vue.tete ? { app: e.vue.tete.app ?? null, titre: 'Suivi ailleurs' } : origineDe(e.vue.tete, e.famille, o.app)
  // Celle qui attend la personne passe devant : c'est elle qu'on ne doit pas couper.
  const enfants = [...enfantsDIci(e.famille)].sort((a, b) => Number(ETATS[b.etat].ton === 'toi') - Number(ETATS[a.etat].ton === 'toi'))
  const { impact } = e.vue
  const montreImpact = e.reglages.blocs.impact && impact && impact.siennes > 0 ? impact : null
  const part = partDe(mesureDe(e.conso, o.maintenant), e.ids)
  const recentes = regrouper(nouvellesDepuis(demandesDIci(e.vue), o.maintenant - SEPT_JOURS)).filter(x => x.genre !== 'bloque').slice(0, taille === 'serre' ? 0 : taille === 'compte' || presse ? 1 : 2)
  // Seul sur sa rangée, il se range en deux colonnes : la famille d'un côté, ce qu'elle change de l'autre.
  const enDeux = !estEtroit(o) && largeur === largeurUtile(o)
  const moitie = (dedans(largeur) - 24) / 2
  const jauge = (enDeux ? moitie : dedans(largeur)) - 14 - MOT - 12 - 8 - (montreImpact ? largeurDe(direImpact(montreImpact, true), LETTRE.point) + 6 : 0)
  const lourd = part !== null && pesLourd(part.part, e.conso?.semaine)
  const valeur = (enDeux ? moitie : dedans(largeur)) - 14 - MOT - 12 // la place d'une valeur, à droite de son mot-clé
  const entier = (texte: string, pris = 0) => corps(o, dansLaPlace(texte, valeur - 10 - pris, LETTRE.corps))
  const famille = [
    origine && ligneContexte(o, 'origine', 'Vient de', origine.app ? zone(o, 'origine', `Revenir à ${origine.titre}`, () => c.aller(origine.app!, origine.titre), rang(o, [souple(o, entier(origine.titre))], { hauteur: HAUT_LIGNE - 2 })) : entier(origine.titre)),
    ...enfants.slice(0, taille === 'aise' ? 3 : taille === 'compte' ? 2 : 1).map((n, i) => ligneContexte(o, 'discussions', i === 0 ? 'Nées ici' : '', ligneEnfant(o, c, n, valeur))),
  ]
  const suite = [
    montreImpact && ligneContexte(o, 'but', montreImpact.nom, rang(o, [large(o, jauge, <o.el.Box flexDirection="row">{barreImpact(o, montreImpact)}</o.el.Box>), fixe(o, legende(o, direImpact(montreImpact, true)))], { ecart: 8 })),
    ...(montreImpact?.debloque ?? []).slice(0, taille === 'aise' ? 1 : 0).map(d => ligneContexte(o, 'suite', 'Débloque', d.app ? zone(o, `debloque-${d.id}`, `Débloque ${d.titre}`, () => c.aller(d.app!, d.titre), rang(o, [souple(o, entier(d.titre))], { hauteur: HAUT_LIGNE - 2 })) : entier(d.titre))),
    ...recentes.map((x, i) => {
      const [ton, mot] = MOTS_NOUVELLE[x.genre]
      const quand = ilYa(x.quand, o.maintenant).replace(/^il y a /, '')
      return ligneContexte(o, 'versions', i === 0 ? 'Avancées' : '', rang(o, [souple(o, entier(x.n > 1 ? accorder(x.n, 'étape', 'étapes') : x.nom, largeurDe(mot, LETTRE.point) + largeurDe(quand, LETTRE.point) + 12)), fixe(o, legende(o, mot, ton)), fixe(o, legende(o, quand))], { ecart: 6 }))
    }),
    part && ligneContexte(o, 'credit', 'Crédit', zone(o, 'contexte-credit', `Crédit de cette discussion : ${direPart(part.part)} de ta semaine`, () => c.allerA('credit'), rang(o, [fixe(o, dire(o, part.part >= 1 ? `${Math.round(part.part)} %` : direPart(part.part), { graisse: 'medium', ...(lourd ? { couleur: AMBRE } : {}) })), souple(o, legende(o, `de ta semaine${part.cout !== null ? ` ≈ ${part.cout >= 1 ? `${Math.round(part.cout)} $` : direCout(part.cout)}` : ''}`))], { hauteur: HAUT_LIGNE - 2, ecart: 5 }))),
  ]
  const [a, b] = [famille.filter(Boolean), suite.filter(Boolean)]
  if (a.length + b.length === 0) return null
  return cadre(o, 'contexte', 'calme', largeur, [entete(o, 'discussions', 'calme', 'Le contexte'), enDeux && a.length > 0 && b.length > 0 ? rang(o, [large(o, moitie, empile(o, a, 0)), large(o, moitie, empile(o, b, 0))], { ecart: 24, aligne: 'flex-start' }) : empile(o, [...a, ...b], 0)])
}

// --- Le tout ---

// Deux panneaux côte à côte, à la même hauteur ; resté seul, chacun prend toute la largeur.
type Panneau = (largeur: number) => JSX.Element | null
const aDeux = (o: Outils, place: number, gauche: Panneau, droite: Panneau, part: number): (JSX.Element | null)[] => {
  if (estEtroit(o)) return [gauche(place), droite(place)]
  const l = Math.round((place - ENTRE) * part)
  const a = gauche(l)
  const b = droite(place - ENTRE - l)
  if (!a || !b) return [a ? gauche(place) : b ? droite(place) : null]
  return [rang(o, [a, b], { ecart: ENTRE, aligne: 'stretch' })]
}

export const detail = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const place = largeurUtile(o)
  const livrables = livrablesDIci(e)
  // Les grandes images se prennent avant les petites : quand la place manque en mémoire, ce qui se voit le plus passe d'abord.
  const images = aVoir(o, e, c, livrables, place)
  const decisions = e.confirmation || !e.reglages.blocs.atoi ? [] : decisionsDe(e, o.maintenant)
  const taille: Place = !estEtroit(o) ? 'aise' : decisions.length > 0 ? 'serre' : 'compte'
  const propositions = suggestionsDe(e)
  // Peu de suggestions à côté : le contexte se fait court aussi, pour que les deux panneaux se ferment ensemble.
  const presse = (decisions.length > 0 && livrables.length > 4) || propositions.length < 4
  const points = e.reglages.blocs.etapes ? pointsAVoir(e, livrables) : []
  const estLongue = points.length >= LISTE_LONGUE
  const reste = (l: number) => ceQuiReste(o, e, c, points, l, taille)
  const aUnReste = points.length > 0 || e.vue.autres.some(estOuverte)
  const haut = estLongue || !aUnReste ? [ouOnEnEst(o, e, c, livrables, place, !estEtroit(o), taille), reste(place)] : aDeux(o, place, l => ouOnEnEst(o, e, c, livrables, l, l === place && !estEtroit(o), taille), reste, 0.57)
  const bas = aDeux(o, place, l => suggestions(o, c, propositions, l, decisions.length > 0 && taille === 'aise' ? 3 : SUGGESTIONS_MAX[taille]), l => contexte(o, e, c, l, taille, presse), 0.53)
  const rangees = [aDecider(o, c, decisions, place, e.reglages.blocs.images), ...haut, images, ...bas].filter((x): x is JSX.Element => Boolean(x))
  return rangees.length > 0 ? rangees : [legende(o, 'Rien encore')]
}
