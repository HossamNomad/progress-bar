// La vue « Équipe » : les agents que cette discussion a lancés. Chacun a sa ligne, son état, ce qu'il a rendu et son temps, tous sur
// la même heure ; une étape qui en a attendu une autre se range après elle. Un clic ouvre un agent en grand : sa mission, ce qu'il a
// fait, ce qu'il a obtenu. Structure relevée sur Agent Graph (21st, nœuds reliés) et Databricks (Mobbin, le graphe et le temps).
import type { ActionDite, AgentVu, Equipe, EtatAgent, PhaseVue } from '../../types'
import { DEBORD, GOUTTIERE, HAUT_CONFIRME, MARGE, MARQUEE, TRAIT_SIMPLE, deHautEnBas, enCoudes, nomDeCarte, place } from './arbre'
import type { Pousse } from './arbre'
import { HAUT_RESTE, boutsDe, branchesDuProjet, hauteurDe, traitsDeCote, traitsEntre } from './arbre-modele'
import type { Bout, Etat } from './arbre-modele'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { LARGEUR_FICHE, avecFiche, cliquable, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { blocListe, blocReponse, blocTitre, enFiche, placeApres, reponseA } from './blocs'
import { nomDIci } from './entete'
import { AGENT, TAILLES, agentsDits, axeDe, choisie, cleAgent, cleEquipe, colonnesDe, discussionsAEquipes, ditDe, dureeDe, enOrdre, estUnRefus, etapesDe, finDe, metierDe, nomDEquipe, ouEnEst, ouEnEstLeProjet, partsDe, quandDe, tailleDe } from './equipe-modele'
import type { Axe, Colonne, Taille, Voisine } from './equipe-modele'
import { direDuree } from './gps'
import { anneauParts, grappe, pastilleEtape, piste, vignette } from './icones'
import type { EtatEtape, Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, lignesPour, phraseQuiTient } from './lettres'
import { corps, empile, enColonnes, enEcart, feuille, fort, large, legende, lienDit, ligneDite, pile, point, rang, zone } from './lignes'
import { projetIci } from './projet'
import { accorder, adresseOuvrable, heure, memeNom } from './regle'
import { estEtroit } from './tableau'

const CARTE = 132
const ANNEAU = 44
const PISTE = { largeur: 168, haut: 8 }
const DUREE = 52
const ECART = 12
const IMAGE = { largeur: 48, haut: 30, entre: 4 } // à côté du nom
const GRANDE = { largeur: 184, haut: 115 } // l'agent ouvert
const HAUT = { tete: 24, axe: 16 }
const GRAPPES = { large: 8, etroit: 4 } // une par équipe, la plus récente à droite
const COTE_GRAPPE = 24
const TOUT = 1000 // en détail, la vue prend la hauteur qu'il lui faut

const PASTILLE: Record<EtatAgent, EtatEtape> = { fini: 'fait', encours: 'ici', echec: 'bloque', arrete: 'avenir' }
const pastille = (o: Outils, etat: EtatAgent, cote: number) => fixe(o, image(o, pastilleEtape(PASTILLE[etat]), AGENT[etat].mot, cote, cote))
const auBord = (o: Outils, px: number, texte: string) => large(o, px, rang(o, [legende(o, texte)], { reste: { justifyContent: 'flex-end' } }))
const tonsDe = (x: Equipe) => x.agents.map(a => AGENT[a.etat].ton)

const direAction = (x: ActionDite) => (x.fois ? `${x.texte} × ${x.fois}` : x.texte)
const nomDePhase = (phases: PhaseVue[]) => phases.map(p => p.nom).join(' et ')
const mesuresDe = (o: Outils, a: AgentVu) => [direDuree(dureeDe(a, o.maintenant)), a.actions > 0 ? accorder(a.actions, 'action', 'actions') : ''].filter(Boolean).join(' · ')
const rendu = (a: AgentVu) => [a.note, a.obtenu].filter(Boolean).join(' · ')
const tonRendu = (a: AgentVu): Ton => (estUnRefus(a) ? 'mal' : 'calme')
// La même heure ne s'écrit qu'une fois : ce qui a été fait d'une traite se voit d'un coup d'œil.
const heuresDites = (actions: ActionDite[]) => actions.map((x, i) => (i > 0 && heure(actions[i - 1]!.quand) === heure(x.quand) ? '' : heure(x.quand)))

// --- Ce que dit le survol ---

const ficheAgent = (o: Outils, e: EtatBandeau, a: AgentVu) => {
  const photo = e.reglages.blocs.images ? (a.vues.flatMap(v => o.photos.vignette(v.png) ?? [])[0] ?? null) : null
  const tete = blocTitre(o, a.nom, [AGENT[a.etat].mot, a.raison, metierDe(a), mesuresDe(o, a)].filter(Boolean).join(' · '), 2)
  const mission = a.mission ? blocReponse(o, 'Mission', a.mission, 5) : null
  const obtenu = rendu(a) ? blocReponse(o, 'Obtenu', rendu(a), 4, estUnRefus(a) ? 'mal' : null) : null
  const derniers = a.dernieres.slice(-5)
  const quand = heuresDites(derniers)
  const faites = derniers.map((x, i) => ({ texte: direAction(x), droite: quand[i]! }))
  return enFiche(o, [tete, mission, blocListe(o, faites, placeApres([tete, mission, obtenu])), obtenu], photo ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, 'image'), a.vues[0]!.nom, LARGEUR_FICHE, haut) : null, 150)
}

const ficheEquipe = (o: Outils, x: Equipe) => {
  const actions = x.agents.reduce((t, a) => t + a.actions, 0)
  const heures = x.etat === 'encours' ? `Depuis ${heure(x.debut)}` : `${heure(x.debut)} à ${heure(finDe(x))}`
  const tete = blocTitre(o, nomDEquipe(x, o.maintenant), [agentsDits(x.agents.length), actions > 0 ? accorder(actions, 'action', 'actions') : '', heures].filter(Boolean).join(' · '), 3)
  const siens = x.agents.map(a => ({ photo: point(o, AGENT[a.etat].ton, AGENT[a.etat].estCreux), texte: a.nom, droite: direDuree(dureeDe(a, o.maintenant)) }))
  return enFiche(o, [tete, blocListe(o, siens, placeApres([tete]))])
}

const ficheReste = (o: Outils, agents: AgentVu[]) =>
  feuille(o, `${accorder(agents.length, 'autre agent', 'autres agents')}`, '', [
    pile(o, agents.slice(0, 10).map(a => ligneDite(o, { photo: point(o, AGENT[a.etat].ton, AGENT[a.etat].estCreux), texte: a.nom, droite: direDuree(dureeDe(a, o.maintenant)) })), 4),
    agents.length > 10 ? legende(o, `et ${agents.length - 10} de plus`) : null,
  ])

// --- En haut : l'équipe montrée, et une grappe de points pour chacune des autres ---

const enTete = (o: Outils, c: CommandesBandeau, x: Equipe, equipes: Equipe[], plusAnciennes: number) => {
  const { Box } = o.el
  const max = estEtroit(o) ? GRAPPES.etroit : GRAPPES.large
  const recentes = equipes.slice(0, max)
  // Une équipe ancienne qu'on regarde garde sa grappe : on voit toujours où l'on est.
  const montrees = (recentes.includes(x) ? recentes : [...recentes.slice(0, max - 1), x]).reverse()
  const cachees = equipes.length + plusAnciennes - montrees.length
  const grappes = montrees.length > 1 ? montrees : []
  // Les points sont les autres équipes : un mot le dit, là où il y a la place.
  const reste = grappes.length === 0 ? '' : estEtroit(o) ? (cachees > 0 ? `+ ${cachees}` : '') : cachees > 0 ? `+ ${accorder(cachees, 'équipe', 'équipes')}` : 'Équipes'
  const quand = quandDe(x, o.maintenant)
  const libre = largeurUtile(o) - grappes.length * (COTE_GRAPPE + 4) - (reste ? largeurDe(reste, LETTRE.point) + 8 : 0) - largeurDe(quand, LETTRE.point) - 2 * ECART
  return rang(
    o,
    [
      souple(o, rang(o, [fixe(o, fort(o, phraseQuiTient(nomDEquipe(x, o.maintenant), libre, LETTRE.nom))), souple(o, legende(o, quand))])),
      reste ? fixe(o, legende(o, reste)) : null,
      ...grappes.map(y =>
        avecFiche(
          o,
          `zone-${cleEquipe(y)}`,
          zone(
            o,
            cleEquipe(y),
            nomDEquipe(y, o.maintenant),
            () => c.choisir(cleEquipe(y)),
            <Box flexDirection="row" alignItems="center" justifyContent="center" width={enColonnes(COTE_GRAPPE)} height={enLignes(COTE_GRAPPE - 2)}>
              {image(o, grappe(tonsDe(y)), agentsDits(y.agents.length), 16, 16)}
            </Box>,
            { choisie: y === x },
          ),
          () => ficheEquipe(o, y),
          { flexShrink: 0 },
        ),
      ),
    ],
    { hauteur: HAUT.tete, ecart: 4 },
  )
}

// --- À gauche : cette discussion, un arc par agent ---

const carte = (o: Outils, nom: string, tons: Ton[], etat: { mot: string; suite: string }) => {
  const { Box } = o.el
  return (
    <Box key="equipe-tete-fond" flexDirection="column" alignItems="center" rowGap={enEcart(12)} borderStyle="round" {...MARQUEE} padding={0} paddingX={enColonnes(8)} paddingY={enEcart(10)}>
      {legende(o, nom)}
      {image(o, anneauParts(tons), String(tons.length), ANNEAU, ANNEAU)}
      <Box flexDirection="column" alignItems="center">
        {fort(o, etat.mot)}
        {legende(o, etat.suite)}
      </Box>
    </Box>
  )
}

const carteDeTete = (o: Outils, c: CommandesBandeau, x: Equipe, estOuvert: boolean) => {
  const n = x.agents.length
  const dessin = carte(o, 'Cette discussion', tonsDe(x), ouEnEst(x, o.maintenant))
  // Un agent est ouvert : la carte ramène à toute l'équipe.
  const contenu = estOuvert && n > 1 ? cliquable(o, 'equipe-tete', "Toute l'équipe", () => c.choisir(cleEquipe(x)), dessin) : dessin
  return avecFiche(o, `zone-equipe-tete-${x.id}`, contenu, () => ficheEquipe(o, x), { width: enColonnes(CARTE), flexShrink: 0 })
}

// En étroit, elle tient sur une ligne.
const ligneDeTete = (o: Outils, c: CommandesBandeau, x: Equipe, estOuvert: boolean) => {
  const n = x.agents.length
  const etat = ouEnEst(x, o.maintenant)
  const mots = rang(o, [fixe(o, image(o, anneauParts(tonsDe(x), 18), '', 18, 18)), fixe(o, fort(o, 'Cette discussion')), souple(o, legende(o, `${etat.mot}${etat.suite.startsWith('en ') ? ' ' : ' · '}${etat.suite}`))], { hauteur: 22 })
  return avecFiche(o, `zone-equipe-tete-${x.id}`, estOuvert && n > 1 ? zone(o, 'equipe-tete', "Toute l'équipe", () => c.choisir(cleEquipe(x)), mots) : mots, () => ficheEquipe(o, x))
}

// --- Une ligne par agent ---

type Cadre = { taille: Taille; largeur: number; axe: Axe | null; avecPhase: boolean; enColonne?: boolean }
const NOM_MIN = 84 // sous cette largeur, une image ne laisserait au nom que des bouts de mots

const ligneAgent = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, a: AgentVu, { taille, largeur, axe, avecPhase, enColonne = false }: Cadre) => {
  // Dans une colonne, la durée laisse sa place au nom : l'étape dit la sienne au-dessus, et la fiche celle de l'agent.
  const fixes = taille.pastille + ECART + (enColonne ? 0 : DUREE + ECART) + (axe ? PISTE.largeur + ECART : 0)
  // Autant d'images que le nom en laisse, deux au plus ; jamais de case vide.
  const estLarge = axe !== null
  const tient = (n: number) => largeurDe(a.nom, LETTRE.nom) < largeur - fixes - n * (IMAGE.largeur + IMAGE.entre) - ECART
  const laisse = largeur - fixes - IMAGE.largeur - ECART
  const combien = !taille.images || !e.reglages.blocs.images ? 0 : enColonne ? (laisse >= NOM_MIN && lignesPour(a.nom, laisse, LETTRE.nom) <= 2 ? 1 : 0) : estLarge && tient(2) ? 2 : estLarge || tient(1) ? 1 : 0
  const photos = a.vues.flatMap(v => o.photos.timbre(v.png) ?? []).slice(0, combien)
  const libre = largeur - fixes - (photos.length > 0 ? photos.length * (IMAGE.largeur + IMAGE.entre) - IMAGE.entre + ECART : 0)
  // « Références » dans l'étape « Références » : l'étape ne dirait rien de plus que le nom.
  const etape = avecPhase && a.phase && !memeNom(a.nom.slice(0, a.phase.length), a.phase) ? a.phase : ''
  const dit = [etape, ditDe(a)].filter(Boolean).join(' · ')
  // Un nom trop long pour sa colonne passe à la ligne, et prend celle de ce qu'il a rendu : sa fiche le dit.
  const enDeux = enColonne && taille.deuxLignes && lignesPour(a.nom, libre, LETTRE.nom) > 1
  const nom = enDeux ? dansLaPlace(a.nom, libre, LETTRE.nom, 2) : phraseQuiTient(a.nom, libre, LETTRE.nom)
  const place = libre - largeurDe(nom, LETTRE.nom) - 10
  const enUne = () => rang(o, [fixe(o, fort(o, nom)), souple(o, legende(o, place > 40 ? phraseQuiTient(dit, place, LETTRE.point) : '', tonRendu(a)))], { ecart: 10 })
  const mots = enDeux ? fort(o, nom, 2) : taille.deuxLignes ? pile(o, [fort(o, nom), legende(o, phraseQuiTient(dit, libre, LETTRE.point), tonRendu(a))], 0) : enUne()
  const parts = axe && partsDe(a, axe, o.maintenant)
  return avecFiche(
    o,
    `zone-agent-${a.id}`,
    zone(
      o,
      `agent-${a.id}`,
      `${a.nom}, ${AGENT[a.etat].mot}`,
      () => c.choisir(cleAgent(x, a)),
      rang(
        o,
        [
          pastille(o, a.etat, taille.pastille),
          souple(o, mots),
          photos.length > 0 ? rang(o, photos.map(p => fixe(o, image(o, vignette(p, IMAGE.largeur, IMAGE.haut, 'image', 5), '', IMAGE.largeur, IMAGE.haut))), { ecart: IMAGE.entre, reste: { flexShrink: 0 } }) : null,
          parts ? fixe(o, image(o, piste(PISTE.largeur, PISTE.haut, parts.de, parts.a, AGENT[a.etat].ton, a.etat === 'encours'), '', PISTE.largeur, PISTE.haut)) : null,
          enColonne ? null : auBord(o, DUREE, direDuree(dureeDe(a, o.maintenant))),
        ],
        { ecart: ECART, hauteur: taille.hauteur - 2 },
      ),
      { marge: MARGE },
    ),
    () => ficheAgent(o, e, a),
  )
}

const pousserAgents = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, agents: AgentVu[], montres: number, cadre: Cadre): Pousse => {
  const { taille } = cadre
  const rangs = enOrdre(agents, montres)
  const [vus, autres] = [rangs.slice(0, montres), rangs.slice(montres)]
  const reste = () => rang(o, [legende(o, `+ ${accorder(autres.length, 'autre', 'autres')}`)], { hauteur: HAUT_RESTE, reste: { paddingLeft: enColonnes(DEBORD) } })
  return {
    lignes: empile(o, [...vus.map(a => ligneAgent(o, e, c, x, a, cadre)), autres.length > 0 ? avecFiche(o, `reste-${autres[0]!.id}`, reste(), () => ficheReste(o, autres)) : null], taille.entre),
    haut: hauteurDe(vus.length, autres.length > 0, taille),
    bouts: boutsDe(vus.map(a => ({ etat: AGENT[a.etat], arret: 0 })), autres.length > 0, taille),
    colonne: 0,
  }
}

// L'heure se lit une fois, au-dessus des barres.
const heures = (o: Outils, axe: Axe) =>
  rang(o, [souple(o, legende(o, '')), large(o, PISTE.largeur, rang(o, [souple(o, legende(o, heure(axe.de))), fixe(o, legende(o, axe.estOuvert ? 'maintenant' : heure(axe.a)))])), large(o, DUREE, legende(o, ''))], { ecart: ECART, hauteur: HAUT.axe })

// --- Plusieurs étapes : une colonne pour chacune, celle qui attend à droite de celle qu'elle attend ---

const HAUT_A_VENIR = 24
const aVenir = (o: Outils, dit = 'À venir'): Pousse => ({
  lignes: rang(o, [fixe(o, image(o, pastilleEtape('avenir'), 'À venir', 16, 16)), souple(o, legende(o, dit))], { hauteur: HAUT_A_VENIR, reste: { paddingLeft: enColonnes(DEBORD) } }),
  haut: HAUT_A_VENIR,
  bouts: [{ y: HAUT_A_VENIR / 2, ton: null, arret: 0 }],
  colonne: 0,
})

const decaler = (bouts: Bout[], de: number) => bouts.map(b => ({ ...b, y: b.y + de }))

// « Chercher · 12 min » : le temps de l'étape, du premier parti au dernier rentré.
const titreDEtape = (o: Outils, k: Colonne) =>
  [nomDePhase(k.phases), k.estAVenir ? '' : direDuree(Math.max(...k.agents.map(a => a.debut + dureeDe(a, o.maintenant))) - Math.min(...k.agents.map(a => a.debut)))].filter(Boolean).join(' · ')

const enEtapes = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, colonnes: Colonne[], libre: number): JSX.Element[] => {
  const { Box } = o.el
  const n = colonnes.length
  const largeur = Math.floor((largeurUtile(o) - CARTE - n * GOUTTIERE) / n)
  const { taille } = tailleDe(Math.max(...colonnes.map(k => k.agents.length)), libre)
  const pousses = colonnes.map(k => (k.estAVenir ? aVenir(o) : pousserAgents(o, e, c, x, k.agents, tailleDe(k.agents.length, libre).montres, { taille, largeur, axe: null, avecPhase: k.phases.length > 1, enColonne: true })))
  const titres = colonnes.map(k => souple(o, legende(o, phraseQuiTient(titreDEtape(o, k), largeur, LETTRE.point))))
  const lien = (i: number) => {
    const [gauche, droite] = [pousses[i - 1], pousses[i]!]
    if (!gauche) return fixe(o, image(o, traitsDeCote(GOUTTIERE, droite.haut, droite.bouts), '', GOUTTIERE, droite.haut))
    const haut = Math.max(gauche.haut, droite.haut)
    const departs = decaler(gauche.bouts, (haut - gauche.haut) / 2).map(b => b.y)
    return fixe(o, image(o, traitsEntre(GOUTTIERE, haut, departs, decaler(droite.bouts, (haut - droite.haut) / 2)), '', GOUTTIERE, haut))
  }
  return [
    rang(o, [large(o, CARTE, legende(o, '')), ...titres], { hauteur: HAUT.axe, ecart: GOUTTIERE }),
    <Box key="equipe" flexDirection="row" alignItems="center">
      {carteDeTete(o, c, x, false)}
      {pousses.flatMap((p, i) => [
        <Box key={`lien-${i}`}>{lien(i)}</Box>,
        // Le fond d'une ligne déborde de sa colonne, pour que sa pastille touche son trait et que sa durée finisse au bord.
        <Box key={`etape-${i}`} flexDirection="column" flexGrow={1} flexShrink={1} width={0} minWidth={0} marginLeft={-enColonnes(DEBORD)} marginRight={-enColonnes(DEBORD)}>
          {p.lignes}
        </Box>,
      ])}
    </Box>,
  ]
}

// Trop d'étapes pour des colonnes, ou pas la largeur : elles se suivent de haut en bas, chacune sous son nom tant que la hauteur
// suffit ; sinon chaque ligne dit la sienne. Ce qui reste à lancer se nomme toujours, en une ligne pâle.
const HAUT_TITRE = 18
const ENTRE_ETAPES = 6
const empiler = (o: Outils, pousses: Pousse[]): Pousse => {
  const departs = pousses.map((_, i) => pousses.slice(0, i).reduce((t, p) => t + p.haut + ENTRE_ETAPES, 0))
  return {
    lignes: empile(o, pousses.map(p => p.lignes), ENTRE_ETAPES),
    haut: pousses.reduce((t, p) => t + p.haut, 0) + ENTRE_ETAPES * (pousses.length - 1),
    bouts: pousses.flatMap((p, i) => decaler(p.bouts, departs[i]!)),
    colonne: 0,
  }
}
const enListe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, libre: number, cadre: { largeur: number; axe: Axe | null }): Pousse => {
  const etapes = etapesDe(x)
  const [parties, suite] = [etapes.filter(k => !k.estAVenir), etapes.filter(k => k.estAVenir)]
  const reste = suite.length > 0 ? [aVenir(o, `${nomDePhase(suite.flatMap(k => k.phases))} · à venir`)] : []
  const place = libre - reste.length * (HAUT_A_VENIR + ENTRE_ETAPES)
  const avecNoms = (t: Taille) => parties.reduce((s, k) => s + HAUT_TITRE + hauteurDe(k.agents.length, false, t), 0) + ENTRE_ETAPES * (parties.length - 1)
  const nommees = parties.length > 1 ? TAILLES.find(t => avecNoms(t) <= place) : undefined
  if (nommees) {
    const groupes = parties.map((k): Pousse => {
      const p = pousserAgents(o, e, c, x, k.agents, k.agents.length, { ...cadre, taille: nommees, avecPhase: k.phases.length > 1 })
      return { ...p, lignes: pile(o, [rang(o, [legende(o, titreDEtape(o, k))], { hauteur: HAUT_TITRE, reste: { paddingLeft: enColonnes(DEBORD) } }), p.lignes], 0), haut: p.haut + HAUT_TITRE, bouts: decaler(p.bouts, HAUT_TITRE) }
    })
    return empiler(o, [...groupes, ...reste])
  }
  const { taille, montres } = tailleDe(x.agents.length, place)
  const tous = pousserAgents(o, e, c, x, x.agents, montres, { ...cadre, taille, avecPhase: new Set(x.agents.map(a => a.phase)).size > 1 })
  return reste.length > 0 ? empiler(o, [tous, ...reste]) : tous
}

// --- Un agent en grand ---

const LIGNE = 18
const BORDS = 22 // ses marges et son trait
const ENTRE = 8
const TITRE = 22
const MOT = 60 // la colonne de « Mission », avec son écart
const PASTILLE_GRANDE = 18
const A_COTE = 10
const TOUTE = "Toute l'équipe"

const enGrand = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, a: AgentVu, largeur: number, haut: number): Pousse => {
  const { Box } = o.el
  const dedans = largeur - 2 * ENTRE - 8
  const vues = e.reglages.blocs.images && dedans > 420 ? a.vues.flatMap(v => { const photo = o.photos.vignette(v.png); return photo ? [{ ...v, photo }] : [] }) : []
  // Une largeur de texte s'estime : trois points sur cent de réserve, et aucun mot n'est tranché par le bord.
  const place = 0.97 * (dedans - MOT - (vues.length > 0 ? GRANDE.largeur + 16 : 0))
  const autres = x.agents.length > 1
  // Son nom se lit toujours : où il en est passe dessous quand la ligne ne tient pas les deux.
  const faits = [AGENT[a.etat].mot, a.raison, mesuresDe(o, a)].filter(Boolean).join(' · ')
  const aCote = PASTILLE_GRANDE + 3 * A_COTE + largeurDe(faits, LETTRE.point) + (autres ? largeurDe(TOUTE, LETTRE.corps) : 0)
  const enDessous = largeurDe(a.nom, LETTRE.titre) + aCote > dedans
  const ouIlEnEst = legende(o, faits, AGENT[a.etat].ton === 'mal' ? 'mal' : 'calme')
  // Mission, ce qu'il a fait, ce qu'il a rendu : les mots d'abord, puis autant de gestes qu'il reste de lignes.
  const lignes = Math.floor((haut - BORDS - TITRE - (enDessous ? LIGNE : 0) - 3 * ENTRE) / LIGNE)
  const [plusDeMots, estDetail] = [Math.max(2, Math.min(3, Math.floor(lignes / 3))), haut >= TOUT / 2]
  const enMots = (texte: string) => Math.min(estDetail ? 10 : plusDeMots, lignesPour(texte, place, LETTRE.corps))
  const [mission, fin] = [a.mission ?? '', a.etat === 'encours' ? '' : rendu(a)]
  const pour = { mission: mission ? enMots(mission) : 0, fin: fin ? enMots(fin) : 0 }
  const gestes = a.dernieres.slice(-Math.max(1, Math.min(6, lignes - pour.mission - pour.fin)))
  // Un texte coupé finit par trois points, et se lit en entier au survol.
  const dit = (mot: string, texte: string, n: number, ton: Ton | null = null) => {
    const lu = dansLaPlace(texte, place, LETTRE.corps, n, true)
    const ligne = reponseA(o, mot, corps(o, lu, n, ton))
    return lu === texte ? ligne : avecFiche(o, `zone-${mot}-${a.id}`, ligne, () => feuille(o, mot, a.nom, [corps(o, texte, 14, ton)]))
  }
  const quand = heuresDites(gestes)
  const blocs = [
    mission && dit('Mission', mission, pour.mission),
    gestes.length > 0 &&
      reponseA(
        o,
        a.etat === 'encours' ? 'En cours' : 'Fait',
        pile(o, gestes.map((g, i) => rang(o, [large(o, 48, legende(o, quand[i]!)), souple(o, legende(o, phraseQuiTient(direAction(g), place - 56, LETTRE.point)))])), 0),
      ),
    fin && dit('Obtenu', fin, pour.fin, estUnRefus(a) ? 'mal' : null),
  ].filter((b): b is JSX.Element => Boolean(b))
  const hautDeLaCarte = BORDS + TITRE + (enDessous ? LIGNE : 0) + ENTRE + (pour.mission + pour.fin + gestes.length) * LIGNE + Math.max(0, blocs.length - 1) * ENTRE
  const grande = vues[0]
  const uneVue = (v: (typeof vues)[number], i: number, l: number, ha: number) => {
    const lien = adresseOuvrable(v.fichier)
    const dessin = image(o, vignette(v.photo, l, ha, 'image', 6), v.nom, l, ha)
    const montree = avecFiche(o, `zone-vue-${a.id}-${i}`, lien ? cliquable(o, `vue-${a.id}-${i}`, `Ouvrir ${v.nom}`, () => c.ouvrir(lien), dessin) : dessin, () =>
      enFiche(o, [blocTitre(o, v.nom, v.quand ? `Vue à ${heure(v.quand)}` : '', 2)], hf => image(o, vignette(v.photo, LARGEUR_FICHE, hf, 'image'), v.nom, LARGEUR_FICHE, hf)),
    )
    return fixe(o, montree)
  }
  const lignesDeLaCarte = (
    <Box flexDirection="column" borderStyle="round" borderColor={MARQUEE.borderColor} backgroundColor={MARQUEE.backgroundColor} padding={0} paddingX={enColonnes(ENTRE + 4)} paddingY={enEcart(10)} marginLeft={enColonnes(DEBORD)} marginRight={enColonnes(0)}>
      {rang(o, [pastille(o, a.etat, PASTILLE_GRANDE), souple(o, nomDeCarte(o, a.nom, 1)), enDessous ? null : fixe(o, ouIlEnEst), autres ? fixe(o, lienDit(o, 'equipe-toute', TOUTE, () => c.choisir(cleEquipe(x)))) : null], { hauteur: TITRE, ecart: A_COTE })}
      {enDessous ? <Box marginLeft={enColonnes(PASTILLE_GRANDE + A_COTE)}>{ouIlEnEst}</Box> : null}
      <Box flexDirection="row" alignItems="flex-start" columnGap={enColonnes(16)} marginTop={enEcart(ENTRE)}>
        {souple(o, empile(o, blocs, ENTRE))}
        {grande ? (
          <Box flexDirection="column" flexShrink={0} rowGap={enEcart(16)}>
            {uneVue(grande, 0, GRANDE.largeur, GRANDE.haut)}
            {vues.length > 1 ? rang(o, vues.slice(1, 3).map((v, i) => uneVue(v, i + 1, (GRANDE.largeur - 8) / 2, 55)), { ecart: 8 }) : null}
          </Box>
        ) : null}
      </Box>
    </Box>
  )
  return { lignes: lignesDeLaCarte, haut: hautDeLaCarte, bouts: TRAIT_SIMPLE, colonne: 0 }
}

// --- La vue ---

// Une équipe, ou un de ses agents ouvert, sous son en-tête.
const uneEquipe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Equipe, agent: AgentVu | null, libre: (...rangees: number[]) => number): JSX.Element[] => {
  const { Box } = o.el
  const toute = largeurUtile(o)
  const auBordDroit = { marginRight: -enColonnes(DEBORD) }
  if (estEtroit(o)) {
    const ligne = ligneDeTete(o, c, x, agent !== null)
    if (agent) return [ligne, enGrand(o, e, c, x, agent, toute, libre(HAUT.tete)).lignes]
    return [deHautEnBas(o, [ligne], enListe(o, e, c, x, libre(HAUT.tete), { largeur: toute - 24, axe: null }), auBordDroit)]
  }
  if (agent) {
    const { lignes } = enGrand(o, e, c, x, agent, toute - CARTE - GOUTTIERE, libre())
    return [
      <Box key="equipe" flexDirection="row" alignItems="center">
        {carteDeTete(o, c, x, true)}
        {fixe(o, image(o, traitsDeCote(GOUTTIERE, 24, TRAIT_SIMPLE), '', GOUTTIERE, 24))}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0} minWidth={0} marginLeft={-enColonnes(DEBORD)}>
          {lignes}
        </Box>
      </Box>,
    ]
  }
  const colonnes = colonnesDe(x)
  if (colonnes.length > 1) return enEtapes(o, e, c, x, colonnes, libre(HAUT.axe))
  const axe = axeDe(x.agents, o.maintenant)
  return [heures(o, axe), enCoudes(o, [carteDeTete(o, c, x, false)], enListe(o, e, c, x, libre(HAUT.axe), { largeur: toute - CARTE - GOUTTIERE, axe }), GOUTTIERE, auBordDroit)]
}

const laConversation = (o: Outils, e: EtatBandeau, c: CommandesBandeau): JSX.Element[] => {
  const { Box } = o.el
  const toutes = e.equipe?.equipes ?? []
  const { equipe: x, agent } = choisie(toutes, e.choix, o.maintenant)
  if (!x) return [rang(o, [legende(o, "Aucun agent lancé d'ici.")])]
  const plusAnciennes = e.equipe?.plusAnciennes ?? 0
  if (e.reglages.niveau !== 'detail') {
    const libre = (...rangees: number[]) => place(o, [HAUT.tete, ...rangees, e.confirmation && HAUT_CONFIRME])
    return [enTete(o, c, x, toutes, plusAnciennes), ...uneEquipe(o, e, c, x, agent, libre)]
  }
  // En détail, toutes les équipes se lisent à la suite, la plus récente en haut ; un agent ouvert prend la place.
  const montrees = agent || toutes.length === 1 ? [x] : toutes
  return montrees.map(y => (
    <Box key={cleEquipe(y)} flexDirection="column" rowGap={enEcart(ECART)} marginBottom={enEcart(y === montrees[montrees.length - 1] ? 0 : 2 * ECART)}>
      {enTete(o, c, y, agent ? toutes : [y], agent ? plusAnciennes : 0)}
      {uneEquipe(o, e, c, y, agent, () => TOUT)}
    </Box>
  ))
}

// --- Tout le projet : une ligne par discussion, un arc pour chacune ---

const GRAPPES_DE_LIGNE = 5

const ligneDiscussion = (o: Outils, c: CommandesBandeau, v: Voisine, taille: Taille, largeur: number) => {
  const x = v.equipes[0]!
  // Toutes ses équipes comptent, comme dans le total du projet ; le temps passé ne se dit que s'il n'y en a qu'une.
  const agents = v.equipes.flatMap(y => y.agents)
  const etat = ouEnEst({ ...x, agents }, o.maintenant)
  const quand = quandDe(x, o.maintenant)
  const grappes = estEtroit(o) ? [] : v.equipes.slice(1, 1 + GRAPPES_DE_LIGNE).reverse()
  const libre = largeur - 18 - 3 * ECART - largeurDe(quand, LETTRE.point) - grappes.length * 20
  const enTemps = etat.suite.startsWith('en ')
  const dit = [agentsDits(agents.length), enTemps ? (v.equipes.length > 1 ? etat.mot : `${etat.mot} ${etat.suite}`) : `${etat.mot} · ${etat.suite}`].join(' · ')
  const nom = phraseQuiTient(v.estIci ? 'Cette discussion' : v.nom, libre, LETTRE.nom)
  const reste = libre - largeurDe(nom, LETTRE.nom) - 10
  const mots = taille.deuxLignes
    ? pile(o, [fort(o, nom), legende(o, phraseQuiTient(dit, libre, LETTRE.point))], 0)
    : rang(o, [fixe(o, fort(o, nom)), souple(o, legende(o, reste > 40 ? phraseQuiTient(dit, reste, LETTRE.point) : ''))], { ecart: 10 })
  return avecFiche(
    o,
    `zone-discussion-${v.cle}`,
    zone(
      o,
      `discussion-${v.cle}`,
      v.estIci ? 'Les agents de cette discussion' : `Aller à « ${v.nom} »`,
      () => (v.estIci || !v.app ? c.allerA('ici') : c.aller(v.app, v.nom)),
      rang(
        o,
        [
          fixe(o, image(o, anneauParts(tonsDe(x), 18), etat.mot, 18, 18)),
          souple(o, mots),
          grappes.length > 0 ? rang(o, grappes.map(y => fixe(o, image(o, grappe(tonsDe(y)), agentsDits(y.agents.length), 16, 16))), { ecart: 4, reste: { flexShrink: 0 } }) : null,
          fixe(o, legende(o, quand)),
        ],
        { ecart: ECART, hauteur: taille.hauteur - 2 },
      ),
      { marge: MARGE },
    ),
    () => ficheEquipe(o, x),
  )
}

const RIEN_DIT: Etat = { ton: 'calme', mot: '', estCreux: true }
const etatDe = (o: Outils, x: Equipe): Etat => {
  const { mot, ton } = ouEnEst(x, o.maintenant)
  return { ton, mot, estCreux: ton === 'calme' }
}

const discussionsDuProjet = (o: Outils, e: EtatBandeau): Voisine[] => {
  const noms = new Map(branchesDuProjet(e, o.app, { nom: '', etat: RIEN_DIT }).flatMap(b => (b.mene.genre === 'discussion' && !b.estIci ? [[b.mene.app, b.nom] as const] : [])))
  return discussionsAEquipes([
    { cle: 'ici', app: o.app, nom: nomDIci(e), estIci: true, equipes: e.equipe?.equipes ?? [] },
    ...Object.entries(e.voisines ?? {}).flatMap(([app, equipes]) => (noms.has(app) ? [{ cle: app, app, nom: noms.get(app)!, estIci: false, equipes }] : [])),
  ])
}

const leProjet = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const siennes = discussionsDuProjet(o, e)
  // Le premier relevé des autres prend quelques secondes : on le dit, pour que ce qui manque ne passe pas pour une absence.
  const attente = e.voisines === null ? rang(o, [legende(o, 'Je lis aussi les autres discussions…')], { hauteur: HAUT.axe }) : null
  if (siennes.length === 0) return attente ? [attente] : projetIci(o, e, c)
  const libre = e.reglages.niveau === 'detail' ? TOUT : place(o, [e.confirmation && HAUT_CONFIRME, estEtroit(o) ? HAUT.tete : null])
  const { taille, montres } = tailleDe(siennes.length, libre)
  const largeur = largeurUtile(o) - (estEtroit(o) ? 24 : CARTE + GOUTTIERE)
  const cachees = siennes.length - montres
  const vues = siennes.slice(0, montres)
  const pousse: Pousse = {
    lignes: empile(o, [...vues.map(v => ligneDiscussion(o, c, v, taille, largeur)), cachees > 0 ? rang(o, [legende(o, `+ ${accorder(cachees, 'autre', 'autres')}`)], { hauteur: HAUT_RESTE, reste: { paddingLeft: enColonnes(DEBORD) } }) : null], taille.entre),
    haut: hauteurDe(vues.length, cachees > 0, taille),
    bouts: boutsDe(vues.map(v => ({ etat: etatDe(o, v.equipes[0]!), arret: 0 })), cachees > 0, taille),
    colonne: 0,
  }
  const nom = e.vue.estDossierConnu ? e.vue.dossier.nom : 'Projet ?'
  const etat = ouEnEstLeProjet(siennes)
  const tons = siennes.map(v => etatDe(o, v.equipes[0]!).ton)
  const auBordDroit = { marginRight: -enColonnes(DEBORD) }
  const arbre = estEtroit(o)
    ? deHautEnBas(o, [rang(o, [fixe(o, image(o, anneauParts(tons, 18), '', 18, 18)), fixe(o, fort(o, nom)), souple(o, legende(o, `${etat.mot} · ${etat.suite}`))], { hauteur: 22 })], pousse, auBordDroit)
    : enCoudes(o, [large(o, CARTE, carte(o, nom, tons, etat))], pousse, GOUTTIERE, auBordDroit)
  return [arbre, attente].filter((x): x is JSX.Element => x !== null)
}

// Tant que les autres discussions du projet ne sont pas lues, la vue choisie reste ouverte et le dit : elle ne change pas toute seule.
export const aDesAgents = (o: Outils, e: EtatBandeau, estProjet: boolean) =>
  estProjet ? discussionsDuProjet(o, e).length > 0 || (e.voisines === null && e.montree === 'equipe') : (e.equipe?.equipes.length ?? 0) > 0

export const equipe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => (estProjet ? leProjet(o, e, c) : laConversation(o, e, c))
