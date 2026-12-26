// « Projets » : tout ce qui se construit, en images, à chercher et à filtrer ; ou demande par demande.
import type { Demande } from '../../types'
import { GRIS, bouton, dire, fixe, puce, signe } from './briques'
import type { Outils } from './briques'
import { LARGE, blocDemande, enDeux, largeurDe, lien, mur, pile, placesPour, rangsProjets, repli, rien, titre } from './poste-pieces'
import type { CommandesPoste, Contenu, EtatPoste } from './poste-pieces'
import { enRang, rangDemande } from './rangees'
import {
  avanceesDe,
  compterEtats,
  correspond,
  correspondDemande,
  direCompte,
  estArretee,
  estFini,
  estFinie,
  estOuverte,
  estRefuse,
  familleDe,
  familleDuProjet,
  famillesDe,
  nomFamille,
  pourcent,
  tousLesProjets,
} from './regle'
import type { Avancee } from './regle'

const PAR_PAGE = 18
const DEMANDES_PAR_PAGE = 12
const LETTRES_MIN = 2

const cherche = (e: EtatPoste) => (e.poste.recherche.trim().length >= LETTRES_MIN ? e.poste.recherche.trim() : '')

// --- Chercher et filtrer ---

const champ = (o: Outils, e: EtatPoste, c: CommandesPoste) => {
  const Input = 'Input' in o.el ? o.el.Input : null
  if (!Input) return null
  return (
    <Input
      key={`recherche-${e.poste.essai}`}
      placeholder="Chercher un projet, un client, un film"
      submitLabel="Chercher"
      {...(e.poste.initiale ? { value: e.poste.initiale } : {})}
      onInput={(texte: string) => c.chercher(texte)}
      onSubmit={(texte: string) => c.chercher(texte)}
    />
  )
}

const pastilles = (o: Outils, contenu: Contenu) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" flexWrap="wrap" columnGap={0.3} rowGap={0.3} alignItems="center">
      {contenu}
    </Box>
  )
}

const filtres = (o: Outils, e: EtatPoste, c: CommandesPoste, projets: Avancee[]): Contenu => {
  const { poste } = e
  const enMots = largeurDe(o) >= 700
  const familles = famillesDe(e.demandes)
  const comptes = compterEtats(projets.map(a => a.projet))
  const dossiers = pastilles(o, [
      puce(o, 'dossier-tous', 'Tous les dossiers', poste.dossier === null, () => c.choisirDossier(null), [dire(o, 'Tous', poste.dossier === null ? { graisse: 'semibold' } : { couleur: GRIS })]),
      ...familles.map(cle =>
        puce(o, `dossier-${cle}`, nomFamille(cle), poste.dossier === cle, () => c.choisirDossier(poste.dossier === cle ? null : cle), [
          dire(o, nomFamille(cle), poste.dossier === cle ? { graisse: 'semibold' } : { couleur: GRIS }),
        ]),
      ),
    ])
  const etats =
    !poste.parDemande && comptes.length > 1
      ? pastilles(
          o,
          comptes.map(({ etat, n }) =>
            puce(o, `etat-${etat}`, direCompte(etat, n), poste.filtre === etat, () => c.filtrer(poste.filtre === etat ? null : etat), [
              signe(o, etat, 9),
              dire(o, enMots || poste.filtre === etat ? direCompte(etat, n) : String(n), poste.filtre === etat ? { graisse: 'semibold' } : { couleur: GRIS }),
            ]),
          ),
        )
      : null
  return largeurDe(o) >= LARGE ? [enEcart(o, [dossiers], [etats])] : [dossiers, etats]
}

// Ce qui se lit à gauche, ce qui se règle à droite.
const enEcart = (o: Outils, gauche: Contenu, droite: Contenu) => {
  const { Box } = o.el
  return enRang(o, [...gauche, <Box flexGrow={1} />, ...droite], 0.3)
}

// Où en est une famille, d'un coup d'œil : un signe et un nombre par état.
const bilan = (o: Outils, projets: Avancee[]) =>
  enRang(
    o,
    compterEtats(projets.map(a => a.projet)).map(({ etat, n }) =>
      fixe(o, enRang(o, [signe(o, etat, 9), dire(o, largeurDe(o) >= 700 ? direCompte(etat, n) : String(n), { couleur: GRIS })], 0.6)),
    ),
    1.4,
  )

const pages = (o: Outils, c: CommandesPoste, page: number, n: number) => {
  const { Box } = o.el
  if (n < 2) return null
  return enRang(
    o,
    [
      <Box flexGrow={1} />,
      bouton(o, 'page-avant', '←', () => c.tourner(Math.max(0, page - 1))),
      fixe(o, dire(o, `${page + 1} sur ${n}`, { couleur: GRIS })),
      bouton(o, 'page-apres', '→', () => c.tourner(Math.min(n - 1, page + 1))),
      <Box flexGrow={1} />,
    ],
    0.6,
    28,
  )
}

// --- En images : par dossier, ou une seule galerie quand un filtre est posé ---

const SANS_IMAGE_MAX = 4

const parFamille = (o: Outils, c: CommandesPoste, vivantes: Demande[]): Contenu => {
  const places = placesPour(largeurDe(o))
  return famillesDe(vivantes).flatMap(cle => {
    const estDici = (a: Avancee) => familleDuProjet(a) === cle
    const projets = tousLesProjets(vivantes).filter(estDici)
    if (projets.length === 0) return []
    const enImages = avanceesDe(vivantes, estDici).slice(0, places * 2)
    const sansImage = projets.filter(a => !a.projet.apercu && !estFini(a.projet) && !estRefuse(a.projet)).slice(0, SANS_IMAGE_MAX)
    return [
      pile(o, [
        titre(o, nomFamille(cle), bilan(o, projets), lien(o, `famille-${cle}`, `Tout voir (${projets.length})`, () => c.choisirDossier(cle))),
        enImages.length > 0 && pile(o, mur(o, c, `mur-${cle}`, enImages, places), 1.2),
        sansImage.length > 0 && rangsProjets(o, c, `ligne-${cle}`, sansImage),
      ]),
    ]
  })
}

const galerie = (o: Outils, e: EtatPoste, c: CommandesPoste, trouves: Avancee[]): Contenu => {
  const ranges = [...trouves.filter(a => a.projet.apercu), ...trouves.filter(a => !a.projet.apercu)]
  const n = Math.max(1, Math.ceil(ranges.length / PAR_PAGE))
  const page = Math.min(e.poste.page, n - 1)
  const montres = ranges.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE)
  const enImages = montres.filter(a => a.projet.apercu)
  const enLignes = montres.filter(a => !a.projet.apercu)
  return [
    dire(o, `${ranges.length} ${ranges.length > 1 ? 'sous-projets' : 'sous-projet'}`, { couleur: GRIS }),
    enImages.length > 0 && pile(o, mur(o, c, 'galerie', enImages, placesPour(largeurDe(o))), 1.2),
    enLignes.length > 0 && rangsProjets(o, c, 'galerie-ligne', enLignes, e.poste.dossier === null),
    pages(o, c, page, n),
  ]
}

// --- Demande par demande ---

const FINIES_MAX = 30
const parDate = (a: Demande, b: Demande) => (b.maj ?? '').localeCompare(a.maj ?? '')

const parDemande = (o: Outils, e: EtatPoste, c: CommandesPoste, trouvees: Demande[]): Contenu => {
  const estRecherche = cherche(e) !== ''
  const ouvertes = trouvees.filter(estOuverte).sort((a, b) => pourcent(b) - pourcent(a))
  const n = Math.max(1, Math.ceil(ouvertes.length / DEMANDES_PAR_PAGE))
  const page = Math.min(e.poste.page, n - 1)
  const montrees = ouvertes.slice(page * DEMANDES_PAR_PAGE, (page + 1) * DEMANDES_PAR_PAGE)
  // Une seule trouvée : son détail s'ouvre tout seul.
  const blocs = (x: Outils, garder: (i: number) => boolean = () => true) =>
    montrees.map((d, i) => (garder(i) ? blocDemande(x, e, c, `demande-${i}`, d, trouvees.length === 1) : null)).filter(b => b !== null)
  const rangees = (cle: string, liste: Demande[]) => () => [
    ...(trouvees.length === 1
      ? liste.map((d, i) => blocDemande(o, e, c, `${cle}-${i}`, d, true))
      : [pile(o, liste.slice(0, FINIES_MAX).map((d, i) => rangDemande(o, c, `${cle}-${i}`, d, () => c.montrer({ parDemande: true, recherche: d.titre }))), 0.4)]),
    liste.length > FINIES_MAX && rien(o, `et ${liste.length - FINIES_MAX} de plus : la recherche les retrouve`),
  ]
  const finies = trouvees.filter(estFinie).sort(parDate)
  const arretees = trouvees.filter(estArretee).sort(parDate)
  return [
    dire(o, `${ouvertes.length} en cours`, { couleur: GRIS }),
    largeurDe(o) >= LARGE && montrees.length > 1
      ? enDeux(o, 50, g => blocs(g, i => i % 2 === 0), d => blocs(d, i => i % 2 === 1), 1.2)
      : montrees.length > 0 && pile(o, blocs(o), 1.2),
    pages(o, c, page, n),
    finies.length + arretees.length > 0 &&
      pile(
        o,
        [
          repli(o, e, c, 'finies', 'Demandes finies', finies.length, rangees('finie', finies), estRecherche),
          repli(o, e, c, 'arretees', 'Demandes arrêtées', arretees.length, rangees('arretee', arretees), estRecherche),
        ],
        0,
      ),
  ]
}

// --- La page ---

export const pageProjets = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const { poste } = e
  const recherche = cherche(e)
  const duDossier = poste.dossier === null ? e.demandes : e.demandes.filter(d => familleDe(d) === poste.dossier)
  // Une demande arrêtée ne se montre que si on la cherche.
  const vivantes = recherche ? e.demandes : e.demandes.filter(d => !estArretee(d))
  const projets = tousLesProjets(vivantes).filter(a => (poste.dossier === null || familleDuProjet(a) === poste.dossier) && (!recherche || correspond(a, recherche)))
  const trouvees = duDossier.filter(d => !recherche || correspondDemande(d, recherche))
  const trouves = poste.filtre === null ? projets : projets.filter(a => a.projet.etat === poste.filtre)
  const estVide = poste.parDemande ? trouvees.length === 0 : trouves.length === 0
  const vues = [
    puce(o, 'vue-images', 'En images', !poste.parDemande, () => c.ranger(false), [dire(o, 'En images', poste.parDemande ? { couleur: GRIS } : { graisse: 'semibold' })]),
    puce(o, 'vue-demandes', 'Par demande', poste.parDemande, () => c.ranger(true), [dire(o, 'Par demande', poste.parDemande ? { graisse: 'semibold' } : { couleur: GRIS })]),
  ]
  const effacer = recherche !== '' && bouton(o, 'effacer', 'Effacer la recherche', () => c.effacer())
  const tete = largeurDe(o) >= LARGE ? [enEcart(o, [champ(o, e, c), effacer], vues)] : [champ(o, e, c), enEcart(o, vues, [effacer])]
  return [
    pile(o, [...tete, ...filtres(o, e, c, projets)], 0.8),
    ...(estVide
      ? [rien(o, recherche ? `Rien trouvé pour « ${recherche} ».` : 'Rien ici pour le moment.')]
      : poste.parDemande
        ? [pile(o, parDemande(o, e, c, trouvees), 1.2)]
        : poste.dossier === null && poste.filtre === null && !recherche
          ? [pile(o, parFamille(o, c, vivantes), 2)]
          : [pile(o, galerie(o, e, c, trouves), 1.2)]),
  ]
}
