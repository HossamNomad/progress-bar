// L'en-tête : cette discussion, son projet, ce qui attend la personne ; à droite, les trois vues et un menu pour le reste.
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
import { LETTRE, motsQuiTiennent } from './lettres'
import { NEUTRE, boutonIcone, corps, direNote, empile, enColonnes, etatDit, feuille, iconeDe, legende, lienDit, ligneDite, pile, point, rang, retrecit, tonNote, trace, zone } from './lignes'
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
]

// Sans titre, une discussion porte ce qu'on y a demandé.
export const nomDIci = (e: EtatBandeau) => {
  if (e.vue.titre) return nomNet(e.vue.titre)
  return e.vue.tete?.titre ?? (courte((e.dit?.texte || e.reponse?.demande || '').split('\n')[0]!.trim(), 60) || 'Nouvelle discussion')
}

const onglet = (o: Outils, cle: string, label: string, presser: () => unknown, contenu: (JSX.Element | false | null)[], reste: Record<string, unknown> = {}) =>
  zone(o, cle, label, presser, rang(o, contenu, { ecart: 6, hauteur: HAUT_ENTETE - 2 }), { marge: MARGE, reste })

// --- Cette discussion : son nom, où elle en est ---

export const avancement = (o: Outils, d: Demande) => {
  if (estFinie(d)) return trace(o, 'fait', 'bien', 14)
  if (estArretee(d)) return fixe(o, dire(o, 'Arrêtée', { couleur: GRIS }))
  const pct = pourcent(d)
  return fixe(o, rang(o, [fixe(o, image(o, pastilleEtape('ici', pct), '', COTE_PASTILLE, COTE_PASTILLE)), dire(o, `${pct} %`, { graisse: 'medium', couleur: BLEU })], { ecart: 5 }))
}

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

// `estDite` : la vue d'en dessous montre déjà la part faite, en grand ; ici, elle ferait double emploi.
// Ce que le reste de la ligne laisse au nom de la conversation, en large puis en étroit. Plus long, il s'arrête à un mot entier ;
// le survol et le bouton le disent en entier.
const PRIS_AUTOUR = { large: 536, etroit: 330 }
const PLACE_DU_NOM = 72
const nomCourt = (o: Outils, nom: string) => motsQuiTiennent(nom, Math.max(PLACE_DU_NOM, largeurUtile(o) - (estEtroit(o) ? PRIS_AUTOUR.etroit : PRIS_AUTOUR.large)), LETTRE.corps)

const ici = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean, estDite: boolean, affichee: string | null) => {
  const { tete, estSuivie } = e.vue
  const nom = nomDIci(e)
  return avecFiche(
    o,
    'zone-ici',
    onglet(
      o,
      'onglet-ici',
      `Cette discussion : ${nom}`,
      () => c.allerA('ici'),
      [
        retrecit(o, dire(o, nomCourt(o, nom), estActif ? { graisse: 'semibold' } : { couleur: GRIS })),
        tete && !estSuivie && ((!estEtroit(o) && !estDite) || estFinie(tete)) ? avancement(o, tete) : null,
      ],
    ),
    () => ficheDIci(o, e, c, affichee),
    { flexShrink: 1, minWidth: 0 },
  )
}

// --- Le projet autour ---

const projet = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean, affichee: string | null) => {
  const { vue } = e
  const estTous = e.reglages.portee === 'tous'
  const nom = vue.estDossierConnu ? vue.dossier.nom : estTous ? 'Tes projets' : 'Projet ?'
  const combien = vue.estDossierConnu || estTous ? vue.dossier.enCours : 0
  const siennes = demandesDIci(vue)
  // Une demande d'ici se montre en grand ; une autre s'ouvre là où elle se travaille.
  const montrer = (d: Demande) => (siennes.includes(d) ? c.remonter(d) : d.app && d.app !== o.app ? c.aller(d.app, d.titre) : c.tableau({ onglet: 'projets', parDemande: true, recherche: d.titre }))
  const contenu = onglet(o, 'onglet-dossier', combien ? `${nom} : ${combien} en cours` : nom, () => c.allerA('dossier'), [
    dire(o, nom, estActif ? { graisse: 'semibold' } : { couleur: GRIS }),
  ])
  if (vue.ouvertes.length === 0) return fixe(o, contenu)
  return avecFiche(o, 'zone-dossier', contenu, () => feuille(o, nom, accorder(vue.ouvertes.length, 'demande ouverte', 'demandes ouvertes'), [listeDe(o, 'projet-demande', vue.ouvertes, montrer, affichee)]), { flexShrink: 0 })
}

// --- Ce qui attend la personne ---

// Ce que la liste ne porte pas encore : la question du dernier message, un texte mis de côté, ce qui bloque.
const enUnMot = (d: Decision): { texte: string; detail: string; ton: Ton } =>
  d.genre === 'livrable' || d.genre === 'blocage'
    ? { texte: d.livrable.projet.nom, detail: d.livrable.projet.note ?? '', ton: d.genre === 'blocage' ? 'mal' : 'toi' }
    : d.genre === 'brouillon'
      ? { texte: d.texte, detail: 'Ton texte, mis de côté', ton: 'calme' }
      : { texte: d.genre === 'question' ? d.texte : d.question.texte, detail: 'Cette discussion', ton: 'toi' }

const aToi = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estActif: boolean) => {
  const lancer = aLancer(e.missions)
  const dIci = decisionsHorsListe(e, o.maintenant)
  const n = e.aToi.length + dIci.length + lancer.length
  const presse = dIci.some(d => d.genre !== 'brouillon') || e.aToi.some(estUrgent)
  const contenu = onglet(o, 'onglet-atoi', n > 0 ? `À toi : ${n}` : 'À toi : rien', () => c.allerA('atoi'), [
    presse && point(o, 'toi'),
    dire(o, 'À toi', estActif ? { graisse: 'semibold' } : { couleur: GRIS }),
    n > 0 && fixe(o, dire(o, String(n), { couleur: GRIS })),
  ])
  if (n === 0) return fixe(o, contenu)
  const lignes = [
    ...dIci.map(d => ({ ...enUnMot(d), droite: '', icone: 'attention' as const })),
    ...e.aToi.map(l =>
      l.genre === 'projet'
        ? { texte: l.projet.nom, detail: l.projet.note ?? '', droite: direEcheance(l.projet.echeance, o.maintenant), icone: 'attention' as const, ton: 'toi' as const }
        : { texte: l.question.texte, detail: l.question.titre, droite: '', icone: 'attention' as const, ton: 'toi' as const },
    ),
    ...lancer.map(m => ({ texte: m.titre, detail: 'À déléguer à Skydive', droite: m.duree, icone: 'ecran' as const, ton: null })),
  ]
  return avecFiche(
    o,
    'zone-atoi',
    contenu,
    () =>
      feuille(o, accorder(n, "chose t'attend", "choses t'attendent"), '', [
        ...lignes.slice(0, LIGNES_SURVOLEES).map(({ ton, ...l }) => ligneDite(o, { ...l, ...(ton ? { ton } : {}) })),
        lignes.length > LIGNES_SURVOLEES && legende(o, `+ ${accorder(lignes.length - LIGNES_SURVOLEES, 'autre', 'autres')}`),
      ]),
    { flexShrink: 0 },
  )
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

const credit = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const part = partIci(o, e)
  if (!part || estEtroit(o)) return null
  // Un repère gris suffit, sauf quand la semaine risque de manquer.
  const lourd = pesLourd(part.part, e.conso?.semaine)
  const dit = part.part >= 1 ? `${Math.round(part.part)} %` : direPart(part.part)
  return avecFiche(
    o,
    'zone-credit',
    onglet(o, 'voir-credit', `Crédit de cette discussion : ${dit} de ta semaine`, () => c.allerA('credit'), [
      trace(o, 'credit', lourd ? 'toi' : null, 14),
      fixe(o, dire(o, dit, { graisse: 'medium', couleur: lourd ? AMBRE : GRIS })),
      part.cout !== null && fixe(o, dire(o, `≈ ${enGros(part.cout)}`, { couleur: GRIS })),
    ]),
    () => ficheCredit(o, e, part),
    { flexShrink: 0 },
    260,
  )
}

// --- À droite : les vues, et le menu ---

const nommee = (o: Outils, cle: string, nom: string, contenu: JSX.Element) => avecFiche(o, `zone-${cle}`, contenu, () => corps(o, nom), { flexShrink: 0 }, nom.length * 7.5 + 4)

const menu = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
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
  return pile(
    o,
    lignes.map(l => zone(o, l.cle, l.nom, () => c.allerA(l.onglet), rang(o, [trace(o, l.icone), souple(o, corps(o, l.nom)), l.valeur && fixe(o, legende(o, l.valeur))], { hauteur: 28 }), { marge: 6 })),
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
const uneVue = (o: Outils, c: CommandesBandeau, { cle, nom, icone }: (typeof VUES)[number], estOuverte: boolean) =>
  estOuverte && !estEtroit(o)
    ? fixe(o, zone(o, `vue-${cle}`, `Vue ${nom}`, () => c.voir(cle), rang(o, [fixe(o, trace(o, icone)), fixe(o, dire(o, nom, { graisse: 'medium' }))], { ecart: 5, hauteur: HAUT_ENTETE - 2 }), { marge: 6, choisie: true }))
    : nommee(o, `vue-${cle}`, nom, boutonIcone(o, `vue-${cle}`, `Vue ${nom}`, icone, () => c.voir(cle), estOuverte))

export const entete = (o: Outils, e: EtatBandeau, c: CommandesBandeau, ouvert: Onglet, allumee: Disposition | null) => {
  const { Box } = o.el
  const { portee, niveau, blocs } = e.reglages
  const estPanneau = PANNEAUX.has(ouvert)
  const affichee = ouvert === 'ici' ? (e.vue.tete?.id ?? null) : null
  // À l'étroit, le projet se rejoint par le menu ; une fois dedans, son nom prend la place de « À toi ».
  const estLeProjet = ouvert === 'dossier' && estEtroit(o)
  // Rien à montrer encore : des vues vides n'aideraient pas à commencer.
  const estVide = ouvert === 'ici' && allumee === 'retour' && !e.vue.tete && !e.vue.plan && !e.reponse && demandesDIci(e.vue).length === 0
  const estDite = ouvert === 'ici' && blocs.etapes && allumee !== null && EN_GRAND.has(allumee) && (niveau === 'tout' || niveau === 'detail')
  return (
    <Box key="entete" flexDirection="row" alignItems="center" columnGap={enColonnes(4)} height={enLignes(HAUT_ENTETE)} marginLeft={enColonnes(-MARGE - 1)} marginRight={enColonnes(-5)}>
      {ici(o, e, c, ouvert === 'ici' || ouvert === 'tout' || estPanneau, estDite, affichee)}
      {portee !== 'conversation' && (!estEtroit(o) || estLeProjet) && projet(o, e, c, ouvert === 'dossier', affichee)}
      {blocs.atoi && !estLeProjet && aToi(o, e, c, ouvert === 'atoi')}
      <Box flexGrow={1} />
      {e.retour !== null && avecFiche(o, 'zone-revenir', bouton(o, 'revenir', '‹ Revenir', c.revenir), () => corps(o, e.retour!.titre || "La discussion d'avant", 2), { flexShrink: 0 })}
      {miseAJour(o, e, c)}
      {credit(o, e, c)}
      {!estVide && VUES.map(v => uneVue(o, c, v, v.cle === allumee))}
      {avecFiche(o, 'zone-regler', boutonIcone(o, 'regler', 'Crédit, idées, versions, réglages', 'plus', () => (estPanneau ? c.fermer() : c.allerA('reglages')), estPanneau), () => menu(o, e, c), { flexShrink: 0 }, LARGEUR_MENU)}
      {niveau !== 'detail' && nommee(o, 'plus', `Agrandir : ${VERS[doser(niveau, 1)]}`, boutonIcone(o, 'plus', "Montrer plus d'infos", 'agrandir', c.plus))}
      {nommee(o, 'moins', e.fiche ? 'Refermer la fiche' : `Réduire : ${VERS[doser(niveau, -1)]}`, boutonIcone(o, 'moins', "Montrer moins d'infos", 'reduire', c.moins))}
    </Box>
  )
}
