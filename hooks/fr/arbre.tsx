// La vue « Discussions » : d'où vient celle-ci, où elle en est, ce qui en est parti. Elle se lit de gauche à droite comme un chemin,
// et le seul trait de couleur mène à ce qui attend une réponse, remonté tout en haut.
// Structure relevée sur Deel (arbre à coudes fins), Vercel (point, mot, heure) et Programa (cartes à image).
import type { Question } from '../../types'
import { AVANT_UN_MOT, ETATS, HAUT_RESTE, LETTRE, RETRAIT_MOT, aRepartir, auMot, boutsDe, branchesDIci, branchesDuProjet, colonneDe, combienTiennent, court, ditDIci, etatDIci, hauteurDe, largeurDe, livrablesDIciSeuls, livrablesDe, noeudDe, nomCourt, nomEnDeux, nomsCourts, phraseQuiTient, traitsDEnHaut, traitsDeCote } from './arbre-modele'
import type { Bout, Branche, Etat, Mesures, Nom } from './arbre-modele'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { avecFiche, barreContinue, bouton, cliquable, dire, enBoutons, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { decisionsDe, enfantsDIci, origineDe } from './discussion'
import type { Decision, Livrable } from './discussion'
import { nomDIci } from './entete'
import { nomNet } from './familles'
import type { Noeud } from './familles'
import { A_DROITE, reponseA } from './blocs'
import { ficheLivrable } from './fiches'
import { direPart } from './gps'
import { vignette } from './icones'
import type { Icone } from './icones'
import { seLitEn } from './lettres'
import { EN_GESTE, NEUTRE, corps, direNote, empile, enColonnes, enEcart, etatDit, feuille, iconeDe, jeton, large, legende, ligneDite, pile, point, rang, rangGestes, trace, zone } from './lignes'
import { abreger, repriseDe } from './phrases'
import { ilYa, pourcent } from './regle'
import { gesteSur, gestesDeReponse } from './reponses'
import { decisionEnHaut, estEtroit, enBref } from './tableau'

const PLACE = { large: 284, etroit: 288 } // la hauteur que la vue ne dépasse jamais
const ENTRE = { large: 6, etroit: 4 } // ce que le bandeau laisse entre deux rangées, une fois dessiné
const COLONNE = { origine: 168, ici: 200, projet: 168 }
export const GOUTTIERE = 24
type Gabarit = Mesures & { ecart: number; photo: { largeur: number; haut: number; taille: Taille } }
const GRANDES: Gabarit = { hauteur: 52, entre: 6, ecart: 12, photo: { largeur: 64, haut: 40, taille: 'petite' } }
const PETITES: Gabarit = { hauteur: 44, entre: 4, ecart: 10, photo: { largeur: 48, haut: 30, taille: 'timbre' } }
const PLACE_A_TROIS = 660 // en dessous, trois colonnes ne laissent plus lire les noms
export const MARGE = 6 // l'air d'une ligne autour de ce qu'elle montre ; avec son bord, elle déborde de 7
export const DEBORD = MARGE + 1
const PETITE = { largeur: 48, haut: 30, entre: 4 }
// Celle-ci, partout où elle se montre : un bord d'un cheveu, un fond à peine gris.
export const MARQUEE = { borderColor: NEUTRE.filet, backgroundColor: NEUTRE.fond, hover: { backgroundColor: NEUTRE.survol } }
const TEXTE_MAX = 480 // une question plus longue ne se tranche pas en un clic

// --- Ce que montre une ligne ---

const etatDe = (b: Branche): Etat => b.etat ?? (b.mene.genre === 'livrable' ? etatDit(b.mene.livrable.projet) : ETATS.pause)

const iconeDeLaBranche = (b: Branche): Icone => (b.mene.genre === 'discussion' ? 'discussions' : b.mene.genre === 'demande' ? 'but' : iconeDe(b.mene.livrable.projet))

type Taille = 'vignette' | 'petite' | 'timbre'
// Sans images, à la demande de la personne : chaque icône reste à sa place, et rien ne se décale.
const photosDe = (o: Outils, e: EtatBandeau, livrables: Livrable[], taille: Taille): string[] =>
  e.reglages.blocs.images ? [...new Set(livrables.flatMap(l => o.photos[taille](l.projet.apercu) ?? []))] : []

// Le nom d'une carte a la taille de la question du haut : la vue garde trois tailles de texte, pas quatre.
export const nomDeCarte = (o: Outils, texte: string, lignes = 2) => dire(o, texte, { taille: 'body', graisse: 'semibold', lignes })

const enEtat = (o: Outils, etat: Etat, suite = '', hauteur = 20) => rang(o, [point(o, etat.ton, etat.estCreux), legende(o, [etat.mot, suite].filter(Boolean).join(' · '))], { ecart: 6, hauteur })

const NEUVE: Etat = { ton: 'calme', mot: 'Neuve', estCreux: true }
// Où en est celle-ci : son suivi le dit, sinon sa dernière réponse. Sans l'un ni l'autre elle est neuve, et c'est à droite qu'il n'y a
// « Rien encore ».
const etatDeCelleCi = (e: EtatBandeau, decisions: Decision[]): Etat => {
  const dit = etatDIci(e, decisions)
  if (dit) return dit
  if (!e.vue.tete && !e.reponse) return NEUVE
  const { ton, mot } = enBref(e)
  return { ton, mot, estCreux: ton === 'calme' }
}

// Un clic mène là où la chose se passe : la discussion elle-même, la demande d'ici, ou la fiche du livrable.
const mener = (e: EtatBandeau, c: CommandesBandeau, b: Branche) => () => {
  if (b.estIci) {
    c.allerA('ici') // du projet, on revient d'abord à cette discussion : changer de vue garde l'endroit
    return c.voir('retour')
  }
  const { mene } = b
  if (mene.genre === 'discussion') return c.aller(mene.app, mene.titre)
  if (mene.genre === 'livrable') return c.ouvrirFiche(mene.livrable.demande, mene.livrable.projet)
  if (!e.ici.includes(mene.demande)) return c.tableau({ onglet: 'projets', parDemande: true, recherche: mene.demande.titre })
  c.remonter(mene.demande)
  return c.voir('retour')
}

// --- Les fiches au survol ---

const EN_FICHE = { largeur: 100, haut: 62, nom: 88, ligne: 17 } // trois de front ; un point et son écart prennent 12 pixels au nom
const enImages = (o: Outils, c: CommandesBandeau, cle: string, livrables: Livrable[]) => {
  const { largeur: l, haut, nom: place, ligne: interligne } = EN_FICHE
  const montres = livrables.slice(0, 3).map(({ demande, projet }) => ({ demande, projet, etat: etatDit(projet), nom: nomEnDeux(projet.nom, place, LETTRE.point) }))
  const lignes = montres.some(({ nom }) => largeurDe(nom, LETTRE.point) > place) ? 2 : 1
  const unNom = ({ nom, etat }: (typeof montres)[number]) =>
    rang(o, [rang(o, [point(o, etat.ton, etat.estCreux)], { hauteur: interligne }), souple(o, dire(o, nom, { taille: 'caption', lignes }))], { ecart: 5, hauteur: lignes * interligne, aligne: 'flex-start' })
  return montres.length === 0
    ? null
    : rang(
        o,
        montres.map((x, i) =>
          large(
            o,
            l,
            cliquable(
              o,
              `${cle}-image-${i}`,
              `${x.projet.nom}, ${x.etat.mot}`,
              () => c.ouvrirFiche(x.demande, x.projet),
              pile(o, [image(o, vignette(o.photos.petite(x.projet.apercu), l, haut, iconeDe(x.projet), 6), x.projet.nom, l, haut), unNom(x)], 4),
            ),
          ),
        ),
        { aligne: 'flex-start' },
      )
}

const LIGNES_DE_QUESTION = 6
const repondreA = (o: Outils, c: CommandesBandeau, cle: string, q: Question) =>
  enBoutons(
    o,
    gestesDeReponse(cle, q.texte, q.texte.length <= TEXTE_MAX && seLitEn(q.texte, LIGNES_DE_QUESTION, A_DROITE), s => c.repondre(q, s)),
  )

const ficheBranche = (o: Outils, e: EtatBandeau, c: CommandesBandeau, b: Branche, cle: string) => {
  const { mene } = b
  if (mene.genre === 'livrable') return ficheLivrable(o, c, cle, mene.livrable, true)
  const etat = etatDe(b)
  const question = mene.genre === 'discussion' ? mene.question : null
  const aRegler = mene.genre === 'discussion' && (mene.decision?.genre === 'livrable' || mene.decision?.genre === 'blocage') ? mene.decision.livrable : null
  const noeud = mene.genre === 'discussion' ? mene.noeud : null
  const sous = [etat.mot, noeud?.vu ? ilYa(noeud.vu, o.maintenant) : b.droite, noeud?.part ? `${direPart(noeud.part)} de la semaine` : ''].filter(Boolean).join(' · ')
  const aller = mene.genre === 'demande' ? 'Voir' : 'Ouvrir'
  const aLire = aRegler ? [aRegler.projet.nom, aRegler.projet.note ?? ''].filter(Boolean).join(' : ') : ''
  const geste = aRegler ? gesteSur(c, aRegler.demande, aRegler.projet, seLitEn(aLire, LIGNES_DE_QUESTION, A_DROITE)) : null
  return feuille(o, b.nom, sous, [
    b.dit ? reponseA(o, b.dit.mot, corps(o, abreger(b.dit.texte, 200), 4)) : null,
    question ? reponseA(o, 'Question', corps(o, abreger(question.texte, TEXTE_MAX), LIGNES_DE_QUESTION)) : null,
    aRegler ? reponseA(o, etat.mot, corps(o, aLire, LIGNES_DE_QUESTION)) : null,
    enImages(o, c, cle, b.livrables),
    rangGestes(o, [
      ...(question ? repondreA(o, c, cle, question) : []),
      geste ? bouton(o, `${cle}-geste`, geste.mot, geste.faire, true) : null,
      bouton(o, `${cle}-ouvrir`, aller, mener(e, c, b), !question && !aRegler && 'borde'),
    ]),
  ])
}

const LISTE_MAX = 10
const LARGEUR_LISTE = 316 - 7 - 2 * 8 // la fiche, moins le point et les deux écarts

// Tout ce qui n'a pas tenu, chacun à un clic. Une seule de trop se montre : elle prend la place des mots qui l'annonceraient.
const ficheReste = (o: Outils, e: EtatBandeau, c: CommandesBandeau, autres: Branche[]) => {
  const montrees = autres.length > LISTE_MAX + 1 ? autres.slice(0, LISTE_MAX) : autres
  return feuille(o, `${autres.length} ${autres.length > 1 ? 'autres' : 'autre'}`, '', [
    empile(
      o,
      [
        ...montrees.map(b => {
          const etat = etatDe(b)
          const nom = auMot(b.nom, LARGEUR_LISTE - largeurDe(b.droite, LETTRE.point), LETTRE.corps)
          return zone(o, `reste-${b.cle}`, `${b.nom}, ${etat.mot}`, mener(e, c, b), rang(o, [point(o, etat.ton, etat.estCreux), souple(o, corps(o, nom)), fixe(o, legende(o, b.droite))], { hauteur: 22 }))
        }),
        autres.length > montrees.length ? legende(o, `et ${autres.length - montrees.length} de plus`) : null,
      ],
      2,
    ),
  ])
}

// --- Une ligne : son image, son nom, son dernier point, son état ---

type Rangee = { photos: string[]; icone: Icone; nom: Nom; point: string; etat: Etat; droite: string; colonne: number }

// L'état et son heure, au bout de la ligne, dans une colonne commune. Une police plus large l'agrandit au lieu de couper ses mots ;
// ce qui se lit sous un mot commence là où il commence.
const auBout = (o: Outils, px: number, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexShrink={0} minWidth={enColonnes(px)}>
      {contenu}
    </Box>
  )
}
const sousLeMot = (o: Outils, texte: string, hauteur: number) => rang(o, [legende(o, texte)], { hauteur, reste: { paddingLeft: enColonnes(RETRAIT_MOT) } })

const INTERLIGNE = 18 // des deux côtés, la seconde ligne tombe à la même hauteur
const rangeeDe = (o: Outils, { photos: [premiere, ...suite], icone, nom, point: dit, etat, droite, colonne }: Rangee, { hauteur, ecart, photo: { largeur: l, haut } }: Gabarit) => {
  const nomme = dire(o, nom.texte, { graisse: 'semibold', lignes: nom.lignes })
  return rang(
    o,
    [
      fixe(o, image(o, vignette(premiere ?? null, l, haut, icone, 6, etat.ton), '', l, haut)),
      souple(o, dit && nom.lignes === 1 ? pile(o, [nomme, rang(o, [souple(o, legende(o, dit))], { hauteur: INTERLIGNE })], 0) : nomme),
      suite.length > 0 ? rang(o, suite.map(source => fixe(o, image(o, vignette(source, PETITE.largeur, PETITE.haut, 'image', 5), '', PETITE.largeur, PETITE.haut))), { ecart: PETITE.entre, reste: { flexShrink: 0 } }) : null,
      auBout(o, colonne, pile(o, [enEtat(o, etat, '', INTERLIGNE), droite ? sousLeMot(o, droite, INTERLIGNE) : null], 0)),
    ],
    { ecart, hauteur: hauteur - 2 },
  )
}

const ligne = (o: Outils, e: EtatBandeau, c: CommandesBandeau, b: Branche, i: number, rangee: Rangee, g: Gabarit) =>
  avecFiche(o, `branche-${i}`, zone(o, b.cle, `${b.nom}, ${rangee.etat.mot}`, mener(e, c, b), rangeeDe(o, rangee, g), { marge: MARGE, reste: b.estIci ? MARQUEE : {} }), () => ficheBranche(o, e, c, b, `branche-${i}`))

const lePoint = (b: Branche) => b.point || (b.mene.genre === 'livrable' && b.mene.livrable.avis ? `${direNote(b.mene.livrable.avis.note)} sur 10` : '')
// Une demande qui porte le nom de la carte ne le redit pas : sa ligne dit l'étape où elle en est.
const enMots = (b: Branche, carte: string) => (b.mene.genre === 'demande' && b.nom === carte && b.dit?.mot === 'Étape' ? { nom: b.dit.texte, point: b.dit.mot } : { nom: b.nom, point: lePoint(b) })
const placeDuNom = (largeur: number, colonne: number, g: Gabarit) => largeur - colonne - g.photo.largeur - 2 * g.ecart

// La place donnée aux lignes, le nom écrit sur la carte d'où elles partent, et les mots qui partagent leur colonne du bout.
type Cadre = { place: number; largeur: number; petites: number; gabarit: Gabarit; carte: string; memeColonne: string[] }

// Ce que chaque ligne montre en entier : ses images d'abord, puis des mots coupés là où l'on respire.
const rangeesDe = (o: Outils, e: EtatBandeau, branches: Branche[], colonne: number, { largeur, petites, gabarit: g, carte }: Cadre): Rangee[] => {
  const photos = branches.map(b => photosDe(o, e, b.livrables, g.photo.taille).slice(0, 1 + petites))
  const places = photos.map(p => placeDuNom(largeur, colonne, g) - (p.length > 1 ? (p.length - 1) * (PETITE.largeur + PETITE.entre) - PETITE.entre + g.ecart : 0))
  const mots = branches.map(b => enMots(b, carte))
  const noms = nomsCourts(mots.map(({ nom }, i) => ({ nom, place: places[i]! })), carte)
  return branches.map((b, i) => ({ photos: photos[i]!, icone: iconeDeLaBranche(b), nom: noms[i]!, point: phraseQuiTient(mots[i]!.point, places[i]!, LETTRE.point), etat: etatDe(b), droite: b.droite, colonne }))
}

// --- La colonne de droite et ses traits ---

export type Pousse = { lignes: JSX.Element; haut: number; bouts: Bout[]; colonne: number }

const pousser = (o: Outils, e: EtatBandeau, c: CommandesBandeau, branches: Branche[], cadre: Cadre): Pousse => {
  const g = cadre.gabarit
  const n = combienTiennent(branches.length, cadre.place, g)
  const [montrees, autres] = [branches.slice(0, n), branches.slice(n)]
  const colonne = colonneDe([...cadre.memeColonne, ...montrees.flatMap(b => [etatDe(b).mot, b.droite])])
  const rangees = rangeesDe(o, e, montrees, colonne, cadre)
  const reste = `+ ${autres.length} ${autres.length > 1 ? 'autres' : 'autre'}`
  return {
    lignes: empile(
      o,
      [
        ...montrees.map((b, i) => ligne(o, e, c, b, i, rangees[i]!, g)),
        autres.length > 0 ? avecFiche(o, 'reste', rang(o, [legende(o, reste)], { hauteur: HAUT_RESTE, reste: { paddingLeft: enColonnes(DEBORD) } }), () => ficheReste(o, e, c, autres)) : null,
      ],
      g.entre,
    ),
    haut: hauteurDe(n, autres.length > 0, g),
    bouts: boutsDe(montrees.map((b, i) => ({ etat: rangees[i]!.etat, arret: b.estIci ? DEBORD : 0 })), autres.length > 0, g),
    colonne,
  }
}

// Rien n'est parti d'elle : le trait le dit en un mot.
const rien = (o: Outils, texte: string, memeColonne: string[] = []): Pousse => ({
  lignes: rang(o, [legende(o, texte)], { hauteur: 20, reste: { paddingLeft: enColonnes(DEBORD) } }),
  haut: 20,
  bouts: [{ y: 10, ton: null, arret: AVANT_UN_MOT }],
  colonne: colonneDe(memeColonne),
})

// Le fond d'une ligne déborde de 7 pixels à gauche, pour que son image touche son trait. À droite aussi quand rien d'autre n'a de
// bord : ses mots finissent alors au bord de la vue. Une carte marquée parmi les lignes y pose le sien, et tout s'aligne dedans.
const debordante = (o: Outils, contenu: JSX.Element, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0} minWidth={0} marginLeft={-enColonnes(DEBORD)} {...reste}>
      {contenu}
    </Box>
  )
}

export const TRAIT_SIMPLE: Bout[] = [{ y: 12, ton: null, arret: 0 }]

export const enCoudes = (o: Outils, gauche: (JSX.Element | null)[], { lignes, haut, bouts }: Pousse, gouttiere: number, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  return (
    <Box key="arbre" flexDirection="row" alignItems="center">
      {gauche.filter(Boolean)}
      {fixe(o, image(o, traitsDeCote(gouttiere, haut, bouts), '', gouttiere, haut))}
      {debordante(o, lignes, reste)}
    </Box>
  )
}

// --- D'où elle vient ---

type Depart = { app: string | null; titre: string; noeud: Noeud | null; livrables: Livrable[] }
const quandDe = (o: Outils, depart: Depart | null) => court(depart?.noeud?.vu ?? 0, o.maintenant)

const departDe = (o: Outils, e: EtatBandeau): Depart | null => {
  const origine = origineDe(e.vue.estSuivie ? null : e.vue.tete, e.famille, o.app)
  if (!origine) return null
  const noeud = noeudDe(e.famille, origine.app)
  return { ...origine, noeud, livrables: livrablesDe(noeud?.demandes ?? (origine.app ? e.vue.ouvertes.filter(d => d.app === origine.app) : [])) }
}

// La discussion d'où tout vient, et ses autres enfants : celle-ci y est marquée, dans l'état que dit sa carte.
const ficheOrigine = (o: Outils, c: CommandesBandeau, { app, titre: nom, noeud, livrables }: Depart, dIci: Etat) => {
  const nees = noeud?.enfants.filter(n => n.etat !== 'archivee' || n.estIci) ?? []
  const etatDUne = (n: Noeud) => (n.estIci ? dIci : ETATS[n.etat])
  return feuille(o, nom, ['Origine', noeud?.vu ? ilYa(noeud.vu, o.maintenant) : ''].filter(Boolean).join(' · '), [
    noeud?.rapport ? reponseA(o, 'Obtenu', corps(o, abreger(noeud.rapport, 200), 3)) : null,
    nees.length > 1
      ? pile(o, nees.slice(0, 6).map(n => ligneDite(o, { photo: point(o, etatDUne(n).ton, etatDUne(n).estCreux), texte: nomNet(n.titre), droite: n.estIci ? 'Ici' : court(n.vu, o.maintenant) })), 4)
      : null,
    enImages(o, c, 'origine', livrables),
    app ? rangGestes(o, [bouton(o, 'origine-ouvrir', 'Ouvrir', () => c.aller(app, nom), 'borde')]) : null,
  ])
}

// Le trait qui part d'elle touche le milieu de son image : autant de place au-dessus de l'image qu'au-dessous.
const carteOrigine = (o: Outils, e: EtatBandeau, c: CommandesBandeau, depart: Depart, dIci: Etat) => {
  const { app, titre: nom } = depart
  const quand = quandDe(o, depart)
  const [photo] = photosDe(o, e, depart.livrables, 'vignette')
  const contenu = empile(
    o,
    [
      rang(o, [souple(o, legende(o, 'Origine')), quand ? fixe(o, legende(o, quand)) : null], { hauteur: 20 }),
      image(o, vignette(photo ?? null, COLONNE.origine, 84, 'discussions', 8, depart.noeud ? ETATS[depart.noeud.etat].ton : 'calme'), '', COLONNE.origine, 84),
      rang(o, [souple(o, dire(o, nomEnDeux(nom, COLONNE.origine, LETTRE.nom), { lignes: 2 }))], { hauteur: 40, aligne: 'flex-start' }),
    ],
    4,
    { paddingTop: enEcart(20) },
  )
  // Son fond de survol déborde de chaque côté, comme celui des lignes ; l'image, elle, ne bouge pas.
  const deborde = app ? DEBORD : 0
  return avecFiche(o, 'zone-origine', app ? zone(o, 'arbre-origine', `Origine : ${nom}`, () => c.aller(app, nom), contenu, { marge: MARGE }) : contenu, () => ficheOrigine(o, c, depart, dIci), {
    width: enColonnes(COLONNE.origine + 2 * deborde),
    marginLeft: -enColonnes(deborde),
    marginRight: -enColonnes(deborde),
    flexShrink: 0,
  })
}

// --- Celle-ci : la seule carte marquée ---

const avanceeDIci = (e: EtatBandeau) => {
  const d = e.vue.estSuivie ? null : e.vue.tete
  return d && pourcent(d) < 100 ? `${pourcent(d)} %` : ''
}

const ficheIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau, etat: Etat, livrables: Livrable[]) => {
  const dit = ditDIci(e)
  return feuille(o, nomDIci(e), [etat.mot, avanceeDIci(e)].filter(Boolean).join(' · '), [dit && reponseA(o, dit.mot, corps(o, abreger(dit.texte, 200), 4)), enImages(o, c, 'ici', livrables)])
}

const carteIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau, etat: Etat) => {
  const { Box } = o.el
  const livrables = livrablesDIciSeuls(e)
  const [photo] = photosDe(o, e, livrables, 'vignette')
  const [l, haut] = [COLONNE.ici - 18, 92]
  const nom = nomDIci(e)
  return avecFiche(
    o,
    'zone-arbre-ici',
    cliquable(
      o,
      'arbre-ici',
      `Ici : ${nom}, ${etat.mot}`,
      () => c.voir('retour'),
      <Box
        key="arbre-ici-fond"
        flexDirection="column"
        rowGap={enEcart(8)}
        borderStyle="round"
        {...MARQUEE}
        padding={0}
        paddingX={enColonnes(8)}
        paddingY={enEcart(8)}
      >
        {image(o, vignette(photo ?? null, l, haut, 'discussions', 6, etat.ton), '', l, haut)}
        {pile(o, [nomDeCarte(o, nomEnDeux(nom, l, LETTRE.titre)), enEtat(o, etat, avanceeDIci(e))], 0)}
      </Box>,
    ),
    () => ficheIci(o, e, c, etat, livrables),
    { width: enColonnes(COLONNE.ici), flexShrink: 0 },
  )
}

const ligneIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau, etat: Etat, colonne: number) => {
  const livrables = livrablesDIciSeuls(e)
  const nom = nomDIci(e)
  const texte = nomCourt(nom, placeDuNom(largeurUtile(o) - 2 * DEBORD, colonne, PETITES))
  const rangee: Rangee = { photos: photosDe(o, e, livrables, 'timbre').slice(0, 1), icone: 'discussions', nom: { texte, lignes: 1 }, point: '', etat, droite: avanceeDIci(e), colonne }
  return avecFiche(o, 'zone-arbre-ici', zone(o, 'arbre-ici', `Ici : ${nom}, ${etat.mot}`, () => c.voir('retour'), rangeeDe(o, rangee, PETITES), { marge: MARGE, reste: MARQUEE }), () => ficheIci(o, e, c, etat, livrables))
}

// --- « Nouvelle discussion ? » : seulement quand c'est vrai ---

const proposer = (o: Outils, c: CommandesBandeau, { demande, part }: NonNullable<ReturnType<typeof aRepartir>>, dessus: number) => {
  const faire = () => c.nouvelle(repriseDe(demande).texte)
  return rangGestes(
    o,
    [
      avecFiche(
        o,
        'zone-nouvelle',
        jeton(o, 'arbre-nouvelle', `Nouvelle discussion pour ${demande.titre}`, { nom: 'idee', ton: 'autre', mot: 'Nouvelle discussion ?', sujet: demande.titre }, faire),
        () =>
          feuille(o, 'Nouvelle discussion ?', 'Le texte est prêt, tu relis, tu envoies', [
            reponseA(o, 'Celle-ci', corps(o, `${direPart(part)} de ta semaine déjà`)),
            reponseA(o, 'Une neuve', corps(o, 'Coûte moins, repart au net')),
            reponseA(o, 'Pour', corps(o, demande.titre, 3)),
            rangGestes(o, [bouton(o, 'nouvelle-ouvrir', 'Ouvrir', faire, 'borde')]),
          ]),
        { ...EN_GESTE, flexShrink: 1, minWidth: 0 },
      ),
    ],
    8,
    { key: 'nouvelle', marginTop: enEcart(dessus) },
  )
}

// --- La portée « Ici » ---

// La place qui reste à l'arbre sous les rangées du haut et au-dessus de celles du bas.
export const place = (o: Outils, rangees: (number | null)[]) => {
  const [toute, entre] = estEtroit(o) ? [PLACE.etroit, ENTRE.etroit] : [PLACE.large, ENTRE.large]
  return rangees.reduce<number>((reste, x) => (x === null ? reste : reste - x - entre), toute)
}

const HAUT_GESTES = 28
const AIR_NEUVE = 12 // sous l'arbre, assez pour que la proposition ne se lise pas comme une ligne de plus
export const HAUT_CONFIRME = 34 // ce qu'un clic vient de faire, posé par le bandeau au-dessus de la vue
const TRONC = 8 // en étroit, le tronc descend sous l'icône de l'origine
const RETRAIT = 16

export const deHautEnBas = (o: Outils, tete: (JSX.Element | null)[], { lignes, haut, bouts }: Pousse, reste: Record<string, unknown> = {}) => {
  const { Box } = o.el
  const { entre } = PETITES
  const l = RETRAIT + DEBORD
  return (
    <Box key="arbre" flexDirection="column" {...reste}>
      {tete.filter(Boolean)}
      <Box flexDirection="row" alignItems="flex-start">
        {fixe(o, image(o, traitsDEnHaut(TRONC, l, haut + entre, bouts.map(b => ({ ...b, y: b.y + entre }))), '', l, haut + entre))}
        {debordante(o, lignes, { marginTop: enEcart(entre) })}
      </Box>
    </Box>
  )
}

const HAUT_ORIGINE = 24
const ligneOrigine = (o: Outils, c: CommandesBandeau, depart: Depart, dIci: Etat, colonne: number) => {
  const { app, titre: nom } = depart
  const contenu = rang(
    o,
    [
      trace(o, 'origine', null, 14),
      souple(o, dire(o, nomCourt(nom, largeurUtile(o) - DEBORD - colonne - 14 - 2 * 8), { couleur: 'inactive' })),
      auBout(o, colonne, sousLeMot(o, quandDe(o, depart), 20)),
    ],
    { hauteur: HAUT_ORIGINE - 2 },
  )
  return avecFiche(o, 'zone-origine', app ? zone(o, 'arbre-origine', `Origine : ${nom}`, () => c.aller(app, nom), contenu, { marge: MARGE }) : contenu, () => ficheOrigine(o, c, depart, dIci), {
    marginBottom: enEcart(PETITES.entre),
    ...(app ? { marginLeft: -enColonnes(MARGE) } : { marginLeft: enColonnes(1), marginRight: enColonnes(DEBORD) }),
  })
}

const laDiscussion = (o: Outils, e: EtatBandeau, c: CommandesBandeau): (JSX.Element | null)[] => {
  const decisions: Decision[] = decisionsDe(e, o.maintenant)
  // Ce qu'un clic vient de faire prend la place de la décision, le temps d'être lu.
  const enHaut = e.confirmation ? null : (decisions[0] ?? null)
  const estSerre = estEtroit(o)
  const neuve = estSerre && enHaut ? null : aRepartir(e)
  const depart = departDe(o, e)
  const etat = etatDeCelleCi(e, decisions)
  const carte = nomDIci(e)
  const branches = branchesDIci(e, decisions, enHaut, o.maintenant)
  const dessus = AIR_NEUVE - (estSerre ? ENTRE.etroit : ENTRE.large) // le bandeau a déjà mis sa part
  const dite = enHaut && decisionEnHaut(o, c, decisions, e.reglages.blocs.images)
  const libre = place(o, [dite && dite.hauteur, e.confirmation && HAUT_CONFIRME, neuve && HAUT_GESTES + dessus])
  const enTete = dite ? dite.dessin : null
  const proposition = neuve ? proposer(o, c, neuve, dessus) : null
  if (estSerre || (depart && largeurUtile(o) < PLACE_A_TROIS)) {
    const air = enHaut ? PETITES.entre : 0 // la décision se détache de l'arbre
    const haut = libre - air - (depart ? HAUT_ORIGINE + PETITES.entre : 0) - PETITES.hauteur - PETITES.entre
    const memeColonne = [etat.mot, avanceeDIci(e), quandDe(o, depart)]
    const pousse = branches.length > 0 ? pousser(o, e, c, branches, { place: haut, largeur: largeurUtile(o) - RETRAIT - 2 * DEBORD, petites: 0, gabarit: PETITES, carte, memeColonne }) : rien(o, 'Rien encore', memeColonne)
    return [enTete, deHautEnBas(o, [depart && ligneOrigine(o, c, depart, etat, pousse.colonne), ligneIci(o, e, c, etat, pousse.colonne)], pousse, air ? { marginTop: enEcart(air) } : {}), proposition]
  }
  const largeur = largeurUtile(o) - COLONNE.ici - GOUTTIERE - (depart ? COLONNE.origine + GOUTTIERE : 0)
  const pousse = branches.length > 0 ? pousser(o, e, c, branches, { place: libre, largeur, petites: depart ? 0 : 3, gabarit: GRANDES, carte, memeColonne: [] }) : rien(o, 'Rien encore')
  const gauche = [depart && carteOrigine(o, e, c, depart, etat), depart && fixe(o, image(o, traitsDeCote(GOUTTIERE, 24, TRAIT_SIMPLE), '', GOUTTIERE, 24)), carteIci(o, e, c, etat)]
  return [enTete, enCoudes(o, gauche, pousse, GOUTTIERE, { marginRight: -enColonnes(DEBORD) }), proposition]
}

// --- La portée « Projet » ---

const leProjet = (o: Outils, e: EtatBandeau, c: CommandesBandeau): (JSX.Element | null)[] => {
  const { dossier, estDossierConnu } = e.vue
  const nom = estDossierConnu ? dossier.nom : 'Projet ?'
  const branches = branchesDuProjet(e, o.app, { nom: nomDIci(e), etat: etatDeCelleCi(e, decisionsDe(e, o.maintenant)) })
  const libre = place(o, [e.confirmation && HAUT_CONFIRME])
  const barre = barreContinue(o, dossier.pct, dossier.pct >= 100 ? 'success' : 'suggestion')
  const compte = legende(o, `${dossier.enCours} en cours`)
  if (estEtroit(o)) {
    const pousse = branches.length > 0 ? pousser(o, e, c, branches, { place: libre - HAUT_ORIGINE - PETITES.entre, largeur: largeurUtile(o) - RETRAIT - 2 * DEBORD, petites: 0, gabarit: PETITES, carte: nom, memeColonne: [] }) : rien(o, 'Rien en cours')
    const tete = rang(o, [fixe(o, dire(o, nom, { graisse: 'semibold' })), souple(o, rang(o, [barre], { hauteur: 6 })), fixe(o, compte)], { hauteur: HAUT_ORIGINE, reste: { paddingRight: enColonnes(DEBORD) } })
    return [deHautEnBas(o, [tete], pousse)]
  }
  const carte = large(o, COLONNE.projet, empile(o, [nomDeCarte(o, nom, 1), rang(o, [barre], { hauteur: 6 }), rang(o, [compte], { hauteur: 20 })], 8))
  const gouttiere = GOUTTIERE + DEBORD // la carte d'ici est l'une des lignes : son trait s'arrête à son bord
  const pousse = branches.length > 0 ? pousser(o, e, c, branches, { place: libre, largeur: largeurUtile(o) - COLONNE.projet - gouttiere - DEBORD, petites: 3, gabarit: GRANDES, carte: nom, memeColonne: [] }) : rien(o, 'Rien en cours')
  return [enCoudes(o, [carte], pousse, gouttiere)]
}

// Un arbre a besoin de liens : une discussion d'où l'on vient, ou qui est née ici, une demande à séparer, ou deux branches au moins.
export const aDesLiens = (o: Outils, e: EtatBandeau, estProjet: boolean) =>
  estProjet
    ? e.vue.ouvertes.length > 0 && (e.vue.estDossierConnu || e.reglages.portee === 'tous')
    : enfantsDIci(e.famille).length > 0 || departDe(o, e) !== null || aRepartir(e) !== null || branchesDIci(e, [], null, o.maintenant).length > 1

export const discussions = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees =>
  (estProjet ? leProjet(o, e, c) : laDiscussion(o, e, c)).filter((x): x is JSX.Element => x !== null)
