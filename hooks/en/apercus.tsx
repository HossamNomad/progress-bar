// La vue « Aperçus » : tout ce qui a été construit, en images. Une ligne pour trier par état, puis la grille ; rien d'autre.
// Structure relevée sur Programa (cartes de projet) et Manus (galerie).
import type { EtatProjet } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { GRIS, avecFiche, cliquable, dire, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { largeurTexte, tuile } from './dessin'
import { bougeLe, cleLivrable, demandesDIci, livrablesDIci, refusesDIci, sesProjets } from './discussion'
import type { Livrable } from './discussion'
import { cheminVers, nomNet } from './familles'
import { CHASSE, boutonTrait, enGrand, iconeDuLivrable, nomCourt } from './fiche'
import { ficheLivrable, quand } from './fiches'
import { sorteDe as esquisseDe, vignette } from './icones'
import type { Icone, Ton } from './icones'
import { majuscule, motsQuiTiennent, titreQuiTient } from './lettres'
import { EN_GESTE, NEUTRE, TEINTE, boutonIcone, direNote, empile, enColonnes, etatDit, feuille, legende, lienDit, ligneDite, pile, point, rang, tonNote, trace, zone } from './lignes'
import { accorder, attendToi, estConversation, estFilm, estRefuse, gardes, largeurPleine, lienDeCreation, nomCreation, pourcentProjet } from './regle'
import { estEtroit } from './tableau'

const HAUT_FILTRES = 24
const MARGE = 8 // de chaque côté du mot d'un filtre
const ENTRE_IMAGE_ET_NOM = 5
const LIGNE = 17

// --- Les états, un par livrable : ce qui attend la personne passe avant l'avancement ---

type Sorte = EtatProjet | 'toi'
const SORTES: { cle: Sorte; mot: string; ton: Ton; estCreux?: boolean }[] = [
  { cle: 'toi', mot: 'Your turn', ton: 'toi' },
  { cle: 'en-cours', mot: 'In progress', ton: 'encours' },
  { cle: 'developpe', mot: 'Ready', ton: 'autre' },
  { cle: 'deploye', mot: 'Live', ton: 'bien' },
  { cle: 'fait', mot: 'Done', ton: 'bien' },
  { cle: 'bloque', mot: 'Blocked', ton: 'mal' },
  { cle: 'a-faire', mot: 'To do', ton: 'calme', estCreux: true },
  { cle: 'refuse', mot: 'Declined', ton: 'calme', estCreux: true },
]
const sorteDe = ({ projet: p }: Livrable): Sorte => (p.etat !== 'bloque' && attendToi(p) ? 'toi' : p.etat)

// Le filtre vit dans « choix » : « À toi » n'est pas un état du suivi, et la commande des états ferait quitter le projet.
const CHOIX = 'etat:'
export const GRILLE = 'grille'
/** La grille se montre quand on l'a demandée, ou quand on y trie ; sinon la vitrine. */
export const estEnGrille = (e: EtatBandeau) => e.choix === GRILLE || e.choix?.startsWith(CHOIX) === true || (e.choix === null && e.filtre !== null)
const filtreDe = (e: EtatBandeau): Sorte | null => (e.choix?.startsWith(CHOIX) ? (e.choix.slice(CHOIX.length) as Sorte) : e.filtre)
const trier = (c: CommandesBandeau, sorte: Sorte | null) => () => {
  c.choisir(sorte ? `${CHOIX}${sorte}` : GRILLE)
  return c.tourner(0)
}

// --- Ce qui se montre : les livrables d'ici, ou ceux de tout le projet, ceux d'ici d'abord ---

const voisinesDe = ({ vue }: EtatBandeau) => {
  const siennes = demandesDIci(vue)
  return vue.ouvertes.filter(d => !siennes.some(x => x.id === d.id))
}
const projetsDuDossier = ({ vue }: EtatBandeau, d: Livrable['demande']) => (vue.estDossierConnu && vue.dossier.cle ? sesProjets(d, vue.dossier.cle) : (d.projets ?? []))

export const livrablesDuProjet = (e: EtatBandeau): Livrable[] => {
  const rangDe = (l: Livrable) => (l.projet.etat === 'a-faire' ? 2 : 0) + (l.projet.apercu ? 0 : 1)
  const dIci = livrablesDIci(e)
  const vus = new Set(dIci.map(cleLivrable))
  // Une image du projet rangée sous la demande d'un autre, ou sous une demande finie, en fait partie elle aussi.
  const leurs = [...voisinesDe(e).flatMap(demande => gardes(projetsDuDossier(e, demande)).map(projet => ({ demande, projet }))), ...e.vue.avancees]
    .map(({ demande, projet }) => ({ demande, projet, avis: projet.avis ?? null, estNeuf: false }))
    .filter(l => !vus.has(cleLivrable(l)) && Boolean(vus.add(cleLivrable(l))))
    .sort((a, b) => rangDe(a) - rangDe(b) || bougeLe(b.projet) - bougeLe(a.projet))
  return [...dIci, ...leurs]
}

export const refusesDuProjet = (e: EtatBandeau): Livrable[] => [
  ...refusesDIci(e.vue),
  ...voisinesDe(e).flatMap(demande => projetsDuDossier(e, demande).filter(estRefuse).map(projet => ({ demande, projet, avis: projet.avis ?? null, estNeuf: false }))),
]

// La discussion qui l'a construit, par son nom ; sans nom connu, sa demande.
export const dOu = (o: Outils, e: EtatBandeau, { demande: d }: Livrable) => {
  if (demandesDIci(e.vue).some(x => x.id === d.id) && !e.vue.estSuivie) return 'Here'
  const noeud = e.famille && estConversation(d.app) && d.app !== o.app ? cheminVers(e.famille.racine, d.app).at(-1) : undefined
  return nomCourt(noeud ? nomNet(noeud.titre) : d.titre)
}

// --- Vitrine ou grille : les deux façons de regarder les mêmes créations ---

const DEUX_VUES = [{ cle: 'montrer-vitrine', mot: 'Showcase', icone: 'vitrine', choix: 'vitrine' }, { cle: 'montrer-grille', mot: 'Grid', icone: 'apercus', choix: GRILLE }] as const
export const LARGEUR_DU_CHOIX = { mots: 158, icones: 58, retour: 26 }
export const choixDeVue = (o: Outils, c: CommandesBandeau, enGrille: boolean, avecMots: boolean) => {
  const { Box } = o.el
  return (
    <Box key="choix-de-vue" flexDirection="row" flexShrink={0} columnGap={enColonnes(2)} borderStyle="round" borderColor={NEUTRE.filet} backgroundColor={NEUTRE.fond} padding={0}>
      {DEUX_VUES.map(v => {
        const estChoisie = enGrille === (v.choix === GRILLE)
        const signe = trace(o, v.icone, estChoisie ? 'encours' : null, 14)
        const contenu = avecMots ? [signe, fixe(o, dire(o, v.mot, { taille: 'caption', ...(estChoisie ? { graisse: 'medium' } : { couleur: GRIS }) }))] : [signe]
        return zone(o, v.cle, v.mot, () => c.choisir(v.choix), rang(o, contenu, { ecart: 5, hauteur: 20 }), { marge: avecMots ? 7 : 6, choisie: estChoisie })
      })}
    </Box>
  )
}
// En étroit, les états gardent la place : une seule icône ramène à la vitrine.
const versLaVitrine = (o: Outils, c: CommandesBandeau) => fixe(o, boutonIcone(o, 'montrer-vitrine', 'Showcase', 'vitrine', () => c.choisir('vitrine')))

// --- La ligne des états ---

const LETTRE = 7.4 // la largeur moyenne d'une lettre de 14 pixels
const ENTRE_FILTRES = 4
type Filtre = { cle: Sorte | null; mot: string; n: number; ton?: Ton; estCreux?: boolean }
const largeurDe = (f: Filtre) => (f.mot.length + String(f.n).length) * LETTRE + 6 + 18 + (f.ton ? 13 : 0) + ENTRE_FILTRES

// Ceux qui tiennent, dans leur ordre : le filtre choisi toujours, puis ce qui attend un regard ; les autres derrière « + 2 ».
const D_ABORD: (Sorte | null)[] = [null, 'toi', 'developpe', 'deploye']
const quiTiennent = (filtres: Filtre[], choisi: Sorte | null, place: number) => {
  const total = filtres.reduce((t, f) => t + largeurDe(f), 0)
  if (total <= place) return { vus: filtres, reste: [] }
  const poids = ({ cle }: Filtre) => (cle === choisi ? 2 : D_ABORD.includes(cle) ? 1 : 0)
  let libre = place - 40
  const pris = [...filtres].sort((a, b) => poids(b) - poids(a)).filter(f => (libre -= largeurDe(f)) >= 0)
  return { vus: filtres.filter(f => pris.includes(f)), reste: filtres.filter(f => !pris.includes(f)) }
}

const contenuDuFiltre = (o: Outils, f: Filtre, estChoisi: boolean) => [
  f.ton && point(o, f.ton, f.estCreux),
  fixe(o, dire(o, f.mot, estChoisi ? { graisse: 'semibold' } : { couleur: GRIS })),
  fixe(o, dire(o, String(f.n), { couleur: GRIS })),
]

const filtre = (o: Outils, c: CommandesBandeau, f: Filtre, estChoisi: boolean) =>
  zone(o, `filtre-${f.cle ?? 'tout'}`, `${f.mot}: ${accorder(f.n, 'creation', 'creations')}`, trier(c, f.cle), rang(o, contenuDuFiltre(o, f, estChoisi), { ecart: 6, hauteur: HAUT_FILTRES - 2 }), { marge: MARGE, choisie: estChoisi })

// Un clic passe au suivant de ceux qui ne se voient pas : de clic en clic, tous y passent, même sans survol.
const rangDuFiltre = (cle: Sorte | null) => SORTES.findIndex(s => s.cle === cle)
const autresFiltres = (o: Outils, c: CommandesBandeau, reste: Filtre[], choisi: Sorte | null) =>
  avecFiche(
    o,
    'zone-filtres',
    zone(o, 'filtres-suite', `Other states: ${reste.map(f => f.mot).join(', ')}`, trier(c, (reste.find(f => rangDuFiltre(f.cle) > rangDuFiltre(choisi)) ?? reste[0]!).cle), rang(o, [dire(o, `+ ${reste.length}`, { couleur: GRIS })], { hauteur: HAUT_FILTRES - 2 }), { marge: MARGE }),
    () =>
      pile(
        o,
        reste.map(f => zone(o, `suite-${f.cle}`, f.mot, trier(c, f.cle), rang(o, [f.ton && point(o, f.ton, f.estCreux), souple(o, dire(o, f.mot)), fixe(o, legende(o, String(f.n)))], { hauteur: 28 }), { marge: 6 })),
        0,
      ),
    EN_GESTE,
    160,
  )

// Ce qui a été écarté n'est jamais perdu : la liste au survol, avec de quoi reprendre chacun.
const refuses = (o: Outils, c: CommandesBandeau, siens: Livrable[], estChoisi: boolean) =>
  avecFiche(
    o,
    'zone-refuses',
    zone(o, 'filtre-refuse', `${accorder(siens.length, 'declined creation', 'declined creations')}`, trier(c, estChoisi ? null : 'refuse'), rang(o, [dire(o, `Declined · ${siens.length}`, estChoisi ? { taille: 'caption', graisse: 'semibold' } : { taille: 'caption', couleur: GRIS })], { hauteur: HAUT_FILTRES - 2 }), { marge: MARGE, choisie: estChoisi }),
    () =>
      feuille(
        o,
        accorder(siens.length, 'declined', 'declined'),
        '',
        siens.slice(0, 5).map((l, i) =>
          ligneDite(o, {
            photo: image(o, vignette(o.photos.timbre(l.projet.apercu), 40, 25, iconeDuLivrable(l.projet), 5), '', 40, 25),
            texte: l.projet.nom,
            detail: l.projet.refus?.raison ?? quand(o, l.projet.refus?.le ?? l.projet.etatLe),
            geste: lienDit(o, `reprendre-${i}`, 'Resume', () => c.reprendre(l.demande, l.projet)),
          }),
        ),
      ),
    EN_GESTE,
  )

const pages = (o: Outils, c: CommandesBandeau, page: number, combien: number) =>
  rang(
    o,
    [
      boutonTrait(o, 'page-avant', 'Previous page', 'avant', () => c.tourner((page - 1 + combien) % combien)),
      legende(o, `${page + 1}/${combien}`),
      boutonTrait(o, 'page-apres', 'Next page', 'apres', () => c.tourner((page + 1) % combien)),
    ],
    { ecart: 0, reste: { flexShrink: 0 } },
  )

// --- Les noms : courts et entiers, raccourcis de la même façon dans toute la grille ---

const CORPS = 12
const tient = (t: string, px: number) => largeurTexte(t, CORPS) <= px * CHASSE

const LIAISON = '(?:à|au|aux|avec|chez|dans|de|depuis|des|du|en|et|la|le|les|ou|où|par|pour|que|qui|sa|sans|ses|son|sous|sur|ta|tes|ton|un|une|vers)'
const DEBUT: [RegExp, RegExp] = [/^(\S+) /, new RegExp(`^(?:${LIAISON} )*(?:[dl]['’])?`, 'i')]
const FIN: [RegExp, RegExp] = [/ (\S+)$/, new RegExp(`(?: ${LIAISON})*$`, 'i')]
const MOT_SEUL = /\p{L}{3}/u // de quoi se comprendre encore
const PHRASE = new RegExp(`[·:,«(–]| ${LIAISON} `, 'i')

const clef = (mot: string) => mot.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/s$/, '')
const mots = (nom: string) => nom.split(' ')

// Au bord d'un nom, les mots en trop tombent avec les petits mots qui les reliaient ; jamais jusqu'à ne plus rien dire.
// À la fin, seulement derrière un nom simple : « Envol · évolution » et « Démo des 15 couvreurs » gardent leur dernier mot.
const sansBords = (nom: string, enTrop: Set<string>, bords: [RegExp, RegExp][]) => {
  const reste = bords.reduce((dit, [bord, liens]) => {
    const sans = mots(dit).reduce(court => (enTrop.has(clef(bord.exec(court)?.[1] ?? '')) ? court.replace(bord, '').replace(liens, '') : court), dit)
    return bord === FIN[0] && PHRASE.test(sans) ? dit : sans
  }, nom)
  return MOT_SEUL.test(reste) ? majuscule(reste) : nom
}

// Deux sortes de mots en trop : ce que l'image dit déjà (« Site », en tête), et ce que presque tous se partagent (« Montgolfière »).
// Un mot tombe partout ou nulle part, seulement s'il empêche un nom de tenir, et jamais deux livrables ne finissent au même nom.
const DEJA_DIT = new Set(['site', 'page', 'film', 'video', 'visuel', 'maquette'])
const partage = (combien: number, total: number) => combien > 4 || (combien > 2 && combien * 2 > total)
const nomsCourts = (noms: string[], places: number[]) => {
  const fois = new Map<string, number>()
  for (const nom of noms) for (const mot of new Set(mots(nom).map(clef))) if (mot.length > 3) fois.set(mot, (fois.get(mot) ?? 0) + 1)
  const passes: [(mot: string) => boolean, [RegExp, RegExp][]][] = [
    [mot => DEJA_DIT.has(mot), [DEBUT]],
    [mot => partage(fois.get(mot) ?? 0, noms.length), [DEBUT, FIN]],
  ]
  return passes
    .reduce((dits, [peutTomber, bords]) => {
      const longs = dits.filter((nom, i) => !tient(nom, places[i]!))
      const enTrop = new Set(longs.flatMap(nom => [mots(nom)[0]!, mots(nom).at(-1)!].map(clef)).filter(peutTomber))
      const reduits = dits.map(nom => sansBords(nom, enTrop, bords))
      return reduits.map((nom, i) => (reduits.indexOf(nom) === reduits.lastIndexOf(nom) ? nom : dits[i]!))
    }, noms)
    .map((nom, i) => motsQuiTiennent(nom, places[i]!))
}

// --- Une case : l'image, puis une ligne ---

type Mesure = { colonnes: number; l: number; h: number; ecart: number; sous: boolean }

const imageDe = (o: Outils, source: string | null, nom: string, m: Mesure, icone: Icone) => image(o, vignette(source, m.l, m.h, icone), nom, m.l, m.h)

// Ce que la ligne laisse au nom : le point, et selon le cas l'icône du film et la note.
const placeDuNom = ({ projet: p, avis }: Livrable, m: Mesure) => m.l - 13 - (estFilm(p) ? 20 : 0) - (avis ? 26 : 0)

const caseDe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, l: Livrable, photo: string | null, m: Mesure, nom: string) => {
  const { demande: d, projet: p, avis } = l
  const cle = cleLivrable(l)
  const etat = etatDit(p)
  const ton = avis ? tonNote(avis.note) : 'calme'
  return avecFiche(
    o,
    `case-${cle}`,
    cliquable(
      o,
      `ouvrir-${cle}`,
      [p.nom, etat.mot, avis ? `${direNote(avis.note)} out of 10` : ''].filter(Boolean).join(', '),
      () => c.ouvrirFiche(d, p),
      empile(
        o,
        [
          image(o, tuile({ photo, etat: p.etat, pct: pourcentProjet(p), sorte: esquisseDe(iconeDuLivrable(p)) }, m.l, m.h), p.nom, m.l, m.h),
          empile(
            o,
            [
              rang(
                o,
                [
                  point(o, etat.ton, etat.estCreux),
                  souple(o, dire(o, nom, { taille: 'caption' })),
                  estFilm(p) && trace(o, 'film', null, 14),
                  avis && fixe(o, dire(o, direNote(avis.note), { taille: 'caption', graisse: 'medium', couleur: TEINTE[ton] })),
                ],
                { ecart: 6, hauteur: LIGNE },
              ),
              m.sous ? legende(o, motsQuiTiennent(dOu(o, e, l), m.l)) : null,
            ],
            0,
          ),
        ],
        ENTRE_IMAGE_ET_NOM,
      ),
    ),
    () => ficheLivrable(o, c, `fiche-${cle}`, l, true),
    { width: enColonnes(m.l), flexShrink: 0 },
  )
}

// Des rangées pleines : une rangée incomplète garde ses colonnes, pour que chaque image reste sous celle du dessus.
const grille = (o: Outils, cases: JSX.Element[], m: Mesure, minimum = 0) => {
  const { Box } = o.el
  const vides = Array.from({ length: (m.colonnes - (cases.length % m.colonnes)) % m.colonnes }, (_, i) => <Box key={`vide-${i}`} width={enColonnes(m.l)} flexShrink={0} />)
  const toutes = [...cases, ...vides]
  return empile(
    o,
    Array.from({ length: toutes.length / m.colonnes }, (_, i) => rang(o, toutes.slice(i * m.colonnes, (i + 1) * m.colonnes), { ecart: 0, aligne: 'flex-start', reste: { key: `rangee-${i}`, justifyContent: 'space-between' } })),
    m.ecart,
    minimum > 0 ? { minHeight: enLignes(minimum) } : {},
  )
}

const RANGEES = 2
const SOUS_IMAGE = ENTRE_IMAGE_ET_NOM + LIGNE

// La place d'une page pleine : une page ou un filtre plus court la garde, pour que rien ne bouge sous la souris.
const hautDe = (h: number, ecart: number) => RANGEES * (h + SOUS_IMAGE) + (RANGEES - 1) * ecart

// Les images se partagent la largeur, assez loin les unes des autres pour que la note de l'une ne se lise pas avec la suivante.
// Aux deux tailles de l'application, la gouttière tombe sur un nombre entier de pixels : à cheval sur deux, un point d'état devient ovale.
const gouttiere = (o: Outils, colonnes: number) => (estEtroit(o) ? (colonnes === 2 ? 12 : 13) : colonnes === 3 ? 14 : 15)
const part = (o: Outils, colonnes: number) => Math.floor((largeurPleine(o.colonnes) - 1 - gouttiere(o, colonnes) * (colonnes - 1)) / colonnes)

// « total » : tout ce qu'il y a, avant de trier ; « n » : ce que le filtre laisse.
// Ce qu'un clic vient de faire se dit au-dessus : les images lui cèdent la hauteur d'une ligne. Peu d'images : elles prennent la place.
const mesureDe = (o: Outils, e: EtatBandeau, total: number, n: number, sous: boolean): Mesure & { minimum: number } => {
  const aConfirmer = e.confirmation !== null
  const ecart = estEtroit(o) ? 8 : 12
  const base = estEtroit(o) ? 3 : Math.max(3, Math.round(largeurPleine(o.colonnes) / 187))
  const h = estEtroit(o) ? Math.min(aConfirmer ? 80 : 100, Math.round(part(o, base) * 0.555)) : aConfirmer ? 73 : 98
  const minimum = total > base ? hautDe(h, ecart) : 0
  const mesure = (colonnes: number, haut: number) => ({ colonnes, l: part(o, colonnes), h: haut - (sous ? LIGNE : 0), ecart, sous, minimum })
  if (estEtroit(o)) return n <= 2 ? mesure(2, Math.round(part(o, 2) * 0.625)) : mesure(base, h)
  if (n <= 2 && minimum > 0) return mesure(2, minimum - SOUS_IMAGE)
  return n <= 3 ? mesure(3, 150) : mesure(base, h)
}

// --- Rien au suivi : ce que la discussion a créé ---

const creees = (o: Outils, e: EtatBandeau, c: CommandesBandeau): JSX.Element => {
  const { contexte } = e
  const creations = contexte && !e.vue.estSuivie ? contexte.apercus : []
  if (!contexte || creations.length === 0) return rang(o, [legende(o, 'Nothing to see yet')], { reste: { key: 'apercus' } })
  const m = mesureDe(o, e, creations.length, creations.length, false)
  const vues = creations.slice(0, m.colonnes * RANGEES)
  return empile(
    o,
    [
      rang(o, [souple(o, legende(o, 'Made here')), creations.length > 1 && choixDeVue(o, c, true, !estEtroit(o))], { hauteur: HAUT_FILTRES }),
      grille(
        o,
        vues.map((v, i) => {
          const { Box } = o.el
          const nom = majuscule(nomCreation(v))
          return (
            <Box key={`case-creee-${i}`} flexDirection="column" flexShrink={0} width={enColonnes(m.l)}>
              {cliquable(o, `creee-${i}`, nom, () => c.ouvrir(lienDeCreation(v, contexte)), empile(o, [imageDe(o, o.photos.vignette(v.png), nom, m, v.type === 'page' ? 'page' : 'image'), dire(o, titreQuiTient(nom, m.l), { taille: 'caption' })], ENTRE_IMAGE_ET_NOM))}
            </Box>
          )
        }),
        m,
      ),
    ],
    8,
    { key: 'apercus' },
  )
}

// --- La vue ---

export const apercus = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => {
  const { Box } = o.el
  const tous = estProjet ? livrablesDuProjet(e) : livrablesDIci(e)
  const ecartes = estProjet ? refusesDuProjet(e) : refusesDIci(e.vue)
  if (tous.length === 0 && ecartes.length === 0) return [creees(o, e, c)]

  // Les refusés se tiennent à droite, avec leur liste ; en étroit, ils rejoignent les états, dont ils prendraient la place.
  const aDroite = ecartes.length > 0 && !estEtroit(o)
  const voulu = filtreDe(e)
  const presentes: Filtre[] = SORTES.map(s => ({ ...s, n: (s.cle !== 'refuse' ? tous.filter(l => sorteDe(l) === s.cle) : aDroite ? [] : ecartes).length })).filter(f => f.n > 0)
  // Un filtre qui vient de se vider retombe sur « Tout » : jamais de grille vide sans raison.
  const choisi = voulu === 'refuse' ? (ecartes.length > 0 ? voulu : null) : presentes.some(f => f.cle === voulu) ? voulu : null
  const montres = choisi === 'refuse' ? ecartes : choisi ? tous.filter(l => sorteDe(l) === choisi) : tous

  // En portée projet, une page qui mélange les discussions dit d'où vient chacun ; tant que tout vient d'ici, rien à dire.
  const estDIci = (l: Livrable) => demandesDIci(e.vue).some(d => d.id === l.demande.id)
  const seule = mesureDe(o, e, tous.length, montres.length, false)
  const parPage = seule.colonnes * RANGEES
  const combien = Math.max(1, Math.ceil(montres.length / parPage))
  const page = Math.min(Math.max(0, e.page), combien - 1)
  const vus = montres.slice(page * parPage, (page + 1) * parPage)
  const m = estProjet && vus.some(l => !estDIci(l)) ? mesureDe(o, e, tous.length, montres.length, true) : seule
  // Les images de la grille d'abord, celles des fiches au survol ensuite : si la place manque, la grille reste entière.
  const photos = vus.map(({ projet: p }) => (m.l > 320 ? enGrand(o, p) : vus.length > 8 ? o.photos.petite(p.apercu) : o.photos.vignette(p.apercu)))
  // Tous les noms à la fois : un livrable garde le sien d'une page à l'autre.
  const nommes = [...tous, ...ecartes]
  const courts = nomsCourts(nommes.map(l => l.projet.nom), nommes.map(l => placeDuNom(l, m)))

  const place = largeurUtile(o) - (combien > 1 ? 80 : 0) - (aDroite ? 90 : 0)
  const etats: Filtre[] = [{ cle: null, mot: 'All', n: tous.length }, ...presentes]
  // Les mots « Vitrine · Grille » s'effacent avant qu'un état ne passe derrière « + 2 ».
  const enMots = quiTiennent(etats, choisi, place - LARGEUR_DU_CHOIX.mots).reste.length === 0
  const { vus: filtres, reste } = quiTiennent(etats, choisi, place - (estEtroit(o) ? LARGEUR_DU_CHOIX.retour : enMots ? LARGEUR_DU_CHOIX.mots : LARGEUR_DU_CHOIX.icones))
  const seTrie = presentes.length > 1 || choisi === 'refuse' || tous.length === 0

  return [
    empile(
      o,
      [
        // Au moins 24 px, jamais une hauteur chiffrée : elle écraserait les boutons de la liste des refusés.
        // Aux deux bouts, la pastille déborde et son mot reste à l'aplomb des images, comme les onglets au-dessus.
        <Box
          key="filtres"
          flexDirection="row"
          alignItems="center"
          columnGap={enColonnes(ENTRE_FILTRES)}
          minHeight={enLignes(HAUT_FILTRES)}
          marginLeft={enColonnes(seTrie ? -MARGE - 1 : 0)}
          marginRight={enColonnes(combien > 1 ? -5 : aDroite ? -MARGE - 1 : 0)}
        >
          {seTrie ? filtres.map(f => filtre(o, c, f, f.cle === choisi)) : legende(o, accorder(tous.length, 'creation', 'creations'))}
          {seTrie && reste.length > 0 && autresFiltres(o, c, reste, choisi)}
          <Box flexGrow={1} />
          {tous.length > 0 && tous.length + ecartes.length > 1 && (estEtroit(o) ? versLaVitrine(o, c) : choixDeVue(o, c, true, enMots))}
          {aDroite && refuses(o, c, ecartes, choisi === 'refuse')}
          {combien > 1 && pages(o, c, page, combien)}
        </Box>,
        montres.length > 0 ? grille(o, vus.map((l, i) => caseDe(o, e, c, l, photos[i] ?? null, m, courts[nommes.indexOf(l)] ?? l.projet.nom)), m, m.minimum) : legende(o, 'Nothing to see yet'),
      ],
      8,
      { key: 'apercus' },
    ),
  ]
}
