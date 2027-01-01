// L'en-tête : cette discussion, son projet, ce qui attend la personne ; à droite, les vues qui ont quelque chose à montrer, et un menu pour le reste.
// La couleur n'y dit que deux choses : la part faite, et ce qui presse. Structure relevée sur Vercel et v0 : du texte, pas de pastilles.
import type { Demande, Disposition, Niveau } from '../../types'
import { courte } from './rangees'
import type { CommandesBandeau, EtatBandeau } from './bandeau'
import { AMBRE, BLEU, GRIS, SANS_BORD, avecFiche, barreParts, bouton, dire, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { tuile } from './dessin'
import { decisionsHorsListe, demandesDIci, enImage, livrablesDIci, origineDe } from './discussion'
import type { Decision, Livrable } from './discussion'
import { nomNet } from './familles'
import { direCout, direPart, direQuand, mesureDe, partDe, pesLourd } from './gps'
import type { Part } from './gps'
import { partHiggsfield } from './higgsfield'
import { COTE_PASTILLE, pastilleEtape, sorteDe } from './icones'
import type { Icone, Ton } from './icones'
import { LETTRE, largeurDe, motsQuiTiennent } from './lettres'
import { NEUTRE, boutonIcone, corps, direNote, empile, enColonnes, enEcart, etatDit, feuille, filet, iconeDe, legende, lienDit, ligneDite, pile, point, rang, retrecit, tonNote, trace, zone } from './lignes'
import { aLancer } from './missions'
import { accorder, direEcheance, doser, estArretee, estFinie, estUrgent, pourcent, pourcentProjet } from './regle'
import type { Onglet } from './regle'

export const HAUT_ENTETE = 24
const MARGE = 8 // autour du mot d'un onglet
const LARGEUR_MENU = 208
const LIGNES_SURVOLEES = 6
const DEBORDE = { marginLeft: enColonnes(-5), marginRight: enColonnes(-5) } // la marge et le bord d'une ligne à cliquer

const estEtroit = (o: Outils) => largeurUtile(o) < 560
const partIci = (o: Outils, e: EtatBandeau) => partDe(mesureDe(e.conso, o.maintenant), e.ids)

// Les façons de regarder : tout d'un coup d'œil, ce qui reste à faire, où chaque chose en est, ce qui a été créé, d'où cela vient.
export const VUES: { cle: Disposition; nom: string; icone: Icone }[] = [
  { cle: 'retour', nom: 'Tableau', icone: 'tableau' },
  { cle: 'liste', nom: 'Liste', icone: 'liste' },
  { cle: 'kanban', nom: 'Kanban', icone: 'kanban' },
  { cle: 'galerie', nom: 'Aperçus', icone: 'vitrine' },
  { cle: 'carte', nom: 'Discussions', icone: 'discussions' },
  { cle: 'equipe', nom: 'Équipe', icone: 'equipe' },
]

// Sans titre, une discussion porte ce qu'on y a demandé.
export const nomDIci = (e: EtatBandeau) => {
  if (e.vue.titre) return nomNet(e.vue.titre)
  return e.vue.tete?.titre ?? (courte((e.dit?.texte || e.reponse?.demande || '').split('\n')[0]!.trim(), 60) || 'Nouvelle discussion')
}

// --- La place de chacun : un morceau dit sa largeur, le nom de la discussion reçoit ce que les autres laissent ---

type Morceau = { large: number; dessin: JSX.Element }
type Pieces = (Morceau | false | null)[]
const GRAS = 1.05 // un mot en gras est un peu plus large
const BOUTON = 26 // une icône à cliquer, bords compris
const ENTRE = 4 // entre deux morceaux de la ligne
const DEDANS = 6 // entre deux pièces d'un onglet
const PRUDENCE = 0.97 // la largeur d'un mot est une estimation
const largeurDuMot = (texte: string, estGras = false) => largeurDe(texte, LETTRE.corps) * (estGras ? GRAS : 1)
const aLaSuite = (larges: number[], ecart: number) => larges.reduce((t, l) => t + l, 0) + Math.max(0, larges.length - 1) * ecart
const unMot = (o: Outils, texte: string, style: { couleur?: string; graisse?: 'medium' | 'semibold' } = {}): Morceau => ({ large: largeurDuMot(texte, Boolean(style.graisse)), dessin: fixe(o, dire(o, texte, style)) })
const nomDOnglet = (o: Outils, nom: string, estActif: boolean) => unMot(o, nom, estActif ? { graisse: 'semibold' } : { couleur: GRIS })

const largeDOnglet = (pieces: Pieces) => 2 * MARGE + 2 + aLaSuite(pieces.flatMap(p => (p ? [p.large] : [])), DEDANS)
const onglet = (o: Outils, cle: string, label: string, presser: () => unknown, pieces: Pieces) =>
  zone(o, cle, label, presser, rang(o, pieces.map(p => p && p.dessin), { ecart: DEDANS, hauteur: HAUT_ENTETE - 2 }), { marge: MARGE })

// --- Cette discussion : son nom, où elle en est ---

export const avancement = (o: Outils, d: Demande) => {
  if (estFinie(d)) return trace(o, 'fait', 'bien', 14)
  if (estArretee(d)) return fixe(o, dire(o, 'Arrêtée', { couleur: GRIS }))
  const pct = pourcent(d)
  return fixe(o, rang(o, [fixe(o, image(o, pastilleEtape('ici', pct), '', COTE_PASTILLE, COTE_PASTILLE)), dire(o, `${pct} %`, { graisse: 'medium', couleur: BLEU })], { ecart: 5 }))
}

const placeDAvancement = (d: Demande) => (estFinie(d) ? 14 : estArretee(d) ? largeurDuMot('Arrêtée') : COTE_PASTILLE + 5 + largeurDuMot(`${pourcent(d)} %`, true))

const imageDe = (o: Outils, d: Demande) => {
  const avecImage = enImage(d).find(p => o.photos.timbre(p.apercu))
  return image(o, tuile({ photo: avecImage ? o.photos.timbre(avecImage.apercu) : null, etat: estFinie(d) ? 'fait' : estArretee(d) ? 'refuse' : 'en-cours', pct: pourcent(d) }, 40, 25), '', 40, 25)
}

// Celle qui est déjà affichée ne mènerait nulle part : elle garde sa ligne, marquée, sans se cliquer.
const dejaLa = (o: Outils, cle: string, ligne: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box key={cle} flexDirection="column" borderStyle="round" borderColor={SANS_BORD} backgroundColor={NEUTRE.choisi} padding={0} paddingX={enColonnes(4)}>
      {ligne}
    </Box>
  )
}
const listeDe = (o: Outils, cle: string, demandes: Demande[], choisir: (d: Demande) => unknown, affichee: string | null) =>
  pile(
    o,
    [
      pile(o, demandes.slice(0, LIGNES_SURVOLEES).map((d, i) => {
        const ligne = rang(o, [fixe(o, imageDe(o, d)), souple(o, corps(o, d.titre)), avancement(o, d)], { hauteur: 32 })
        return d.id === affichee ? dejaLa(o, `${cle}-${i}-ici`, ligne) : zone(o, `${cle}-${i}`, d.titre, () => choisir(d), ligne, { marge: 4 })
      }), 2, DEBORDE),
      demandes.length > LIGNES_SURVOLEES && legende(o, `+ ${accorder(demandes.length - LIGNES_SURVOLEES, 'autre', 'autres')}`),
    ],
    2,
  )

const livrableListe = (o: Outils, livrables: Livrable[], c: CommandesBandeau) =>
  pile(
    o,
    livrables.slice(0, LIGNES_SURVOLEES).map(({ demande, projet, avis }, i) => {
      const etat = etatDit(projet)
      const photo = image(o, tuile({ photo: o.photos.timbre(projet.apercu), etat: projet.etat, pct: pourcentProjet(projet), sorte: sorteDe(iconeDe(projet)) }, 40, 25), '', 40, 25)
      const fin = [fixe(o, avis ? legende(o, direNote(avis.note), tonNote(avis.note)) : legende(o, etat.mot)), point(o, etat.ton, etat.estCreux)]
      return zone(o, `ici-${i}`, `${projet.nom}, ${etat.mot}`, () => c.ouvrirFiche(demande, projet), rang(o, [fixe(o, photo), souple(o, corps(o, projet.nom)), ...fin], { hauteur: 32 }), { marge: 4 })
    }),
    2,
    DEBORDE,
  )

const ficheDIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau, affichee: string | null) => {
  const siennes = demandesDIci(e.vue)
  const livrables = livrablesDIci(e)
  const origine = origineDe(e.vue.tete, e.famille, o.app)
  const part = partIci(o, e)
  const combien = siennes.length > 1 ? accorder(siennes.length, 'demande', 'demandes') : livrables.length > 0 ? accorder(livrables.length, 'création', 'créations') : ''
  const sous = [combien, part ? `${direPart(part.part)} de la semaine${part.cout === null ? '' : `, environ ${direCout(part.cout)}`}` : ''].filter(Boolean).join(' · ')
  return feuille(o, nomDIci(e), sous, [
    origine && ligneDite(o, { icone: 'origine', texte: origine.titre, detail: 'Vient de là', ...(origine.app ? { geste: lienDit(o, 'ici-origine', 'Y aller', () => c.aller(origine.app!, origine.titre)) } : {}) }),
    // Une seule demande porte déjà le nom de la discussion : ce qu'elle a construit en dit davantage.
    siennes.length > 1 ? listeDe(o, 'ici', siennes, c.remonter, affichee) : livrables.length > 0 ? livrableListe(o, livrables, c) : null,
    e.vue.horsProjet > 0 && legende(o, `+ ${accorder(e.vue.horsProjet, 'demande pour un autre projet', 'demandes pour un autre projet')}`),
  ])
}

// Plus long que sa place, le nom s'arrête à un mot entier ; le survol et le bouton le disent en entier.
const ici = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean, avance: Demande | null, affichee: string | null, place: number) => {
  const nom = nomDIci(e)
  const lu = motsQuiTiennent(nom, place / (estActif ? GRAS : 1), LETTRE.corps)
  return avecFiche(
    o,
    'zone-ici',
    onglet(
      o,
      'onglet-ici',
      `Cette discussion : ${nom}`,
      () => c.allerA('ici'),
      [
        { large: place, dessin: retrecit(o, dire(o, lu, estActif ? { graisse: 'semibold' } : { couleur: GRIS })) },
        avance && { large: placeDAvancement(avance), dessin: avancement(o, avance) },
      ],
    ),
    () => ficheDIci(o, e, c, affichee),
    { flexShrink: 1, minWidth: 0 },
  )
}

// --- Le projet autour ---

const projet = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean, affichee: string | null): Morceau => {
  const { vue } = e
  const estTous = e.reglages.portee === 'tous'
  const nom = vue.estDossierConnu ? vue.dossier.nom : estTous ? 'Tes projets' : 'Projet ?'
  const combien = vue.estDossierConnu || estTous ? vue.dossier.enCours : 0
  const siennes = demandesDIci(vue)
  // Une demande d'ici se montre en grand ; une autre s'ouvre là où elle se travaille.
  const montrer = (d: Demande) => (siennes.includes(d) ? c.remonter(d) : d.app && d.app !== o.app ? c.aller(d.app, d.titre) : c.tableau({ onglet: 'projets', parDemande: true, recherche: d.titre }))
  const pieces = [nomDOnglet(o, nom, estActif)]
  const contenu = onglet(o, 'onglet-dossier', combien ? `${nom} : ${combien} en cours` : nom, () => c.allerA('dossier'), pieces)
  const fiche = () => feuille(o, nom, accorder(vue.ouvertes.length, 'demande ouverte', 'demandes ouvertes'), [listeDe(o, 'projet-demande', vue.ouvertes, montrer, affichee)])
  return { large: largeDOnglet(pieces), dessin: vue.ouvertes.length === 0 ? fixe(o, contenu) : avecFiche(o, 'zone-dossier', contenu, fiche, { flexShrink: 0 }) }
}

// --- Ce qui attend la personne ---

// Ce que la liste ne porte pas encore : la question du dernier message, un texte mis de côté, ce qui bloque.
const enUnMot = (d: Decision): { texte: string; detail: string; ton: Ton } =>
  d.genre === 'livrable' || d.genre === 'blocage'
    ? { texte: d.livrable.projet.nom, detail: d.livrable.projet.note ?? '', ton: d.genre === 'blocage' ? 'mal' : 'toi' }
    : d.genre === 'brouillon'
      ? { texte: d.texte, detail: 'Ton texte, mis de côté', ton: 'calme' }
      : { texte: d.genre === 'question' ? d.texte : d.question.texte, detail: 'Cette discussion', ton: 'toi' }

const aToi = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean): Morceau => {
  const lancer = aLancer(e.missions)
  const dIci = decisionsHorsListe(e, o.maintenant)
  const n = e.aToi.length + dIci.length + lancer.length
  const presse = dIci.some(d => d.genre !== 'brouillon') || e.aToi.some(estUrgent)
  const pieces: Pieces = [presse && { large: 7, dessin: point(o, 'toi') }, nomDOnglet(o, 'À toi', estActif), n > 0 && unMot(o, String(n), { couleur: GRIS })]
  const contenu = onglet(o, 'onglet-atoi', n > 0 ? `À toi : ${n}` : 'À toi : rien', () => c.allerA('atoi'), pieces)
  const large = largeDOnglet(pieces)
  if (n === 0) return { large, dessin: fixe(o, contenu) }
  const lignes = [
    ...dIci.map(d => ({ ...enUnMot(d), droite: '', icone: 'attention' as const })),
    ...e.aToi.map(l =>
      l.genre === 'projet'
        ? { texte: l.projet.nom, detail: l.projet.note ?? '', droite: direEcheance(l.projet.echeance, o.maintenant), icone: 'attention' as const, ton: 'toi' as const }
        : { texte: l.question.texte, detail: l.question.titre, droite: '', icone: 'attention' as const, ton: 'toi' as const },
    ),
    ...lancer.map(m => ({ texte: m.titre, detail: 'À déléguer à Skydive', droite: m.duree, icone: 'ecran' as const, ton: null })),
  ]
  const fiche = () =>
    feuille(o, accorder(n, "chose t'attend", "choses t'attendent"), '', [
      ...lignes.slice(0, LIGNES_SURVOLEES).map(({ ton, ...l }) => ligneDite(o, { ...l, ...(ton ? { ton } : {}) })),
      lignes.length > LIGNES_SURVOLEES && legende(o, `+ ${accorder(lignes.length - LIGNES_SURVOLEES, 'autre', 'autres')}`),
    ])
  return { large, dessin: avecFiche(o, 'zone-atoi', contenu, fiche, { flexShrink: 0 }) }
}

// --- Ce que cette discussion a coûté : toujours sous les yeux, le détail au survol, tout le reste d'un clic ---

const enGros = (cout: number) => (cout >= 1 ? `${Math.round(cout)} $` : direCout(cout))

const ficheCredit = (o: Outils, e: EtatBandeau, { part, cout }: Part) => {
  const { conso, higgsfield: hf } = e
  const semaine = conso?.semaine ?? null
  const codex = conso?.codex && (conso.codex.retour === null || conso.codex.retour > o.maintenant) ? conso.codex : null
  const ici = partHiggsfield(hf, conso, e.ids)
  const compte = (nom: string, valeurs: string[], couleur?: string) => rang(o, [souple(o, corps(o, nom)), fixe(o, dire(o, valeurs.filter(Boolean).join(' · '), { taille: 'caption', ...(couleur ? { graisse: 'medium', couleur } : { couleur: GRIS }) }))], { hauteur: 20 })
  const ton = pesLourd(part, semaine) ? AMBRE : BLEU
  return feuille(o, 'Crédit', 'Part de ta semaine', [
    semaine !== null && barreParts(o, [[Math.max(1.5, part), ton], [Math.max(0, semaine - part), GRIS], [Math.max(0, 100 - semaine), 'promptBorder']]),
    empile(o, [
      compte('Cette discussion', [direPart(part), cout === null ? '' : `≈ ${direCout(cout)}`], ton),
      semaine !== null && compte('Ta semaine', [`${semaine} %`, conso?.retour ? `repart ${direQuand(conso.retour, o.maintenant, false)}` : '']),
      codex && compte('Codex', [`${Math.round(codex.pourcent)} %`]),
      hf && compte('Higgsfield', [ici === null ? '' : ici === 0 ? 'rien ici' : `${ici.toLocaleString('fr-FR')} ici`, hf.solde === null ? '' : `reste ${hf.solde.toLocaleString('fr-FR')}`]),
    ], 2),
  ])
}

const direIci = ({ part }: Part) => (part >= 1 ? `${Math.round(part)} %` : direPart(part))
const piecesDuCredit = (o: Outils, e: EtatBandeau, part: Part, avecPrix: boolean): Pieces => {
  // Un repère gris suffit, sauf quand la semaine risque de manquer.
  const lourd = pesLourd(part.part, e.conso?.semaine)
  return [
    { large: 14, dessin: trace(o, 'credit', lourd ? 'toi' : null, 14) },
    unMot(o, direIci(part), { graisse: 'medium', couleur: lourd ? AMBRE : GRIS }),
    avecPrix && part.cout !== null && unMot(o, `≈ ${enGros(part.cout)}`, { couleur: GRIS }),
  ]
}
const credit = (o: Outils, e: EtatBandeau, c: CommandesBandeau, part: Part, avecPrix: boolean) =>
  avecFiche(
    o,
    'zone-credit',
    onglet(o, 'voir-credit', `Crédit de cette discussion : ${direIci(part)} de ta semaine`, () => c.allerA('credit'), piecesDuCredit(o, e, part, avecPrix)),
    () => ficheCredit(o, e, part),
    { flexShrink: 0 },
    260,
  )

// --- À droite : les vues, et le menu ---

const nommee = (o: Outils, cle: string, nom: string, contenu: JSX.Element) => avecFiche(o, `zone-${cle}`, contenu, () => corps(o, nom), { flexShrink: 0 }, nom.length * 7.5 + 4)

type Vue = (typeof VUES)[number]
// Les vues que la ligne n'a pas pu garder se choisissent ici. Les absentes s'y nomment : on sait qu'elles viendront avec leur contenu.
const menu = (o: Outils, e: EtatBandeau, c: CommandesBandeau, offertes: ReadonlySet<Disposition>, rangees: Vue[]) => {
  const vides = VUES.filter(v => !offertes.has(v.cle)).map(v => v.nom)
  const part = partIci(o, e)
  const idees = demandesDIci(e.vue).reduce((t, d) => t + (d.idees ?? []).filter(i => !i.statut).length, 0)
  const versions = livrablesDIci(e).reduce((t, l) => t + (l.projet.versions?.length ?? 0), 0)
  const lignes: { cle: string; nom: string; icone: Icone; valeur: string; onglet: Onglet }[] = [
    ...(estEtroit(o) && e.reglages.portee !== 'conversation' ? [{ cle: 'menu-projet', nom: e.vue.estDossierConnu ? e.vue.dossier.nom : 'Projet', icone: 'but' as const, valeur: String(e.vue.dossier.enCours || ''), onglet: 'dossier' as const }] : []),
    { cle: 'menu-credit', nom: 'Crédit', icone: 'credit', valeur: part ? direPart(part.part) : '', onglet: 'credit' },
    { cle: 'menu-idees', nom: 'Idées', icone: 'idee', valeur: idees ? String(idees) : '', onglet: 'idees' },
    { cle: 'menu-versions', nom: 'Versions', icone: 'versions', valeur: versions ? String(versions) : '', onglet: 'versions' },
    { cle: 'menu-regler', nom: 'Réglages', icone: 'reglages', valeur: '', onglet: 'reglages' },
  ]
  const { Box } = o.el
  return pile(
    o,
    [
      ...rangees.map(v => zone(o, `vue-${v.cle}`, `Vue ${v.nom}`, () => c.voir(v.cle), rang(o, [trace(o, v.icone), souple(o, corps(o, v.nom))], { hauteur: 28 }), { marge: 6 })),
      rangees.length > 0 && <Box paddingTop={enEcart(4)} paddingBottom={enEcart(4)}>{filet(o)}</Box>,
      ...lignes.map(l => zone(o, l.cle, l.nom, () => c.allerA(l.onglet), rang(o, [trace(o, l.icone), souple(o, corps(o, l.nom)), l.valeur && fixe(o, legende(o, l.valeur))], { hauteur: 28 }), { marge: 6 })),
      vides.length > 0 && <Box paddingLeft={enColonnes(7)} paddingRight={enColonnes(7)} paddingTop={enEcart(6)}>{legende(o, `Rien encore à montrer : ${vides.join(', ')}`, 'calme', 3)}</Box>,
    ],
    0,
  )
}

const estAPrendre = (e: EtatBandeau) => Boolean(e.versionPrete) && !e.travaille && !e.confirmation
const miseAJour = (o: Outils, e: EtatBandeau, c: CommandesBandeau) =>
  estAPrendre(e) &&
  avecFiche(o, 'zone-mise-a-jour', bouton(o, 'mettre-a-jour', 'Mettre à jour', c.mettreAJour, 'borde'), () => feuille(o, 'Nouvelle version de la barre', '', [corps(o, 'Un clic écrit la commande dans ton champ, Entrée la lance.', 3)]), { flexShrink: 0 })

const EN_GRAND: ReadonlySet<Disposition> = new Set<Disposition>(['retour', 'liste', 'kanban'])
const PANNEAUX: ReadonlySet<Onglet> = new Set<Onglet>(['credit', 'idees', 'versions', 'reglages'])

const VERS: Record<Niveau, string> = { ligne: 'une ligne', essentiel: "l'essentiel", tout: 'vue normale', detail: 'vue détaillée' }

// Au large, la vue ouverte porte son nom ; les autres le disent au survol.
// Une équipe au travail se voit depuis n'importe quelle vue : son icône prend le bleu de ce qui avance.
const agentsAuTravail = (e: EtatBandeau) => (e.equipe?.equipes ?? []).reduce((t, x) => t + x.agents.filter(a => a.etat === 'encours').length, 0)
const placeDeVue = (o: Outils, { nom }: Vue, estOuverte: boolean) => (estOuverte && !estEtroit(o) ? 2 * 6 + 2 + 16 + 5 + largeurDuMot(nom, true) : BOUTON)
const uneVue = (o: Outils, c: CommandesBandeau, { cle, nom, icone }: Vue, estOuverte: boolean, auTravail: number) =>
  estOuverte && !estEtroit(o)
    ? fixe(o, zone(o, `vue-${cle}`, `Vue ${nom}`, () => c.voir(cle), rang(o, [fixe(o, trace(o, icone, auTravail > 0 ? 'encours' : null)), fixe(o, dire(o, nom, { graisse: 'medium' }))], { ecart: 5, hauteur: HAUT_ENTETE - 2 }), { marge: 6, choisie: true }))
    : nommee(o, `vue-${cle}`, auTravail > 0 ? `${nom} · ${accorder(auTravail, 'agent au travail', 'agents au travail')}` : nom, boutonIcone(o, `vue-${cle}`, `Vue ${nom}`, icone, () => c.voir(cle), estOuverte, auTravail > 0 ? 'encours' : null))

// Quand la ligne est pleine, le nom de la discussion passe d'abord : le prix lui cède sa place, puis la part faite, puis le crédit.
// Le survol et le menu les gardent. `assez` : la place à laquelle on s'arrête, trois ou quatre mots, puis deux.
const ETAGES = [
  { prix: true, avance: true, credit: true, assez: 170 },
  { prix: false, avance: true, credit: true, assez: 170 },
  { prix: false, avance: false, credit: true, assez: 110 },
  { prix: false, avance: false, credit: false, assez: 0 },
] as const
const NOM_MIN = 84 // en dessous, il ne resterait du nom qu'un bout de mot : des vues passent dans le menu
const DEBORD = 14 // la ligne déborde un peu du bandeau, de chaque côté
const AUTOUR_DU_MOT = 24 // un bouton de l'app, autour de son mot

export const entete = (o: Outils, e: EtatBandeau, c: CommandesBandeau, ouvert: Onglet, allumee: Disposition | null, offertes: ReadonlySet<Disposition>) => {
  const { Box } = o.el
  const { portee, niveau, blocs } = e.reglages
  const estPanneau = PANNEAUX.has(ouvert)
  const affichee = ouvert === 'ici' ? (e.vue.tete?.id ?? null) : null
  // À l'étroit, le projet se rejoint par le menu ; une fois dedans, son nom prend la place de « À toi ».
  const estLeProjet = ouvert === 'dossier' && estEtroit(o)
  // Le tableau seul : il n'y a rien à choisir, donc rien à montrer.
  const vues = offertes.size > 1 ? VUES.filter(v => offertes.has(v.cle)) : []
  // La vue d'en dessous montre déjà la part faite, en grand : ici, elle ferait double emploi.
  const estDite = ouvert === 'ici' && blocs.etapes && allumee !== null && EN_GRAND.has(allumee) && (niveau === 'tout' || niveau === 'detail')
  const { tete, estSuivie } = e.vue
  const avance = tete && !estSuivie && ((!estEtroit(o) && !estDite) || estFinie(tete)) ? tete : null
  const part = estEtroit(o) ? null : partIci(o, e)
  const estActif = ouvert === 'ici' || ouvert === 'tout' || estPanneau
  const gauche = [portee !== 'conversation' && (!estEtroit(o) || estLeProjet) && projet(o, e, c, ouvert === 'dossier', affichee), blocs.atoi && !estLeProjet && aToi(o, e, c, ouvert === 'atoi')].filter(m => m !== false)
  const boutons = [e.retour !== null && '‹ Revenir', estAPrendre(e) && 'Mettre à jour'].flatMap(m => (m ? [largeurDuMot(m) + AUTOUR_DU_MOT] : []))
  const resteAuNom = (x: (typeof ETAGES)[number], montrees: Vue[]) => {
    const icones = Array.from({ length: niveau === 'detail' ? 2 : 3 }, () => BOUTON)
    const autour = [largeDOnglet([]), ...gauche.map(m => m.large), 0, ...boutons, ...(part && x.credit ? [largeDOnglet(piecesDuCredit(o, e, part, x.prix))] : []), ...montrees.map(v => placeDeVue(o, v, v.cle === allumee)), ...icones]
    return (largeurUtile(o) + DEBORD) * PRUDENCE - aLaSuite(autour, ENTRE) - (avance && x.avance ? DEDANS + placeDAvancement(avance) : 0)
  }
  const voulu = largeurDuMot(nomDIci(e), estActif)
  const etageDe = (montrees: Vue[]) => ETAGES.find(x => resteAuNom(x, montrees) >= Math.min(voulu, x.assez)) ?? ETAGES[3]
  // À l'étroit, la vue ouverte et les premières qui tiennent restent sous la main ; les dernières passent dans le menu.
  const garder = (liste: Vue[]): Vue[] => {
    const autres = liste.filter(v => v.cle !== allumee)
    return autres.length === 0 || resteAuNom(etageDe(liste), liste) >= Math.min(voulu, NOM_MIN) ? liste : garder(liste.filter(v => v !== autres.at(-1)))
  }
  const montrees = garder(vues)
  const etage = etageDe(montrees)
  return (
    <Box key="entete" flexDirection="row" alignItems="center" columnGap={enColonnes(4)} height={enLignes(HAUT_ENTETE)} marginLeft={enColonnes(-MARGE - 1)} marginRight={enColonnes(-5)}>
      {ici(o, e, c, estActif, etage.avance ? avance : null, affichee, Math.max(NOM_MIN, resteAuNom(etage, montrees)))}
      {gauche.map(m => m.dessin)}
      <Box flexGrow={1} />
      {e.retour !== null && avecFiche(o, 'zone-revenir', bouton(o, 'revenir', '‹ Revenir', c.revenir), () => corps(o, e.retour!.titre || "La discussion d'avant", 2), { flexShrink: 0 })}
      {miseAJour(o, e, c)}
      {part && etage.credit && credit(o, e, c, part, etage.prix)}
      {montrees.map(v => uneVue(o, c, v, v.cle === allumee, v.cle === 'equipe' ? agentsAuTravail(e) : 0))}
      {avecFiche(o, 'zone-regler', boutonIcone(o, 'regler', 'Crédit, idées, versions, réglages', 'plus', () => (estPanneau ? c.fermer() : c.allerA('reglages')), estPanneau), () => menu(o, e, c, offertes, vues.filter(v => !montrees.includes(v))), { flexShrink: 0 }, LARGEUR_MENU)}
      {niveau !== 'detail' && nommee(o, 'plus', `Agrandir : ${VERS[doser(niveau, 1)]}`, boutonIcone(o, 'plus', "Montrer plus d'infos", 'agrandir', c.plus))}
      {nommee(o, 'moins', e.fiche ? 'Refermer la fiche' : `Réduire : ${VERS[doser(niveau, -1)]}`, boutonIcone(o, 'moins', "Montrer moins d'infos", 'reduire', c.moins))}
    </Box>
  )
}
