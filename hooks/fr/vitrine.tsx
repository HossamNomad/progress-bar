// La vue « Vitrine » : tout ce qui a été créé, une image au centre sur son propre fond flouté, ses voisines dans l'ombre,
// et la pellicule dessous. Sous l'image, comment elle a été faite : ses étapes, sa version, sa note.
// Structure relevée sur Unity et Etsy (la grande image, puis la pellicule), MasterClass (la légende sous l'image).
import type { EtatProjet, Projet } from '../../types'
import { LARGEUR_DU_CHOIX, GRILLE, apercus, choixDeVue, dOu, estEnGrille, livrablesDuProjet, refusesDuProjet } from './apercus'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { LARGEUR_FICHE, avecFiche, bouton, cliquable, dire, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { boite, esquisse, lecture, n2, photoDans, svg, tuile } from './dessin'
import type { Sorte } from './dessin'
import { cleLivrable, livrablesDIci, refusesDIci } from './discussion'
import type { Livrable } from './discussion'
import { boutonTrait, iconeDuLivrable } from './fiche'
import { ficheLivrable, jour, quand } from './fiches'
import { sorteDe, vignette } from './icones'
import type { Ton } from './icones'
import { LETTRE, dansLaPlace, largeurDe, majuscule } from './lettres'
import { TEINTE, corps, direNote, empile, enColonnes, etatDit, feuille, fort, large, legende, lienDit, pile, point, rang, rangGestes, tonNote, trace, zone } from './lignes'
import { attendu, estPressant, lienDe, verbeBref, verbeOuvrir } from './phrases'
import { pose, scene } from './rangees'
import { accorder, attendToi, estConversation, estFilm, estFini, ilYa, largeurPleine, lienDeCreation, nomCreation, pourcentProjet, segmentsProjet } from './regle'
import { gesteSur } from './reponses'
import { anneauDe, barreRelief, etatDeJauge, jaugeRelief, ligneACocher, panneau, pctDeJauge, pointsALire, pointsTouches } from './relief'
import { estEtroit } from './tableau'

// --- Ce que la vitrine parcourt : les livrables, puis les images créées ici sans être au suivi ---

type Piece = {
  cle: string
  nom: string
  png: string | null
  vues: number
  etat: EtatProjet
  ton: Ton
  mot: string
  estCreux: boolean
  temps: string
  sorte: Sorte
  estFilm: boolean
  attend: boolean
  lien: string | null
  livrable: Livrable | null
}

const pieceDe = (o: Outils, livrable: Livrable): Piece => {
  const { projet: p } = livrable
  const dit = etatDit(p)
  return {
    cle: cleLivrable(livrable),
    nom: p.nom,
    png: p.apercu ?? null,
    vues: p.vues ?? 1,
    etat: p.etat,
    ton: dit.ton,
    mot: p.etat === 'en-cours' && dit.ton === 'encours' && dit.mot !== 'En cours' ? `En cours, ${dit.mot}` : dit.mot,
    estCreux: dit.estCreux,
    temps: quand(o, p.etatLe ?? p.maj),
    sorte: sorteDe(iconeDuLivrable(p)),
    estFilm: estFilm(p),
    attend: attendToi(p) && p.etat !== 'bloque',
    lien: lienDe(p),
    livrable,
  }
}

const piecesDe = (o: Outils, e: EtatBandeau, estProjet: boolean): Piece[] => {
  const pieces = (estProjet ? livrablesDuProjet(e) : livrablesDIci(e)).map(l => pieceDe(o, l))
  const { contexte } = e
  if (estProjet || e.vue.estSuivie || !contexte) return pieces
  const connues = new Set(pieces.flatMap(p => [p.png, p.lien]))
  const creees = contexte.apercus.filter(a => !connues.has(a.png) && !connues.has(a.fichier))
  return [
    ...pieces,
    ...creees.map(a => {
      const film = /\.(mp4|webm|mov)$/i.test(a.fichier)
      return { cle: `creation:${a.fichier}`, nom: majuscule(nomCreation(a)), png: a.png, vues: 1, etat: 'fait', ton: 'calme', mot: 'Créé ici', estCreux: false, temps: a.ts ? ilYa(a.ts, o.maintenant) : '', sorte: film ? 'film' : a.type === 'page' ? 'page' : 'image', estFilm: film, attend: false, lien: lienDeCreation(a, contexte), livrable: null } satisfies Piece
    }),
  ]
}

// --- Les dessins : aucun mot dedans, la couleur y dit l'état ---

// Sans image, une tuile franche à la couleur de l'état, avec la miniature de ce qu'elle sera.
const TUILE: Record<EtatProjet, [string, string]> = {
  'a-faire': ['#8D929B', '#666B75'],
  'en-cours': ['#7296D6', '#4C6CA8'],
  developpe: ['#9584D0', '#6B5CA4'],
  deploye: ['#64A583', '#437A5D'],
  fait: ['#64A583', '#437A5D'],
  bloque: ['#C98183', '#96585B'],
  refuse: ['#8D929B', '#666B75'],
}
const teinte = (etat: EtatProjet, l: number, haut: number, rayon: number) =>
  `<defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${TUILE[etat][0]}"/><stop offset="1" stop-color="${TUILE[etat][1]}"/></linearGradient></defs>${boite(0, 0, l, haut, rayon, 'url(#t)')}`
const cerne = (l: number, haut: number, rayon: number, trait: number, couleur: string, opacite = 1) =>
  `<rect x="${n2(trait / 2)}" y="${n2(trait / 2)}" width="${n2(l - trait)}" height="${n2(haut - trait)}" rx="${n2(rayon - trait / 2)}" fill="none" stroke="${couleur}" stroke-opacity="${opacite}" stroke-width="${trait}"/>`

const RAYON = 12
const NOIR = '#0B0D11'

// La même image que le centre, en très flou, sous un voile à la couleur de l'état : même une page blanche garde un fond franc.
const fondFlou = (photo: string | null, etat: EtatProjet, l: number, haut: number) =>
  svg(
    l,
    haut,
    `<defs><filter id="f" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="20"/></filter><clipPath id="s">${boite(0, 0, l, haut, RAYON, '#000')}</clipPath></defs>` +
      teinte(etat, l, haut, RAYON) +
      (photo ? `<g clip-path="url(#s)"><image filter="url(#f)" href="${photo}" x="-50" y="-50" width="${n2(l + 100)}" height="${n2(haut + 100)}" preserveAspectRatio="xMidYMid slice"/></g>` : '') +
      boite(0, 0, l, haut, RAYON, TUILE[etat][1], 0.56) +
      `<rect class="nuit" width="${n2(l)}" height="${n2(haut)}" rx="${RAYON}" fill="${NOIR}"/>`,
    '.nuit{opacity:.16}@media (prefers-color-scheme:dark){.nuit{opacity:.42}}',
  )

// `visible` : la part qui tient dans la scène ; en étroit, le reste est coupé net au bord au lieu d'en sortir.
const voisine = (p: Piece, photo: string | null, l: number, haut: number, ombre: number, visible: { debut: number; largeur: number }) =>
  svg(visible.largeur, haut, `<g transform="translate(${n2(-visible.debut)} 0)">${teinte(p.etat, l, haut, 10) + (photo ? photoDans(photo, 0, 0, l, haut, 'c', 10) : esquisse(p.sorte, l / 2, haut / 2, haut * 0.4, '#FFFFFF')) + boite(0, 0, l, haut, 10, NOIR, ombre) + cerne(l, haut, 10, 1, '#FFFFFF', 0.2) + (p.estFilm ? lecture(l / 2, haut / 2, 12) : '')}</g>`)

// Plusieurs vues d'une même création défilent une fois, puis la première reste. L'application refuse une image trop lourde.
const POIDS_MAX = 126_000
const PAR_VUE = 2.4 // secondes
const auCentre = (p: Piece, toutes: string[], l: number, haut: number) => {
  let vues = toutes.slice(0, 4)
  while (vues.length > 1 && vues.reduce((t, v) => t + v.length, 0) > POIDS_MAX) vues = vues.slice(0, -1)
  const duree = PAR_VUE * vues.length
  const part = (s: number) => n2((100 * s) / duree)
  const suivantes = vues.slice(1).map((_, i) => {
    const debut = PAR_VUE * (i + 1)
    const fin = debut + PAR_VUE
    const estDerniere = i === vues.length - 2
    return `.v${i}{opacity:0;animation:v${i} ${n2(duree)}s linear 1}@keyframes v${i}{0%,${part(debut - 0.4)}%{opacity:0}${part(debut)}%,${part(estDerniere ? fin - 0.4 : fin)}%{opacity:1}${estDerniere ? '' : `${part(fin + 0.01)}%,`}100%{opacity:0}}`
  })
  const calque = (photo: string) => `<image href="${photo}" width="${n2(l)}" height="${n2(haut)}" preserveAspectRatio="xMidYMin slice"/>`
  return svg(
    l,
    haut,
    teinte(p.etat, l, haut, RAYON) +
      (vues.length > 0 ? `<clipPath id="c">${boite(0, 0, l, haut, RAYON, '#000')}</clipPath><g clip-path="url(#c)">${calque(vues[0]!)}${vues.slice(1).map((v, i) => `<g class="v${i}">${calque(v)}</g>`).join('')}</g>` : esquisse(p.sorte, l / 2, haut / 2, haut * 0.42, '#FFFFFF')) +
      cerne(l, haut, RAYON, 1.5, '#FFFFFF', 0.72) +
      (p.estFilm ? lecture(l / 2, haut / 2, 24) : ''),
    suivantes.join(''),
  )
}

const VUE = { largeur: 50, image: 31, hauteur: 37, pas: 55 }
// La petite vignette du dessous : celle du centre est cernée de bleu, un point ambre attend la personne, le trait dit l'état.
const pellicule = (p: Piece, photo: string | null, estAuCentre: boolean, pct: number) => {
  const { largeur: l, image: haut } = VUE
  const couleur = { bien: '#4FA578', mal: '#D06E70', toi: '#D9A050', encours: '#6690DC', autre: '#9480D6', calme: '#969BA3' }[p.ton]
  return svg(
    l,
    VUE.hauteur,
    teinte(p.etat, l, haut, 6) +
      (photo ? photoDans(photo, 0, 0, l, haut, 'c', 6) : esquisse(p.sorte, l / 2, haut / 2, 15, '#FFFFFF')) +
      (estAuCentre ? cerne(l, haut, 6, 2.5, '#6690DC') : boite(0, 0, l, haut, 6, NOIR, 0.12) + cerne(l, haut, 6, 1, '#808080', 0.35)) +
      (p.attend ? `<circle cx="${l - 8}" cy="8" r="4.5" fill="#E3AC5E" stroke="#fff" stroke-width="1.5"/>` : '') +
      boite(1, 34, l - 2, 3, 1.5, couleur, 0.28) +
      (pct > 0 ? boite(1, 34, Math.max(4, ((l - 2) * pct) / 100), 3, 1.5, couleur) : ''),
  )
}

// --- Les places, en parts de l'image du centre : ce qui se dessine en dernier passe devant ---

type Place = { k: number; taille: number; ecart: number; ombre: number }
const PLACES: Place[] = [
  { k: -2, taille: 0.55, ecart: -0.93, ombre: 0.58 },
  { k: 2, taille: 0.55, ecart: 0.93, ombre: 0.58 },
  { k: -1, taille: 0.76, ecart: -0.6, ombre: 0.32 },
  { k: 1, taille: 0.76, ecart: 0.6, ombre: 0.32 },
]
// Jamais deux fois la même image : à deux, une seule voisine ; à trois ou quatre, une de chaque côté.
const placesDe = (n: number, estSerre: boolean) => PLACES.filter(({ k }) => (n < 2 ? false : n === 2 ? k === 1 : Math.abs(k) <= (n >= 5 && !estSerre ? 2 : 1)))

const AIR = 5 // entre l'image du centre et le bord de la scène

const laScene = (o: Outils, c: CommandesBandeau, pieces: Piece[], i: number, l: number, haut: number) => {
  const n = pieces.length
  const a = (rangee: number) => pieces[((rangee % n) + n) % n]!
  const centre = a(i)
  const hauteur = haut - 2 * AIR
  const largeur = Math.round((hauteur * 8) / 5)
  // Celle du centre demande ses images la première : si le budget manque, elle au moins est entière.
  const grandes = centre.png ? o.photos.grandes(centre.png, centre.vues).filter((x): x is string => x !== null) : []
  const seule = grandes.length === 0 ? o.photos.vignette(centre.png) : null
  const places = placesDe(n, estEtroit(o))
  const photos = new Map([...places].reverse().map(({ k }) => [k, Math.abs(k) === 1 ? o.photos.vignette(a(i + k).png) : o.photos.petite(a(i + k).png)] as const))
  // À deux, la paire se centre ensemble : pas de grand vide d'un seul côté.
  const milieu = l / 2 - (n === 2 ? largeur * 0.24 : 0)
  const { livrable, lien } = centre
  const enLecture = lien !== null && (centre.estFilm || !livrable)
  const presser = () => (enLecture ? c.ouvrir(lien) : livrable ? c.ouvrirFiche(livrable.demande, livrable.projet) : undefined)
  const { Box } = o.el
  return scene(o, 'vitrine-scene', l, haut, image(o, fondFlou(o.photos.petite(centre.png), centre.etat, l, haut), '', l, haut), [
    ...places.map(({ k, taille, ecart, ombre }) => {
      const p = a(i + k)
      const [lv, hv] = [Math.round(largeur * taille), Math.round(hauteur * taille)]
      const x = Math.round(milieu + ecart * largeur - lv / 2)
      const debut = Math.max(0, -x)
      const visible = { debut, largeur: Math.min(lv, l - x) - debut }
      return (
        <Box key={`place-${k}`} flexDirection="column" {...pose(x + debut, (haut - hv) / 2, visible.largeur)}>
          {cliquable(o, `vitrine-voisine-${k}`, `Mettre au centre : ${p.nom}`, () => c.choisir(p.cle), image(o, voisine(p, photos.get(k) ?? null, lv, hv, ombre, visible), p.nom, visible.largeur, hv))}
        </Box>
      )
    }),
    <Box key="place-centre" flexDirection="column" {...pose(milieu - largeur / 2, AIR, largeur)}>
      {cliquable(o, 'vitrine-centre', enLecture ? `${centre.estFilm ? 'Regarder' : 'Ouvrir'} : ${centre.nom}` : `Voir en grand : ${centre.nom}`, presser, image(o, auCentre(centre, grandes.length > 0 ? grandes : seule ? [seule] : [], largeur, hauteur), centre.nom, largeur, hauteur))}
    </Box>,
  ])
}

// --- Sous l'image : son nom, où elle en est, comment elle a été faite, ce qu'on peut en faire ---

const versionDe = (p: Projet) => (p.versions?.length ?? 0) + 1
// Des mots-clés, dans l'ordre où l'on juge un travail : le chemin parcouru, combien de fois repris, combien il vaut.
const commentFait = ({ projet: p, avis }: Livrable): { mot: string; ton: Ton }[] => {
  const etapes = p.etapes ?? []
  const faites = etapes.filter(x => x.fait).length
  const mots: { mot: string; ton: Ton }[] = [
    ...(etapes.length > 0 ? [{ mot: `${faites} ${etapes.length > 1 ? 'étapes' : 'étape'} sur ${etapes.length}`, ton: 'calme' as const }] : []),
    ...(versionDe(p) > 1 ? [{ mot: `version ${versionDe(p)}`, ton: 'calme' as const }] : []),
    ...(avis ? [{ mot: `${direNote(avis.note)}/10`, ton: tonNote(avis.note) }] : []),
  ]
  if (mots.length > 0) return mots
  const pct = pctDeJauge(p)
  return [{ mot: p.etat === 'a-faire' ? 'Pas commencé' : pct < 100 ? `${pct} % fait` : p.etat === 'developpe' ? 'Prêt à relire' : estFini(p) ? 'Terminé' : '100 % fait', ton: 'calme' }]
}

const LETTRE_LEGENDE = 6.3
const enSuite = (o: Outils, mots: { mot: string; ton: Ton }[]) =>
  rang(o, mots.flatMap(({ mot, ton }, i) => [i > 0 && fixe(o, legende(o, '·')), fixe(o, ton === 'calme' ? legende(o, mot) : dire(o, mot, { taille: 'caption', graisse: 'semibold', couleur: TEINTE[ton] }))]), { ecart: 5, hauteur: 17 })

const ficheComment = (o: Outils, l: Livrable) => {
  const points = pointsTouches(l.demande, l.projet)
  const note = attendu(l.projet.note)
  return feuille(o, 'Comment c’est fait', l.projet.nom, [points.length > 0 && empile(o, pointsALire(points, 8).map(x => ligneACocher(o, x, null, 'footnote', LARGEUR_FICHE)), 4), note !== '' && legende(o, note, 'calme', 3)])
}

const comment = (o: Outils, l: Livrable, largeur: number) => {
  const segments = segmentsProjet(l.projet)
  return large(
    o,
    largeur,
    pile(
      o,
      [
        avecFiche(o, 'vitrine-comment', enSuite(o, commentFait(l)), () => ficheComment(o, l)),
        segments ? barreRelief(o, 'vitrine-jauge', segments, largeur, 7, 14) : rang(o, [jaugeRelief(o, pctDeJauge(l.projet), etatDeJauge(l.projet), largeur, 7)], { hauteur: 14 }),
      ],
      0,
    ),
  )
}

// Un nom, un état, une date ; dans le projet, la discussion d'où elle vient, et un clic y mène.
const legendeDe = (o: Outils, e: EtatBandeau, c: CommandesBandeau, p: Piece, estProjet: boolean, place: number) => {
  const { livrable } = p
  const de = estProjet && livrable ? dOu(o, e, livrable) : 'Ici'
  const app = livrable?.demande.app
  const { Box, Text } = o.el
  const pris = (p.mot.length + p.temps.length) * LETTRE_LEGENDE + 34
  const nomDe = de === 'Ici' ? '' : dansLaPlace(de, place - pris, LETTRE.point)
  const vaLa = () => (estConversation(app) ? c.aller(app, livrable!.demande.titre) : undefined)
  const contenu = pile(
    o,
    [
      dire(o, dansLaPlace(p.nom, place, LETTRE.titre), { taille: 'body', graisse: 'semibold' }),
      rang(
        o,
        [
          point(o, p.ton, p.estCreux),
          fixe(o, dire(o, p.mot, { taille: 'caption', graisse: 'medium', couleur: TEINTE[p.ton] })),
          p.temps !== '' && fixe(o, legende(o, p.temps)),
          nomDe !== '' && estConversation(app) && (
            <Box flexDirection="row" flexShrink={0} marginLeft={enColonnes(-5)}>
              {zone(o, 'vitrine-aller', `Aller dans « ${de} »`, vaLa, <Text size="caption" underline color={TEINTE.autre}>{nomDe}</Text>, { marge: 4 })}
            </Box>
          ),
          nomDe !== '' && !estConversation(app) && fixe(o, legende(o, nomDe)),
        ],
        { ecart: 6, hauteur: 17 },
      ),
    ],
    0,
  )
  return livrable ? avecFiche(o, 'vitrine-nom', contenu, () => ficheLivrable(o, c, 'vitrine-fiche', livrable, true)) : contenu
}

const TOUR = 22 // les marges d'un bouton
const FLECHE = 26

const sousLImage = (o: Outils, e: EtatBandeau, c: CommandesBandeau, pieces: Piece[], i: number, l: number, estProjet: boolean): JSX.Element[] => {
  const { Box } = o.el
  const n = pieces.length
  const p = pieces[i]!
  const { livrable, lien } = p
  const fleche = (sens: 'avant' | 'apres') => (
    <Box flexShrink={0} {...(sens === 'avant' ? { marginLeft: enColonnes(-5) } : { marginRight: enColonnes(-5) })}>
      {boutonTrait(o, `vitrine-${sens}`, sens === 'avant' ? 'Création précédente' : 'Création suivante', sens, () => c.choisir(pieces[(i + (sens === 'avant' ? -1 : 1) + n) % n]!.cle))}
    </Box>
  )
  const geste = livrable ? gesteSur(c, livrable.demande, livrable.projet, false) : null
  const mots = [geste?.mot ?? '', lien ? (estEtroit(o) ? verbeBref(lien) : verbeOuvrir(lien)) : '']
  const gestes = [
    geste && livrable && bouton(o, 'vitrine-geste', geste.mot, geste.faire, estPressant(livrable.projet)),
    lien !== null && bouton(o, 'vitrine-ouvrir', mots[1]!, () => c.ouvrir(lien), 'borde'),
  ].filter(Boolean) as JSX.Element[]
  const largeDesGestes = mots.filter(Boolean).reduce((t, m) => t + largeurDe(m, LETTRE.titre) + TOUR, 0) + 6
  const compte = n > 1 ? `${i + 1} sur ${n}` : ''
  const auxBouts = n > 1 ? 2 * (FLECHE + 4) + compte.length * LETTRE_LEGENDE + 24 : 0

  if (estEtroit(o)) {
    const place = l - auxBouts
    return [
      rangGestes(o, [n > 1 && fleche('avant'), souple(o, legendeDe(o, e, c, p, estProjet, place)), compte && fixe(o, legende(o, compte)), n > 1 && fleche('apres')], 8),
      rangGestes(o, [livrable ? comment(o, livrable, Math.min(220, l - largeDesGestes - 14)) : null, <Box key="reste" flexGrow={1} />, rangGestes(o, gestes, 6, { flexShrink: 0 })], 8),
    ]
  }
  const libre = l - auxBouts - largeDesGestes - 24
  const largeComment = livrable ? Math.min(216, Math.max(120, Math.round(libre * 0.48))) : 0
  return [
    rangGestes(
      o,
      [
        n > 1 && fleche('avant'),
        souple(o, legendeDe(o, e, c, p, estProjet, libre - largeComment - 12)),
        livrable && comment(o, livrable, largeComment),
        compte && fixe(o, legende(o, compte)),
        rangGestes(o, gestes, 6, { flexShrink: 0 }),
        n > 1 && fleche('apres'),
      ],
      12,
    ),
  ]
}

// --- La pellicule : une fenêtre qui suit le centre, et le choix « Vitrine · Grille » au bout ---

const APERCU = { largeur: 192, hauteur: 120 }
const laPellicule = (o: Outils, c: CommandesBandeau, pieces: Piece[], i: number, l: number) => {
  const { Box } = o.el
  const n = pieces.length
  const avecMots = !estEtroit(o)
  const place = l - (avecMots ? LARGEUR_DU_CHOIX.mots : LARGEUR_DU_CHOIX.icones) - 12
  const tient = Math.max(1, Math.floor((place + VUE.pas - VUE.largeur) / VUE.pas))
  const debut = Math.max(0, Math.min(i - Math.floor(tient / 2), n - tient))
  const vues = pieces.slice(debut, debut + tient)
  const timbres = vues.map(p => o.photos.timbre(p.png))
  return rang(
    o,
    [
      ...vues.map((p, k) =>
        avecFiche(
          o,
          `pellicule-zone-${debut + k}`,
          cliquable(o, `pellicule-${debut + k}`, [p.nom, p.mot].join(', '), () => c.choisir(p.cle), image(o, pellicule(p, timbres[k] ?? null, debut + k === i, p.livrable ? pctDeJauge(p.livrable.projet) : 100), p.nom, VUE.largeur, VUE.hauteur)),
          () => empile(o, [image(o, vignette(o.photos.petite(p.png), APERCU.largeur, APERCU.hauteur, p.livrable ? iconeDuLivrable(p.livrable.projet) : 'image'), p.nom, APERCU.largeur, APERCU.hauteur), pile(o, [fort(o, p.nom, 2), rang(o, [point(o, p.ton, p.estCreux), legende(o, p.mot, p.ton), p.temps !== '' && legende(o, p.temps)], { ecart: 6, hauteur: 17 })], 0)], 6),
          { width: enColonnes(VUE.largeur), flexShrink: 0 },
          APERCU.largeur,
        ),
      ),
      <Box key="reste" flexGrow={1} />,
      choixDeVue(o, c, false, avecMots),
    ],
    { ecart: VUE.pas - VUE.largeur, reste: { key: 'pellicule' } },
  )
}

// --- En détail : ses étapes, ses versions, sa note et ce qui la rendrait meilleure, puis toutes les autres ---

const enTete = (o: Outils, icone: 'liste' | 'versions' | 'idee', ton: Ton, mot: string) => rang(o, [trace(o, icone, ton === 'calme' ? null : ton, 14), dire(o, mot, { taille: 'caption', graisse: 'semibold' })], { ecart: 6, hauteur: 17 })

const AVANT = { largeur: 96, hauteur: 60 }
const sesVersions = (o: Outils, c: CommandesBandeau, { projet: p }: Livrable, place: number) => {
  const tient = Math.max(1, Math.floor((place + 8) / (AVANT.largeur + 8)))
  const avant = (p.versions ?? []).slice(-(tient * 2 - 1)).map(v => ({ png: v.apercu, mot: `Avant le ${jour(v.le)}`, lien: lienDe(v) }))
  const toutes = [...avant, { png: p.apercu, mot: 'Aujourd’hui', lien: lienDe(p) }]
  const cases = toutes.map(({ png, mot, lien }, i) => {
    const mini = empile(o, [image(o, vignette(o.photos.petite(png), AVANT.largeur, AVANT.hauteur, 'versions', 6), mot, AVANT.largeur, AVANT.hauteur), i === toutes.length - 1 ? dire(o, mot, { taille: 'caption', graisse: 'medium' }) : legende(o, mot)], 4)
    return large(o, AVANT.largeur, lien ? cliquable(o, `vitrine-version-${i}`, `${verbeBref(lien)} : ${p.nom}, ${mot}`, () => c.ouvrir(lien), mini) : mini)
  })
  return empile(o, Array.from({ length: Math.ceil(cases.length / tient) }, (_, r) => rang(o, cases.slice(r * tient, (r + 1) * tient), { aligne: 'flex-start' })), 8)
}

const commentCestFait = (o: Outils, c: CommandesBandeau, l: Livrable, place: number) => {
  const { Box } = o.el
  const { demande: d, projet: p, avis } = l
  const points = pointsALire(pointsTouches(d, p), 6)
  const colonne = Math.floor((place - 26 - 2 * 24) / 3)
  const mieux = avis?.mieux ?? []
  const largeurs = estEtroit(o) ? place - 26 : colonne
  const note = attendu(p.note)
  // En étroit les trois blocs s'empilent : celui qui n'a rien à dire s'efface.
  const [aDesVersions, aUnAvis] = estEtroit(o) ? [versionDe(p) > 1, Boolean(avis)] : [true, true]
  const blocs = [
    empile(o, [enTete(o, 'liste', 'calme', 'Étapes'), points.length > 0 ? empile(o, points.map(x => ligneACocher(o, x, null, 'footnote', largeurs)), 4) : legende(o, 'Aucune étape notée'), note !== '' && legende(o, note, 'calme', 3)], 8),
    aDesVersions && empile(o, [enTete(o, 'versions', 'calme', accorder(versionDe(p), 'version', 'versions')), sesVersions(o, c, l, largeurs)], 8),
    aUnAvis && empile(
      o,
      [
        enTete(o, 'idee', 'autre', 'À améliorer'),
        avis ? rang(o, [anneauDe(o, avis.note * 10, tonNote(avis.note) === 'calme' ? 'encours' : tonNote(avis.note), 40), pile(o, [dire(o, `${direNote(avis.note)} sur 10`, { graisse: 'semibold', ...(tonNote(avis.note) === 'calme' ? {} : { couleur: TEINTE[tonNote(avis.note)] }) }), legende(o, `Par ${avis.par}`)], 0)], { ecart: 10 }) : legende(o, 'Pas encore noté'),
        ...mieux.slice(0, 3).map((texte, i) => rang(o, [souple(o, corps(o, texte, 2)), fixe(o, lienDit(o, `vitrine-mieux-${i}`, 'Améliorer', () => c.ameliorer(d, p, texte)))], { ecart: 8 })),
      ],
      8,
    ),
  ].filter((x): x is JSX.Element => Boolean(x))
  return panneau(o, etatDit(p).ton, [
    fort(o, 'Comment c’est fait'),
    estEtroit(o) ? empile(o, blocs, 12) : <Box key="trois" flexDirection="row" alignItems="flex-start" columnGap={enColonnes(24)}>{blocs.map(b => large(o, colonne, b))}</Box>,
  ])
}

const lesAutres = (o: Outils, c: CommandesBandeau, pieces: Piece[], centre: Piece, l: number) => {
  const { Box } = o.el
  const autres = pieces.filter(p => p !== centre)
  const colonnes = estEtroit(o) ? 3 : 4
  const vus = autres.slice(0, colonnes * 2)
  const ecart = 12
  const lt = Math.floor((l - ecart * (colonnes - 1)) / colonnes)
  const ht = Math.round(lt * 0.52)
  const cases = vus.map((p, i) => (
    <Box key={`autre-zone-${i}`} flexDirection="column" flexShrink={0} width={enColonnes(lt)}>
      {cliquable(
        o,
        `vitrine-autre-${i}`,
        [p.nom, p.mot].join(', '),
        () => (p.livrable ? c.ouvrirFiche(p.livrable.demande, p.livrable.projet) : p.lien && c.ouvrir(p.lien)),
        empile(o, [image(o, tuile({ photo: o.photos.petite(p.png), etat: p.etat, pct: p.livrable ? pourcentProjet(p.livrable.projet) : 100, sorte: p.sorte }, lt, ht), p.nom, lt, ht), rang(o, [point(o, p.ton, p.estCreux), souple(o, dire(o, dansLaPlace(p.nom, lt - 13, LETTRE.point), { taille: 'caption' }))], { ecart: 6, hauteur: 17 })], 5),
      )}
    </Box>
  ))
  return empile(
    o,
    [
      rang(o, [souple(o, fort(o, accorder(autres.length, 'autre création', 'autres créations'))), autres.length > vus.length && fixe(o, lienDit(o, 'vitrine-tout', 'Tout voir', () => c.choisir(GRILLE)))], { hauteur: 20 }),
      ...Array.from({ length: Math.ceil(cases.length / colonnes) }, (_, r) => rang(o, cases.slice(r * colonnes, (r + 1) * colonnes), { ecart, aligne: 'flex-start' })),
    ],
    10,
  )
}

// --- Rien à montrer : le dire, et mener là où il y a des images ---

const rienAVoir = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => {
  const ailleurs = !estProjet && e.reglages.portee !== 'conversation' ? livrablesDuProjet(e).filter(l => l.projet.apercu).length : 0
  return [
    rangGestes(
      o,
      [
        trace(o, 'vitrine', null, 16),
        souple(o, legende(o, estEtroit(o) ? 'Aucune création encore' : 'Aucune création encore : la première page, image ou vidéo se montrera ici', 'calme')),
        ailleurs > 0 && bouton(o, 'vitrine-projet', estEtroit(o) ? 'Celles du projet' : `Voir ${accorder(ailleurs, 'image', 'images')} du projet`, () => c.allerA('dossier'), 'borde'),
      ],
      8,
      { key: 'vitrine' },
    ),
  ]
}

// --- La vue ---

// Au pixel : la scène, la légende (37), la pellicule (37) et leurs écarts tiennent dans 284 px en large, 288 en étroit.
const HAUTE = { large: { plusieurs: 190, seule: 236, detail: 310 }, etroit: { plusieurs: 156, seule: 200, detail: 210 } }
const CONFIRMATION = 44 // ce qu'un clic vient de faire se dit au-dessus : la scène lui cède sa place

const ecartesDe = (e: EtatBandeau, estProjet: boolean) => (estProjet ? refusesDuProjet(e) : refusesDIci(e.vue))

// Une création, même refusée : elle peut encore se reprendre.
export const aDesCreations = (o: Outils, e: EtatBandeau, estProjet: boolean) => piecesDe(o, e, estProjet).length + ecartesDe(e, estProjet).length > 0

// Des tuiles sans aucune image ne disent rien de plus que le tableau : l'icône attend la première vraie image.
export const aDesImages = (o: Outils, e: EtatBandeau, estProjet: boolean) =>
  ecartesDe(e, estProjet).length > 0 || piecesDe(o, e, estProjet).some(p => p.png !== null || (p.livrable?.projet.versions ?? []).some(v => v.apercu))

export const vitrine = (o: Outils, e: EtatBandeau, c: CommandesBandeau, estProjet: boolean): Rangees => {
  if (estEnGrille(e)) return apercus(o, e, c, estProjet)
  const pieces = piecesDe(o, e, estProjet)
  // Tout a été écarté : la grille sait montrer les refusés et les reprendre.
  const ecartes = ecartesDe(e, estProjet)
  if (pieces.length === 0) return ecartes.length > 0 ? apercus(o, e, c, estProjet) : rienAVoir(o, e, c, estProjet)

  const l = Math.max(largeurPleine(o.colonnes) - 1, largeurUtile(o))
  // Une seule création prend toute la place, sauf si des refusés attendent dans la grille : son choix reste alors en bas.
  const estSeule = pieces.length + ecartes.length === 1
  const estDetail = e.reglages.niveau === 'detail'
  const i = Math.max(0, pieces.findIndex(p => p.cle === e.choix))
  const centre = pieces[i]!
  const hauteurs = HAUTE[estEtroit(o) ? 'etroit' : 'large']
  const haut = (estDetail ? hauteurs.detail : estSeule ? hauteurs.seule : hauteurs.plusieurs) - (e.confirmation && !estDetail ? CONFIRMATION : 0)
  const vue = empile(o, [laScene(o, c, pieces, i, l, haut), ...sousLImage(o, e, c, pieces, i, l, estProjet), !estSeule && laPellicule(o, c, pieces, i, l)], estEtroit(o) ? 8 : 10, { key: 'vitrine' })
  if (!estDetail) return [vue]
  return [vue, centre.livrable && commentCestFait(o, c, centre.livrable, l), pieces.length > 1 && lesAutres(o, c, pieces, centre, l)].filter((x): x is JSX.Element => Boolean(x))
}
