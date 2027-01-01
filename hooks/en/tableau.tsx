// La première vue : le tableau de bord de cette discussion. En haut, ce qui attend une réponse ; à gauche, ce qui vient de sortir ;
// à droite, ce qui a été construit, en grandes images, le lien principal d'abord ; au-dessus, une barre dit ce qui est fait et ce
// qui reste ; puis les gestes utiles. Structure relevée sur Programa (cartes de projet), Vercel (point, mot, heure), Zillow (étapes).
import type { CommandesBandeau, EtatBandeau } from './bandeau'
import { BLEU, GRIS, VERT, avecFiche, chiffreDe, cliquable, dire, enBoutons, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { cheminDe, direRang } from './chemin'
import { SUR_PHOTO, carte, carteBasse, mosaique, tuile } from './dessin'
import { cleLivrable, decisionsDe, jalonsDe, livrablesDIci, origineDe, principalDe, propositionsDe } from './discussion'
import type { Decision, Livrable, Origine } from './discussion'
import { direDecision, direProposition, ficheEtapes, ficheLivrable, fichePoint, ficheRetour, signeDuPoint } from './fiches'
import { direDuree } from './gps'
import { COTE_PASTILLE, pastilleEtape, sorteDe, vignette } from './icones'
import type { Icone, Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, lignesPour, majuscule, motsEntiers, motsQuiTiennent, phraseQuiTient, seLitEn, titreQuiTient } from './lettres'
import { MOTS_ETAT, apresNombre, bandeauDit, corps, direNote, empile, enColonnes, enEcart, etatDit, feuille, iconeDe, jeton, large, legende, ligneDite, pile, point, rang, rangGestes, TEINTE, titre, tonNote, trace, zone } from './lignes'
import { nomNet } from './familles'
import { verbeBref, verbeOuvrir } from './phrases'
import { accorder, attendToi, estArretee, estFilm, estFinie, ilYa, nomCreation, nomsVues, parAvancee, pourcent, pourcentProjet, segmentsDemande, segmentsEtapes, segmentsProjet } from './regle'
import type { Segment } from './regle'
import { anneauDe, barreRelief, caseDe, comptesDe, compteursOuverts, etatDeJauge, hautDuPoint, jaugeRelief, largeurDesComptes, ligneACocher, lignesDuPoint, panneau, pctDeJauge, pointsALire, pointsDuTravail, tuileDe } from './relief'
import type { Case } from './relief'
import type { GesteDit } from './reponses'
import type { Point, Reponse, Verdict } from './retours'

const ETROIT = 560 // en dessous, une seule colonne
const GAUCHE = 276
const GOUTTIERE = 16
const HAUT_VIGNETTE = 80
const BAS_VIGNETTE = 56 // en étroit, tout doit tenir en 320 pixels

const VERDICTS: Record<Verdict, [Ton, string]> = { fait: ['bien', 'Done'], avance: ['encours', 'Moving forward'], valider: ['toi', 'Your turn'], bloque: ['mal', 'Blocked'], info: ['calme', 'Worth keeping'], pause: ['calme', 'Paused'] }

export const estEtroit = (o: Outils) => largeurUtile(o) < ETROIT

// Où en est cette discussion, en un état et une phrase : ce que montrent la ligne seule et « L'essentiel ».
export const enBref = (e: EtatBandeau): { ton: Ton; mot: string; texte: string } => {
  const { tete, plan } = e.vue
  if (e.travaille) return { ton: 'encours', mot: 'In progress', texte: plan?.courante ?? cheminDe(e.vue)?.ici?.nom ?? 'Its answer is being prepared' }
  if (e.reponse) {
    const [ton, mot] = VERDICTS[e.reponse.verdict]
    return { ton, mot, texte: e.reponse.resultat }
  }
  if (!tete) return { ton: 'calme', mot: 'Nothing yet', texte: plan?.courante ?? '' }
  if (estFinie(tete)) return { ton: 'bien', mot: 'Done', texte: tete.titre }
  return { ton: estArretee(tete) ? 'calme' : 'encours', mot: estArretee(tete) ? 'Stopped' : 'In progress', texte: cheminDe(e.vue)?.ici?.nom ?? tete.titre }
}

// --- Ce qui attend une réponse ---

// Elle se lit en entier, sous le nom de ce dont elle parle. Ses réponses se rangent à côté, ou dessous quand elles la serreraient.
const BORD = 26 // les marges et le trait du bandeau
const IMAGE = { largeur: 56, hauteur: 35 } // l'image de ce dont elle parle
const TUILE = 24 // ou son icône, sur un carré plein
const ECART = 10
const ENTRE_GESTES = 6
const TOUR_DU_BOUTON = 20 // ses marges
const HAUT = { bord: 14, origine: 17, ligne: 20, geste: 28 }
const COURTE = HAUT.bord + HAUT.origine + HAUT.ligne // une seule ligne, avec d'où elle vient

// Avant même de lire : l'image de ce dont elle parle, sinon une icône sur un carré plein.
const ICONES: Record<Decision['genre'], Icone> = { question: 'question', enfant: 'question', livrable: 'question', blocage: 'attention', brouillon: 'document' }
const signeDe = (o: Outils, d: Decision, ton: Ton, avecImage: boolean) => {
  const projet = d.genre === 'livrable' || d.genre === 'blocage' ? d.livrable.projet : null
  const photo = projet && avecImage ? o.photos.timbre(projet.apercu) : null
  if (!projet || !photo) return { largeur: TUILE, dessin: tuileDe(o, ICONES[d.genre], ton, TUILE) }
  const { largeur: l, hauteur: ha } = IMAGE
  return { largeur: l, dessin: fixe(o, image(o, tuile({ photo, etat: projet.etat, pct: pourcentProjet(projet) }, l, ha), projet.nom, l, ha)) }
}

export const decisionEnHaut = (o: Outils, c: CommandesBandeau, decisions: Decision[], avecImages = true) => {
  const [premiere, ...reste] = decisions
  if (!premiere) return null
  const dit = direDecision(o, c, premiere)
  const signe = signeDe(o, premiere, dit.ton, avecImages && !estEtroit(o) && dit.origine !== '')
  const retrait = signe.largeur + ECART
  const entiere = largeurUtile(o) - BORD - retrait
  // Une ligne de plus quand elle suffit à lire en entier ce qui est demandé : on y répond alors d'un clic.
  const plafond = estEtroit(o) ? 4 : 3
  const max = dit.estQuestion || seLitEn(dit.titre, plafond, entiere, LETTRE.titre) ? plafond : plafond - 1
  // Trop longue avec ce qu'elle engage, la question se montre seule : le reste se lit au survol, et rien ne se tranche d'un clic.
  const lu = (place: number) => (seLitEn(dit.titre, max, place, LETTRE.titre) ? dit.titre : dit.estQuestion ? (dit.bref ?? dit.titre) : phraseQuiTient(dit.titre, place * (max - 0.3), LETTRE.titre))
  const lignes = (place: number) => lignesPour(lu(place), place, LETTRE.titre)
  const dessus = dit.origine ? HAUT.origine : 0
  const ranger = (estLue: boolean) => {
    const gestes: GesteDit[] = [...dit.gestes(estLue), ...(reste.length > 0 ? [{ cle: 'decision-reste', mot: `+ ${reste.length}`, faire: () => c.allerA('atoi') }] : [])]
    const aCote = entiere - ECART - gestes.reduce((t, g) => t + largeurDe(g.mot, LETTRE.titre) + TOUR_DU_BOUTON, ENTRE_GESTES * (gestes.length - 1))
    const hautACote = Math.max(HAUT.geste, dessus + lignes(aCote) * HAUT.ligne)
    const hautDessous = Math.max(TUILE, dessus + Math.min(max, lignes(entiere)) * HAUT.ligne) + 2 + HAUT.geste
    const tientDessous = dit.bref !== undefined && seLitEn(dit.titre, max, entiere, LETTRE.titre) && !seLitEn(dit.titre, max, aCote, LETTRE.titre)
    const estDessous = aCote < 120 || lignes(aCote) > max || hautDessous < hautACote || tientDessous
    return { gestes, estDessous, place: estDessous ? entiere : aCote, haut: estDessous ? hautDessous : hautACote }
  }
  const lue = ranger(true)
  // Coupée malgré tout, elle ne se tranche pas d'un clic : il ne reste qu'à écrire.
  const { gestes, estDessous, place, haut } = seLitEn(dit.titre, max, lue.place, LETTRE.titre) ? lue : ranger(false)
  const texte = rang(
    o,
    [
      signe.dessin,
      souple(o, pile(o, [dit.origine !== '' && legende(o, motsQuiTiennent(dit.origine, place)), dire(o, lu(place), { taille: 'body', graisse: 'medium', lignes: Math.min(max, lignes(place)) })], 0)),
    ],
    { ecart: ECART, aligne: dessus + lignes(place) * HAUT.ligne > COURTE - HAUT.bord ? 'flex-start' : 'center' },
  )
  const contenu = estDessous
    ? pile(o, [texte, rangGestes(o, enBoutons(o, gestes), ENTRE_GESTES, { marginLeft: enColonnes(retrait) })], 4)
    : rang(o, [souple(o, texte), rangGestes(o, enBoutons(o, gestes), ENTRE_GESTES, { flexShrink: 0 })], { ecart: ECART })
  return { hauteur: HAUT.bord + haut, dessin: avecFiche(o, 'decision', bandeauDit(o, dit.ton, [souple(o, contenu)]), dit.fiche) }
}

export const attente = (o: Outils, c: CommandesBandeau, decisions: Decision[], avecImages = true) => decisionEnHaut(o, c, decisions, avecImages)?.dessin ?? null

// --- À gauche : ce qui vient de sortir, dans un panneau à la couleur de ce qu'il dit ---

const BORDS = 2 // son trait, des deux côtés
const AIR = 7
const LIGNE = 20
const POINTS_MAX = 4
const SIGNES: Record<Verdict, Icone> = { fait: 'fait', avance: 'suite', valider: 'attention', bloque: 'attention', info: 'document', pause: 'reste' }

// Ce qu'un panneau a à dire : un état, une phrase, puis des lignes. Il reçoit sa hauteur, et garde ce qui y tient.
type Dit = { ton: Ton; icone: Icone; mot: string; temps: string; titre: string; titreEn?: number; combien: number; auMoins?: number; lignes: (n: number) => JSX.Element[]; fiche: (() => JSX.Element) | null }

const margeDe = (o: Outils) => (estEtroit(o) ? 8 : 12)
const dedans = (o: Outils, largeur: number) => largeur - 2 * margeDe(o) - BORDS
const lignesDuTitre = (o: Outils, d: Dit, largeur: number) => Math.min(d.titreEn ?? 2, lignesPour(d.titre, dedans(o, largeur) * 0.97, LETTRE.titre))
const hautSansLignes = (o: Outils, d: Dit, largeur: number) => BORDS + 2 * AIR + LIGNE + 4 + LIGNE * lignesDuTitre(o, d, largeur)
const toutTient = (o: Outils, d: Dit, largeur: number, libre: number) => !d.auMoins || hautSansLignes(o, d, largeur) + 4 + LIGNE * d.auMoins <= libre
const hautVoulu = (o: Outils, d: Dit, largeur: number) => hautSansLignes(o, d, largeur) + (d.combien > 0 ? 4 + LIGNE * d.combien : 0)

// La plus grande hauteur qui ne montre que des lignes entières.
const hautEntier = (o: Outils, d: Dit, largeur: number, libre: number) => {
  const nu = hautSansLignes(o, d, largeur)
  const n = Math.max(0, Math.min(d.combien, Math.floor((libre - nu - 4) / LIGNE)))
  return nu + (n > 0 ? 4 + LIGNE * n : 0)
}

const enPanneau = (o: Outils, d: Dit, largeur: number, haut: number) => {
  const n = Math.max(0, Math.min(d.combien, Math.floor((haut - hautSansLignes(o, d, largeur) - 4) / LIGNE)))
  const tete = empile(o, [
    // L'état d'abord, en plein ; le temps reste en gris.
    rang(o, [tuileDe(o, d.icone, d.ton, LIGNE), fixe(o, dire(o, d.mot, { graisse: 'semibold', couleur: TEINTE[d.ton] })), d.temps !== '' && souple(o, legende(o, d.temps))], { ecart: 7, hauteur: LIGNE }),
    titre(o, d.titre, lignesDuTitre(o, d, largeur)),
  ], 4)
  // Une hauteur minimale, pas une hauteur : une hauteur chiffrée écraserait les boutons des fiches qui s'ouvrent d'ici.
  return panneau(o, d.ton, [d.fiche ? avecFiche(o, 'retour-dit', tete, d.fiche) : tete, n > 0 && pile(o, d.lignes(n), 0)], { marge: margeDe(o), air: AIR, ecart: 4, reste: { minHeight: enLignes(haut) } })
}

const ligneSigne = (o: Outils, signe: JSX.Element, texte: JSX.Element, lignes = 1) => rang(o, [fixe(o, signe), souple(o, texte)], { hauteur: LIGNE * lignes, aligne: lignes > 1 ? 'flex-start' : 'center' })

// `avecListe` : toutes les étapes se lisent déjà à côté ; ici, la demande prend leur place.
const travail = (o: Outils, e: EtatBandeau, largeur: number, avecListe: boolean): Dit => {
  const depuis = e.dit?.le ?? null
  const courante = e.vue.plan?.courante ?? cheminDe(e.vue)?.ici?.nom ?? 'Its answer is being prepared'
  const plan = e.vue.plan?.etapes ?? []
  const i = plan.findIndex(x => x.etat === 'en-cours')
  // L'étape en cours est déjà le titre : la liste ne dit que ce qui la suit.
  const suivantes = avecListe ? [] : plan.filter((x, n) => n > i && x.etat !== 'fait' && x.nom !== courante)
  const demande = e.dit?.texte && (plan.length === 0 || avecListe) ? `“${e.dit.texte.replace(/\s+/g, ' ').trim()}”` : ''
  // La suite se nomme : celle de la demande quand aucun plan ne la dit déjà.
  const apres = demande && !avecListe ? (cheminDe(e.vue)?.avenir[0]?.nom ?? '') : ''
  const aVenir = (nom: string, k: number) =>
    ligneSigne(o, image(o, pastilleEtape('avenir'), '', COTE_PASTILLE, COTE_PASTILLE), dire(o, dansLaPlace(k === 0 ? `Next: ${nom}` : nom, dedans(o, largeur) - COTE_PASTILLE - 8, LETTRE.corps), { couleur: GRIS }))
  return {
    ton: 'encours', icone: 'suite', mot: 'In progress', temps: depuis ? direDuree(Math.max(0, o.maintenant - depuis)) : '', titre: courante,
    combien: demande ? Math.min(3, lignesPour(demande, dedans(o, largeur), LETTRE.corps)) + (apres ? 1 : 0) : Math.min(POINTS_MAX, suivantes.length),
    // Quand la place manque, la suite passe avant la fin de la demande.
    lignes: n => (demande ? [dire(o, demande, { couleur: GRIS, lignes: apres && n > 1 ? n - 1 : n }), ...(apres && n > 1 ? [aVenir(apres, 0)] : [])] : suivantes.slice(0, n).map((x, k) => aVenir(x.nom, k))),
    fiche: null,
  }
}

// Quand, et combien de temps cela a pris : la version la plus parlante qui tient, jamais une phrase coupée.
const tempsQuiTient = (quand: string, duree: string, place: number) =>
  [[quand, duree && `${duree} of work`], [quand, duree && `in ${duree}`], [quand]].map(x => x.filter(Boolean).join(' · ')).find(x => largeurDe(x, LETTRE.point) <= place) ?? ''

const retourLu = (o: Outils, e: EtatBandeau, c: CommandesBandeau, r: Reponse, livrables: Livrable[], largeur: number): Dit => {
  const [ton, mot] = VERDICTS[r.verdict]
  const le = r.le ?? null
  const place = dedans(o, largeur) - 22
  const estChoix = r.forme === 'choix'
  // Une voie se choisit à son nom entier : elle prend une deuxième ligne quand il le faut et que la hauteur le permet.
  const enDeux = (p: Point) => estChoix && !seLitEn(p.titre, 1, place, LETTRE.corps)
  const montres = r.points.slice(0, POINTS_MAX)
  return {
    ton, icone: SIGNES[r.verdict], mot,
    temps: tempsQuiTient(le ? ilYa(le, o.maintenant) : '', r.dureeMs && r.dureeMs >= 60_000 ? direDuree(r.dureeMs) : '', place - largeurDe(mot, LETTRE.nom) - 16),
    titre: r.resultat, combien: montres.length + montres.filter(enDeux).length,
    // Un choix se montre avec toutes ses voies.
    ...(estChoix ? { auMoins: montres.length } : {}),
    lignes: n => {
      // Une voie qui n'a pas de place se compte : personne ne doit croire qu'il n'y en a que deux.
      const cachees = estChoix && n < montres.length ? montres.length - n + 1 : 0
      const vus = montres.slice(0, cachees ? n - 1 : n)
      const dits = vus.map((p, i) => {
        const { icone, ton: t } = signeDuPoint(p)
        const lignes = !cachees && enDeux(p) && vus.slice(0, i).filter(enDeux).length < n - vus.length ? 2 : 1
        // Un chiffre clé se lit d'abord, à la couleur de ce qu'il dit ; le reste perd des mots entiers, jamais une moitié de mot.
        const chiffre = p.chiffre ? fixe(o, dire(o, p.chiffre, { graisse: 'semibold', ...(t === 'calme' ? {} : { couleur: TEINTE[t] }) })) : null
        const suite = dansLaPlace(p.chiffre ? apresNombre(p.titre) : p.titre, place - (p.chiffre ? largeurDe(p.chiffre, LETTRE.nom) + 5 : 0), LETTRE.corps, lignes, estChoix)
        const texte = rang(o, [chiffre, souple(o, corps(o, suite, lignes))], { ecart: 5 })
        const signe = estChoix ? dire(o, String.fromCharCode(65 + i), { graisse: 'semibold', couleur: TEINTE.toi }) : trace(o, icone, t, 14)
        return avecFiche(o, `point-${i}`, ligneSigne(o, signe, texte, lignes), () => fichePoint(o, c, r, p, i, livrables))
      })
      return cachees ? [...dits, legende(o, vus.length > 0 ? `+ ${accorder(cachees, 'other option', 'other options')}` : accorder(cachees, 'option', 'options'))] : dits
    },
    fiche: () => ficheRetour(o, c, r, e.dit?.texte ?? '', livrables),
  }
}

// Rien n'a encore été répondu depuis que la barre écoute : le travail lui-même se présente.
const enAttendant = (o: Outils, e: EtatBandeau, largeur: number): Dit => {
  const { tete } = e.vue
  const note = tete?.note ?? ''
  const [ton, mot, icone]: [Ton, string, Icone] = !tete ? ['calme', 'Nothing yet', 'reste'] : estFinie(tete) ? ['bien', 'Done', 'fait'] : estArretee(tete) ? ['calme', 'Stopped', 'reste'] : ['encours', 'In progress', 'suite']
  return { ton, icone, mot, temps: '', titre: tete?.titre ?? (e.vue.titre ? nomNet(e.vue.titre) : e.dit?.texte || 'New chat'), combien: note ? Math.min(3, lignesPour(note, dedans(o, largeur), LETTRE.corps)) : 0, lignes: n => [dire(o, note, { couleur: GRIS, lignes: n })], fiche: null }
}

const gauche = (o: Outils, e: EtatBandeau, c: CommandesBandeau, livrables: Livrable[], largeur: number, avecListe: boolean): Dit =>
  e.travaille ? travail(o, e, largeur, avecListe) : e.reponse ? retourLu(o, e, c, e.reponse, livrables, largeur) : enAttendant(o, e, largeur)

// --- À droite : ce qui a été construit, en grandes images, chacune à la couleur de son état ---

const HAUT_CARTE = 120
const HAUT_SEULE = 148 // sans décision au-dessus, les images prennent la place
const CARTE_PLEINE = 92 // en dessous, le nom et l'état partagent une ligne
const EMPILEES = 140 // à partir de là, deux cartes tiennent l'une sur l'autre
const COLONNE = 190 // les suivantes, à côté de la première
const DEUX_COLONNES = 380 // la liste à cocher se range sur deux colonnes à partir de là
const NOMME = 22
const ENTRE = 12
const RETARD = 110 // d'une carte à la suivante, quand elles s'ouvrent

const etiquetteDe = ({ projet, avis }: Livrable) => [projet.nom, etatDit(projet).mot, avis ? `${direNote(avis.note)} out of 10` : ''].filter(Boolean).join(', ')

// Un clic ouvre sa fiche ; sur le lien principal, il ouvre la page elle-même.
const presserSur = (c: CommandesBandeau, l: Livrable, lien: string | null) =>
  lien ? { cle: 'lien-principal', label: `${verbeOuvrir(lien)}: ${l.projet.nom}`, faire: () => c.ouvrir(lien) } : { cle: `ouvrir-${cleLivrable(l)}`, label: etiquetteDe(l), faire: () => c.ouvrirFiche(l.demande, l.projet) }

export const cellule = (o: Outils, c: CommandesBandeau, l: Livrable, i: number, largeur: number, haut = HAUT_VIGNETTE, lignesDuNom = 2, lien: string | null = null) => {
  const { projet: p, avis } = l
  const { Box } = o.el
  const geste = presserSur(c, l, lien)
  const etat = etatDit(p)
  const dessin = tuile({ photo: o.photos.vignette(p.apercu), etat: p.etat, pct: pourcentProjet(p), sorte: sorteDe(iconeDe(p)), ouvre: lien && verbeBref(lien) }, largeur, haut)
  // Il va à la ligne quand il le peut ; trop long, il perd des mots entiers. La fiche le donne au complet.
  const nom = dansLaPlace(p.nom, largeur - 13 - (avis ? 26 : 0), LETTRE.point, Math.max(1, lignesDuNom))
  return avecFiche(
    o,
    `livrable-${i}`,
    cliquable(
      o,
      geste.cle,
      geste.label,
      geste.faire,
      pile(o, [
        image(o, dessin, p.nom, largeur, haut),
        lignesDuNom > 0 && <Box flexDirection="row" alignItems="flex-start" columnGap={enColonnes(6)}>
          <Box flexShrink={0} height={enLignes(17)} flexDirection="row" alignItems="center">
            {point(o, etat.ton, etat.estCreux)}
          </Box>
          {souple(o, dire(o, nom, { taille: 'caption', lignes: lignesDuNom }))}
          {avis ? fixe(o, dire(o, direNote(avis.note), { taille: 'caption', graisse: 'medium', couleur: TEINTE[tonNote(avis.note)] })) : null}
        </Box>,
      ], 6),
    ),
    () => ficheLivrable(o, c, `fiche-${i}`, l),
    { width: enColonnes(largeur), flexShrink: 0 },
  )
}

// Sans images, à la demande de la personne : les mêmes livrables, nommés, avec les mêmes fiches et les mêmes gestes.
const nomme = (o: Outils, c: CommandesBandeau, l: Livrable, i: number, lien: string | null) => {
  const etat = etatDit(l.projet)
  const geste = presserSur(c, l, lien)
  return avecFiche(
    o,
    `livrable-${i}`,
    zone(
      o,
      geste.cle,
      geste.label,
      geste.faire,
      rang(o, [point(o, etat.ton, etat.estCreux), souple(o, corps(o, l.projet.nom)), l.avis ? fixe(o, legende(o, direNote(l.avis.note), tonNote(l.avis.note))) : null, lien && fixe(o, legende(o, verbeBref(lien), 'autre'))], { hauteur: 22 }),
    ),
    () => ficheLivrable(o, c, `fiche-${i}`, l),
  )
}

// En large : la carte porte l'image, le nom, l'état en couleur, la part faite. Au survol, l'aperçu en grand et ses versions.
const grandeCarte = (o: Outils, c: CommandesBandeau, l: Livrable, i: number, largeur: number, haut: number, lien: string | null) => {
  const { projet: p, avis } = l
  const geste = presserSur(c, l, lien)
  const source = (haut < CARTE_PLEINE ? carteBasse : carte)({
    largeur,
    hauteur: haut,
    photo: o.photos.vignette(p.apercu),
    nom: p.nom,
    etat: p.etat,
    mot: p.etat !== 'bloque' && attendToi(p) ? 'Your turn' : MOTS_ETAT[p.etat],
    chiffre: avis ? `${direNote(avis.note)}/10` : chiffreDe(p),
    couleurChiffre: avis && tonNote(avis.note) !== 'calme' ? SUR_PHOTO[tonNote(avis.note) === 'bien' ? 'fait' : 'bloque'] : undefined,
    sorte: sorteDe(iconeDe(p)),
    segments: segmentsProjet(p),
    pct: pourcentProjet(p),
    ouvre: lien && verbeBref(lien),
    film: estFilm(p),
    anime: i * RETARD,
    monte: true,
  })
  return avecFiche(o, `livrable-${i}`, cliquable(o, geste.cle, geste.label, geste.faire, image(o, source, p.nom, largeur, haut)), () => ficheLivrable(o, c, `fiche-${i}`, l), { width: enColonnes(largeur), flexShrink: 0 })
}

// Tous les autres, en petit, sur une seule carte : un clic les ouvre tous.
const lesAutres = (o: Outils, c: CommandesBandeau, livrables: Livrable[], largeur: number, haut: number, retard: number) => {
  const petites = livrables.map(({ projet: p }) => ({ photo: o.photos.petite(p.apercu) ?? o.photos.timbre(p.apercu), etat: p.etat, pct: pourcentProjet(p), sorte: sorteDe(iconeDe(p)) }))
  return avecFiche(
    o,
    'les-autres',
    cliquable(o, 'tout-voir', `See all: ${accorder(livrables.length, 'other creation', 'other creations')}`, () => c.voir('galerie'), image(o, mosaique(petites, livrables.length, largeur, haut, retard), 'See everything', largeur, haut)),
    () =>
      feuille(o, accorder(livrables.length, 'other creation', 'other creations'), '', [
        empile(o, livrables.slice(0, 6).map(({ projet: p }, i) => ligneDite(o, { photo: image(o, tuile(petites[i]!, 44, 28), '', 44, 28), texte: p.nom, droite: etatDit(p).mot, ton: etatDit(p).ton })), 8),
      ]),
    { width: enColonnes(largeur), flexShrink: 0 },
  )
}

const NOM_DE_VUE = 19 // son nom dessous, et l'écart
// Une seule création : ses autres vues à côté, chacune à son nom ; un clic ouvre sa fiche.
const autresVues = (o: Outils, c: CommandesBandeau, { demande: d, projet: p }: Livrable, place: number, haut: number) => {
  const noms = nomsVues(p)
  const photos = o.photos.petites(p.apercu, p.vues ?? 0, 2).slice(0, 4).flatMap((photo, i) => (photo ? [{ photo, nom: noms[i + 1] || `View ${i + 2}` }] : []))
  const enCarre = photos.length > 2
  const l = enCarre ? Math.floor((place - 8) / 2) : place
  const ha = (photos.length === 1 ? haut : Math.floor((haut - 8) / 2)) - NOM_DE_VUE
  const vues = photos.map((v, i) => cliquable(o, `autre-vue-${i}`, `View ${v.nom}`, () => c.ouvrirFiche(d, p), empile(o, [image(o, vignette(v.photo, l, ha, 'image'), v.nom, l, ha), legende(o, motsQuiTiennent(v.nom, l))], 2)))
  return vues.length > 0 && empile(o, enCarre ? [rang(o, vues.slice(0, 2)), rang(o, vues.slice(2))] : vues, 8)
}

// Ce qui se montre à côté, à la hauteur qu'on lui donne ; `voulu`, celle qu'il lui faut ; `bas`, celle qu'il prend dessous, à l'étroit.
type ADroite = { bas: number; voulu: number; estListe: boolean; dessiner: (haut: number, avecNoms: boolean) => JSX.Element }

const enCartes = (o: Outils, e: EtatBandeau, c: CommandesBandeau, livrables: Livrable[], place: number, haut: number, lien: string | null) => {
  const n = Math.min(3, livrables.length)
  // La place de respirer : la première en grand, les autres empilées à côté.
  if (n === 3 && haut >= EMPILEES) {
    const demi = Math.floor((haut - 8) / 2)
    const suivants = livrables.slice(2)
    return rang(o, [
      grandeCarte(o, c, livrables[0]!, 0, place - ENTRE - COLONNE, haut, lien),
      large(o, COLONNE, empile(o, [grandeCarte(o, c, livrables[1]!, 1, COLONNE, demi, null), suivants.length === 1 ? grandeCarte(o, c, suivants[0]!, 2, COLONNE, demi, null) : lesAutres(o, c, suivants, COLONNE, demi, 2 * RETARD)], 8)),
    ], { ecart: ENTRE, aligne: 'flex-start' })
  }
  const premiere = n === 1 ? place - ENTRE - COLONNE : Math.round((place - ENTRE * (n - 1)) * (n === 2 ? 0.56 : 0.445))
  const autre = n === 1 ? COLONNE : Math.floor((place - ENTRE * (n - 1) - premiere) / (n - 1))
  const vues = livrables.length > 3 ? 2 : n
  // Un seul livrable : ses autres vues à côté, sinon les points de la liste.
  const liste = n === 1 ? aCocher(o, e, autre) : null
  return rang(o, [
    ...livrables.slice(0, vues).map((l, i) => grandeCarte(o, c, l, i, i === 0 ? premiere : autre, haut, i === 0 ? lien : null)),
    n === 1 && (autresVues(o, c, livrables[0]!, autre, haut) || (liste && large(o, autre, liste.dessiner(haut, false)))),
    livrables.length > 3 && lesAutres(o, c, livrables.slice(vues), autre, haut, vues * RETARD),
  ], { ecart: ENTRE, aligne: 'flex-start' })
}

// Une seule création, à l'étroit : son image, puis son nom, son état et sa jauge à côté plutôt qu'un vide.
const seule = (o: Outils, c: CommandesBandeau, l: Livrable, largeur: number, lien: string | null) => {
  const etat = etatDit(l.projet)
  const place = largeurUtile(o) - largeur - ENTRE
  return rang(o, [
    cellule(o, c, l, 0, largeur, BAS_VIGNETTE, 0, lien),
    souple(o, empile(o, [
      dire(o, dansLaPlace(l.projet.nom, place, LETTRE.nom), { graisse: 'medium' }),
      rang(o, [point(o, etat.ton, etat.estCreux), souple(o, legende(o, etat.mot, etat.ton)), l.avis ? fixe(o, dire(o, direNote(l.avis.note), { taille: 'caption', graisse: 'medium', couleur: TEINTE[tonNote(l.avis.note)] })) : null], { ecart: 6, hauteur: 17 }),
      jaugeRelief(o, pctDeJauge(l.projet), etatDeJauge(l.projet), place, 6),
    ], 4)),
  ], { ecart: ENTRE })
}

const droite = (o: Outils, e: EtatBandeau, c: CommandesBandeau, siens: Livrable[], place: number): ADroite | null => {
  const avecImages = e.reglages.blocs.images
  if (siens.length === 0) return (avecImages ? creees(o, e, c, place) : null) ?? (estEtroit(o) ? null : aCocher(o, e, place))
  // Ce que la discussion construit avant tout se présente le premier, et s'ouvre d'un clic.
  const principal = principalDe(siens, `${e.vue.titre ?? ''} ${e.vue.tete?.titre ?? ''}`)
  // Derrière lui, ce qui demande un geste passe devant ce qui est déjà fini.
  const presse = ({ projet: p }: Livrable) => attendToi(p) || p.etat === 'bloque'
  const autres = siens.filter(l => l !== principal?.livrable)
  const livrables = [...(principal ? [principal.livrable] : []), ...autres.filter(presse), ...autres.filter(l => !presse(l))]
  const lien = principal?.lien ?? null
  if (!avecImages) return { bas: NOMME * Math.min(2, livrables.length), voulu: NOMME * Math.min(4, livrables.length), estListe: false, dessiner: haut => pile(o, livrables.slice(0, Math.max(1, Math.min(4, Math.floor(haut / NOMME)))).map((l, i) => nomme(o, c, l, i, i === 0 ? lien : null)), 0) }
  if (!estEtroit(o)) return { bas: 0, voulu: 0, estListe: false, dessiner: haut => enCartes(o, e, c, livrables, place, haut, lien) }
  const n = Math.min(3, livrables.length)
  const largeur = n === 1 ? 160 : Math.floor((place - ENTRE * (n - 1)) / n)
  // À l'étroit, les noms se lisent au survol quand la place manque.
  if (n === 1) return { bas: BAS_VIGNETTE, voulu: 0, estListe: false, dessiner: () => seule(o, c, livrables[0]!, largeur, lien) }
  // Au-delà de trois, la dernière place dit combien il en reste, et les ouvre tous.
  const vues = livrables.length > n ? n - 1 : n
  return { bas: BAS_VIGNETTE, voulu: 0, estListe: false, dessiner: (_haut, avecNoms) => rang(o, [
    ...livrables.slice(0, vues).map((l, i) => cellule(o, c, l, i, largeur, BAS_VIGNETTE, avecNoms ? 1 : 0, i === 0 ? lien : null)),
    livrables.length > vues && lesAutres(o, c, livrables.slice(vues), largeur, BAS_VIGNETTE, vues * RETARD),
  ], { ecart: ENTRE, aligne: 'flex-start', reste: { justifyContent: 'space-between' } }) }
}

// Aucun livrable au suivi : les images et les pages créées dans cette discussion, si elle en a.
const creees = (o: Outils, e: EtatBandeau, c: CommandesBandeau, place: number): ADroite | null => {
  const vues = e.vue.estSuivie ? [] : (e.contexte?.apercus ?? []).slice(0, 3)
  if (vues.length === 0) return null
  const dessiner = (haut: number) => {
    const petit = estEtroit(o)
    const ha = petit ? BAS_VIGNETTE : Math.max(HAUT_VIGNETTE, haut - 40)
    const largeur = vues.length === 1 ? (petit ? 160 : Math.round(ha * 1.6)) : Math.floor((place - 12 * (vues.length - 1)) / vues.length)
    return pile(o, [legende(o, 'Made here'), rang(o, vues.map((v, i) => {
      const nom = majuscule(nomCreation(v))
      return cliquable(o, `creee-${i}`, nom, () => c.ouvrir(v.fichier), pile(o, [image(o, vignette(o.photos.vignette(v.png), largeur, ha, v.type === 'page' ? 'page' : 'image'), nom, largeur, ha), dire(o, titreQuiTient(nom, largeur), { taille: 'caption' })], 6))
    }), { ecart: 12, aligne: 'flex-start', ...(vues.length > 1 ? { reste: { justifyContent: 'space-between' } } : {}) })], 6)
  }
  return { bas: BAS_VIGNETTE + 40, voulu: 0, estListe: false, dessiner }
}

// Rien à montrer en images : les points eux-mêmes, cochés ou non ; au-delà de quatre, sur deux colonnes.
const aCocher = (o: Outils, e: EtatBandeau, place = 0): ADroite | null => {
  if (e.vue.estSuivie || !e.reglages.blocs.etapes) return null
  const d = e.vue.tete
  const cases = pointsDuTravail(d, d ? livrablesDIci(e).filter(l => l.demande.id === d.id).map(l => l.projet) : [], e.vue.plan).map(caseDe)
  if (cases.length < 2) return null
  const colonnes = cases.length > 4 && place >= DEUX_COLONNES ? 2 : 1
  const l = place > 0 ? (place - 2 * 12 - BORDS - 16 * (colonnes - 1)) / colonnes : 0
  const enColonne = <T,>(tous: T[]) => {
    const parColonne = Math.ceil(tous.length / colonnes)
    return Array.from({ length: colonnes }, (_, i) => tous.slice(i * parColonne, (i + 1) * parColonne))
  }
  // Un nom coupé peut changer de sens : tant que la hauteur suffit, il prend deux lignes.
  const lignesDe = (lus: Case[]) => lus.map(x => (l > 0 ? lignesDuPoint(x, l) : 1))
  const hautDe = (lignes: number[]) => Math.max(...enColonne(lignes).map(siennes => siennes.reduce((t, n) => t + hautDuPoint(n), 0)))
  const dessiner = (haut: number) => {
    const rangs = Math.max(1, Math.floor((haut - BORDS - 2 * AIR) / LIGNE))
    const lus = pointsALire(cases, colonnes * rangs)
    const lignes = lignesDe(lus)
    const tiennent = hautDe(lignes) <= haut - BORDS - 2 * AIR
    const dites = lus.map((x, i) => ligneACocher(o, x, null, 'footnote', l, tiennent ? lignes[i] : 1))
    const listes = enColonne(dites).map(siennes => souple(o, pile(o, siennes, 0)))
    return panneau(o, 'calme', [colonnes > 1 ? rang(o, listes, { ecart: 16, aligne: 'flex-start' }) : pile(o, dites, 0)], { marge: 12, air: AIR, reste: { minHeight: enLignes(haut) } })
  }
  return { bas: 0, voulu: BORDS + 2 * AIR + hautDe(lignesDe(cases)), estListe: true, dessiner }
}

// --- Où l'on en est : un anneau, le rang de l'étape, ce qui est fait puis ce qui reste ---

const LETTRE_LEGENDE = 6.3 // la largeur moyenne d'une lettre de légende
const COTE_ANNEAU = 44

// Les étapes de la demande, sinon celles du plan que la discussion s'est donné.
const etapesDe = ({ vue: { tete: d, plan } }: EtatBandeau): Segment[] =>
  d ? segmentsEtapes(d, estFinie(d)) : (plan?.etapes ?? []).map(x => ({ nom: x.nom, etat: x.etat, part: x.etat === 'fait' ? 100 : 0 }))

const avancee = (o: Outils, e: EtatBandeau, c: CommandesBandeau, livrables: Livrable[], origine: Origine | null, estBasse: boolean): { hauteur: number; dessin: JSX.Element } | null => {
  const { tete: d, plan } = e.vue
  if (!e.reglages.blocs.etapes) return null
  const etapes = etapesDe(e)
  // Seuls comptent les livrables de cette discussion : ceux rangés ailleurs ont leur propre barre.
  const segments = pointsDuTravail(d, d ? livrables.filter(l => l.demande.id === d.id).map(l => l.projet) : [], plan)
  const groupes = parAvancee(segments)
  const pct = d ? pourcent(d) : etapes.length > 0 ? Math.round((100 * etapes.filter(x => x.etat === 'fait').length) / etapes.length) : 0
  if (groupes.length === 0 && pct === 0) return null
  const chemin = cheminDe(e.vue)
  const jalons = jalonsDe(e.vue, null, 4)
  const courant = jalons.find(j => j.etat === 'ici' || j.etat === 'bloque')
  const total = chemin ? chemin.faites.length + (chemin.ici ? 1 : 0) + chemin.avenir.length : 0
  const rangDite = direRang(chemin, segments.length)
  const estFini = d ? estFinie(d) : total > 0 && !chemin?.ici
  const estPausee = d !== null && estArretee(d)
  // Au travail, l'étape du moment se lit déjà en titre, à gauche : ici, son rang suffit.
  const dejaDit = e.travaille && (!d || (plan?.courante ?? chemin?.ici?.nom) === courant?.nom)
  const nom = estFini ? 'Everything is done' : estPausee ? 'Stopped' : dejaDit ? '' : (courant?.nom ?? 'In progress')
  const but = jalons.find(j => j.genre === 'but')?.nom ?? ''
  const comptes = comptesDe(segments)
  const fiche = (avant = '') => ficheEtapes(o, c, estFini ? 'Everything is done' : rangDite || 'Where we are', segments, e.vue.estSuivie ? null : d, but, origine, avant)
  const dUnTenant = segments.length === 0 || (d !== null && segmentsDemande(d) === null)
  const trait = (largeur: number) => dUnTenant ? rang(o, [jaugeRelief(o, pct, estFini ? 'fait' : 'en-cours', largeur, 8)], { hauteur: 14 }) : barreRelief(o, 'progression', groupes.flatMap(g => g.segments), largeur)
  if (!estBasse) {
    const largeur = largeurUtile(o) - COTE_ANNEAU - ENTRE
    // Un travail suivi exprès, mais fait ailleurs, le dit d'emblée : cette barre n'est pas celle d'ici.
    const numero = e.vue.estSuivie ? 'Tracked elsewhere' : rangDite
    const place = largeur - largeurDesComptes(comptes) - 16 - (numero ? largeurDe(numero, LETTRE.point) + 8 : 0)
    const dit = dansLaPlace(nom, place, LETTRE.nom)
    const apres = !estFini && !estPausee && !e.travaille && chemin?.avenir[0] ? `then ${chemin.avenir[0].nom}` : ''
    const tient = apres !== '' && largeurDe(apres, LETTRE.point) <= place - largeurDe(dit, LETTRE.nom) - 8
    const ton: Ton = estFini ? 'bien' : estPausee ? 'calme' : courant?.etat === 'bloque' ? 'mal' : 'encours'
    return {
      hauteur: COTE_ANNEAU,
      dessin: rang(o, [
        avecFiche(o, 'avancee-anneau', anneauDe(o, pct, ton, COTE_ANNEAU), () => fiche('anneau-'), { flexShrink: 0 }),
        souple(o, empile(o, [
          rang(o, [
            souple(o, avecFiche(o, 'avancee', rang(o, [numero && fixe(o, legende(o, numero)), dit && fixe(o, dire(o, dit, { graisse: 'semibold', ...(estFini ? { couleur: VERT } : {}) })), tient && souple(o, legende(o, apres))], { ecart: 8, hauteur: 20 }), fiche)),
            compteursOuverts(o, 'compte', segments, () => c.voir('kanban')),
          ], { ecart: 16 }),
          trait(largeur),
        ], 6)),
      ], { ecart: ENTRE, reste: { key: 'etapes' } }),
    }
  }
  const enPourcent = estEtroit(o) && !e.vue.estSuivie && rangDite !== ''
  const numero = e.vue.estSuivie ? 'Tracked elsewhere' : enPourcent ? `${pct}%` : rangDite
  const avecMots = !estEtroit(o)
  const hautLigne = avecMots ? 20 : 17
  // À l'étroit, des points et des chiffres sans mots ne diraient rien : une fraction, et la barre montre le reste.
  const bref = chemin && total > 1 ? `${chemin.faites.length} of ${total}` : ''
  const place = largeurUtile(o) - (avecMots ? largeurDesComptes(comptes, true) : largeurDe(bref, LETTRE.point)) - COTE_PASTILLE - 12 - (numero ? largeurDe(numero, LETTRE.point) + 6 : 0)
  return {
    hauteur: hautLigne + 4 + 14,
    dessin: empile(o, [
      rang(o, [
        souple(o, avecFiche(o, 'avancee', rang(o, [
          fixe(o, image(o, pastilleEtape(estFini ? 'fait' : courant?.etat === 'bloque' ? 'bloque' : 'ici', pct), '', COTE_PASTILLE, COTE_PASTILLE)),
          numero && fixe(o, enPourcent ? dire(o, numero, { taille: 'caption', graisse: 'medium', couleur: BLEU }) : legende(o, numero)),
          nom && souple(o, dire(o, dansLaPlace(nom, place, LETTRE.nom), { taille: 'caption', graisse: 'medium', ...(estFini ? { couleur: VERT } : {}) })),
        ], { ecart: 6, hauteur: 17 }), fiche)),
        avecMots ? compteursOuverts(o, 'compte', segments, () => c.voir('kanban')) : bref !== '' && fixe(o, legende(o, bref)),
      ], { ecart: 12, hauteur: hautLigne }),
      trait(largeurUtile(o)),
    ], 4, { key: 'etapes' }),
  }
}

// Chacun prend ce qu'il lui faut ; les plus courts laissent leur surplus aux autres.
const partager = (besoins: number[], place: number) => {
  const parts = besoins.map(() => 0)
  let reste = Math.max(0, place)
  const ordre = besoins.map((_, i) => i).sort((a, b) => besoins[a]! - besoins[b]!)
  ordre.forEach((i, n) => {
    parts[i] = Math.min(besoins[i]!, reste / (ordre.length - n))
    reste -= parts[i]!
  })
  return parts
}

// --- Les gestes utiles : la suite d'abord, puis ce qu'on délègue, ce qu'on relie, ce qu'on améliore ---

const LETTRE_FORTE = 7.8 // la largeur moyenne d'une lettre de bouton
const TOUR_DU_JETON = 50 // ses marges, son icône et ses écarts

const gestes = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  // La suite, puis une suggestion de chaque sorte : les autres attendent la vue détaillée.
  const sorte = (genre: string) => (genre === 'etape' ? 'suite' : genre)
  const propositions = propositionsDe(e)
    .filter((p, i, toutes) => toutes.findIndex(x => sorte(x.genre) === sorte(p.genre)) === i)
    .slice(0, estEtroit(o) ? 2 : 3)
    .map(p => ({ p, dit: direProposition(o, c, p) }))
  if (propositions.length === 0) return null
  const pris = propositions.reduce((t, { dit }) => t + dit.mot.length * LETTRE_FORTE + TOUR_DU_JETON, 8 * (propositions.length - 1))
  const places = partager(propositions.map(({ dit }) => (dit.sujet.length + 1) * LETTRE_LEGENDE), largeurUtile(o) - pris)
  return rangGestes(
    o,
    propositions.map(({ p, dit }, i) => {
        const cle = p.genre === 'suite' ? 'retour-suite-0' : p.genre === 'etape' ? 'retour-etape' : `propo-${p.genre}`
        return avecFiche(
          o,
          `${cle}-zone`,
          jeton(o, cle, [dit.mot, dit.sujet].filter(Boolean).join(dit.mot.endsWith(' at') ? ' ' : ' : '), { nom: dit.icone, ton: dit.ton, mot: dit.mot, sujet: motsEntiers(dit.sujet, places[i]! / LETTRE_LEGENDE) }, dit.faire),
          dit.fiche,
          { flexDirection: 'row', flexShrink: dit.sujet === '' ? 0 : 1, minWidth: 0 },
        )
      }),
    8,
    { key: 'gestes' },
  )
}

// --- Le tout ---

const LIBRE = { large: 284, etroit: 288 } // ce que le bandeau laisse à une vue sous son en-tête
const HAUT_CONFIRME = 34 // ce qu'un clic vient de faire, posé par le bandeau au-dessus de la vue
const HAUT_GESTES = 28
const HAUT_NOM = 23 // un nom sous une image, et son écart
const NEUVE = 'Describe what you want to do: the steps and creations will follow here.'

export const tableau = (o: Outils, e: EtatBandeau, c: CommandesBandeau): JSX.Element[] => {
  const { Box } = o.el
  const petit = estEtroit(o)
  const place = largeurUtile(o)
  const livrables = livrablesDIci(e)
  const origine: Origine | null = e.vue.estSuivie && e.vue.tete ? { app: e.vue.tete.app ?? null, titre: 'Tracked elsewhere' } : origineDe(e.vue.tete, e.famille, o.app)
  // Une décision est le geste suivant : quand la place manque, elle prend celle des autres gestes.
  const decisions = e.confirmation ? [] : decisionsDe(e, o.maintenant)
  const enHaut = decisionEnHaut(o, c, decisions, e.reglages.blocs.images)
  const estCourte = !enHaut || enHaut.hauteur <= COURTE
  const enCours = avancee(o, e, c, livrables, origine, petit || !estCourte)
  const autresGestes = !estCourte || (enHaut && petit) ? null : gestes(o, e, c)
  // Chaque rangée dit sa hauteur ; ce qui reste va à ce qui vient de sortir et à ses images.
  const entre = petit ? 8 : 12
  const reste = (bas: JSX.Element | null) => [enHaut?.hauteur, e.confirmation && HAUT_CONFIRME, enCours?.hauteur, bas && HAUT_GESTES].reduce<number>((r, x) => (x ? r - x - entre : r), petit ? LIBRE.etroit : LIBRE.large)
  const cote = droite(o, e, c, livrables, petit ? place : place - GAUCHE - GOUTTIERE)
  // Une discussion toute neuve n'a rien à dire : l'en-tête suffit, et rien d'une autre ne vient combler le vide.
  const estNeuve = !e.travaille && !e.reponse && !e.vue.tete && !e.vue.plan && !cote
  const largeur = petit || !cote ? place : GAUCHE
  const entier = estNeuve ? null : gauche(o, e, c, livrables, largeur, cote?.estListe === true)
  // Toutes les voies d'un choix se lisent : les suggestions leur laissent la place, puis la deuxième ligne du titre.
  const enBas = entier && !toutTient(o, entier, largeur, reste(autresGestes)) ? null : autresGestes
  const libre = reste(enBas)
  const dit = entier && !toutTient(o, entier, largeur, libre) ? { ...entier, titreEn: 1 } : entier
  const enPile = (d: Dit) => {
    const besoin = hautSansLignes(o, d, place) + (d.auMoins ? 4 + LIGNE * d.auMoins : 0)
    // À l'étroit, les images passent dessous, et seulement si elles tiennent.
    const dessous = petit && cote && libre - cote.bas - 8 >= besoin ? cote : null
    // Une image sans nom ne dit pas de quoi il s'agit : son nom passe avant les lignes du panneau.
    const avecNoms = dessous !== null && libre - dessous.bas - HAUT_NOM - 8 >= besoin
    const prise = dessous ? dessous.bas + 8 + (avecNoms ? HAUT_NOM : 0) : 0
    return (
      <Box key="retour" flexDirection="column" rowGap={enEcart(8)}>
        {enPanneau(o, d, place, hautEntier(o, d, place, libre - prise))}
        {dessous?.dessiner(dessous.bas, avecNoms)}
      </Box>
    )
  }
  const enRang = (d: Dit, x: ADroite) => {
    const aSaHauteur = x.voulu || (enHaut ? HAUT_CARTE : HAUT_SEULE)
    const haut = Math.min(Math.max(CARTE_PLEINE, libre), Math.max(hautVoulu(o, d, GAUCHE), aSaHauteur))
    return (
      <Box key="retour" flexDirection="row" alignItems="flex-start" columnGap={enColonnes(GOUTTIERE)}>
        {large(o, GAUCHE, enPanneau(o, d, GAUCHE, haut))}
        {souple(o, x.dessiner(haut, true))}
      </Box>
    )
  }
  // Toutes les rangées finissent sur le même bord : la place réelle dépasse de quelques pixels celle qui se calcule.
  const rangee = (cle: string, x: JSX.Element | null | undefined | false) => (x ? <Box key={cle} flexDirection="column" width={enColonnes(place)}>{x}</Box> : null)
  return [
    rangee('rang-decision', enHaut?.dessin),
    rangee('rang-avancee', enCours?.dessin),
    rangee('rang-retour', dit && (petit || !cote ? enPile(dit) : enRang(dit, cote))),
    rangee('rang-neuve', estNeuve && !enBas && dire(o, NEUVE, { couleur: GRIS, lignes: 2 })),
    rangee('rang-gestes', enBas),
  ].filter((x): x is JSX.Element => x !== null)
}
