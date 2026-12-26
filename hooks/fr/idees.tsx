// « Idées » : des pistes à prendre ou à écarter. Celles des modèles d'abord, puis ce qui rendrait un livrable meilleur ; sans elles,
// ce que la barre a repéré toute seule, et elle le dit. Rien ne part seul : la phrase s'écrit dans le champ, la personne l'envoie.
import type { Demande, Idee, Projet } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { blocTexte, blocTitre, enFiche } from './blocs'
import { LARGEUR_FICHE, avecFiche, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { texteCodex, texteRepartir } from './credit'
import { svg } from './dessin'
import { livrablesDIci } from './discussion'
import { mesureDe, phraseRecentrer, signaux } from './gps'
import type { Signal } from './gps'
import { vignette } from './icones'
import { majuscule, phraseEnLignes, phraseQuiTient, seLitEn } from './lettres'
import { auBordDroit, corps, direNote, enColonnes, iconeDe, large, legende, lienDit, pile, rang, rangGestes, trace, zone } from './lignes'
import { bulle, entetePanneau, ideesDIci, jetonMot, largeurDe, tenir, voirLaSuite } from './panneaux'
import { CURSEUR, abreger, citer, gesteDe, gesteDemande, gesteIdee } from './phrases'
import type { Geste } from './phrases'
import { accorder, attendToi, estFini, estOuverte, etapeCourante, gardes, sansAccents } from './regle'
import { estEtroit } from './tableau'

const SANS_RISQUE = "Rien ne part, rien n'est publié et rien n'est payé sans mon accord."
const AUTEURS = { claude: 'Claude', codex: 'Codex' } as const
const EFFORTS = { petit: 'Petit', moyen: 'Moyen', grand: 'Grand' } as const
const LA_BARRE = 'La barre'

type Piste = {
  titre: string
  pourquoi: string
  detail: string // au survol, la raison en entier
  effort: string
  par: string
  geste: Geste // le mot du bouton, et la phrase qu'il écrit
  prendre: () => unknown
  ecarter: (() => unknown) | null
  livrable: Projet | null // ce qu'elle touche : son image se voit au survol
}

// Un nom long prend toute la ligne : son début suffit.
const nommer = (s: string) => citer(abreger(s.split(/\s:\s/)[0]!, 44))

// --- Celles des modèles, et ce qui rendrait un livrable meilleur ---

const viseDe = (d: Demande, texte: string) => gardes(d.projets).find(p => sansAccents(texte).includes(sansAccents(p.nom))) ?? null

const duModele = (c: CommandesBandeau, d: Demande, idee: Idee): Piste => ({
  titre: idee.titre,
  pourquoi: idee.pourquoi ?? '',
  detail: idee.pourquoi ?? '',
  effort: idee.effort ? EFFORTS[idee.effort] : '',
  par: AUTEURS[idee.par ?? 'claude'],
  geste: { verbe: 'Prendre', texte: gesteIdee(d, idee) },
  prendre: () => c.prendreIdee(d, idee),
  ecarter: () => c.ecarterIdee(d, idee),
  livrable: viseDe(d, `${idee.titre} ${idee.pourquoi ?? ''}`),
})

// Un avis se signe librement (« juge-visuel », « Relecteur ») : il se lit comme un nom.
const signer = (par: string) => majuscule(par.replace(/-/g, ' '))

const ameliorations = (e: EtatBandeau, c: CommandesBandeau): Piste[] =>
  livrablesDIci(e).flatMap(({ demande, projet, avis }) =>
    (avis?.mieux ?? []).map(texte => {
      const pourquoi = `${nommer(projet.nom)} · ${direNote(avis!.note)} sur 10`
      return { titre: texte, pourquoi, detail: pourquoi, effort: '', par: signer(avis!.par), geste: { verbe: 'Prendre', texte: '' }, prendre: () => c.ameliorer(demande, projet, texte), ecarter: null, livrable: projet }
    }),
  )

// --- Ce que la barre voit toute seule : rien d'inventé, chaque piste vient d'un fait du suivi ---

type Fait = { titre: string; pourquoi: string; detail?: string; geste: Geste; prendre: () => unknown; livrable?: Projet }

const quiAttend = (e: EtatBandeau, c: CommandesBandeau, d: Demande): Fait[] => {
  const projets = gardes(e.vue.projets)
  const attente = projets.find(p => !estFini(p) && attendToi(p))
  const bloque = projets.find(p => p.etat === 'bloque' && p !== attente)
  const sur = (p: Projet, titre: string, defaut: string): Fait => ({ titre: `${titre} ${nommer(p.nom)}`, pourquoi: abreger(p.note, 150) || defaut, geste: gesteDe(d, p), prendre: () => c.geste(d, p), livrable: p })
  return [
    ...(attente ? [sur(attente, 'Réponds pour', 'La suite dépend de toi')] : []),
    ...(!attente && estOuverte(d) && attendToi(d) ? [{ titre: 'Réponds, et la suite repart', pourquoi: abreger(d.note, 150) || 'La suite dépend de toi', geste: gesteDemande(d), prendre: () => c.gesteDemande(d) }] : []),
    ...(bloque ? [sur(bloque, 'Débloque', 'Retient la suite')] : []),
  ]
}

const DERIVES: [string, string][] = [
  ['Étape longue', "Coupe l'étape en deux"],
  ['En sommeil', 'Relance ce travail, ou range-le'],
  ['Dispersé', "Finis-en un avant d'en ouvrir un autre"],
]
const quiDerive = (alertes: Signal[], c: CommandesBandeau, d: Demande): Fait[] =>
  DERIVES.flatMap(([mot, titre]) =>
    alertes
      .filter(s => s.mot === mot)
      .map(s => {
        const texte = phraseRecentrer(d, [s])
        return { titre, pourquoi: mot, detail: s.texte, geste: { verbe: 'Me recentrer', texte }, prendre: () => c.recentrer(texte) }
      }),
  )

const laSuite = (c: CommandesBandeau, d: Demande): Fait[] => {
  const etape = etapeCourante(d)
  if (!etape) return []
  const suivante = (d.etapes ?? []).filter(x => !x.fait)[1]?.nom
  return [{ titre: `Finis ${nommer(etape)}`, pourquoi: suivante ? `Puis ${nommer(suivante)}` : 'Dernière étape', geste: { verbe: 'Continuer', texte: gesteDemande(d).texte }, prendre: () => c.gesteDemande(d) }]
}

const leCredit = (alertes: Signal[], e: EtatBandeau, c: CommandesBandeau): Fait[] =>
  alertes.flatMap((s): Fait[] => {
    if (s.mot === 'Conversation lourde') {
      const texte = texteRepartir(e)
      return [{ titre: 'Repars dans une discussion neuve', pourquoi: 'Discussion lourde', detail: s.texte, geste: { verbe: 'Repartir léger', texte }, prendre: () => c.nouvelle(texte) }]
    }
    if (s.mot !== 'Crédit court' || !e.conso?.codex) return []
    const texte = texteCodex(e)
    return [{ titre: 'Confie une étape à Codex', pourquoi: 'Crédit court', detail: s.texte, geste: { verbe: 'Confier à Codex', texte }, prendre: () => c.recentrer(texte) }]
  })

const faireRelire = (d: Demande, p: Projet) =>
  `Fais relire ${citer(p.nom)}, de la demande ${citer(d.titre)}, par un regard neuf : sur ordinateur, sur téléphone, comme quelqu'un qui le découvre. Corrige ce qui cloche, puis montre-moi avant et après. ${SANS_RISQUE}`
const demanderImage = (d: Demande, p: Projet) =>
  `Fais une vraie capture de ${citer(p.nom)}, de la demande ${citer(d.titre)}, et range-la dans la barre pour que je voie où ça en est. Ne change rien d'autre.`
const ecrireBut = (d: Demande) => `Le but de ${citer(d.titre)}, en une phrase : ${CURSEUR}\nRange-le dans le suivi, puis dis-moi si la prochaine étape sert bien ce but.`

const leSoin = (e: EtatBandeau, c: CommandesBandeau, d: Demande): Fait[] => {
  const libres = gardes(e.vue.projets).filter(p => p.etat !== 'bloque' && !attendToi(p))
  const pret = libres.find(p => p.etat === 'developpe')
  const sansImage = libres.find(p => !p.apercu && p.etat !== 'a-faire')
  const poser = (titre: string, pourquoi: string, verbe: string, texte: string, livrable?: Projet): Fait => ({ titre, pourquoi, geste: { verbe, texte }, prendre: () => c.recentrer(texte), ...(livrable ? { livrable } : {}) })
  return [
    ...(pret ? [poser(`Fais relire ${nommer(pret.nom)}`, 'Prêt, pas encore en ligne', 'Faire relire', faireRelire(d, pret), pret)] : []),
    ...(sansImage ? [poser(`Montre ${nommer(sansImage.nom)} en image`, 'Aucun aperçu', "Demander l'image", demanderImage(d, sansImage), sansImage)] : []),
    ...(d.impact ? [] : [poser('Écris le but en une phrase', 'But pas encore écrit', 'Écrire le but', ecrireBut(d))]),
  ]
}

const pistesDeLaBarre = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande): Piste[] => {
  const alertes = signaux({ tete: d, ici: e.ici, aToi: e.aToi, conso: mesureDe(e.conso, o.maintenant), ids: e.ids, maintenant: o.maintenant })
  return [...quiAttend(e, c, d), ...quiDerive(alertes, c, d), ...laSuite(c, d), ...leCredit(alertes, e, c), ...leSoin(e, c, d)].map(f => ({
    ...f,
    detail: f.detail ?? f.pourquoi,
    effort: '',
    par: LA_BARRE,
    ecarter: null,
    livrable: f.livrable ?? null,
  }))
}

// --- Une ligne : l'idée, sa raison, ce qu'elle coûte, qui la propose, la prendre ou l'écarter ---

const HAUT_LIGNE = 44
const ENTRE_LIGNES = 8 // jamais zéro : sans écart, l'application ajoute de l'air autour du bouton plein
const HAUT_PHOTO = 112
const PAR_PAGE = 4
const PAR_PAGE_SERREE = 3 // le temps de dire ce qu'un clic vient de faire

const ficheDe = (o: Outils, x: Piste) => {
  const photo = x.livrable ? o.photos.vignette(x.livrable.apercu) : null
  return enFiche(
    o,
    [
      blocTitre(o, x.titre, [x.par === LA_BARRE ? 'Repéré par la barre' : x.par, x.effort && `effort ${x.effort.toLowerCase()}`].filter(Boolean).join(' · ')),
      x.detail && blocTexte(o, x.detail, photo ? 3 : 5),
    ],
    photo && x.livrable ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, iconeDe(x.livrable!)), `Aperçu de ${x.livrable!.nom}`, LARGEUR_FICHE, haut) : null,
    HAUT_PHOTO,
  )
}

// Pas de croix parmi les icônes communes : celle-ci suit le jour et la nuit comme elles.
const CROIX = svg(
  16,
  16,
  '<path d="m4.8 4.8 6.4 6.4M11.2 4.8l-6.4 6.4" fill="none" stroke="var(--i)" stroke-width="1.4" stroke-linecap="round"/>',
  ':root{--i:rgba(0,0,0,.45)}@media (prefers-color-scheme:dark){:root{--i:rgba(255,255,255,.5)}}',
)
const POUR_LA_CROIX = 21 // sa zone déborde un peu à droite : la croix tombe sous le chevron de l'en-tête
const croix = (o: Outils, cle: string, label: string, presser: () => unknown) => {
  const { Box } = o.el
  return zone(
    o,
    cle,
    label,
    presser,
    <Box flexDirection="row" alignItems="center" justifyContent="center" width={enColonnes(24)} height={enLignes(22)}>
      {image(o, CROIX, '', 16, 16)}
    </Box>,
  )
}

// La largeur d'une colonne de mots : celle du plus long, pour que les lignes tombent les unes sous les autres.
const colonneDe = (mots: string[], corpsDuTexte: number, autour: number) => {
  const plusLong = Math.max(0, ...mots.map(m => largeurDe(m, corpsDuTexte)))
  return plusLong > 0 ? plusLong + autour : 0
}
const NOM_LARGE = 96 // au-delà, l'auteur se raccourcit : l'idée passe avant lui
type Colonnes = { effort: number; par: number; geste: number; ecarter: number }
const ICONE = 16
const ecartDe = (o: Outils) => (estEtroit(o) ? 8 : 12)
// Ce qui reste au texte une fois l'icône et les colonnes posées.
const placeDuTexte = (o: Outils, l: Colonnes) => {
  const colonnes = [ICONE, l.geste, l.ecarter, ...(estEtroit(o) ? [] : [l.effort, l.par])].filter(x => x > 0)
  return largeurUtile(o) - colonnes.reduce((t, x) => t + x + ecartDe(o), 0)
}

const ligneDe = (o: Outils, x: Piste, i: number, l: Colonnes) => {
  const { Box } = o.el
  const serre = estEtroit(o)
  const place = placeDuTexte(o, l)
  // Un titre trop long pour sa ligne en prend deux, à la place de la raison : elle se lit en entier au survol.
  const tient = seLitEn(x.titre, 1, place)
  const raison = tient ? phraseQuiTient(serre ? [x.effort, x.pourquoi].filter(Boolean).join(' · ') : x.pourquoi, place) : ''
  return avecFiche(
    o,
    `idee-${i}`,
    rangGestes(
      o,
      [
        trace(o, 'idee', 'autre'),
        souple(o, pile(o, [corps(o, tient ? x.titre : phraseEnLignes(x.titre, 2, place), 2), raison !== '' && legende(o, raison)], 0)),
        !serre && l.effort > 0 && large(o, l.effort, legende(o, x.effort)),
        !serre && large(o, l.par, legende(o, tenir(x.par, l.par, 12))),
        <Box flexDirection="row" justifyContent="flex-end" flexShrink={0} width={enColonnes(l.geste)}>
          {auBordDroit(o, lienDit(o, `idee-prendre-${i}`, x.geste.verbe, x.prendre))}
        </Box>,
        l.ecarter > 0 && large(o, l.ecarter, x.ecarter ? croix(o, `idee-ecarter-${i}`, `Écarter : ${x.titre}`, x.ecarter) : <Box />),
      ],
      ecartDe(o),
      { minHeight: enLignes(HAUT_LIGNE) },
    ),
    () => ficheDe(o, x),
  )
}

// --- Dessous : en demander d'autres ---

const demander = (o: Outils, c: CommandesBandeau, d: Demande) => [
  fixe(o, legende(o, 'Demander à')),
  bulle(o, 'zone-idees-claude', jetonMot(o, 'idees-claude', 'Demander des idées à Claude', 'Claude', () => c.demanderIdees(d)), 'Trois pistes, ici même'),
]

export const ideesIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const { Box } = o.el
  const { tete } = e.vue
  const proposees = [...ideesDIci(e).map(({ demande, idee }) => duModele(c, demande, idee)), ...ameliorations(e, c)]
  const pistes = proposees.length > 0 || !tete ? proposees : pistesDeLaBarre(o, e, c, tete)
  const parPage = e.confirmation ? PAR_PAGE_SERREE : PAR_PAGE
  const pages = Math.max(1, Math.ceil(pistes.length / parPage))
  const page = e.page % pages
  const vues = pistes.slice(page * parPage, (page + 1) * parPage)
  const colonnes: Colonnes = {
    effort: colonneDe(pistes.map(x => x.effort), 12, 0),
    par: Math.min(NOM_LARGE, colonneDe(pistes.map(x => x.par), 12, 0)),
    geste: colonneDe(pistes.map(x => x.geste.verbe), 13, 2),
    ecarter: pistes.some(x => x.ecarter) ? POUR_LA_CROIX : 0,
  }
  const reste = pistes.length - vues.length
  return [
    entetePanneau(o, e, c, 'idees'),
    vues.length > 0 ? pile(o, vues.map((x, i) => ligneDe(o, x, i, colonnes)), ENTRE_LIGNES) : rang(o, [legende(o, 'Aucune idée encore')], { hauteur: 24 }),
    ...(tete || reste > 0
      ? [
          rangGestes(o, [
            ...(tete ? demander(o, c, tete) : []),
            <Box flexGrow={1} />,
            reste > 0 && voirLaSuite(o, 'Voir les autres idées', `+ ${accorder(reste, 'autre', 'autres')}`, () => c.tourner((page + 1) % pages), 'marginRight'),
          ]),
        ]
      : []),
  ]
}
