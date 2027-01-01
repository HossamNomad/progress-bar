// « Réglages » : la vue de départ, ce dont la barre parle, combien elle en dit, ce qu'elle montre. Un clic s'applique tout de suite.
import type { Bloc, Demande, Disposition, Fond, Niveau, Portee } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { GRIS, LARGEUR_FICHE, avecFiche, dire, souple } from './briques'
import type { Outils } from './briques'
import { VUES } from './entete'
import type { Icone } from './icones'
import { corps, enColonnes, feuille, large, legende, pile, rang, rangGestes, trace, zone } from './lignes'
import { ENTRE_SEGMENTS, bulle, entetePanneau, jetonMot, motChoisi, segment, tenir } from './panneaux'
import { estOuverte, nomDossier, projetsConnus } from './regle'
import { estEtroit } from './tableau'

type Choix = { cle: string; nom: string; estBref?: boolean; icone?: Icone | null; estChoisi: boolean; label?: string; effet: string; suite?: JSX.Element | null; presser: () => unknown }

const GAUCHE = 120
const GAUCHE_SERREE = 72
const HAUT_LIGNE = 32
const SUIVIS_MAX = 6

const choixDe = (o: Outils, x: Choix) => {
  const { suite } = x
  const mot = segment(o, x.cle, x.label ?? x.nom, x.estChoisi, x.presser, [x.icone ? trace(o, x.icone, x.estChoisi ? null : 'calme') : null, x.estBref ? null : motChoisi(o, x.nom, x.estChoisi)])
  return suite ? avecFiche(o, `zone-${x.cle}`, mot, () => feuille(o, x.effet, '', [suite]), { flexShrink: 0 }) : bulle(o, `zone-${x.cle}`, mot, x.effet)
}

const ligneDe = (o: Outils, nom: string, choix: Choix[]) => rang(o, [large(o, estEtroit(o) ? GAUCHE_SERREE : GAUCHE, dire(o, nom, { couleur: GRIS })), ...choix.map(x => choixDe(o, x))], { ecart: ENTRE_SEGMENTS, hauteur: HAUT_LIGNE })

// --- Ce qui se choisit au survol : quel projet, quel travail ---

const PLACE_DU_NOM = LARGEUR_FICHE - 40 // sans les marges ni la coche
const parmi = (o: Outils, intro: string, choix: { cle: string; nom: string; estChoisi: boolean; presser: () => unknown }[]) =>
  pile(
    o,
    [legende(o, intro), pile(o, choix.map(x => zone(o, x.cle, x.nom, x.presser, rang(o, [souple(o, corps(o, tenir(x.nom, PLACE_DU_NOM, 13))), x.estChoisi && trace(o, 'fait')], { hauteur: 26 }), { marge: 6 })), 0, { marginLeft: enColonnes(-7), marginRight: enColonnes(-7) })],
    4,
  )

const quelProjet = (o: Outils, { vue }: EtatBandeau, c: CommandesBandeau) =>
  parmi(o, 'Son projet', projetsConnus(vue.estDossierConnu ? vue.dossier.cle : null).map(cle => ({ cle: `projet-${cle}`, nom: nomDossier(cle), estChoisi: vue.estDossierConnu && vue.dossier.cle === cle, presser: () => c.regler({ dossier: cle }) })))

// Le travail montré d'abord : le plus récent d'ici, ou un autre, choisi une fois pour toutes.
const quelTravail = (o: Outils, { vue, reglages }: EtatBandeau, c: CommandesBandeau) => {
  const dIci = [...(vue.tete && !vue.estSuivie ? [vue.tete] : []), ...vue.autres].filter(estOuverte)
  const ailleurs = [...(vue.tete && vue.estSuivie ? [vue.tete] : []), ...(reglages.portee === 'conversation' ? [] : vue.ouvertes)]
  const possibles = [...new Set<Demande>([...dIci, ...ailleurs])].slice(0, SUIVIS_MAX)
  if (possibles.length === 0) return null
  const suivi = possibles.find(d => d.id === reglages.demande)
  return parmi(o, 'Montrer', [
    { cle: 'suivre-recent', nom: 'Le plus récent', estChoisi: !suivi, presser: () => c.suivre(null) },
    ...possibles.map(d => ({ cle: `suivre-${d.id}`, nom: d.titre, estChoisi: d === suivi, presser: () => c.suivre(d.id) })),
  ])
}

// --- Les rangées ---

const DEPARTS: Partial<Record<Disposition, string>> = {
  retour: 'Où en est cette discussion',
  liste: 'Ce qui est fait, en cours et à faire, à côté des aperçus',
  kanban: 'Chaque création dans la colonne de son état',
  galerie: 'Tout ce qui a été créé, en grand',
  carte: "D'où elle vient, ce qu'elle a fait naître",
  equipe: "Les agents lancés, leur mission, ce qu'ils ont rendu",
}
const PORTEES: [Portee, string, string][] = [
  ['conversation', 'Discussion', 'Cette discussion, et elle seule'],
  ['projet', 'Projet', 'Cette discussion, et son projet'],
  ['tous', 'Tout', 'Tous tes projets'],
]
const TAILLES: [Niveau, string, string][] = [
  ['detail', 'Détaillée', 'Toute la discussion : étapes, aperçus, décisions, contexte'],
  ['tout', 'Normale', 'La vue entière, à hauteur fixe'],
  ['essentiel', "L'essentiel", 'Ce que tu dois décider, puis le dernier résultat'],
  ['ligne', 'Une ligne', "Une seule ligne, qui s'ouvre d'un clic"],
]
const MONTRES: [Bloc, string, string][] = [
  ['images', 'Images', 'Les créations en images ; sinon, leurs noms'],
  ['etapes', 'Étapes', 'Le chemin, du départ au but'],
  ['atoi', 'À toi', "Ce qui attend ta réponse, dans l'en-tête"],
]
const NOMS: [boolean, string, string][] = [
  [true, 'Automatiques', 'Le nom de la discussion suit le travail'],
  [false, 'Fixes', 'Il reste tel que tu le choisis'],
]
const FONDS: [Fond, string, string][] = [
  ['transparent', 'Transparent', 'La discussion se devine derrière le haut de la barre'],
  ['plein', 'Plein', "La barre s'arrête net"],
]
const enMinuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
// Une ancienne vue se lit comme le tableau.
const departDe = (d: Disposition) => (d === 'parcours' ? 'retour' : d)

export const reglagesIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const { reglages: r } = e
  const serre = estEtroit(o)
  const suites: Partial<Record<Portee, JSX.Element | null>> = { conversation: quelTravail(o, e, c), projet: quelProjet(o, e, c) }
  return [
    entetePanneau(o, e, c, 'reglages'),
    pile(
      o,
      [
        ligneDe(o, 'Au départ', VUES.map(v => ({ cle: `disposition-${v.cle}`, nom: v.nom, icone: v.icone, estChoisi: departDe(r.disposition) === v.cle, estBref: serre && departDe(r.disposition) !== v.cle, effet: serre ? `${v.nom} : ${enMinuscule(DEPARTS[v.cle] ?? '')}` : (DEPARTS[v.cle] ?? v.nom), presser: () => c.regler({ disposition: v.cle }) }))),
        ligneDe(o, 'Portée', PORTEES.map(([p, nom, effet]) => ({ cle: `portee-${p}`, nom, estChoisi: r.portee === p, effet, suite: suites[p] ?? null, presser: () => c.regler({ portee: p }) }))),
        ligneDe(o, 'Taille', TAILLES.map(([n, nom, effet]) => ({ cle: `niveau-${n}`, nom, estChoisi: r.niveau === n, effet, presser: () => c.regler({ niveau: n }) }))),
        ligneDe(o, 'Montrer', MONTRES.map(([b, nom, effet]) => ({ cle: `bloc-${b}`, nom, icone: r.blocs[b] ? ('fait' as const) : null, estChoisi: r.blocs[b], label: `${r.blocs[b] ? 'Cacher' : 'Montrer'} : ${nom}`, effet, presser: () => c.regler({ blocs: { [b]: !r.blocs[b] } }) }))),
        ligneDe(o, 'Noms', NOMS.map(([noms, nom, effet]) => ({ cle: noms ? 'noms-oui' : 'noms-non', nom, estChoisi: r.noms === noms, effet, presser: () => c.regler({ noms }) }))),
        ligneDe(o, 'Fond', FONDS.map(([fond, nom, effet]) => ({ cle: `fond-${fond}`, nom, estChoisi: r.fond === fond, effet, presser: () => c.regler({ fond }) }))),
      ],
      0,
    ),
    rangGestes(o, [
      bulle(o, 'zone-partout', jetonMot(o, 'partout', 'Appliquer ces réglages partout', 'Appliquer partout', c.partout), 'Partout, sauf les discussions réglées à part'),
      e.estRegle && bulle(o, 'zone-depart', jetonMot(o, 'depart', "Revenir aux réglages d'origine", 'Comme au départ', c.depart), "Les réglages d'origine"),
    ]),
  ]
}
