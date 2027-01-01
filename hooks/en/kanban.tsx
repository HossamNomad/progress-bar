// Le tableau en colonnes : chaque création dans la colonne de son état, avec son image, les points qu'elle touche et sa jauge.
// Les colonnes suivent la discussion : ses créations quand elles sont à plusieurs stades, sinon ses étapes, sinon le plan du moment.
// Structure relevée sur Linear (colonnes et comptes), Airtable (couverture en haut de carte), Slack (colonnes teintées par état).
import type { Demande, Projet } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { LARGEUR_FICHE, avecFiche, bouton, cliquable, dire, enBoutons, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { boite, lecture, photoDans, svg } from './dessin'
import { cleLivrable, decisionsDe, livrablesDIci } from './discussion'
import type { Livrable } from './discussion'
import { nomNet } from './familles'
import { direDecision, ficheLivrable, grise } from './fiches'
import { COTE_PASTILLE, TON_DU_SEGMENT, pastilleEtape, vignette } from './icones'
import type { EtatEtape, Icone, Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, lignesPour, phraseEnLignes, seLitEn } from './lettres'
import { MOTS_ETAT, TEINTE, empile, enColonnes, enEcart, feuille, iconeDe, legende, point, rang, rangGestes, trace, zone } from './lignes'
import { attendu } from './phrases'
import { etatDemande, projetIci, siens } from './projet'
import { SEPT_JOURS, accorder, attendToi, depuis, estAToi, estConversation, estFilm, estFinie, parAvancee, pourcent, pourcentProjet, segmentsEtapes } from './regle'
import type { EtatSegment, Segment } from './regle'
import { gesteSur } from './reponses'
import { SURFACE, barreRelief, caseDe, direCochees, estLeMeme, etatDeJauge, jaugeRelief, ligneACocher, pointsALire, pointsDuTravail, pointsTouches, puceTon, tuileDe } from './relief'
import type { Case } from './relief'
import type { GesteDit } from './reponses'
import { estEtroit } from './tableau'

// --- Une carte, d'où qu'elle vienne : une création, une étape, une demande ou une question ---

type Etat = 'a-faire' | 'en-cours' | 'toi' | 'bloque' | 'pret' | 'fait'

type Carte = {
  cle: string
  etat: Etat
  nom: string
  apercu: string | null
  icone: Icone | null // de quoi il s'agit quand l'image manque ; rien : une étape, qui n'a pas à en avoir
  estFilm: boolean
  segment: EtatSegment
  pct: number
  mot: string // ce qui se lit au bout de la jauge
  points: Case[]
  note: string
  question: string
  estIci: boolean // dans le projet : une demande de cette discussion
  gestes: (estLue: boolean) => GesteDit[] // une réponse toute faite seulement si sa question se lit en entier
  faire: (() => unknown) | null
  fiche: (estLegere: boolean) => JSX.Element
}


// Un blocage qui attend la personne est d'abord à elle ; les autres gardent leur colonne.
const etatDuProjet = (p: Projet): Etat =>
  attendToi(p) ? 'toi' : p.etat === 'bloque' ? 'bloque' : p.etat === 'en-cours' ? 'en-cours' : p.etat === 'developpe' ? 'pret' : p.etat === 'deploye' || p.etat === 'fait' ? 'fait' : 'a-faire'

const enPourcent = (pct: number) => `${Math.round(pct)}%`

// Un seul point qui répète le nom de la création n'apprend rien.
const sansEcho = (points: Case[], nom: string) => (points.length === 1 && estLeMeme(points[0]!.nom, nom) ? [] : points)

const carteLivrable = (o: Outils, c: CommandesBandeau, l: Livrable, avecImages: boolean): Carte => {
  const { demande: d, projet: p } = l
  const etat = etatDuProjet(p)
  const pct = pourcentProjet(p)
  const question = etat === 'toi' ? attendu(p.note) || p.note || '' : ''
  const touches = sansEcho(pointsTouches(d, p), p.nom)
  // Toutes cochées alors que la création avance encore : elles n'apprennent plus rien, sa note dit où elle en est.
  const depassees = touches.length > 0 && !p.etapes?.length && (p.etat === 'en-cours' || p.etat === 'bloque') && touches.every(x => x.etat === 'fait')
  return {
    cle: cleLivrable(l),
    etat,
    nom: p.nom,
    apercu: avecImages ? (p.apercu ?? null) : null,
    icone: avecImages ? iconeDe(p) : null,
    estFilm: estFilm(p),
    segment: etatDeJauge(p),
    pct,
    // « 67 % » à côté de « 3/3 » se contredirait : une création prête le dit, même quand elle attend la personne.
    mot: etat === 'fait' || p.etat === 'developpe' ? MOTS_ETAT[p.etat] : enPourcent(pct),
    points: depassees && p.note ? [] : touches,
    note: p.note ?? '',
    question,
    estIci: false,
    gestes: estLue => (question ? [{ cle: 'geste', ...gesteSur(c, d, p, estLue), style: 'plein' }] : []),
    faire: () => c.ouvrirFiche(d, p),
    fiche: estLegere => ficheLivrable(o, c, `kanban-fiche-${cleLivrable(l)}`, l, estLegere),
  }
}

const SEGMENTS: Record<EtatSegment, Etat> = { fait: 'fait', 'en-cours': 'en-cours', 'a-faire': 'a-faire', developpe: 'pret', bloque: 'bloque' }
const MOTS: Record<Etat, string> = { 'a-faire': 'To do', 'en-cours': 'In progress', toi: 'Your turn', bloque: 'Blocked', pret: 'Ready', fait: 'Done' }

const colonneDe = (s: Segment): Etat => (estAToi(s) ? 'toi' : SEGMENTS[s.etat])

// Une étape ne se clique pas : elle se lance, par un bouton qui le dit. Celle qui attend la personne se répond.
const carteEtape = (o: Outils, s: Segment, i: number, n: number, lancer: (() => unknown) | null): Carte => ({
  cle: `etape-${i}`,
  etat: colonneDe(s),
  nom: s.nom,
  apercu: null,
  icone: null,
  estFilm: false,
  segment: s.etat,
  pct: s.part,
  mot: s.part > 0 ? enPourcent(s.part) : '',
  points: [],
  note: s.etat === 'en-cours' ? `Step ${i + 1} of ${n}` : '',
  question: '',
  estIci: false,
  gestes: () => (lancer && s.etat === 'en-cours' ? [{ cle: 'lancer', mot: estAToi(s) ? 'Answer' : 'Continue', faire: lancer, style: estAToi(s) ? 'plein' : 'borde' }] : []),
  faire: null,
  fiche: () =>
    feuille(o, s.nom, [`Step ${i + 1} of ${n}`, MOTS[colonneDe(s)]].join(' · '), [
      s.etat === 'en-cours' && s.part > 0 && jaugeRelief(o, s.part, s.etat, LARGEUR_FICHE, 8),
      lancer && s.etat !== 'fait' && rangGestes(o, [bouton(o, `kanban-lancer-${i}`, estAToi(s) ? 'Answer' : 'Start this step', lancer, 'borde')]),
    ]),
})

// La question de la dernière réponse n'appartient à aucune création : elle a sa carte, la première de sa colonne.
const cartesQuestions = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Carte[] =>
  (e.confirmation ? [] : decisionsDe(e, o.maintenant)).flatMap((decision): Carte[] => {
    if (decision.genre !== 'question') return []
    const dit = direDecision(o, c, decision, 'kanban-question')
    return [{ cle: 'question', etat: 'toi', nom: 'Question', apercu: null, icone: null, estFilm: false, segment: 'a-faire', pct: 0, mot: '', points: [], note: '', question: dit.titre, estIci: false, gestes: () => dit.gestes(false), faire: null, fiche: dit.fiche }]
  })

// --- Les colonnes de cette discussion ---

type Bord = { texte: string; segments: Segment[] }
type Rangement = { cartes: Carte[]; toujours: Etat[]; bord: Bord }

const enSegment = (k: Carte): Segment => ({ nom: k.nom, etat: k.segment, part: k.pct, ...(k.etat === 'toi' ? { attend: true as const } : {}) })
const moyenne = (cartes: Carte[]) => cartes.reduce((t, k) => t + k.pct, 0) / Math.max(1, cartes.length)
const TROIS: Etat[] = ['a-faire', 'en-cours', 'fait']

const rangerIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangement | null => {
  const { tete: d, plan, estSuivie } = e.vue
  const questions = cartesQuestions(o, e, c)
  const livrables = livrablesDIci(e)
  const creations = livrables.map(l => carteLivrable(o, c, l, e.reglages.blocs.images))
  const comptees = { texte: `${accorder(creations.length, 'creation', 'creations')} · ${enPourcent(d ? pourcent(d) : moyenne(creations))}`, segments: creations.map(enSegment) }
  if (creations.length > 1 && new Set(creations.map(k => k.etat)).size > 1) return { cartes: [...questions, ...creations], toujours: [], bord: comptees }
  const etapes: Segment[] = d ? segmentsEtapes(d, estFinie(d)) : (plan?.etapes ?? []).map(x => ({ nom: x.nom, etat: x.etat, part: x.etat === 'fait' ? 100 : 0 }))
  if (etapes.length > 0) {
    // Le même nom des deux côtés, à la lettre près : c'est la seule façon d'être sûr qu'une étape parle de cette création.
    const touchees = new Set<Carte>()
    const siennes = etapes.map((s, i) => {
      const creation = creations.find(k => estLeMeme(k.nom, s.nom))
      if (creation) touchees.add(creation)
      const lancer = d && !estSuivie && !e.travaille ? () => (estAToi(s) ? c.gesteDemande(d) : c.lancerEtape(d, s.nom)) : null
      return creation ?? carteEtape(o, s, i, etapes.length, lancer)
    })
    // Les mêmes points que dans les autres vues : une création du même nom, ou qui reste à faire, y compte pareil.
    const segments = pointsDuTravail(d, livrables.filter(l => l.demande.id === d?.id).map(l => l.projet), plan)
    const texte = [direCochees(segments), d && enPourcent(pourcent(d))].filter(Boolean).join(' · ')
    return { cartes: [...questions, ...creations.filter(k => !touchees.has(k)), ...new Set(siennes)], toujours: etapes.some(estAToi) ? ['a-faire', 'fait'] : TROIS, bord: { texte, segments } }
  }
  if (creations.length > 0) return { cartes: [...questions, ...creations], toujours: TROIS, bord: comptees }
  return questions.length > 0 ? { cartes: questions, toujours: TROIS, bord: { texte: '', segments: [] } } : null
}

// --- Les demandes du projet : celles d'ici se remontent, les autres mènent à leur discussion ---

const ETATS_DEMANDE: Partial<Record<Ton, Etat>> = { toi: 'toi', mal: 'bloque', encours: 'en-cours', calme: 'a-faire' }
const SEGMENT_DE: Record<Etat, EtatSegment> = { 'a-faire': 'a-faire', 'en-cours': 'en-cours', toi: 'en-cours', bloque: 'bloque', pret: 'developpe', fait: 'fait' }

const carteDemande = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande): Carte => {
  const estIci = e.ici.some(x => x.id === d.id)
  const etat = estFinie(d) ? 'fait' : (ETATS_DEMANDE[etatDemande(d, e.aToi).ton] ?? 'en-cours')
  const projets = siens(d)
  const vu = projets.find(p => p.apercu)
  const pct = pourcent(d)
  const attend = etat === 'toi' ? projets.find(attendToi) : undefined
  const posee = etat === 'toi' ? e.aToi.find(l => l.genre === 'question' && l.question.app === d.app) : undefined
  const { app } = d
  const aller = estIci ? () => c.remonter(d) : estConversation(app) ? () => c.aller(app, d.titre) : () => c.tableau({ onglet: 'projets', parDemande: true, recherche: d.titre })
  const question = attend ? attendu(attend.note) || attend.nom : posee?.genre === 'question' ? posee.question.texte : ''
  const points = (d.etapes ?? []).length > 0 ? pointsDuTravail(d, projets).map(caseDe) : []
  return {
    cle: d.id,
    etat,
    nom: nomNet(d.titre),
    apercu: e.reglages.blocs.images ? (vu?.apercu ?? null) : null,
    icone: e.reglages.blocs.images ? (vu ? iconeDe(vu) : 'discussions') : null,
    estFilm: false,
    segment: SEGMENT_DE[etat],
    pct,
    mot: enPourcent(pct),
    points,
    note: '',
    question,
    estIci,
    gestes: estLue => (question === '' ? [] : attend && estIci ? [{ cle: 'geste', ...gesteSur(c, d, attend, estLue), style: 'plein' }] : [{ cle: 'aller', mot: 'Go there', faire: aller, style: 'plein' }]),
    faire: aller,
    fiche: () =>
      feuille(o, d.titre, [MOTS[etat], `${pct}%`, estIci ? 'Here' : '', depuis(d, o.maintenant)].filter(Boolean).join(' · '), [
        points.length > 0 && empile(o, pointsALire(points, 6).map(x => ligneACocher(o, x, null, 'footnote', LARGEUR_FICHE)), 2),
        rangGestes(o, [bouton(o, `kanban-aller-${d.id}`, estIci ? 'Show here' : 'Go there', aller, 'borde')]),
      ]),
  }
}

const rangerProjet = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangement | null => {
  const recente = (d: Demande) => estFinie(d) && o.maintenant - Date.parse(d.finiLe ?? d.maj ?? '') <= SEPT_JOURS
  const finies = [...new Map([...e.ici, ...e.vue.avancees.map(a => a.demande)].map(d => [d.id, d])).values()].filter(recente)
  const cartes = [...e.vue.ouvertes, ...finies.filter(d => !e.vue.ouvertes.some(x => x.id === d.id))].map(d => carteDemande(o, e, c, d))
  if (cartes.length === 0) return null
  return { cartes, toujours: TROIS, bord: { texte: `${accorder(cartes.length, 'task', 'tasks')} · ${enPourcent(moyenne(cartes))}`, segments: cartes.map(enSegment) } }
}

const ranger = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean) => (estProjet ? rangerProjet(o, e, c) : rangerIci(o, e, c))

// Des colonnes ne servent que si les choses en sont à des points différents : toutes au même, une seule colonne redirait la liste.
// Celle que la personne a sous les yeux reste, tant qu'il y a une carte à y lire.
export const aRanger = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean) => {
  if (estProjet && !e.vue.estDossierConnu && e.reglages.portee !== 'tous') return false
  const etats = (ranger(o, e, c, estProjet)?.cartes ?? []).filter(k => k.cle !== 'question').map(k => k.etat)
  return etats.length > 0 && (e.montree === 'kanban' || new Set(etats).size > 1)
}

// --- De la gauche vers la droite, dans le sens du travail ; quatre colonnes au plus ---

type Colonne = { etats: Etat[]; nom: string; ton: Ton; icone: Icone; cartes: Carte[] }

const ORDRE: Etat[] = ['a-faire', 'en-cours', 'toi', 'bloque', 'pret', 'fait']
const TONS: Record<Etat, Ton> = { 'a-faire': 'calme', 'en-cours': 'encours', toi: 'toi', bloque: 'mal', pret: 'autre', fait: 'bien' }
const ICONES: Record<Etat, Icone> = { 'a-faire': 'reste', 'en-cours': 'suite', toi: 'attention', bloque: 'attention', pret: 'voir', fait: 'fait' }
const COLONNES_MAX = 4
// Les voisines qui se rejoignent quand il y en a trop : deux qui réclament la personne, puis deux qui sont finies, puis deux qui avancent.
const FUSIONS: [Etat, Etat, string, Etat][] = [['toi', 'bloque', 'Your turn', 'toi'], ['pret', 'fait', 'Ready and done', 'fait'], ['a-faire', 'en-cours', 'To move on', 'en-cours']]
const UTILES: Etat[] = ['toi', 'en-cours', 'bloque', 'pret', 'a-faire', 'fait']

// Ce qui est fini n'a plus d'ordre à suivre : ce qui a une image passe devant.
const rangees = (etat: Etat, cartes: Carte[]) => {
  const siennes = cartes.filter(k => k.etat === etat)
  return etat === 'fait' ? [...siennes.filter(k => k.apercu), ...siennes.filter(k => !k.apercu)] : siennes
}

export const enColonnesDEtat = (cartes: Carte[], toujours: Etat[] = []): Colonne[] => {
  // Deux colonnes pleines suffisent : une vide n'apprend plus rien et leur prend la largeur.
  const assez = new Set(cartes.map(k => k.etat)).size > 1
  const seules = ORDRE.map((x): Colonne => ({ etats: [x], nom: MOTS[x], ton: TONS[x], icone: ICONES[x], cartes: rangees(x, cartes) })).filter(x => x.cartes.length > 0 || (!assez && toujours.includes(x.etats[0]!)))
  return FUSIONS.reduce((colonnes, [a, b, nom, comme]) => {
    const [ia, ib] = [colonnes.findIndex(x => x.etats[0] === a), colonnes.findIndex(x => x.etats[0] === b)]
    if (colonnes.length <= COLONNES_MAX || ia < 0 || ib < 0) return colonnes
    const jointe: Colonne = { etats: [a, b], nom, ton: TONS[comme], icone: ICONES[comme], cartes: [...colonnes[ia]!.cartes, ...colonnes[ib]!.cartes] }
    return colonnes.flatMap((x, i) => (i === ia ? [jointe] : i === ib ? [] : [x]))
  }, seules)
}

// --- Les mesures, en pixels : tout est compté, rien ne déborde ---

const HAUT = 284
const HAUT_ETROIT = 288
const HAUT_DETAIL = 636 // 640 au plus : l'arrondi des lignes en prend parfois une ou deux de plus
const CONFIRMATION = 48 // ce qu'un clic vient de faire se dit au-dessus
const ENTRE = 10
const TRAIT = 1
const MARGE_COLONNE = 6
const TETE = 24
const SOUS_TETE = 4
const ENTRE_CARTES = 4
const LIGNE = 28
const MARGE_CARTE = 8
const NOM = 20
const PETIT = 17
const TIMBRE = { largeur: 36, hauteur: 22 }
const TIMBRE_SERRE = { largeur: 26, hauteur: 20 }
const COUVERTURE = { min: 40, max: 132, detail: 84 }
const GESTE = 28
const PAR_COLONNE = 4

const dedansDe = (haut: number) => haut - 2 * (TRAIT + MARGE_COLONNE) - TETE - SOUS_TETE
const placeDe = (largeur: number) => largeur - 4 * TRAIT - 2 * MARGE_COLONNE - 2 * MARGE_CARTE

// Ce qu'une grande carte dit sous son nom : sa question, ses points, sinon ce qu'on en sait.
type Corps = { lignesDuNom: number; points: number; suiteDuPoint: number; lignesDeQuestion: number; lignesDeNote: number }
const lignesDe = (texte: string, place: number, max: number) => (texte === '' ? 0 : Math.min(max, lignesPour(texte, place * 0.96, LETTRE.point)))
// « Ici » et « Bloqué » se lisent à droite du nom, et lui prennent leur place.
const attendEtBloque = (k: Carte) => k.question !== '' && k.segment === 'bloque'
const largeurADroite = (k: Carte) => (k.estIci ? 40 : attendEtBloque(k) ? 58 : 0)
const courantDe = (k: Carte, n: number) => pointsALire(k.points, n).slice(0, n).find(p => p.etat === 'ici')
const corpsDe = (k: Carte, place: number, points: number, avecNote: boolean): Corps => {
  const n = k.question ? 0 : Math.min(points, k.points.length)
  const courant = avecNote ? courantDe(k, n) : undefined
  return {
    lignesDuNom: Math.max(1, Math.min(2, lignesPour(k.nom, (place - 13 - largeurADroite(k)) * 0.96, LETTRE.nom))),
    points: n,
    // Le point où l'on en est se lit en entier dès que la carte est grande.
    suiteDuPoint: courant ? lignesDe(courant.nom, place - COTE_PASTILLE - 8, 2) - 1 : 0,
    lignesDeQuestion: lignesDe(k.question, place, avecNote ? 5 : k.icone ? 3 : 4),
    lignesDeNote: k.question || (k.points.length > 0 && !avecNote) ? 0 : lignesDe(k.note, place, 2),
  }
}
const aJauge = (k: Carte) => !k.question && !(k.etat === 'a-faire' && k.points.length === 0)
const seCouvre = (k: Carte) => k.icone !== null
// Une étape faite ou à venir n'a que son nom : une ligne lui suffit.
const estPleine = (k: Carte) => seCouvre(k) || k.question !== '' || k.points.length > 0 || k.etat === 'en-cours' || k.etat === 'toi'

const aDesGestes = (k: Carte) => k.gestes(false).length > 0
const hauteurSans = (k: Carte, x: Corps) => {
  const lignes = x.lignesDeQuestion + x.lignesDeNote + x.points + x.suiteDuPoint
  return 2 * TRAIT + 5 + NOM + (x.lignesDuNom - 1) * PETIT + (lignes > 0 ? 1 + lignes * PETIT : 0) + (aJauge(k) ? 2 + PETIT : 0) + (aDesGestes(k) ? 6 + GESTE + 8 : 5)
}

// --- Le dessin d'une carte ---

const PAPIER = 'composerSidebarBackground' // blanc le jour, presque noir la nuit : la carte se détache de sa colonne teintée dans les deux
const BORD_CARTE = '#80808038'

// L'image va d'un bord à l'autre de la carte ; sans image, le fond de son état et une esquisse de ce que c'est.
const couverture = (photo: string, l: number, hImage: number, film: boolean) =>
  svg(l, hImage, `${photoDans(photo, 0, 0, l, hImage, 'p', 0)}<rect class="v" width="${l}" height="${hImage}"/>${boite(0, hImage - 1, l, 1, 0, '#808080', 0.24)}${film ? lecture(l - 16, 16, 9) : ''}`, '.v{fill:none}@media (prefers-color-scheme:dark){.v{fill:rgba(0,0,0,.16)}}')

const enCouverture = (o: Outils, k: Carte, photo: string | null, l: number, hImage: number) => {
  const { Box } = o.el
  if (photo) return image(o, couverture(photo, l, hImage, k.estFilm), k.nom, l, hImage)
  return (
    <Box flexDirection="row" alignItems="center" justifyContent="center" height={enLignes(hImage)} backgroundColor={SURFACE[TONS[k.etat]].fond}>
      {trace(o, k.icone ?? 'outil', k.etat === 'a-faire' ? null : TONS[k.etat], 22)}
    </Box>
  )
}

type Pose = { cle: string; largeur: number; photo: string | null; couverture: number; corps: Corps; estMelee: boolean; estPremiere: boolean }

const jaugeDe = (o: Outils, k: Carte, place: number) => {
  const { Box } = o.el
  const faits = k.points.filter(x => x.etat === 'fait').length
  // « 3/3 » à côté de « 33 % » se contredirait : la jauge parle seule.
  const seDement = faits === k.points.length && k.pct < 100 && (k.segment === 'en-cours' || k.segment === 'bloque')
  const compte = k.points.length > 0 && !seDement ? `${faits}/${k.points.length}` : ''
  const ton: Ton = k.etat === 'toi' ? 'toi' : TON_DU_SEGMENT[k.segment]
  const l = Math.floor(place - (compte ? largeurDe(compte, LETTRE.point) + 10 : 0) - (k.mot ? largeurDe(k.mot, LETTRE.point) + 12 : 0))
  return (
    <Box flexDirection="row" alignItems="center" justifyContent="space-between" height={enLignes(PETIT)}>
      {compte && fixe(o, legende(o, compte))}
      {jaugeRelief(o, k.pct, k.segment, Math.max(20, l), 6, ton)}
      {k.mot && fixe(o, dire(o, k.mot, { taille: 'caption', graisse: 'medium', couleur: TEINTE[ton] }))}
    </Box>
  )
}

const etiquette = (k: Carte) => [k.nom, k.estIci ? 'ici' : '', MOTS[k.etat], k.question === '' && k.pct > 0 && k.pct < 100 ? k.mot : ''].filter(Boolean).join(', ')

const grandeCarte = (o: Outils, k: Carte, { cle, largeur, photo, couverture: hImage, corps: x, estMelee, estPremiere }: Pose) => {
  const { Box } = o.el
  const l = largeur - 2 * TRAIT
  const place = l - 2 * MARGE_CARTE
  const large = place - (estMelee ? 13 : 0) - largeurADroite(k)
  // Le nom entier vaut mieux qu'un pourcentage : à l'étroit, c'est lui qui reste.
  const avecMot = largeurADroite(k) === 0 && k.question !== '' && k.mot !== '' && largeurDe(k.nom, LETTRE.nom) <= large - largeurDe(k.mot, LETTRE.point) - 12
  const aDroite = k.estIci ? puceTon(o, 'autre', 'Here') : attendEtBloque(k) ? puceTon(o, 'mal', 'Blocked') : avecMot ? legende(o, k.mot) : null
  const gestes = k.gestes(k.question !== '' && seLitEn(k.question, x.lignesDeQuestion, place, LETTRE.point))
  const courant = x.suiteDuPoint > 0 ? courantDe(k, x.points) : undefined
  const dedans = (
    <Box flexDirection="column">
      {seCouvre(k) && enCouverture(o, k, photo, l, hImage)}
      <Box flexDirection="column" paddingX={enColonnes(MARGE_CARTE)} paddingTop={enEcart(5)} paddingBottom={enEcart(gestes.length > 0 ? 0 : 5)}>
        {rang(o, [estMelee && point(o, TONS[k.etat], k.etat === 'a-faire'), souple(o, dire(o, dansLaPlace(k.nom, large, LETTRE.nom, x.lignesDuNom), { graisse: 'semibold', lignes: x.lignesDuNom })), aDroite && fixe(o, aDroite)], { ecart: 6, hauteur: NOM + (x.lignesDuNom - 1) * PETIT })}
        {x.lignesDeQuestion + x.lignesDeNote + x.points > 0 && (
          <Box flexDirection="column" paddingTop={enEcart(1)}>
            {x.lignesDeQuestion > 0 && dire(o, dansLaPlace(k.question, place * 0.96, LETTRE.point, x.lignesDeQuestion, true), { taille: 'caption', graisse: 'medium', lignes: x.lignesDeQuestion })}
            {x.lignesDeNote > 0 && legende(o, phraseEnLignes(k.note, x.lignesDeNote, place * 0.96, LETTRE.point), 'calme', x.lignesDeNote)}
            {pointsALire(k.points, x.points).slice(0, x.points).map(p => ligneACocher(o, p, null, 'caption', place, p === courant ? 1 + x.suiteDuPoint : 1))}
          </Box>
        )}
        {aJauge(k) && <Box flexDirection="column" paddingTop={enEcart(2)}>{jaugeDe(o, k, place)}</Box>}
      </Box>
    </Box>
  )
  const estPressee = k.question !== '' || k.etat === 'bloque'
  // Un seul bouton noir dans la vue : celui de la première carte qui attend.
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={k.question !== '' ? '#E3AC5EC0' : estPressee ? SURFACE.mal.bord : BORD_CARTE} backgroundColor={PAPIER} hover={k.faire ? { borderColor: '#808080A0' } : {}} padding={0} overflow="hidden">
      {k.faire ? cliquable(o, cle, etiquette(k), k.faire, dedans) : dedans}
      {gestes.length > 0 && rangGestes(o, enBoutons(o, gestes.map(g => ({ ...g, style: !estPremiere && g.style === 'plein' ? ('borde' as const) : g.style, cle: `${cle}-${g.cle}` }))), 4, { paddingX: enColonnes(MARGE_CARTE), paddingTop: enEcart(6), paddingBottom: enEcart(8) })}
    </Box>
  )
}

const PASTILLES: Record<Etat, EtatEtape> = { 'a-faire': 'avenir', 'en-cours': 'ici', toi: 'ici', bloque: 'bloque', pret: 'pret', fait: 'fait' }

// Ce qui se lit au bout d'une ligne, et sa largeur. Un rond dit le même pourcentage en moins de place.
const boutDe = (o: Outils, k: Carte, estMelee: boolean, enRond: boolean): [number, () => JSX.Element | null] => {
  // Hors de sa colonne, un blocage se dit en toutes lettres tant que la place le permet.
  if (k.segment === 'bloque' && (estMelee || k.etat === 'toi') && !enRond) return [largeurDe('Blocked', LETTRE.point), () => legende(o, 'Blocked', 'mal')]
  if (k.segment === 'bloque') return [COTE_PASTILLE, () => trace(o, 'attention', 'mal', 14)]
  if (k.etat === 'en-cours' && k.pct > 0 && enRond) return [COTE_PASTILLE, () => image(o, pastilleEtape('ici', k.pct), enPourcent(k.pct), COTE_PASTILLE, COTE_PASTILLE)]
  if (k.etat === 'en-cours' && k.pct > 0) return [largeurDe(enPourcent(k.pct), LETTRE.point), () => legende(o, enPourcent(k.pct), 'encours')]
  if (k.estIci) return [largeurDe('Here', LETTRE.point), () => legende(o, 'Here', 'autre')]
  return estMelee ? [8, () => point(o, TONS[k.etat])] : [0, () => null]
}

// Les suivantes : une petite image, le nom, et ce que la colonne ne dit pas déjà. Quand la place manque, l'image se resserre et le
// pourcentage devient un rond, puis s'en va : c'est le nom qui doit se lire en entier.
const petiteLigne = (o: Outils, k: Carte, cle: string, estMelee: boolean, largeur: number) => {
  const { Box } = o.el
  const gauche = k.icone ? 3 : 7
  const nom = largeurDe(k.nom, LETTRE.point)
  const enPose = (timbre: typeof TIMBRE, marge: number, [bout, dessiner]: ReturnType<typeof boutDe>) => {
    const signe = k.icone ? timbre.largeur : COTE_PASTILLE
    return { timbre, marge, dessiner, place: largeur - 2 * TRAIT - gauche - signe - 2 * marge - (bout > 0 ? bout + marge : 0) }
  }
  const poses = [
    enPose(TIMBRE, 6, boutDe(o, k, estMelee, false)),
    enPose(TIMBRE_SERRE, 5, boutDe(o, k, estMelee, k.icone !== null)),
    ...(k.segment === 'bloque' ? [] : [enPose(TIMBRE_SERRE, 5, [0, () => null])]),
  ]
  const { timbre, marge, dessiner, place } = poses.find(x => nom <= x.place) ?? poses.at(-1)!
  const signe = k.icone
    ? image(o, vignette(o.photos.timbre(k.apercu), timbre.largeur, timbre.hauteur, k.icone, 4), '', timbre.largeur, timbre.hauteur)
    : image(o, pastilleEtape(PASTILLES[k.etat], k.pct), '', COTE_PASTILLE, COTE_PASTILLE)
  const bout = dessiner()
  const contenu = (
    <Box flexDirection="row" alignItems="center" columnGap={enColonnes(marge)} height={enLignes(LIGNE - 2 * TRAIT)} paddingLeft={enColonnes(gauche)} paddingRight={enColonnes(marge)}>
      {fixe(o, signe)}
      {souple(o, dire(o, nom <= place ? k.nom : dansLaPlace(k.nom, place, LETTRE.point), { taille: 'caption' }))}
      {bout && fixe(o, bout)}
    </Box>
  )
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={k.etat === 'bloque' ? SURFACE.mal.bord : BORD_CARTE} backgroundColor={PAPIER} hover={k.faire ? { borderColor: '#808080A0' } : {}} padding={0} overflow="hidden">
      {k.faire ? cliquable(o, cle, etiquette(k), k.faire, contenu) : contenu}
    </Box>
  )
}

// --- Une colonne : ce qui tient, dans l'ordre, puis le nombre de ce qui reste ---

type Tenue = { grandes: { carte: Carte; corps: Corps }[]; lignes: Carte[]; reste: number }

// La place d'abord aux grandes, puis aux lignes ; « + 2 » compte dans la hauteur comme une ligne.
const remplir = (cartes: Carte[], dedans: number, place: number, haut: number, estDetail: boolean, points: number): Tenue => {
  const [premiere] = cartes
  const hauteur = (k: Carte, x: Corps) => hauteurSans(k, x) + (seCouvre(k) ? haut : 0)
  const enGrand = (n: number, p: number, avecNote: boolean) => cartes.slice(0, n).map(carte => ({ carte, corps: corpsDe(carte, place, p, avecNote) }))
  const somme = (grandes: Tenue['grandes'], reste: number) => grandes.reduce((t, { carte, corps }) => t + hauteur(carte, corps) + ENTRE_CARTES, 0) + (reste > 0 ? LIGNE + ENTRE_CARTES : 0) - ENTRE_CARTES
  if (!premiere) return { grandes: [], lignes: [], reste: 0 }
  const pleines = cartes.filter(estPleine).length === cartes.length ? cartes.length : estPleine(premiere) ? 1 : 0
  let grandes: Tenue['grandes'] = []
  if (estDetail && pleines > 0) {
    for (let n = Math.min(PAR_COLONNE, pleines); n > 0 && grandes.length === 0; n--)
      for (const p of [5, 4, 3, 2]) {
        const essai = enGrand(n, p, true)
        if (somme(essai, cartes.length - n) <= dedans) {
          grandes = essai
          break
        }
      }
  }
  if (grandes.length === 0 && pleines > 0) grandes = enGrand(1, points, false)
  const suite = cartes.slice(grandes.length)
  const libre = dedans - (grandes.length > 0 ? somme(grandes, 0) + ENTRE_CARTES : 0)
  const places = Math.max(0, Math.floor((libre + ENTRE_CARTES) / (LIGNE + ENTRE_CARTES)))
  const vues = suite.length <= places ? suite.length : Math.max(0, places - 1)
  return { grandes, lignes: suite.slice(0, vues), reste: suite.length - vues }
}

const colonne = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Colonne, largeur: number, tenue: Tenue, haut: number, photos: Map<Carte, string | null>, estProjet: boolean) => {
  const { Box } = o.el
  const l = largeur - 2 * (TRAIT + MARGE_COLONNE)
  const estMelee = x.etats.length > 1
  const estPremier = x.etats.includes('toi')
  const cle = (k: Carte) => `kanban-${k.cle}`
  // Plus grand d'abord ; déjà au plus grand, la vue qui les montre tous : la Liste pour des demandes ou des étapes, les Aperçus pour des créations.
  const tous = () => (e.reglages.niveau !== 'detail' ? c.plus() : c.voir(estProjet || x.cartes.every(k => !seCouvre(k)) ? 'liste' : 'galerie'))
  const contenu = [
    ...tenue.grandes.map(({ carte, corps }, i) => avecFiche(o, `${cle(carte)}-zone`, grandeCarte(o, carte, { cle: cle(carte), largeur: l, photo: photos.get(carte) ?? null, couverture: haut, corps, estMelee, estPremiere: i === 0 }), () => carte.fiche(false))),
    ...tenue.lignes.map(k => avecFiche(o, `${cle(k)}-zone`, petiteLigne(o, k, cle(k), estMelee, l), () => k.fiche(true))),
    tenue.reste > 0 &&
      zone(
        o,
        `kanban-reste-${x.etats[0]}`,
        `View ${accorder(tenue.reste, 'other', 'others')}: ${x.nom}`,
        tous,
        <Box flexDirection="row" alignItems="center" justifyContent="center" height={enLignes(LIGNE - 2 * TRAIT)}>
          {dire(o, `+ ${tenue.reste}`, { taille: 'caption', graisse: 'medium', couleur: TEINTE[x.ton] })}
        </Box>,
      ),
    x.cartes.length === 0 && <Box flexDirection="row" alignItems="center" height={enLignes(LIGNE)} paddingX={enColonnes(4)}>{legende(o, 'Nothing')}</Box>,
  ].filter((y): y is JSX.Element => Boolean(y))
  // Une rangée autour de chaque colonne : sans elle, l'application écrase les boutons d'une colonne à côté d'une autre qui n'en a pas.
  return (
    <Box key={`colonne-${x.etats[0]}`} flexDirection="row" alignItems="stretch" flexShrink={0} width={enColonnes(largeur)}>
      <Box flexDirection="column" flexGrow={1} width={0} minWidth={0} rowGap={enEcart(ENTRE_CARTES)} borderStyle="round" borderColor={SURFACE[x.ton].bord} backgroundColor={estPremier ? SURFACE.toi.fort : SURFACE[x.ton].fond} padding={0} paddingX={enColonnes(MARGE_COLONNE)} paddingY={enEcart(MARGE_COLONNE)}>
        {rang(
          o,
          [tuileDe(o, x.icone, x.ton, 18), souple(o, dire(o, x.nom, { graisse: 'semibold' })), fixe(o, dire(o, String(x.cartes.length), { taille: 'caption', graisse: 'medium', couleur: TEINTE[x.ton] }))],
          { ecart: 6, hauteur: TETE, reste: { paddingX: enColonnes(3) } },
        )}
        {contenu}
      </Box>
    </Box>
  )
}

const GRANDES_IMAGES = 8

// Toutes les couvertures ont la même hauteur : la colonne la plus chargée décide pour les autres, et les noms s'alignent.
const poser = (o: Outils, e: EtatBandeau, c: CommandesBandeau, colonnes: Colonne[], haut: number, estDetail: boolean, cle: string, estProjet: boolean) => {
  const { Box } = o.el
  const largeur = Math.floor((largeurUtile(o) - ENTRE * (colonnes.length - 1)) / colonnes.length)
  const [dedans, place] = [dedansDe(haut), placeDe(largeur)]
  const points = e.confirmation ? 1 : 2
  const besoins = colonnes.flatMap(({ cartes: [premiere, ...suite] }) => {
    if (!premiere || !seCouvre(premiere)) return []
    const lignes = Math.min(premiere.question || e.confirmation ? 1 : 2, suite.length)
    return [dedans - hauteurSans(premiere, corpsDe(premiere, place, points, false)) - lignes * (LIGNE + ENTRE_CARTES)]
  })
  const couverte = Math.max(COUVERTURE.min, Math.min(estDetail ? COUVERTURE.detail : COUVERTURE.max, Math.round(largeur * 0.5), estDetail ? COUVERTURE.detail : Math.min(...besoins)))
  const tenues = colonnes.map(x => remplir(x.cartes, dedans, place, couverte, estDetail, points))
  // Les images se prennent d'abord : les fiches au survol ne doivent pas leur manger la place.
  const vues = tenues.flatMap(t => t.grandes.map(({ carte }) => carte))
  const photos = new Map(vues.map((k, i) => [k, i < GRANDES_IMAGES ? o.photos.vignette(k.apercu) : o.photos.petite(k.apercu)]))
  return (
    <Box key={cle} flexDirection="row" alignItems="stretch" columnGap={enColonnes(ENTRE)}>
      {colonnes.map((x, i) => colonne(o, e, c, x, largeur, tenues[i]!, couverte, photos, estProjet))}
    </Box>
  )
}

// --- Le tout ---

const enTete = (o: Outils, c: CommandesBandeau, { texte, segments }: Bord, cachees: Colonne[]) => {
  const place = largeurUtile(o)
  const ordonnes = parAvancee(segments).flatMap(g => g.segments)
  const dit = fixe(o, dire(o, texte, { taille: 'caption', graisse: 'medium' }))
  // Chaque colonne porte déjà son compte : en haut, il ne reste que l'avancement.
  if (!estEtroit(o)) return rang(o, [dit, souple(o, barreRelief(o, 'kanban-barre', ordonnes, place - Math.ceil(largeurDe(texte, LETTRE.point) * 1.04) - 14))], { ecart: 12, hauteur: PETIT })
  // En étroit, deux colonnes seulement se montrent : les autres se nomment, et un clic les ouvre.
  const autres = cachees.filter(x => x.cartes.length > 0)
  const noms = autres.length > 0 && zone(o, 'kanban-cachees', `See also: ${autres.map(x => x.nom).join(', ')}`, () => c.plus(), rang(o, autres.map(x => legende(o, `${x.nom} ${x.cartes.length}`, x.ton)), { ecart: 8 }))
  return empile(o, [rang(o, [souple(o, dit), noms && fixe(o, noms)], { hauteur: PETIT }), barreRelief(o, 'kanban-barre', ordonnes, place)], 2)
}

const enPaires = <T,>(liste: T[]) => liste.flatMap((_, i) => (i % 2 === 0 ? [liste.slice(i, i + 2)] : []))

export const kanban = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => {
  if (estProjet && !e.vue.estDossierConnu && e.reglages.portee !== 'tous') return projetIci(o, e, c) // il demande d'abord de quel projet il s'agit
  const rangement = ranger(o, e, c, estProjet)
  if (!rangement) return [grise(o, estProjet ? 'Nothing in progress in this project' : 'Nothing yet: steps and creations will line up here')]
  const { cartes, toujours, bord } = rangement
  const etroit = estEtroit(o)
  const estDetail = e.reglages.niveau === 'detail'
  const colonnes = enColonnesDEtat(cartes, toujours)
  const avecBord = bord.segments.length > 0 && e.reglages.blocs.etapes
  const dessus = avecBord ? (etroit ? PETIT + 2 + 14 : PETIT) + 8 : 0
  const libre = (estDetail ? HAUT_DETAIL : etroit ? HAUT_ETROIT : HAUT) - dessus - (e.confirmation ? CONFIRMATION : 0)
  const rangs = !etroit ? [colonnes] : estDetail ? enPaires(colonnes) : [colonnes.filter(x => [...colonnes].sort((a, b) => utilite(a) - utilite(b)).slice(0, 2).includes(x))]
  const haut = Math.floor((libre - 8 * (rangs.length - 1)) / rangs.length)
  const { Box } = o.el
  const tout = empile(o, [avecBord && enTete(o, c, bord, colonnes.filter(x => !rangs.flat().includes(x))), ...rangs.map((x, i) => poser(o, e, c, x, haut, estDetail, `kanban-rang-${i}`, estProjet))], 8)
  // La ligne du haut s'arrête au même bord que les colonnes.
  return [<Box key="kanban" flexDirection="column" width={enColonnes(largeurUtile(o))}>{tout}</Box>]
}

// Ce qui réclame la personne, puis ce qui avance ; une colonne vide passe après toutes les autres.
const utilite = (x: Colonne) => (x.cartes.length === 0 ? 10 : 0) + Math.min(...x.etats.map(y => UTILES.indexOf(y)))
