// Les rangées communes au bandeau et au tableau de bord : un titre et sa barre, une rangée de cartes, une demande sur une ligne.
import type { Demande, Projet } from '../../types'
import { GRIS, SOUPLE, avecFiche, barreDemande, cliquable, dire, enLignes, ficheDemande, ficheProjet, fixe, image, souple } from './briques'
import type { Commandes, Outils } from './briques'
import { tuile } from './dessin'
import { LIBELLES, PX_PAR_COLONNE, estArretee, ordonnerProjets, pourcent, pourcentProjet } from './regle'

// En pixels.
export const ECART = 8
export const RANG = 28
export const LIGNE = 20
export const BARRE = 14

export const courte = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)
export const paquets = <T,>(liste: T[], taille: number): T[][] =>
  Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille))

export const enRang = (o: Outils, contenu: (JSX.Element | false | null)[], ecart: number | 'xs' = 1, hauteur?: number) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" columnGap={ecart} {...(hauteur ? { height: enLignes(hauteur) } : {})}>
      {contenu}
    </Box>
  )
}

// --- Une scène : un dessin, et par-dessus ce qui se lit ou se clique, posé au pixel ---

export const pose = (x: number, y: number, largeur?: number) => ({
  position: 'absolute' as const,
  left: x / PX_PAR_COLONNE,
  top: enLignes(y),
  ...(largeur ? { width: largeur / PX_PAR_COLONNE } : {}),
})

export const scene = (o: Outils, cle: string, largeur: number, hauteur: number, fond: JSX.Element, dessus: (JSX.Element | false | null)[]) => {
  const { Box } = o.el
  return (
    <Box key={cle} flexDirection="column" width={largeur / PX_PAR_COLONNE} height={enLignes(hauteur)} flexShrink={0}>
      {fond}
      {dessus}
    </Box>
  )
}

// Un nom court au survol, là où le dessin n'a pas la place de l'écrire.
export const nomAuSurvol = (o: Outils, cle: string, nom: string, x: number, y: number, t: number) => {
  const { Box } = o.el
  return (
    !o.sansFiches && (
      <Box key={cle} flexDirection="column" height={enLignes(t)} {...pose(x - t / 2, y - t / 2, t)}>
        <Box position="absolute" display="none" hover={{ display: 'flex' }}>
          <Box flexDirection="column">{dire(o, nom)}</Box>
        </Box>
      </Box>
    )
  )
}

// --- La ligne vivante : une seule phrase, la plus utile maintenant ---

export type Vivante = { icone?: string; texte: string; couleur?: string; actions?: JSX.Element[] }

export const ligneVivante = (o: Outils, v: Vivante, fin: JSX.Element | null) =>
  enRang(
    o,
    [
      v.icone !== undefined && fixe(o, image(o, v.icone, '', 14, 14)),
      souple(o, dire(o, v.texte, v.couleur ? { couleur: v.couleur } : {})),
      ...(v.actions ?? []).map(a => fixe(o, a)),
      fin,
    ],
    0.8,
    LIGNE,
  )

// Une suite, en gris, alignée sur le texte au-dessus d'elle : un bouton de l'application la décalerait.
export const suite = (o: Outils, cle: string, texte: string, presser: () => void) =>
  enRang(o, [fixe(o, cliquable(o, cle, texte, presser, enRang(o, [dire(o, `${texte} →`, { couleur: GRIS })])))], 1, LIGNE)

export const titreEtBarre = (o: Outils, titre: JSX.Element, droite: (JSX.Element | false)[], barre: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="column">
      {enRang(o, [titre, ...droite.map(x => x && fixe(o, x))], 1.4, LIGNE)}
      {barre}
    </Box>
  )
}

export const enBarre = (o: Outils, contenu: JSX.Element) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" alignItems="center" height={enLignes(BARRE)}>
      {contenu}
    </Box>
  )
}

export const grandPct = (o: Outils, pct: number) => dire(o, `${pct} %`, { taille: 'body', graisse: 'semibold' })

// Une rangée de cartes. Pleine, elle touche les deux bords ; sinon elle part de la gauche.
export const rangeeDeCartes = (o: Outils, contenu: (JSX.Element | null)[], estPleine: boolean) => {
  const { Box } = o.el
  return (
    <Box flexDirection="row" columnGap="xs" justifyContent={estPleine ? 'space-between' : 'flex-start'}>
      {contenu}
    </Box>
  )
}

// Une autre demande sur une seule ligne : son titre, ses sous-projets en petit, sa barre.
export const rangDemande = (o: Outils, c: Commandes, cle: string, d: Demande, presser: () => unknown, siens: Projet[] = d.projets ?? []) => {
  const { Box } = o.el
  const projets = ordonnerProjets(siens, o.maintenant)
  const visibles = projets.slice(0, o.colonnes < 70 ? 2 : 4)
  const tuiles = visibles.map((p, i) => {
    const label = `${p.nom}, ${LIBELLES[p.etat]}`
    return avecFiche(
      o,
      `zone-${cle}-${i}`,
      cliquable(o, `${cle}-${i}`, label, () => c.ouvrirFiche(d, p), image(o, tuile({ photo: o.photos.timbre(p.apercu), etat: p.etat, pct: pourcentProjet(p) }, 42, 26), label, 42, 26)),
      () => ficheProjet(o, c, `fiche-${cle}-${i}`, d, p, true),
      { flexShrink: 0 },
    )
  })
  return enRang(
    o,
    [
      avecFiche(o, `zone-${cle}`, cliquable(o, cle, d.titre, presser, enRang(o, [souple(o, dire(o, d.titre))])), () => ficheDemande(o, c, d, siens), SOUPLE),
      tuiles.length > 0 && fixe(o, enRang(o, tuiles, 0.5)),
      projets.length > visibles.length && fixe(o, dire(o, `+${projets.length - visibles.length}`, { taille: 'caption', couleur: GRIS })),
      <Box flexDirection="row" width={(o.colonnes < 70 ? 8 : 14) - (estArretee(d) ? 2 : 0)} flexShrink={0}>
        {barreDemande(o, d)}
      </Box>,
      <Box flexDirection="row" width={estArretee(d) ? 7 : 5} flexShrink={0} justifyContent="flex-end">
        {estArretee(d) ? dire(o, 'Arrêtée', { taille: 'caption', couleur: GRIS }) : dire(o, `${pourcent(d)} %`, { graisse: 'semibold' })}
      </Box>,
    ],
    1,
    RANG,
  )
}
