// Une mission à déléguer à Skydive, sur une ligne : ce qu'elle fait, ce qu'elle débloque, un geste.
// Référence de structure : Linear (une ligne par sujet, un geste par ligne).
import { BLEU, GRIS, SOUPLE, avecFiche, bouton, cliquable, dire, fixe, image } from './briques'
import type { Commandes, Outils } from './briques'
import { vignette } from './icones'
import { estConditionnelle } from './missions'
import type { MissionVue } from './missions'
import { enRang } from './rangees'
import { ilYa } from './regle'

const RANG = 34

// Une ligne : son image, deux lignes de texte, un seul geste. Le reste attend au survol.
const ligne = (o: Outils, c: { cle: string; label: string; presser: () => unknown; dessin: JSX.Element; textes: JSX.Element; fiche: () => JSX.Element; geste: JSX.Element }) => {
  const { Box } = o.el
  return enRang(
    o,
    [
      avecFiche(
        o,
        `zone-${c.cle}`,
        cliquable(
          o,
          c.cle,
          c.label,
          c.presser,
          enRang(o, [
            fixe(o, c.dessin),
            <Box flexDirection="column" flexGrow={1} width={0} minWidth={0}>
              {c.textes}
            </Box>,
          ]),
        ),
        c.fiche,
        SOUPLE,
      ),
      fixe(o, c.geste),
    ],
    0.6,
    RANG,
  )
}

export const ligneMission = (o: Outils, c: Pick<Commandes, 'lancerMission' | 'missionFaite'>, m: MissionVue, i: number, estPremiere: boolean, projet = '') => {
  const { Box } = o.el
  const cle = `mission-${i}`
  const estLancee = m.lanceeA !== undefined
  const dessous = [projet, estLancee ? `Started ${ilYa(m.lanceeA!, o.maintenant)}` : estConditionnelle(m) ? m.quand : [m.duree, m.debloque].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')
  return ligne(o, {
    cle,
    label: `${estLancee ? 'Copy again' : 'Start'}: ${m.titre}`,
    presser: () => c.lancerMission(m),
    dessin: image(o, vignette(null, RANG - 4, RANG - 4, 'ecran', 7), '', RANG - 4, RANG - 4),
    textes: (
      <Box flexDirection="column">
        {dire(o, m.titre, { graisse: 'medium', lignes: dessous ? 1 : 2 })}
        {dessous !== '' && dire(o, dessous, { taille: 'caption', couleur: estLancee ? BLEU : GRIS })}
      </Box>
    ),
    fiche: () => (
      <Box flexDirection="column" rowGap={0.8}>
        {dire(o, m.titre, { taille: 'body', graisse: 'semibold', lignes: 3 })}
        {m.debloque !== '' && dire(o, `What it unblocks: ${m.debloque}`, { lignes: 4 })}
        {m.quand !== '' && dire(o, `When: ${m.quand}`, { couleur: GRIS, lignes: 3 })}
        {m.duree !== '' && dire(o, `About ${m.duree}`, { couleur: GRIS })}
        {m.fini !== '' && dire(o, `Done when ${m.fini}`, { couleur: GRIS, lignes: 4 })}
        {dire(o, 'Your rules go with it.', { taille: 'caption', couleur: GRIS })}
      </Box>
    ),
    geste: estLancee ? bouton(o, `${cle}-faite`, 'It\'s done', () => c.missionFaite(m)) : bouton(o, `${cle}-lancer`, 'Start', () => c.lancerMission(m), estPremiere),
  })
}
