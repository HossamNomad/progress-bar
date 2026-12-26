// Le tableau de bord, dans le panneau à côté de la conversation ou dans toute la fenêtre : trois pages et une fiche.
import { AMBRE, GRIS, bouton, carteProjet, cliquable, dire, fixe, image, puce, souple } from './briques'
import type { Outils } from './briques'
import { COCHE } from './dessin'
import type { OngletPoste } from './etat'
import { pageAtelier } from './poste-atelier'
import { largeurDe, pile, rien } from './poste-pieces'
import type { CommandesPoste, Contenu, EtatPoste, Place } from './poste-pieces'
import { pageFiche } from './poste-fiche'
import { pageJour } from './poste-jour'
import { pageProjets } from './poste-projets'
import { LIGNE, enRang } from './rangees'
import { avanceesDe, direNouvelles, estArretee, estPressant, nouvellesDepuis } from './regle'

const auTravail = (o: Outils, e: EtatPoste) => (e.commun?.sessions ?? []).filter(s => s.tourne && s.app !== o.app).length

const direTravail = (n: number) => (n === 0 ? 'Aucune autre conversation ne travaille' : `${n} ${n > 1 ? 'conversations travaillent' : 'conversation travaille'}`)

// --- L'en-tête : trois pages, puis une phrase sur l'instant ---

const entete = (o: Outils, e: EtatPoste, c: CommandesPoste, place: Place) => {
  const { Box } = o.el
  const { onglet } = e.poste
  const pages: { cle: OngletPoste; nom: string; n: number; couleur: string }[] = [
    { cle: 'aujourdhui', nom: "Aujourd'hui", n: e.aToi.filter(estPressant).length, couleur: AMBRE },
    { cle: 'projets', nom: 'Sous-projets', n: e.demandes.filter(d => !estArretee(d)).reduce((s, d) => s + (d.projets?.length ?? 0), 0), couleur: GRIS },
    { cle: 'atelier', nom: 'Atelier', n: 0, couleur: GRIS },
  ]
  const neuves = direNouvelles(nouvellesDepuis(e.demandes, e.visiteAvant))
  const { confirmation } = e
  const visite = neuves ? `Depuis ta dernière visite : ${neuves}` : 'Rien de nouveau depuis ta dernière visite'
  return pile(
    o,
    [
      enRang(
        o,
        [
          ...pages.map(p =>
            puce(o, `page-${p.cle}`, p.nom, onglet === p.cle && e.fiche === null, () => c.allerA(p.cle), [
              dire(o, p.nom, { taille: 'body', ...(onglet === p.cle ? { graisse: 'semibold' as const } : { couleur: GRIS }) }),
              ...(p.n > 0 ? [dire(o, String(p.n), { couleur: p.couleur, graisse: 'semibold' })] : []),
            ]),
          ),
          <Box flexGrow={1} />,
          place === 'cote' && bouton(o, 'agrandir', 'Plein écran', c.agrandir),
        ],
        0.3,
        32,
      ),
      confirmation
        ? enRang(
            o,
            [
              fixe(o, image(o, COCHE, '', 14, 14)),
              souple(o, dire(o, confirmation.texte, { graisse: 'medium' })),
              confirmation.aRetirer && fixe(o, bouton(o, 'retirer', confirmation.mot ?? 'Annuler', c.retirer)),
            ],
            0.8,
            LIGNE,
          )
        : enRang(o, [souple(o, dire(o, place === 'cote' ? visite : `${visite} · ${direTravail(auTravail(o, e))}`, { couleur: GRIS }))], 1, LIGNE),
      e.illisible && dire(o, 'Tes demandes ne se lisent pas en ce moment : voici la dernière version lue.', { couleur: AMBRE, lignes: 2 }),
    ],
    0.6,
  )
}

// --- La vignette : le panneau réduit. Rien d'indispensable à y cliquer, l'application peut garder le clic pour elle. ---

const vignette = (o: Outils, e: EtatPoste, c: CommandesPoste) => {
  const l = Math.min(296, largeurDe(o))
  const derniere = avanceesDe(e.demandes.filter(d => !estArretee(d)))[0]
  const n = e.aToi.filter(estPressant).length
  return pile(
    o,
    [
      derniere ? enRang(o, [fixe(o, carteProjet(o, c, 'vignette', derniere.demande, derniere.projet, 'grande', { largeur: l, hauteur: Math.round((l * 9) / 16) }))]) : rien(o, 'Pas encore de création.'),
      cliquable(
        o,
        'vignette-atoi',
        'Ouvrir en grand',
        c.agrandir,
        enRang(o, [
          fixe(o, dire(o, n > 0 ? `À toi ${n}` : 'Rien ne presse', { couleur: n > 0 ? AMBRE : GRIS, graisse: 'semibold' })),
          souple(o, dire(o, direTravail(auTravail(o, e)), { couleur: GRIS })),
        ]),
      ),
    ],
    0.8,
  )
}

// --- Le tout ---

const PAGES: Record<OngletPoste, (o: Outils, e: EtatPoste, c: CommandesPoste) => Contenu> = { aujourdhui: pageJour, projets: pageProjets, atelier: pageAtelier }

export const poste = (o: Outils, e: EtatPoste, c: CommandesPoste, place: Place) =>
  place === 'petit' ? vignette(o, e, c) : pile(o, [entete(o, e, c, place), ...(e.fiche ? pageFiche(o, e, c, e.fiche) : PAGES[e.poste.onglet](o, e, c))], 2)
