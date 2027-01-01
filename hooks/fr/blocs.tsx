// De quoi une fiche au survol est faite : des blocs, chacun avec la hauteur qu'il prend. L'application donne 360 pixels à une fiche,
// marges comprises, et cache le reste. Les mots passent donc d'abord ; l'image prend ce qu'ils laissent, et s'efface s'il n'en reste pas assez.
import type { Avis } from '../../types'
import { LARGEUR_FICHE, dire, enBoutons, fixe, souple } from './briques'
import type { Outils } from './briques'
import type { Ton } from './icones'
import { LETTRE, largeurDe, lignesPour, seLitEn } from './lettres'
import { TEINTE, corps, direNote, empile, enColonnes, enEcart, large, legende, ligneDite, pile, rang, rangGestes, tonNote } from './lignes'
import type { LigneDite } from './lignes'
import type { GesteDit } from './reponses'

const HAUT_MAX = 334
const ECART = 8
const IMAGE_MIN = 90
export const IMAGE_ENTIERE = Math.round((LARGEUR_FICHE * 5) / 8) // au format des captures
const HAUTEUR = { titre: 20, texte: 17, lien: 19, geste: 28 } // une ligne qui finit sur un mot souligné prend sa hauteur
const ENTRE_GESTES = 6
const TOUR_DU_BOUTON = 20 // ses marges, de part et d'autre du mot
const LARGEUR_MOT = 70
/** Ce que le mot de gauche laisse à sa réponse. */
export const A_DROITE = LARGEUR_FICHE - LARGEUR_MOT - 8

export type Bloc = { haut: number; dessin: JSX.Element }
type Blocs = (Bloc | '' | false | null | undefined)[]

const lignesDe = (texte: string, lettre: number, max: number, place = LARGEUR_FICHE) => Math.min(max, lignesPour(texte, place, lettre))

/** Ce qui reste à un bloc de plus, une fois ceux-là posés. */
export const placeApres = (blocs: Blocs) => blocs.reduce((t: number, b) => t - (b ? b.haut + ECART : 0), HAUT_MAX)

export const enFiche = (o: Outils, blocs: Blocs, imager: ((haut: number) => JSX.Element) | null = null, max = IMAGE_ENTIERE) => {
  const reste = placeApres(blocs)
  return empile(o, [imager && reste >= IMAGE_MIN && imager(Math.min(max, reste)), ...blocs.map(b => (b ? b.dessin : null))], ECART)
}

// --- Les blocs ---

/** Un nom, sa note au bout de la ligne, et une ligne grise dessous. */
export const blocNom = (o: Outils, nom: string, sous: JSX.Element, avis: Avis | null | undefined = null): Bloc => {
  const note = avis ? `${direNote(avis.note)}/10` : ''
  const place = LARGEUR_FICHE - (note ? largeurDe(note, LETTRE.titre) + 10 : 0)
  return {
    haut: HAUTEUR.titre * lignesDe(nom, LETTRE.titre, 2, place) + 2 + HAUTEUR.lien,
    dessin: empile(
      o,
      [rang(o, [souple(o, dire(o, nom, { taille: 'body', graisse: 'semibold', lignes: 2 })), avis && fixe(o, dire(o, note, { graisse: 'semibold', couleur: TEINTE[tonNote(avis.note)] }))], { aligne: 'flex-start' }), sous],
      2,
    ),
  }
}

export const blocTitre = (o: Outils, titre: string, sous = '', lignes = 3): Bloc => ({
  haut: HAUTEUR.titre * lignesDe(titre, LETTRE.titre, lignes) + (sous ? HAUTEUR.texte * lignesDe(sous, LETTRE.point, 2) : 0),
  dessin: pile(o, [dire(o, titre, { taille: 'body', graisse: 'semibold', lignes }), sous && legende(o, sous, 'calme', 2)], 0),
})

export const blocTexte = (o: Outils, texte: string, lignes: number): Bloc => ({ haut: HAUTEUR.texte * lignesDe(texte, LETTRE.corps, lignes), dessin: corps(o, texte, lignes) })

const lignesDeQuestion = (place: number) => Math.max(3, Math.floor((place - ECART) / HAUTEUR.titre))

/** Vrai quand la question s'affichera jusqu'à son dernier mot. */
export const seLitEntiere = (texte: string, place: number) => seLitEn(texte, lignesDeQuestion(place), LARGEUR_FICHE, LETTRE.titre)

/** Une question se lit en entier : elle prend toute la place qu'on lui laisse. */
export const blocQuestion = (o: Outils, texte: string, place: number): Bloc => {
  const lignes = lignesDeQuestion(place)
  return { haut: HAUTEUR.titre * lignesDe(texte, LETTRE.titre, lignes), dessin: dire(o, texte, { taille: 'body', lignes }) }
}

// Une ligne de la fiche : son mot à gauche, toujours au même endroit, sa réponse à droite.
export const reponseA = (o: Outils, mot: string, contenu: JSX.Element) =>
  rang(o, [large(o, LARGEUR_MOT, legende(o, mot)), souple(o, contenu)], { aligne: 'flex-start', ecart: 8 })

export const blocReponse = (o: Outils, mot: string, texte: string, lignes: number, ton: Ton | null = null): Bloc => ({
  haut: HAUTEUR.texte * lignesDe(texte, LETTRE.corps, lignes, A_DROITE),
  dessin: reponseA(o, mot, corps(o, texte, lignes, ton)),
})

// --- Des lignes, avec leur signe ou leur image ---

export const EN_LIGNE = { largeur: 44, hauteur: 28 } // l'image d'une ligne
const SIGNE = 14
const LIEN = 38 // un mot souligné au bout, et l'écart qui le précède

const mesureDe = (l: LigneDite) => {
  const place = LARGEUR_FICHE - (l.photo ? EN_LIGNE.largeur + 8 : l.icone ? (l.creneau ?? SIGNE) + 8 : 0) - (l.geste ? LIEN : 0)
  const texte = HAUTEUR.texte * lignesDe(l.texte, LETTRE.corps, 2, place)
  const detail = l.detail ? HAUTEUR.texte * lignesDe(l.detail, LETTRE.point, 2, place) : 0
  return Math.max(l.photo ? EN_LIGNE.hauteur : 0, l.geste ? HAUTEUR.lien : 0, texte + detail)
}

export const blocLignes = (o: Outils, lignes: LigneDite[], ecart = 4): Bloc => ({
  haut: lignes.reduce((t, l) => t + mesureDe(l) + ecart, -ecart),
  dessin: empile(o, lignes.map(l => ligneDite(o, l)), ecart),
})

/** Toutes les lignes avec leur détail ; sinon toutes, sans détail ; sinon les premières, et combien il en reste. */
export const blocListe = (o: Outils, lignes: LigneDite[], place: number, ecart = 6): Bloc | null => {
  const entier = blocLignes(o, lignes, ecart)
  if (entier.haut <= place) return lignes.length > 0 ? entier : null
  const nues = lignes.map(({ detail: _, ...l }) => l)
  for (let n = nues.length; n > 0; n--) {
    const suite: LigneDite[] = n < nues.length ? [{ texte: `+ ${nues.length - n} ${nues.length - n > 1 ? 'autres' : 'autre'}` }] : []
    const bloc = blocLignes(o, [...nues.slice(0, n), ...suite], ecart)
    if (bloc.haut <= place) return bloc
  }
  return null
}

// --- Les gestes, sur autant de rangées qu'il leur en faut ---

export const blocGestes = (o: Outils, gestes: GesteDit[]): Bloc => {
  const { rangees } = gestes.reduce(
    ({ rangees: r, x }, { mot }) => {
      const l = largeurDe(mot, LETTRE.titre) + TOUR_DU_BOUTON
      return x > 0 && x + ENTRE_GESTES + l > LARGEUR_FICHE ? { rangees: r + 1, x: l } : { rangees: r, x: x + (x > 0 ? ENTRE_GESTES : 0) + l }
    },
    { rangees: 1, x: 0 },
  )
  // Un premier geste sans fond commence à son mot, sous le texte, pas à sa marge.
  const auBord = gestes[0] && !gestes[0].style ? { marginLeft: enColonnes(-TOUR_DU_BOUTON / 2) } : {}
  return { haut: HAUTEUR.geste * rangees + ENTRE_GESTES * (rangees - 1), dessin: rangGestes(o, enBoutons(o, gestes), ENTRE_GESTES, { flexWrap: 'wrap', rowGap: enEcart(ENTRE_GESTES), ...auBord }) }
}
