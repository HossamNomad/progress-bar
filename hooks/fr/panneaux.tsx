// La ligne commune à Crédit, Idées, Versions et Réglages : on passe de l'un à l'autre sans revenir au menu.
// Même allure que l'en-tête : du texte, un gris à peine posé sous ce qu'on lit, un seul fait à droite.
import type { CommandesBandeau, EtatBandeau } from './bandeau'
import { GRIS, PISTE, SANS_BORD, avecFiche, cliquable, dire, enLignes, fixe, largeurUtile } from './briques'
import type { Outils } from './briques'
import { largeurTexte } from './dessin'
import { demandesDIci } from './discussion'
import { HAUT_ENTETE } from './entete'
import { dansLaPlace } from './lettres'
import { NEUTRE, corps, enColonnes, fort, legende, rang, zone } from './lignes'

export type Panneau = 'credit' | 'idees' | 'versions' | 'reglages'

const MARGE = 6 // autour d'un mot ; le gris du premier onglet reste à distance du bord de la carte
export const ENTRE_SEGMENTS = 8
const ENTRE_MOTS = 6 // entre un mot et son compte
// L'application compte une marge verticale pour moitié : 3 px de plus sous les onglets, là où une image ou un chiffre les toucherait presque.
export const AIR = 6

// Un choix dans une rangée : le même gris dit l'onglet qu'on lit et le réglage retenu.
export const segment = (o: Outils, cle: string, label: string, estChoisi: boolean, presser: () => unknown, contenu: (JSX.Element | false | null)[]) =>
  zone(o, cle, label, presser, rang(o, contenu, { ecart: ENTRE_MOTS, hauteur: HAUT_ENTETE - 2 }), { marge: MARGE, choisie: estChoisi })

export const motChoisi = (o: Outils, mot: string, estChoisi: boolean) => dire(o, mot, estChoisi ? { graisse: 'semibold' } : { couleur: GRIS })

// Un geste secondaire : un mot dans un bord d'un cheveu. Le plein reste au premier geste d'une vue.
export const jetonMot = (o: Outils, cle: string, label: string, mot: string, presser: () => unknown) => {
  const { Box } = o.el
  return cliquable(
    o,
    cle,
    label,
    presser,
    <Box key={`${cle}-fond`} flexDirection="row" alignItems="center" height={enLignes(28)} borderStyle="round" borderColor={PISTE} backgroundColor={SANS_BORD} hover={{ backgroundColor: NEUTRE.survol }} padding={0} paddingX={enColonnes(10)}>
      {fort(o, mot)}
    </Box>,
  )
}

// Les largeurs sont relevées en Segoe UI ; la police de l'application en prend jusqu'à 9 % de plus.
const PLUS_LARGE = 1.09
export const largeurDe = (texte: string, corps: number) => Math.ceil(largeurTexte(texte, corps) * PLUS_LARGE)
// Un texte trop long s'arrête après un mot entier, jamais au milieu.
export const tenir = dansLaPlace


// Ce qu'un mot fait, dit au survol en une phrase : même allure que les noms des vues, et la bulle s'arrête où son texte finit.
const LARGEUR_BULLE = 300
export const bulle = (o: Outils, cle: string, contenu: JSX.Element, phrase: string) =>
  avecFiche(o, cle, contenu, () => rang(o, [corps(o, phrase, 2)], { reste: { justifyContent: 'center' } }), { flexShrink: 0 }, Math.min(LARGEUR_BULLE, largeurDe(phrase, 13) + 4))

// « jusqu'à jeudi 8 h », « jusqu'à 22 h », « jusqu'au 2/01 ».
export const jusque = (quand: string) => (quand.startsWith('le ') ? `jusqu'au ${quand.slice(3)}` : `jusqu'à ${quand.replace(/^à /, '')}`)

// « + 3 autres » : le mot tombe sur le bord du contenu, son fond gris le déborde. Le décalage se pose hors de la zone, elle le refuse.
export const voirLaSuite = (o: Outils, label: string, mot: string, presser: () => unknown, bord: 'marginLeft' | 'marginRight') => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" flexShrink={0} {...{ [bord]: enColonnes(-MARGE - 1) }}>
      {zone(o, 'panneau-apres', label, presser, legende(o, mot), { marge: MARGE })}
    </Box>
  )
}

export const ideesDIci = (e: EtatBandeau) => demandesDIci(e.vue).flatMap(demande => (demande.idees ?? []).filter(i => !i.statut).map(idee => ({ demande, idee })))

const ONGLETS: [Panneau, string][] = [
  ['credit', 'Crédit'],
  ['idees', 'Idées'],
  ['versions', 'Versions'],
  ['reglages', 'Réglages'],
]
const largeurOnglet = (nom: string) => largeurDe(nom, 13) + 2 * (MARGE + 1) + ENTRE_SEGMENTS

// La version de la barre, en toutes lettres puis en bref : on garde la première qui tient à côté des onglets.
const versionsDites = (e: EtatBandeau) => {
  const dit = [e.version, e.versionPrete].filter(Boolean).join(' → ')
  return dit ? [`Version ${dit}`, dit] : []
}

export const entetePanneau = (o: Outils, e: EtatBandeau, c: CommandesBandeau, lequel: Panneau) => {
  const { Box } = o.el
  // Le premier onglet déborde à gauche ; un écart de plus sépare la version du blanc qui la pousse à droite.
  const place = ONGLETS.reduce((reste, [, nom]) => reste - largeurOnglet(nom), largeurUtile(o) + MARGE + 1 - ENTRE_SEGMENTS)
  const version = lequel === 'reglages' && versionsDites(e).find(x => largeurDe(x, 12) <= place)
  return (
    <Box key="panneaux" flexDirection="row" alignItems="center" columnGap={enColonnes(ENTRE_SEGMENTS)} height={enLignes(HAUT_ENTETE)} marginLeft={enColonnes(-MARGE - 1)}>
      {ONGLETS.map(([cle, nom]) => segment(o, `panneau-${cle}`, nom, cle === lequel, () => c.allerA(cle), [motChoisi(o, nom, cle === lequel)]))}
      <Box flexGrow={1} />
      {version && fixe(o, legende(o, version))}
    </Box>
  )
}
