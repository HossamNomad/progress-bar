// Les briques du tableau de bord : du texte, des traits d'un cheveu, des vignettes. Une couleur n'y dit qu'une chose, un état.
// Structure relevée sur Programa (carte de projet), Vercel (point d'état, mot, heure), Deel (arbre à coudes fins).
import type { EtatProjet, Projet } from '../../types'
import { GRIS, PISTE, SANS_BORD, aplat, avecFiche, bouton, cliquable, dire, enLignes, fixe, image, souple } from './briques'
import type { Outils } from './briques'
import { icone } from './icones'
import type { Icone, Ton } from './icones'
import { ECHEC } from './phrases'
import { PX_PAR_COLONNE, attendToi, estFilm, estFini, pourcentProjet } from './regle'

export const TEINTE: Record<Ton, string> = { bien: 'success', mal: 'error', toi: 'warning', encours: 'suggestion', autre: 'autoAccept', calme: GRIS }
// Un gris qui tient sur le clair comme sur le sombre : ce qui est choisi, ce qu'on survole, ce qui sépare.
export const NEUTRE = { choisi: '#80808024', survol: '#80808014', filet: '#80808026', fond: '#8080800D' }
// Trois forces d'une même teinte : le fond, le bord, et ce qui doit s'y détacher. Elles tiennent de jour comme de nuit.
export const SURFACE: Record<Ton, { fond: string; bord: string; fort: string }> = {
  bien: { fond: '#3FA87314', bord: '#3FA87338', fort: '#3FA8732B' },
  mal: { fond: '#DB6B6E14', bord: '#DB6B6E3D', fort: '#DB6B6E2B' },
  toi: { fond: '#E8AE541F', bord: '#E8AE5452', fort: '#E8AE543D' },
  encours: { fond: '#5C92EC14', bord: '#5C92EC38', fort: '#5C92EC2B' },
  autre: { fond: '#9678EC14', bord: '#9678EC38', fort: '#9678EC2B' },
  calme: { fond: '#8080800F', bord: '#80808026', fort: '#80808021' },
}

export const enColonnes = (px: number) => px / PX_PAR_COLONNE

// --- Les rangées et les piles : tout s'espace de 4, 8, 12, 16 ou 24 pixels ---

type Contenu = (JSX.Element | '' | false | null | undefined)[]
type Rangee = { ecart?: number; hauteur?: number; aligne?: 'flex-start' | 'center' | 'flex-end' | 'stretch'; reste?: Record<string, unknown> }

export const rang = (o: Outils, contenu: Contenu, { ecart = 8, hauteur, aligne = 'center', reste = {} }: Rangee = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems={aligne} columnGap={enColonnes(ecart)} {...(hauteur ? { height: enLignes(hauteur) } : {})} {...reste}>
      {contenu.filter(Boolean)}
    </Box>
  )
}

// Une rangée de gestes. Un bouton de l'application garde ses 28 pixels à deux conditions : aucune hauteur chiffrée au-dessus de lui,
// et des voisins posés en rangées, jamais en colonnes ; sinon elle le ramène à la hauteur d'une ligne.
export const EN_GESTE = { flexDirection: 'row', flexShrink: 0 } as const
export const rangGestes = (o: Outils, contenu: Contenu, ecart = 8, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" columnGap={enColonnes(ecart)} minHeight={enLignes(28)} {...reste}>
      {contenu.filter(Boolean)}
    </Box>
  )
}

export const pile = (o: Outils, contenu: Contenu, ecart = 4, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" rowGap={enLignes(ecart)} {...reste}>
      {contenu.filter(Boolean)}
    </Box>
  )
}

// L'application compte une hauteur en lignes de 20 pixels, mais un écart ou une marge verticale en demi-lignes : `pile` rend donc
// la moitié de l'écart qu'on lui demande. Avec `empile`, l'écart demandé est l'écart qu'on voit.
export const enEcart = (px: number) => px / 10
export const empile = (o: Outils, contenu: Contenu, ecart = 4, reste: Record<string, unknown> = {}) => pile(o, contenu, 0, { rowGap: enEcart(ecart), ...reste })

// Une colonne de largeur connue, qui ne bouge pas.
export const large = (o: Outils, px: number, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexShrink={0} width={enColonnes(px)}>
      {contenu}
    </Box>
  )
}

// Garde sa largeur tant qu'il y a la place, puis se coupe.
export const retrecit = (o: Outils, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexShrink={1} minWidth={0}>
      {contenu}
    </Box>
  )
}

export const filet = (o: Outils) => {
  const { Box } = o.el
  return <Box height={0.05} backgroundColor={NEUTRE.filet} />
}

// --- Le texte : un titre, un corps, une légende ---

export const titre = (o: Outils, texte: string, lignes = 2) => dire(o, texte, { taille: 'heading', graisse: 'semibold', lignes })
export const corps = (o: Outils, texte: string, lignes = 1, ton: Ton | null = null) => dire(o, texte, { lignes, ...(ton ? { couleur: TEINTE[ton] } : {}) })
export const fort = (o: Outils, texte: string, lignes = 1) => dire(o, texte, { graisse: 'medium', lignes })
export const legende = (o: Outils, texte: string, ton: Ton = 'calme', lignes = 1) => dire(o, texte, { taille: 'caption', couleur: TEINTE[ton], lignes })

// --- Les signes ---

// Un point plein dit un état atteint ou en cours ; creux, ce qui n'a pas commencé.
export const point = (o: Outils, ton: Ton, estCreux = false) => {
  const { Box } = o.el
  const teinte = aplat(TEINTE[ton])
  return <Box borderStyle="round" borderColor={estCreux ? teinte : SANS_BORD} backgroundColor={estCreux ? SANS_BORD : teinte} padding={0} width={enColonnes(7)} height={enLignes(7)} flexShrink={0} />
}

export const trace = (o: Outils, nom: Icone, ton: Ton | null = null, cote = 16) => fixe(o, image(o, icone(nom, ton, cote), '', cote, cote))

// --- L'état d'un livrable, en un mot et une couleur ---

export type EtatDit = { ton: Ton; mot: string; estCreux: boolean }

export const MOTS_ETAT: Record<EtatProjet, string> = { 'a-faire': 'À faire', 'en-cours': 'En cours', developpe: 'Prêt', deploye: 'En ligne', fait: 'Fait', bloque: 'Bloqué', refuse: 'Refusé' }

export const etatDit = (p: Projet): EtatDit => {
  const mot = MOTS_ETAT[p.etat]
  if (p.etat === 'refuse') return { ton: 'calme', mot, estCreux: true }
  if (p.etat === 'bloque') return { ton: 'mal', mot, estCreux: false }
  if (attendToi(p)) return { ton: 'toi', mot: 'À toi', estCreux: false }
  if (p.etat === 'a-faire') return { ton: 'calme', mot, estCreux: true }
  if (p.etat === 'en-cours') {
    const pct = pourcentProjet(p)
    return { ton: 'encours', mot: pct > 0 && pct < 100 ? `${pct} %` : mot, estCreux: false }
  }
  return { ton: p.etat === 'developpe' ? 'autre' : 'bien', mot, estCreux: false }
}

export const direNote = (note: number) => String(Math.round(note * 10) / 10).replace('.', ',')
export const tonNote = (note: number): Ton => (note >= 8 ? 'bien' : note < 6 ? 'mal' : 'calme')

// De quoi il s'agit, quand il n'y a pas d'image pour le montrer.
export const iconeDe = (p: Projet): Icone => {
  const lien = p.lien ?? ''
  if (estFilm(p)) return 'film'
  if (/\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(lien) || p.genreVues === 'images') return 'image'
  if (/\.(md|txt|pdf|docx?|pptx?|xlsx?|csv)(\?|$)/i.test(lien)) return 'document'
  if (p.genreVues === 'page' || /^https?:|\.html?(\?|$)/i.test(lien)) return 'page'
  return estFini(p) ? 'fait' : 'outil'
}

// --- Ce qui se clique ---

// Une zone entière qui réagit : son fond s'éclaire à peine sous la souris. Toujours peinte, sinon l'application écrit son étiquette.
export const zone = (o: Outils, cle: string, label: string, presser: () => unknown, contenu: JSX.Element, { marge = 0, choisie = false, reste = {} }: { marge?: number; choisie?: boolean; reste?: Record<string, unknown> } = {}) => {
  const { Box } = o.el
  return cliquable(
    o,
    cle,
    label,
    presser,
    <Box
      key={`${cle}-fond`}
      flexDirection="column"
      borderStyle="round"
      borderColor={SANS_BORD}
      backgroundColor={choisie ? NEUTRE.choisi : SANS_BORD}
      hover={{ backgroundColor: choisie ? NEUTRE.choisi : NEUTRE.survol }}
      padding={0}
      {...(marge > 0 ? { paddingX: enColonnes(marge) } : {})}
      {...reste}
    >
      {contenu}
    </Box>,
  )
}

// Un geste au milieu des mots : souligné, à la hauteur et au bord gauche du texte qui l'entoure. Un vrai bouton, lui, décale la ligne.
const MARGE_LIEN = 5
export const lienDit = (o: Outils, cle: string, label: string, presser: () => unknown) => {
  const { Box, Text } = o.el
  return (
    <Box flexDirection="row" flexShrink={0} marginLeft={enColonnes(-MARGE_LIEN - 1)} marginY={enLignes(-1)}>
      {zone(o, cle, label, presser, <Text size="footnote" underline>{label}</Text>, { marge: MARGE_LIEN })}
    </Box>
  )
}

/** Un geste souligné au bout d'une ligne finit au bord, comme ce qui se trouve au-dessus et au-dessous. */
export const auBordDroit = (o: Outils, lien: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexShrink={0} marginRight={enColonnes(-MARGE_LIEN - 1)}>
      {lien}
    </Box>
  )
}

// Une icône seule, dans un carré de 24.
export const boutonIcone = (o: Outils, cle: string, label: string, nom: Icone, presser: () => unknown, choisie = false, ton: Ton | null = null) => {
  const { Box } = o.el
  return zone(
    o,
    cle,
    label,
    presser,
    <Box flexDirection="row" alignItems="center" justifyContent="center" width={enColonnes(24)} height={enLignes(22)}>
      {image(o, icone(nom, ton), label, 16, 16)}
    </Box>,
    { choisie },
  )
}

const MARQUES = /^(?:Claude|Codex|Astra|Luna|Skydive|Higgsfield|Google|Gmail|Drive|Vercel|GitHub|Instagram|YouTube|WhatsApp|TikTok|Windows|Chrome)\b/
/** Un titre qui suit son nombre commence en minuscule : « 214 essais passés ». Un sigle ou une marque garde sa majuscule. */
export const apresNombre = (titre: string) => (/^\p{Lu}[\p{Ll}'’]/u.test(titre) && !MARQUES.test(titre) ? titre.charAt(0).toLowerCase() + titre.slice(1) : titre)
export const avecNombre = (p: { chiffre: string; titre: string }) => (p.chiffre ? `${p.chiffre} ${apresNombre(p.titre)}`.trim() : p.titre)

// Un geste proposé : une icône, un mot, un bord d'un cheveu. Plein quand c'est le premier à faire.
export const jeton = (o: Outils, cle: string, label: string, { nom, ton = null, mot, sujet = '' }: { nom: Icone; ton?: Ton | null; mot: string; sujet?: string }, presser: () => unknown) => {
  const { Box } = o.el
  return cliquable(
    o,
    cle,
    label,
    presser,
    <Box
      key={`${cle}-fond`}
      flexDirection="row"
      alignItems="center"
      columnGap={enColonnes(6)}
      height={enLignes(28)}
      borderStyle="round"
      borderColor={ton ? SURFACE[ton].bord : PISTE}
      backgroundColor={ton ? SURFACE[ton].fond : SANS_BORD}
      hover={{ backgroundColor: ton ? SURFACE[ton].fort : NEUTRE.survol }}
      padding={0}
      paddingX={enColonnes(10)}
    >
      {trace(o, nom, ton, 14)}
      {fixe(o, fort(o, mot))}
      {sujet !== '' && (
        <Box flexDirection="column" flexShrink={1} minWidth={0}>
          {dire(o, sujet, { couleur: GRIS })}
        </Box>
      )}
    </Box>,
  )
}

// Un bandeau d'une ligne : une décision, un blocage, ce qu'un clic vient de faire.
export const bandeauDit = (o: Outils, ton: Ton, contenu: Contenu, air = 6) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" columnGap={enColonnes(10)} borderStyle="round" borderColor={ton === 'calme' ? SANS_BORD : SURFACE[ton].bord} backgroundColor={ton === 'calme' ? NEUTRE.fond : SURFACE[ton].fond} padding={0} paddingX={enColonnes(12)} paddingY={enEcart(air)}>
      {contenu.filter(Boolean)}
    </Box>
  )
}

// Ce qu'un clic vient de faire, et le moyen de le défaire. Au-dessus de toutes les vues, le temps d'être lu.
export type Confirme = { texte: string; aRetirer: boolean; mot: string | null }
export const vientDeSeFaire = (o: Outils, { confirmation }: { confirmation: Confirme | null }, c: { retirer: () => unknown }) =>
  confirmation ? bandeauDit(o, 'calme', [confirmation.texte === ECHEC ? trace(o, 'attention', 'mal', 14) : trace(o, 'fait', 'bien', 14), souple(o, corps(o, confirmation.texte)), rangGestes(o, [confirmation.aRetirer && bouton(o, 'retirer', confirmation.mot ?? 'Annuler', c.retirer)])], 2) : null

// --- Les fiches au survol : un titre, des lignes, des aperçus ---

export const LARGEUR_LISTE = 316

// `creneau` : la place d'une image, quand une autre ligne en montre une ; les phrases commencent toutes au même endroit.
export type LigneDite = { icone?: Icone; ton?: Ton; creneau?: number; photo?: JSX.Element; texte: string; detail?: string; droite?: string; geste?: JSX.Element }

const signeDe = (o: Outils, { icone: nom, ton, creneau }: LigneDite) => {
  const { Box } = o.el
  if (!nom) return null
  const dessin = trace(o, nom, ton ?? null, 14)
  return creneau ? large(o, creneau, <Box flexDirection="row" justifyContent="center">{dessin}</Box>) : dessin
}

export const ligneDite = (o: Outils, l: LigneDite) =>
  rang(
    o,
    [
      l.photo ? fixe(o, l.photo) : signeDe(o, l),
      souple(o, pile(o, [corps(o, l.texte, 2), l.detail ? legende(o, l.detail, 'calme', 2) : null], 0)),
      l.droite ? fixe(o, legende(o, l.droite, l.icone ? 'calme' : (l.ton ?? 'calme'))) : null,
      l.geste ? auBordDroit(o, l.geste) : null,
    ],
    { aligne: l.photo ? 'center' : 'flex-start' },
  )

export const feuille = (o: Outils, entete: string, sous: string, contenu: Contenu) =>
  empile(o, [pile(o, [dire(o, entete, { taille: 'body', graisse: 'semibold', lignes: 3 }), sous ? legende(o, sous, 'calme', 2) : null], 0), ...contenu], 8)

export const survole = (o: Outils, cle: string, contenu: JSX.Element, fiche: () => JSX.Element, mesure: Record<string, unknown> = {}) => avecFiche(o, cle, contenu, fiche, mesure)
