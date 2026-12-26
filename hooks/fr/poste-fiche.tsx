// La fiche d'un sous-projet, en pleine page : ses vues en grand, tout son détail, ses gestes, et la demande dont il fait partie.
// Structure relevée sur Cursor (une grande vue, les autres dessous).
import { COULEUR_ETAT, GRIS, ajuste, barreProjet, bouton, cliquable, dire, etatEnMots, fixe, gestesProjet, image, listeEtapes } from './briques'
import type { Outils } from './briques'
import type { Fiche } from './bandeau'
import { diaporama, petiteVue } from './dessin'
import type { Vue } from './dessin'
import { lienDe, verbeOuvrir } from './phrases'
import { GOUTTIERE, LARGE, blocDemande, enDeux, largeurDe, pile } from './poste-pieces'
import type { CommandesPoste, Contenu, EtatPoste } from './poste-pieces'
import { enBarre, enRang, paquets } from './rangees'
import { estFilm, estFini, largeurPleine, nomsVues, ordonnerProjets, segmentsEtapes } from './regle'

type VueNumerotee = Vue & { i: number }

const VUE_MAX = 560 // la taille des captures : au-delà, elles se brouillent

const vuesDe = (o: Outils, { projet: p }: Fiche): VueNumerotee[] => {
  const noms = nomsVues(p)
  const grandes = o.photos.grandes(p.apercu, p.vues ?? 0).flatMap((photo, i) => (photo ? [{ photo, nom: noms[i] ?? '', i }] : []))
  if (grandes.length > 0) return grandes
  const vignette = o.photos.vignette(p.apercu)
  return vignette ? [{ photo: vignette, nom: '', i: 0 }] : []
}

// Toute la fenêtre : les vues côte à côte, arrêtées. À côté de la conversation : une grande qui défile, les autres dessous.
const planches = (o: Outils, fiche: Fiche, c: CommandesPoste): Contenu => {
  const { Box } = o.el
  const p = fiche.projet
  const vues = vuesDe(o, fiche)
  if (vues.length === 0) return []
  const adresse = lienDe(p)
  const total = largeurPleine(o.colonnes)
  const montrer = (cle: string, montrees: VueNumerotee[], l: number) => {
    const haut = Math.round((l * 5) / 8)
    const dessin = image(o, diaporama(montrees, l, haut, estFilm(p)), montrees.length === 1 && montrees[0]!.nom ? `${p.nom}, ${montrees[0]!.nom}` : `Vues de ${p.nom}`, l, haut)
    return adresse ? cliquable(o, cle, verbeOuvrir(adresse), () => c.ouvrir(adresse), dessin) : dessin
  }
  if (total >= 600 && vues.length > 1) {
    const l = Math.floor((total - GOUTTIERE) / 2)
    return paquets(vues, 2).map(ligne => (
      <Box flexDirection="row" columnGap="sm">
        {ligne.map(v => ajuste(o, montrer(`fiche-image-${v.i}`, [v], l)))}
      </Box>
    ))
  }
  const choisie = fiche.vue === null ? undefined : vues.find(v => v.i === fiche.vue)
  const petites = vues.length > 1 ? o.photos.petites(p.apercu, p.vues ?? 0) : []
  const lp = Math.floor((total - 8 * 3) / 4)
  const hp = Math.round((lp * 5) / 8)
  return [
    enRang(o, [ajuste(o, montrer('fiche-image', choisie ? [choisie] : vues, Math.min(total, VUE_MAX)))]),
    vues.length > 1 && (
      <Box flexDirection="row" columnGap="xs">
        {vues.map(v => {
          const photo = petites[v.i]
          const dessin = image(o, petiteVue({ photo: photo ?? v.photo, nom: v.nom }, lp, hp, fiche.vue === v.i), v.nom, lp, hp)
          return ajuste(o, cliquable(o, `vue-${v.i}`, v.nom || `Vue ${v.i + 1}`, () => c.choisirVue(fiche.vue === v.i ? null : v.i), dessin))
        })}
      </Box>
    ),
  ]
}

const detail = (o: Outils, e: EtatPoste, c: CommandesPoste, fiche: Fiche): Contenu => {
  const { demande: d, projet: p } = fiche
  const noms = nomsVues(p)
  const vue = fiche.vue !== null && noms.length > 1 ? noms[fiche.vue] : undefined
  return [
    pile(o, [dire(o, p.nom, { taille: 'heading', graisse: 'semibold', lignes: 3 }), dire(o, etatEnMots(o, p), { couleur: COULEUR_ETAT[p.etat], lignes: 2 })], 0.4),
    enBarre(o, barreProjet(o, p)),
    gestesProjet(o, c, 'fiche', d, p, vue),
    (p.etapes?.length ?? 0) > 0 && listeEtapes(o, segmentsEtapes(p.etapes!, estFini(p)), 14),
    p.note ? dire(o, p.note, { lignes: 14 }) : null,
    pile(o, [dire(o, 'Fait partie de', { taille: 'caption', couleur: GRIS, graisse: 'medium' }), blocDemande(o, e, c, 'fiche-demande', d)], 0.6),
  ]
}

export const pageFiche = (o: Outils, e: EtatPoste, c: CommandesPoste, fiche: Fiche): Contenu => {
  const { Box } = o.el
  const { demande: d, projet: p } = fiche
  const voisins = ordonnerProjets(d.projets ?? [], o.maintenant)
  const rang = Math.max(0, voisins.indexOf(p))
  const tourner = (pas: number) => c.ouvrirFiche(d, voisins[(rang + pas + voisins.length) % voisins.length] ?? p)
  const haut = enRang(
    o,
    [
      bouton(o, 'fiche-fermer', '← Retour', c.fermerFiche),
      <Box flexGrow={1} />,
      voisins.length > 1 && bouton(o, 'fiche-avant', '←', () => tourner(-1)),
      voisins.length > 1 && fixe(o, dire(o, `${rang + 1} sur ${voisins.length}`, { couleur: GRIS })),
      voisins.length > 1 && bouton(o, 'fiche-apres', '→', () => tourner(1)),
    ],
    0.6,
    28,
  )
  if (largeurDe(o) < LARGE) return [haut, pile(o, planches(o, fiche, c), 0.8), pile(o, detail(o, e, c, fiche), 1.2)]
  return [
    haut,
    enDeux(
      o,
      64,
      g => planches(g, fiche, c),
      d => detail(d, e, c, fiche),
      1.2,
    ),
  ]
}
