// « Versions » : ce qu'un livrable montrait avant, ce qu'il montre maintenant, et de quoi y revenir sans rien perdre.
// Structure relevée sur Notion et Neon : une frise d'images datées, la plus ancienne à gauche, aujourd'hui à droite.
import type { Projet, Version } from '../../types'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { A_DROITE, blocGestes, blocNom, blocReponse, enFiche } from './blocs'
import { LARGEUR_FICHE, PISTE, cliquable, dire, enLignes, fixe, image, souple } from './briques'
import type { Outils } from './briques'
import { livrablesDIci } from './discussion'
import type { Livrable } from './discussion'
import { ficheLivrable } from './fiches'
import { direQuand, ronde } from './gps'
import { vignette } from './icones'
import { majuscule, phraseEnLignes } from './lettres'
import { MOTS_ETAT, enColonnes, etatDit, feuille, fort, iconeDe, large, legende, ligneDite, pile, point, rang, survole } from './lignes'
import { AIR, entetePanneau, jusque, voirLaSuite } from './panneaux'
import { abreger, citer, lienDe } from './phrases'
import { accorder, heure } from './regle'
import { estEtroit } from './tableau'

const SANS_RISQUE = "Rien ne part, rien n'est publié et rien n'est payé sans mon accord."
const instant = (v: Version) => Date.parse(v.le)
const jour = (ms: number) => new Date(ms).toDateString()
const court = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Sous chaque point : la date, ou l'heure quand plusieurs versions partagent la journée.
export const datesDe = (versions: Version[], maintenant: number) => {
  const jours = versions.map(v => jour(instant(v)))
  return versions.map((v, i) => {
    const ms = instant(v)
    return jours[i] === jour(maintenant) || jours.filter(x => x === jours[i]).length > 1 ? ronde(heure(ms)) : court(ms)
  })
}

// Ce qui sépare cette version d'aujourd'hui, en trois mots.
export const changementsDe = (v: Version, p: Projet): string => {
  const dits = [
    v.apercu !== p.apercu && p.apercu ? (v.apercu ? 'nouvelle image' : 'première image') : '',
    v.lien !== p.lien && p.lien ? (v.lien ? 'nouvelle adresse' : 'première adresse') : '',
    v.etat !== p.etat ? `${MOTS_ETAT[v.etat]} → ${MOTS_ETAT[p.etat]}` : '',
  ].filter(Boolean)
  return dits.length > 0 ? `Depuis : ${dits.join(', ')}.` : 'Depuis : même image, même adresse.'
}

export const reprendre = (p: Projet, v: Version, quand: string) =>
  [
    `Reprends la version d'avant de ${citer(p.nom)}, celle qu'on voyait ${quand}.${v.lien ? ` Elle vivait ici : ${v.lien}` : ''}${v.note ? ` Sa note : ${citer(abreger(v.note, 160))}` : ''}`,
    `Garde celle d'aujourd'hui de côté : ne supprime rien. Montre-moi les deux côte à côte, dis-moi ce qu'on gagne et ce qu'on perd à revenir, puis attends mon choix. ${SANS_RISQUE}`,
  ].join('\n')

// --- La frise : la première version et les dernières ; ce qui manque entre elles se compte ---

const PAR_PAGE = 2
const GAUCHE = 140
const DITES = 6 // versions nommées au survol

type Taille = { large: number; haut: number; max: number } // au plus `max` images, aujourd'hui comprise
const tailleDe = (o: Outils): Taille => (estEtroit(o) ? { large: 104, haut: 65, max: 3 } : { large: 112, haut: 70, max: 4 })

type Pas = { version: Version | null; date: string; sautees: Version[]; photo: string | null } // sans version : aujourd'hui

const pasDe = (o: Outils, p: Projet, max: number): Pas[] => {
  const versions = p.versions ?? []
  const dates = datesDe(versions, o.maintenant)
  const pas = versions.map((version, i): Pas => ({ version, date: dates[i]!, sautees: [], photo: null }))
  const premiere = versions.length - (max - 2) // la première des dernières
  const montrees = versions.length < max ? pas : [pas[0]!, { ...pas[premiere]!, sautees: versions.slice(1, premiere) }, ...pas.slice(premiere + 1)]
  return [...montrees, { version: null, date: "Aujourd'hui", sautees: [], photo: null }].map(x => ({ ...x, photo: o.photos.petite((x.version ?? p).apercu) }))
}

// « En cours → En ligne » reste d'un seul tenant.
const sansCoupe = (texte: string) => texte.replace(/En (cours|ligne)/g, 'En\u00a0$1').replace(' → ', '\u00a0→\u00a0')

const ficheVersion = (o: Outils, c: CommandesBandeau, cle: string, p: Projet, v: Version) => {
  const photo = o.photos.vignette(v.apercu)
  const lien = lienDe(v)
  const quand = jusque(ronde(direQuand(instant(v), o.maintenant, false)))
  const alors = phraseEnLignes(v.note ?? '', 2, A_DROITE)
  const depuis = majuscule(sansCoupe(changementsDe(v, p).replace(/^Depuis : |\.$/g, '')))
  return enFiche(
    o,
    [
      blocNom(o, p.nom, legende(o, `Visible ${quand}`)),
      alors && blocReponse(o, 'Alors', alors, 2),
      blocReponse(o, 'Depuis', depuis, 2),
      blocGestes(o, [{ cle: `${cle}-reprendre`, mot: 'Reprendre', faire: () => c.recentrer(reprendre(p, v, quand)), style: 'borde' }, ...(lien ? [{ cle: `${cle}-voir`, mot: 'Voir', faire: () => c.ouvrir(lien) }] : [])]),
    ],
    photo ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, iconeDe(p)), `${p.nom}, ${quand}`, LARGEUR_FICHE, haut) : null,
  )
}

const etapeDe = (o: Outils, c: CommandesBandeau, cle: string, livrable: Livrable, { version, date, photo }: Pas, t: Taille) => {
  const { demande: d, projet: p } = livrable
  const lien = version ? lienDe(version) : null
  const label = version ? `${p.nom}, version du ${date}` : `${p.nom}, aujourd'hui`
  const vue = image(o, vignette(photo, t.large, t.haut, iconeDe(p)), label, t.large, t.haut)
  const dessin = pile(o, [vue, version ? legende(o, date) : dire(o, date, { taille: 'caption', graisse: 'semibold' })], 8)
  const presser = version ? lien && (() => c.ouvrir(lien)) : () => c.ouvrirFiche(d, p)
  return survole(
    o,
    `zone-${cle}`,
    presser ? cliquable(o, cle, label, presser, dessin) : dessin,
    () => (version ? ficheVersion(o, c, cle, p, version) : ficheLivrable(o, c, `${cle}-fiche`, livrable, true)),
    { width: enColonnes(t.large), flexShrink: 0 },
  )
}

// Ce qui sépare deux images : un cheveu qui prend la place libre, ou le nombre de versions qu'on ne montre pas.
const traitDe = (o: Outils, cle: string, sautees: Version[], t: Taille) => {
  const { Box } = o.el
  const dates = datesDe(sautees, o.maintenant)
  const dedans =
    sautees.length > 0
      ? survole(o, cle, legende(o, `+ ${sautees.length}`), () => feuille(o, accorder(sautees.length, 'version entre les deux', 'versions entre les deux'), '', sautees.slice(-DITES).map((v, i) => ligneDite(o, { icone: 'versions', texte: abreger(v.note, 60) || MOTS_ETAT[v.etat], droite: dates[Math.max(0, sautees.length - DITES) + i]! }))), { flexShrink: 0 })
      : <Box flexGrow={1} height={0.05} backgroundColor={PISTE} />
  return (
    <Box flexDirection="row" alignItems="center" justifyContent="center" flexGrow={1} width={0} height={enLignes(t.haut)}>
      {dedans}
    </Box>
  )
}

const ligneDe = (o: Outils, c: CommandesBandeau, livrable: Livrable, pas: Pas[], i: number) => {
  const { projet: p } = livrable
  const etat = etatDit(p)
  const taille = tailleDe(o)
  const frise = rang(
    o,
    pas.flatMap((x, k) => [k > 0 && traitDe(o, `saut-${i}-${k}`, x.sautees, taille), etapeDe(o, c, `version-${i}-${k}`, livrable, x, taille)]),
    { ecart: 8, aligne: 'flex-start' },
  )
  const mot = rang(o, [point(o, etat.ton, etat.estCreux), legende(o, etat.mot)], { ecart: 6 })
  if (estEtroit(o)) return pile(o, [rang(o, [souple(o, fort(o, p.nom)), fixe(o, mot)], { hauteur: 20 }), frise], 8)
  return rang(o, [large(o, GAUCHE, pile(o, [fort(o, p.nom, 2), mot], 4)), souple(o, frise)], { ecart: 16, aligne: 'flex-start' })
}

const derniere = (l: Livrable) => Math.max(0, ...(l.projet.versions ?? []).map(instant))

export const versionsIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const avecPasse = livrablesDIci(e)
    .filter(l => (l.projet.versions?.length ?? 0) > 0)
    .sort((a, b) => derniere(b) - derniere(a))
  if (avecPasse.length === 0) return [entetePanneau(o, e, c, 'versions'), rang(o, [legende(o, "Pas encore de version d'avant")], { hauteur: 24 })]
  const parPage = estEtroit(o) || e.confirmation ? 1 : PAR_PAGE
  const pages = Math.ceil(avecPasse.length / parPage)
  const page = e.page % pages
  // Les images de la frise se prennent avant celles des fiches : quand la place manque, ce qui se voit passe d'abord.
  const vus = avecPasse.slice(page * parPage, (page + 1) * parPage).map(livrable => ({ livrable, pas: pasDe(o, livrable.projet, tailleDe(o).max) }))
  const reste = avecPasse.length - vus.length
  const suite = reste > 0 && voirLaSuite(o, 'Voir les autres créations', `+ ${accorder(reste, 'autre création', 'autres créations')}`, () => c.tourner((page + 1) % pages), 'marginLeft')
  return [entetePanneau(o, e, c, 'versions'), pile(o, vus.map(({ livrable, pas }, i) => ligneDe(o, c, livrable, pas, i)), 24, { marginTop: enLignes(estEtroit(o) ? AIR : 2 * AIR) }), ...(suite ? [rang(o, [suite])] : [])]
}
