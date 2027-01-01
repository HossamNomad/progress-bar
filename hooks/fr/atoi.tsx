// « À toi » : à gauche ce qui attend une décision, la plus pressée ouverte ; à droite ce qui peut se déléguer à Skydive.
// Même charpente que le tableau de la discussion : deux colonnes, un titre, des lignes qui finissent sur le même bord.
import type { Demande } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { A_DROITE, blocGestes, blocNom, blocReponse, blocTexte, enFiche, reponseA } from './blocs'
import { LARGEUR_FICHE, SANS_BORD, SOUPLE, avecFiche, bouton, cliquable, dire, enBoutons, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import type { Decision } from './discussion'
import { nomNet } from './familles'
import { direDecision, ficheQuestion, grise, quand } from './fiches'
import { vignette } from './icones'
import type { Icone, Ton } from './icones'
import { dansLaPlace, largeurDe as enPixels, lignesPour, majuscule, phraseEnLignes, seLitEn } from './lettres'
import { NEUTRE, bandeauDit, corps, empile, enColonnes, enEcart, etatDit, feuille, fort, iconeDe, legende, ligneDite, pile, point, rang, rangGestes, retrecit, trace, zone } from './lignes'
import { estConditionnelle } from './missions'
import type { MissionVue } from './missions'
import { attendu, citer, lienDe } from './phrases'
import { accorder, cleAToi, debloqueesPar, direEcheance, dossierDe, dossierDuGroupe, dossierDuProjet, estConversation, heure, ilYa, joursAvant, nomDossier } from './regle'
import type { LigneAToi } from './regle'
import { decisionsHorsListe } from './discussion'
import { tuileDe } from './relief'
import { gesteSur, gestesDeReponse } from './reponses'
import type { GesteDit } from './reponses'
import { estEtroit } from './tableau'

const HAUT = 284 // la place d'une vue, en grand puis en étroit
const HAUT_ETROIT = 288
const CONFIRMATION = 48 // ce qu'un clic vient de faire se dit au-dessus, et prend cette place
const UNE_COLONNE = 640 // en dessous, deux colonnes ne laisseraient à la seconde que des mots coupés
const PART_DES_DECISIONS = 0.615
const GOUTTIERE = 24
const TETE = 28 // un titre de colonne et l'air dessous
const LIGNE = 40
const LIGNE_SERREE = 38 // au plus juste : un nom et sa légende
const ENTRE = 4
const LUE_ICI = 160 // au-delà, une question ne se lit plus en entier dans la vue
const JOUR = 24 * 3600 * 1000

// --- Les mots, et la place qu'ils prennent ---

const TAILLE = { legende: 12, corps: 13, question: 14 }
export const largeurDe = (texte: string, taille = TAILLE.corps) => enPixels(texte, taille)
export const lignesDe = (texte: string, px: number, taille = TAILLE.corps) => lignesPour(texte, px, taille)
export const tenir = (texte: string, px: number, taille = TAILLE.corps, lignes = 1) => dansLaPlace(texte, px, taille, lignes)

// « Premières ventes : sites premium… » : ce qui précède les deux points suffit, s'il dit déjà quelque chose.
export const nomCourt = (titre: string) => {
  const entier = nomNet(titre)
  const debut = entier.split(/\s+:\s+/)[0] ?? entier
  return debut.length >= 9 || /\S\s+\S/.test(debut) ? debut : entier
}

const enUneLigne = (texte: string) => texte.replace(/[ \t\r\n]+/g, ' ').trim()

// Quand la place manque : « enPlus » tombe en entier, puis « cede » se raccourcit.
export type Bout = { texte: string; ton?: Ton; cede?: boolean; enPlus?: boolean }
const SIGNE = 18 // un signe et l'air qui le suit
const SEPARE = 12 // « · » et l'air autour

export const ligneGrise = (o: Outils, px: number, bouts: (Bout | false)[], signe: JSX.Element | null = null) => {
  const place = px - (signe ? SIGNE : 0)
  const prise = (liste: Bout[]) => liste.reduce((n, b) => n + largeurDe(b.texte, TAILLE.legende), SEPARE * (liste.length - 1))
  let gardes = bouts.filter((b): b is Bout => b !== false && b.texte !== '')
  while (prise(gardes) > place && gardes.some(b => b.enPlus)) {
    const dernier = gardes.map(b => b.enPlus === true).lastIndexOf(true)
    gardes = gardes.filter((_, i) => i !== dernier)
  }
  const reste = place - prise(gardes.map(b => (b.cede ? { ...b, texte: '' } : b)))
  const dits = gardes.map(b => (b.cede ? { ...b, texte: tenir(b.texte, reste, TAILLE.legende) } : b)).filter(b => b.texte !== '')
  if (dits.length === 0) return null
  const mots = dits.flatMap((b, i) => [i > 0 && fixe(o, legende(o, '·')), (b.cede ? retrecit : fixe)(o, legende(o, b.texte, b.ton ?? 'calme'))])
  return signe ? rang(o, [fixe(o, signe), souple(o, rang(o, mots, { ecart: 4 }))], { ecart: 6 }) : rang(o, mots, { ecart: 4 })
}

// Rien n'attend : le dire, et dire jusqu'où on a regardé.
export const rienAToi = ({ reglages, vue, sansQuestions }: EtatBandeau) => {
  const ou = reglages.portee === 'tous' ? '' : reglages.portee === 'projet' && vue.estDossierConnu ? ` dans ${vue.dossier.nom}` : ' ici'
  const reserve = sansQuestions && reglages.portee !== 'conversation' ? ' Les questions de tes autres conversations ne sont pas encore lues.' : ''
  return `Rien d'urgent pour toi${ou}.${reserve}`
}

// --- La charpente, commune avec le tableau du projet ---

// Chaque colonne tient dans sa propre rangée. Nues côte à côte, celle qui porte un bouton plein le verrait ramené à 20 pixels :
// l'application le fait dès qu'une colonne en a un et sa voisine non.
const colonne = (o: Outils, contenu: JSX.Element, mesure: Record<string, unknown>) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" {...mesure}>
      {souple(o, contenu)}
    </Box>
  )
}
export const enUneColonne = (o: Outils) => largeurUtile(o) < UNE_COLONNE
export const aDroiteDe = (o: Outils, gauche: number) => largeurUtile(o) - gauche - GOUTTIERE
export const deuxColonnes = (o: Outils, cle: string, largeur: number, gauche: JSX.Element, droite: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box key={cle} flexDirection="row" columnGap={enColonnes(GOUTTIERE)}>
      {colonne(o, gauche, { width: enColonnes(largeur), flexShrink: 0 })}
      {colonne(o, droite, SOUPLE)}
    </Box>
  )
}

// Une ligne qui se clique : au survol son fond déborde un peu ; ses images et ses mots restent sur le bord de la colonne.
const MARGE = 6
export const ligneAClic = (o: Outils, cle: string, label: string, presser: () => unknown, contenu: (JSX.Element | false | null)[], fiche: () => JSX.Element, hauteur: number, mesure: Record<string, unknown> = { marginRight: enColonnes(-MARGE - 1) }) =>
  avecFiche(o, `zone-${cle}`, zone(o, cle, label, presser, rang(o, contenu, { ecart: 12, reste: { minHeight: enLignes(hauteur - 2) } }), { marge: MARGE }), fiche, { marginLeft: enColonnes(-MARGE - 1), ...mesure })

export const TIMBRE = { largeur: 48, hauteur: 30 }
// Sans image, un signe au milieu de la place qu'elle aurait eue : un cadre gris vide n'apprend rien.
export const timbre = (o: Outils, photo: string | null | undefined, icone: Icone, ton: Ton = 'calme') => {
  const { Box } = o.el
  const vue = photo ? o.photos.timbre(photo) : null
  if (vue) return image(o, vignette(vue, TIMBRE.largeur, TIMBRE.hauteur, icone, 6), '', TIMBRE.largeur, TIMBRE.hauteur)
  return (
    <Box width={enColonnes(TIMBRE.largeur)} flexShrink={0} flexDirection="row" justifyContent="center">
      {tuileDe(o, icone, ton, 20)}
    </Box>
  )
}

// Un mot qui se clique au bout d'une ligne : son fond ne paraît qu'au survol, et il finit sur le bord.
const AU_BOUT = { flexShrink: 0, marginRight: enColonnes(-1) }
const motAClic = (o: Outils, cle: string, label: string, presser: () => unknown, mot: JSX.Element) => {
  const { Box } = o.el
  return cliquable(
    o,
    cle,
    label,
    presser,
    <Box key={`${cle}-fond`} borderStyle="round" borderColor={SANS_BORD} backgroundColor={SANS_BORD} padding={0} hover={{ backgroundColor: NEUTRE.survol }}>
      {mot}
    </Box>,
  )
}

// Ce qui n'a pas trouvé place : son compte sur la ligne du titre, sa liste en images au survol.
export const leReste = (o: Outils, cle: string, nombre: number, presser: () => unknown, fiche: () => JSX.Element) => {
  const mot = `+ ${accorder(nombre, 'autre', 'autres')}`
  return nombre > 0 ? avecFiche(o, `${cle}-zone`, motAClic(o, cle, mot, presser, legende(o, mot)), fiche, AU_BOUT) : null
}

const RESTE_MAX = 8
export type LigneReste = { cle: string; nom: string; signe: JSX.Element; bout: JSX.Element | null; regarder: () => unknown }
export const ficheReste = (o: Outils, entete: string, lignes: LigneReste[]) =>
  feuille(o, entete, '', [
    empile(
      o,
      lignes.slice(0, RESTE_MAX).map(l => zone(o, l.cle, `Regarder : ${l.nom}`, l.regarder, rang(o, [fixe(o, l.signe), souple(o, corps(o, tenir(l.nom, LARGEUR_FICHE - TIMBRE.largeur - (l.bout ? 64 : 10)))), l.bout && fixe(o, l.bout)]))),
      ENTRE,
    ),
    lignes.length > RESTE_MAX && legende(o, `+ ${accorder(lignes.length - RESTE_MAX, 'autre', 'autres')}`),
  ])

// --- Une décision : une question posée ailleurs, ou un livrable qui attend ---

// Ce qu'un travail libère se nomme ; à plusieurs, leur nombre.
export const direDebloque = (libres: Demande[]) => (libres.length === 1 ? `Débloque ${nomCourt(libres[0]!.titre)}` : `Débloque ${accorder(libres.length, 'demande', 'demandes')}`)

type Choix = {
  cle: string
  nom: string
  verbe: string // le mot de son premier bouton
  estQuestion: boolean
  estBloque: boolean
  attend: string // ce qu'un livrable demande ; vide pour une question, qui se demande par son nom
  dou: (Bout | false)[] // d'où elle vient, pour quand
  photo: string | null
  icone: Icone
  regarder: () => unknown
  agir: (k: string, estLue: boolean, estPlein: boolean) => JSX.Element[]
  suite: (k: string) => JSX.Element[]
  fiche: () => JSX.Element
}

const question = (o: Outils, e: EtatBandeau, c: CommandesBandeau, l: Extract<LigneAToi, { genre: 'question' }>, cle: string): Choix => {
  const q = l.question
  const texte = enUneLigne(q.texte)
  const depuis = ilYa(q.depuis, o.maintenant)
  const agir = (k: string, estLue: boolean, estPlein: boolean) =>
    gestesDeReponse(k, texte, estLue, s => c.repondre(q, s)).map(g => bouton(o, g.cle, g.mot, g.faire, g.style === 'plein' && !estPlein ? false : g.style))
  const dits = (k: string): GesteDit[] => [
    { cle: `${k}-ouvrir`, mot: 'Y aller', faire: () => c.aller(q.app, q.titre) },
    { cle: `${k}-plus-tard`, mot: 'Plus tard', faire: () => c.plusTard(l.cle) },
  ]
  const projet = e.reglages.portee === 'tous' ? dossierDuGroupe(q.projet) : null
  return {
    cle,
    nom: texte,
    verbe: 'Répondre',
    estQuestion: true,
    estBloque: false,
    attend: '',
    dou: [projet !== null && { texte: nomDossier(projet) }, { texte: nomCourt(q.titre), cede: true }, { texte: depuis }],
    photo: null,
    icone: 'retour',
    regarder: () => c.aller(q.app, q.titre),
    agir,
    suite: k => enBoutons(o, dits(k)),
    fiche: () =>
      ficheQuestion(o, `De ${citer(nomNet(q.titre))} · ${depuis}`, texte, [], estLue => [
        ...gestesDeReponse(`fiche-${cle}`, texte, estLue, s => c.repondre(q, s)),
        ...dits(`fiche-${cle}`),
      ]),
  }
}

// La fiche d'un livrable à décider : de quoi juger, ce que ça change, puis tous ses gestes. Celle des autres vues n'a pas « Plus tard ».
const IMAGE_EN_FICHE = 178
const LIGNES_DE_NOTE = 9 // assez pour lire en entier ce qui est demandé
const ficheDecision = (o: Outils, c: CommandesBandeau, { demande: d, projet: p }: Extract<LigneAToi, { genre: 'projet' }>, cle: string, gestes: (estLue: boolean) => GesteDit[]) => {
  const { Box } = o.el
  const etat = etatDit(p)
  const photo = o.photos.vignette(p.apercu)
  const attendue = attendu(p.note)
  const dernier = phraseEnLignes(attendue, LIGNES_DE_NOTE, LARGEUR_FICHE)
  const effet = phraseEnLignes(d.impact ?? '', 2, A_DROITE)
  const ailleurs = estConversation(d.app) && d.app !== o.app ? d.app : null
  const situation = rang(
    o,
    [
      point(o, etat.ton, etat.estCreux),
      souple(o, legende(o, [etat.mot, direEcheance(p.echeance, o.maintenant), quand(o, p.etatLe ?? p.maj)].filter(Boolean).join(' · '))),
      ailleurs && <Box {...AU_BOUT}>{motAClic(o, `${cle}-aller`, 'Y aller', () => c.aller(ailleurs, d.titre), dire(o, 'Y aller', { taille: 'caption' }))}</Box>,
    ],
    { ecart: 6 },
  )
  return enFiche(
    o,
    [blocNom(o, p.nom, situation, p.avis), dernier && blocTexte(o, dernier, LIGNES_DE_NOTE), effet && blocReponse(o, 'Effet', effet, 2), blocGestes(o, gestes(attendue === '' || seLitEn(attendue, LIGNES_DE_NOTE, LARGEUR_FICHE)))],
    photo ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, iconeDe(p)), `Aperçu de ${p.nom}`, LARGEUR_FICHE, haut) : null,
    IMAGE_EN_FICHE,
  )
}

const livrable = (o: Outils, e: EtatBandeau, c: CommandesBandeau, l: Extract<LigneAToi, { genre: 'projet' }>, cle: string): Choix => {
  const { demande: d, projet: p, jours } = l
  const sur = (estLue: boolean) => gesteSur(c, d, p, estLue)
  const lien = lienDe(p)
  const dossier = dossierDuProjet(l)
  // Le titre d'une demande rangée sous un autre projet ne se montre pas : il ne dirait rien, ou trop.
  const origine = l.estIci ? (e.reglages.portee === 'conversation' ? '' : 'Ici') : dossier === dossierDe(d.front) ? nomCourt(d.titre) : ''
  const premier = (k: string, estLue: boolean): GesteDit => ({ cle: `${k}-geste`, ...sur(estLue), style: 'plein' })
  const dits = (k: string): GesteDit[] => [...(lien ? [{ cle: `${k}-ouvrir`, mot: 'Voir', faire: () => c.ouvrir(lien) }] : []), { cle: `${k}-plus-tard`, mot: 'Plus tard', faire: () => c.plusTard(l.cle) }]
  const debloque = debloqueesPar(d, e.vue.ouvertes)
  return {
    cle,
    nom: p.nom,
    verbe: sur(false).mot,
    estQuestion: false,
    estBloque: p.etat === 'bloque',
    attend: attendu(p.note),
    dou: [
      e.reglages.portee === 'tous' && dossier !== null && { texte: nomDossier(dossier) },
      { texte: origine === p.nom ? '' : origine, cede: true },
      jours !== null && { texte: direEcheance(p.echeance, o.maintenant), ton: jours <= 0 ? 'mal' : 'calme' },
      debloque.length > 0 && { texte: direDebloque(debloque), enPlus: true },
    ],
    photo: p.apercu ?? null,
    icone: iconeDe(p),
    regarder: () => c.ouvrirFiche(d, p),
    agir: (k, estLue, estPlein) => [bouton(o, `${k}-geste`, sur(estLue).mot, sur(estLue).faire, estPlein)],
    suite: k => enBoutons(o, dits(k)),
    fiche: () => ficheDecision(o, c, l, `fiche-${cle}`, estLue => [premier(`fiche-${cle}`, estLue), ...dits(`fiche-${cle}`), { cle: `fiche-${cle}-refuser`, mot: 'Refuser', faire: () => c.refuser(d, p) }]),
  }
}

// La question du dernier message, ou le texte mis de côté : dits comme au tableau, avec les mêmes gestes.
const dIci = (o: Outils, c: CommandesBandeau, d: Decision, cle: string): Choix => {
  const dite = direDecision(o, c, d, `fiche-${cle}`)
  return {
    cle,
    nom: enUneLigne(dite.titre),
    verbe: dite.gestes(false)[0]?.mot ?? 'Répondre',
    estQuestion: true,
    estBloque: false,
    attend: '',
    dou: [{ texte: dite.origine || 'Cette discussion', cede: true }],
    photo: null,
    icone: 'retour',
    regarder: () => c.allerA('ici'),
    // Seule la première, ouverte, montre tous ses gestes.
    agir: (k, estLue, estPlein) =>
      dite
        .gestes(estLue)
        .filter((_, i) => estPlein || i === 0)
        .map(g => bouton(o, `${k}-${g.cle}`, g.mot, g.faire, g.style === 'plein' && !estPlein ? false : g.style)),
    suite: () => [],
    fiche: dite.fiche,
  }
}

// Le même compte que le bandeau d'ici : ce que la dernière réponse demande, ce qui attend ici, ce qui y bloque, puis le reste.
const choisir = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Choix[] => {
  const hors = decisionsHorsListe(e, o.maintenant)
  const ajoutees = hors.flatMap((d): LigneAToi[] => {
    if (d.genre !== 'livrable' && d.genre !== 'blocage') return []
    const { demande, projet } = d.livrable
    return [{ genre: 'projet', cle: cleAToi(demande, projet), demande, projet, jours: joursAvant(projet.echeance, o.maintenant), estIci: d.de === null }]
  })
  const apres = e.aToi.reduce((place, l, i) => (l.genre === 'projet' && l.estIci ? i + 1 : place), 0)
  const lignes = [...e.aToi.slice(0, apres), ...ajoutees, ...e.aToi.slice(apres)]
  return [
    ...hors.filter(d => d.genre === 'question' || d.genre === 'brouillon').map((d, i) => dIci(o, c, d, `atoi-ici-${i}`)),
    ...lignes.map((l, i) => (l.genre === 'question' ? question(o, e, c, l, `atoi-${i}`) : livrable(o, e, c, l, `atoi-${i}`))),
  ]
}

const BLOQUE: Bout = { texte: 'Bloqué', ton: 'mal' }
const quoi = (x: Choix): (Bout | false)[] => [x.estBloque && BLOQUE, ...x.dou]
// Ce qu'un livrable demande se lit en grand : son nom passe au-dessus, et d'où il vient s'efface le premier.
const avecSonNom = (x: Choix): (Bout | false)[] => [x.estBloque && BLOQUE, { texte: x.nom, cede: true }, ...x.dou.map(b => (b !== false && b.cede ? { texte: b.texte, enPlus: true } : b))]

// --- La première, ouverte : de quoi il s'agit, ce qu'on demande, de quoi répondre ---

const PHOTO = { largeur: 160, hauteur: 100 }
const PHOTO_ETROITE = { largeur: 96, hauteur: 60 }
const PLACE_POUR_PHOTO = 420 // en dessous, une grande photo prendrait la place des boutons
const AIR = 8 // en haut et en bas de la carte
const DEJA = 7 // ce que le bandeau en donne lui-même
const HAUTEURS = { legende: 17, corps: 17, question: 20, geste: 28 }

const premiere = (o: Outils, e: EtatBandeau, x: Choix, px: number) => {
  const prise = e.reglages.blocs.images ? x.photo : null
  const cadre = prise === null ? null : px < PLACE_POUR_PHOTO ? PHOTO_ETROITE : PHOTO
  const place = px - 26 - (cadre ? cadre.largeur + 10 : 0)
  const demande = x.attend || x.nom
  const enTout = x.estQuestion ? 4 : enUneColonne(o) ? 2 : 3
  // Ce qui est demandé se lit jusqu'au dernier mot, sans coupe ; sinon, le bouton n'offre pas de réponse toute faite.
  const estLue = x.estQuestion ? x.nom.length <= LUE_ICI : lignesDe(demande, place * 0.96, TAILLE.question) <= enTout
  const dite = estLue ? demande : tenir(demande, place, TAILLE.question, enTout)
  const lignes = lignesDe(dite, place, TAILLE.question)
  const textes = empile(
    o,
    [
      ligneGrise(o, place, x.attend === '' ? quoi(x) : avecSonNom(x), point(o, x.estBloque ? 'mal' : 'toi')),
      dire(o, dite, { taille: 'body', graisse: 'medium', lignes: x.estQuestion ? 8 : enTout }),
    ],
    ENTRE,
  )
  const dit = empile(o, [textes, rangGestes(o, [...x.agir(x.cle, estLue, true), ...x.suite(x.cle)])], 8, { paddingY: enEcart(AIR - DEJA) })
  const photo = prise && cadre && fixe(o, cliquable(o, x.cle, `Regarder : ${x.nom}`, x.regarder, image(o, vignette(o.photos.vignette(prise), cadre.largeur, cadre.hauteur, x.icone), x.nom, cadre.largeur, cadre.hauteur)))
  const hauteur = 2 * AIR + Math.max(cadre?.hauteur ?? 0, HAUTEURS.legende + ENTRE + HAUTEURS.question * lignes + 8 + HAUTEURS.geste)
  return { hauteur, dessin: avecFiche(o, `zone-${x.cle}`, bandeauDit(o, 'toi', [photo, souple(o, dit)]), x.fiche) }
}

// --- Les lignes : une image si la personne les garde, un nom, d'où ça vient, un seul geste au bord droit ---

export const AIR_DU_BOUTON = 10 // de part et d'autre de son mot
const largeurBouton = (mot: string) => largeurDe(mot, 14) + 2 * AIR_DU_BOUTON
// Le mot d'un bouton neutre finit sur le bord de la colonne ; son fond, au survol, le dépasse.
const auBord = (o: Outils, gestes: JSX.Element[], estPlein = false) => rangGestes(o, gestes, 8, { flexShrink: 0, ...(estPlein ? {} : { marginRight: enColonnes(-AIR_DU_BOUTON) }) })

const suivante = (o: Outils, e: EtatBandeau, x: Choix, px: number) => {
  const signe = e.reglages.blocs.images && fixe(o, timbre(o, x.photo, x.icone, x.estBloque ? 'mal' : 'toi'))
  const place = px - (signe ? TIMBRE.largeur + 12 : 0) - MARGE - 8 - largeurBouton(x.verbe) + AIR_DU_BOUTON
  const textes = pile(o, [corps(o, tenir(x.nom, place)), ligneGrise(o, place, quoi(x))], 0)
  return rang(o, [ligneAClic(o, x.cle, `Regarder : ${x.nom}`, x.regarder, [signe, souple(o, textes)], x.fiche, LIGNE, SOUPLE), auBord(o, x.agir(x.cle, false, false))])
}

const enLigneDuReste = (o: Outils, x: Choix): LigneReste => ({ cle: x.cle, nom: x.nom, signe: timbre(o, x.photo, x.icone, x.estBloque ? 'mal' : 'toi'), bout: x.estBloque ? point(o, 'mal') : null, regarder: x.regarder })

const tete = (o: Outils, mot: string, nombre: number, bout: JSX.Element | null) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" justifyContent="space-between" height={enLignes(20)}>
      {rang(o, [fixe(o, fort(o, mot)), nombre > 0 && fixe(o, grise(o, String(nombre)))])}
      {bout}
    </Box>
  )
}

const combien = (px: number) => Math.max(0, Math.floor((px + ENTRE) / (LIGNE + ENTRE)))

const decisions = (o: Outils, e: EtatBandeau, c: CommandesBandeau, choix: Choix[], px: number, haut: number) => {
  const [x, ...reste] = choix
  if (!x) return null
  const { hauteur, dessin } = premiere(o, e, x, px)
  const n = combien(haut - TETE - hauteur - 8)
  const caches = reste.slice(n)
  return empile(
    o,
    [
      tete(o, 'À décider', choix.length, leReste(o, 'atoi-reste', caches.length, () => c.tableau(), () => ficheReste(o, 'Aussi à toi', caches.map(y => enLigneDuReste(o, y))))),
      dessin,
      n > 0 && reste.length > 0 && empile(o, reste.slice(0, n).map(y => suivante(o, e, y, px)), ENTRE),
    ],
    8,
  )
}

// --- Les missions de Skydive ---

// « Mission : … », ou « But : … » dans une note qui n'en porte qu'une.
const ACTE = /^\s*(?:mission\b[^:\n]*|but|objectif)\s*:\s*(.+)$/im
const interditsDe = (texte: string) =>
  texte
    .split(/\n|(?<=\.)\s+/)
    .map(x => x.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
    .filter(x => /^(?:ne\s|n['’])/i.test(x))
    // Le détail d'une règle peut attendre ; son exception, non.
    .map(x => (x.split(/[.:]|,(?!\s(?:sauf|sans|si|avant|tant)\b)/)[0] ?? x).trim())

// Ce qu'une mission fait et ce qu'elle s'interdit, lus dans le texte qui partira : ses interdits à elle, puis ceux de toutes.
export const lireMission = (m: MissionVue) => {
  const acte = ACTE.exec(m.texte)
  const debut = acte?.index ?? 0
  return {
    acte: enUneLigne(acte?.[1] ?? m.texte.split(/\n{2,}/)[1] ?? ''),
    interdits: [...new Set([...interditsDe(m.texte.slice(debut)), ...interditsDe(m.texte.slice(0, debut))])],
  }
}

// Lancées d'abord, puis celles à lancer, celles qui attendent leur heure, celle que la barre propose, et les faites.
const place = (m: MissionVue) => (m.faiteA ? 4 : m.lanceeA ? 0 : m.demande === null ? 3 : estConditionnelle(m) ? 2 : 1)
const memeJour = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()
const instantDit = (ms: number, maintenant: number) => (memeJour(ms, maintenant) ? heure(ms).replace(' h ', ':') : ilYa(ms, maintenant))

const etatMission = (o: Outils, m: MissionVue, px: number, avant = '') => {
  if (m.faiteA) return ligneGrise(o, px, [{ texte: avant }, { texte: `Faite ${instantDit(m.faiteA, o.maintenant)}` }], trace(o, 'fait', 'bien', 12))
  if (m.lanceeA) return ligneGrise(o, px, [{ texte: avant }, { texte: `Lancée ${instantDit(m.lanceeA, o.maintenant)}` }], point(o, 'encours'))
  return ligneGrise(o, px, estConditionnelle(m) ? [{ texte: avant }, { texte: m.quand, cede: true }] : [{ texte: avant }, { texte: m.duree }, { texte: m.debloque, cede: true }])
}

const gesteMission = (o: Outils, c: CommandesBandeau, m: MissionVue, cle: string, estPlein: boolean) => {
  if (m.faiteA) return null
  if (m.lanceeA) return bouton(o, `${cle}-faite`, "C'est fait", () => c.missionFaite(m), estPlein && 'borde')
  return estConditionnelle(m) ? null : bouton(o, `${cle}-lancer`, 'Lancer', () => c.lancerMission(m), estPlein && 'borde')
}

// La fiche d'une mission. « Lancer » vaut accord pour ce qu'elle décrit, rien d'autre : ce qu'elle fait, quand elle est finie et ses
// règles s'y lisent donc en entier. Son moment et ce qu'elle débloque prennent les lignes qui restent.
const LIGNES_LIBRES = 276 // dans 360 pixels, une fois ôtés les marges, les écarts et la rangée des boutons
const JAMAIS_COUPE = 12

// À quoi se voit qu'elle est finie : sa première phrase. La suite s'adresse à Skydive.
const premierePhrase = (texte: string) => (/^.{24,}?[.!?](?=\s+[A-ZÀ-Ý])/.exec(texte)?.[0] ?? texte).replace(/\.$/, '')
const compte = (texte: string, px: number, taille: number) => (texte === '' ? 0 : lignesDe(texte, px, taille))
const siPlace = (texte: string, px: number, taille: number, libres: number) => (libres < 1 ? '' : tenir(texte, px, taille, Math.min(2, libres)))

const ficheMission = (o: Outils, c: CommandesBandeau, m: MissionVue, cle: string) => {
  const { acte, interdits } = lireMission(m)
  const fait = majuscule(acte).replace(/\.$/, '')
  const fini = majuscule(premierePhrase(m.fini))
  const regles = m.faiteA ? '' : interdits.join(' · ')
  const geste = gesteMission(o, c, m, `fiche-${cle}`, true)
  const pris = compte(fait, A_DROITE, TAILLE.corps) + compte(fini, A_DROITE, TAILLE.corps) + compte(regles, LARGEUR_FICHE, TAILLE.legende) + (m.lanceeA ? 2 : 0)
  const libres = Math.floor((LIGNES_LIBRES - HAUTEURS.question * lignesDe(m.titre, LARGEUR_FICHE, TAILLE.question)) / HAUTEURS.corps) - pris
  const moment = m.lanceeA ? '' : siPlace(m.quand, A_DROITE, TAILLE.corps, libres)
  const debloque = siPlace([m.duree, m.debloque].filter(Boolean).join(' · '), LARGEUR_FICHE, TAILLE.legende, libres - compte(moment, A_DROITE, TAILLE.corps))
  return empile(
    o,
    [
      feuille(o, m.titre, debloque, []),
      empile(
        o,
        [
          fait !== '' && reponseA(o, 'Mission', corps(o, fait, JAMAIS_COUPE)),
          moment !== '' && reponseA(o, 'Quand', corps(o, moment, 2)),
          fini !== '' && reponseA(o, 'Fini quand', corps(o, fini, JAMAIS_COUPE)),
        ],
        ENTRE,
      ),
      regles !== '' && legende(o, regles, 'calme', JAMAIS_COUPE),
      Boolean(m.lanceeA) && !m.faiteA && legende(o, "« C'est fait » ramène son compte rendu à Claude"),
      geste && rangGestes(o, [geste, m.lanceeA ? bouton(o, `fiche-${cle}-recopier`, 'Recopier', () => c.lancerMission(m)) : legende(o, 'Copie la mission et ouvre Skydive')], 12),
    ],
    8,
  )
}

type Pose = { px: number; hauteur?: number; estPlein?: boolean; estSerree?: boolean; avecSigne?: boolean; suite?: string }

const ligneSkydive = (o: Outils, c: CommandesBandeau, m: MissionVue, i: number, { px, hauteur = LIGNE, estPlein = false, estSerree = false, avecSigne = false, suite = '' }: Pose) => {
  const cle = `mission-${i}`
  const geste = gesteMission(o, c, m, cle, estPlein)
  const libre = px - (geste ? 8 + largeurBouton(m.lanceeA ? "C'est fait" : 'Lancer') - (estPlein ? 0 : AIR_DU_BOUTON) : 0) - (avecSigne ? TIMBRE.largeur + 12 : 0)
  // Dans une seule colonne, les missions n'ont pas de titre à elles : la ligne dit « Skydive », et combien d'autres l'attendent.
  const etat = suite ? ligneGrise(o, libre, [{ texte: 'Skydive' }, { texte: suite }]) : etatMission(o, m, libre, estSerree ? 'Skydive' : '')
  const dit = rang(o, [avecSigne && fixe(o, timbre(o, null, 'ecran')), souple(o, pile(o, [corps(o, tenir(m.titre, libre)), etat], 0))], { ecart: 12, reste: { minHeight: enLignes(hauteur) } })
  return rang(o, [avecFiche(o, `zone-${cle}`, dit, () => ficheMission(o, c, m, cle), SOUPLE), geste && auBord(o, [geste], estPlein)])
}

const ficheMissions = (o: Outils, missions: MissionVue[]) => feuille(o, 'Aussi pour Skydive', '', [empile(o, missions.slice(0, RESTE_MAX).map(m => ligneDite(o, { icone: 'ecran', texte: m.titre, ...(m.duree ? { droite: m.duree } : {}) })), ENTRE)])

const skydive = (o: Outils, c: CommandesBandeau, missions: MissionVue[], px: number, haut: number, estSeule: boolean) => {
  if (missions.length === 0) return null
  // Une ligne perd un pixel ou deux plutôt que de cacher une mission.
  const juste = Math.floor((haut - TETE + ENTRE) / missions.length) - ENTRE
  const n = juste >= LIGNE_SERREE ? missions.length : combien(haut - TETE)
  const hauteur = juste >= LIGNE_SERREE ? Math.min(LIGNE, juste) : LIGNE
  const caches = missions.slice(n)
  return empile(
    o,
    [
      tete(o, missions.some(m => !m.lanceeA && !m.faiteA) ? 'À déléguer à Skydive' : 'Délégué à Skydive', missions.length, leReste(o, 'missions-reste', caches.length, () => c.tableau(), () => ficheMissions(o, caches))),
      empile(o, missions.slice(0, n).map((m, i) => ligneSkydive(o, c, m, i, { px, hauteur, estPlein: estSeule && i === 0 })), ENTRE),
    ],
    8,
  )
}

// --- Le tout ---

// Une seule colonne : la première décision, deux autres, puis Skydive.
const aLaSuite = (o: Outils, e: EtatBandeau, c: CommandesBandeau, choix: Choix[], missions: MissionVue[], haut: number) => {
  const px = largeurUtile(o)
  const [x, ...reste] = choix
  if (!x) return skydive(o, c, missions, px, haut, true)
  const { hauteur, dessin } = premiere(o, e, x, px)
  const lignes = combien(haut - TETE - hauteur - 8)
  // Une ligne reste toujours à Skydive : une mission qu'on ne voit pas ne se délègue pas.
  const n = Math.min(2, reste.length, Math.max(0, lignes - Math.min(1, missions.length)))
  const m = Math.min(2, lignes - n, missions.length)
  const caches = reste.slice(n)
  const suite = missions.length > m && m > 0 ? `+ ${accorder(missions.length - m, 'autre', 'autres')}` : ''
  return empile(
    o,
    [
      tete(o, 'À décider', choix.length, leReste(o, 'atoi-reste', caches.length, () => c.tableau(), () => ficheReste(o, 'Aussi à toi', caches.map(y => enLigneDuReste(o, y))))),
      dessin,
      n + m > 0 && empile(o, [...reste.slice(0, n).map(y => suivante(o, e, y, px)), ...missions.slice(0, m).map((y, i) => ligneSkydive(o, c, y, i, { px, estSerree: true, avecSigne: e.reglages.blocs.images, suite: i === m - 1 ? suite : '' }))], ENTRE),
    ],
    8,
  )
}

export const aToiIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const haut = (estEtroit(o) ? HAUT_ETROIT : HAUT) - (e.confirmation ? CONFIRMATION : 0)
  const choix = choisir(o, e, c)
  // Une mission faite reste visible le jour même, le temps de voir que le clic a compté.
  const missions = e.missions.filter(m => !m.faiteA || o.maintenant - m.faiteA < JOUR).sort((a, b) => place(a) - place(b))
  if (choix.length === 0 && missions.length === 0) return [rang(o, [trace(o, 'fait', 'bien', 14), souple(o, grise(o, rienAToi(e), 2))])]
  if (enUneColonne(o)) return [aLaSuite(o, e, c, choix, missions, haut)].filter(x => x !== null)
  // Une colonne vide laisse toute la largeur à l'autre.
  const px = largeurUtile(o)
  const part = Math.round((px - GOUTTIERE) * PART_DES_DECISIONS)
  const gauche = decisions(o, e, c, choix, missions.length > 0 ? part : px, haut)
  const droite = skydive(o, c, missions, choix.length > 0 ? aDroiteDe(o, part) : px, haut, choix.length === 0)
  if (gauche && droite) return [deuxColonnes(o, 'atoi', part, gauche, droite)]
  return [gauche, droite].filter(x => x !== null)
}
