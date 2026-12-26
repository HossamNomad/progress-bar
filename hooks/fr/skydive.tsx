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
  const dessous = [projet, estLancee ? `Lancée ${ilYa(m.lanceeA!, o.maintenant)}` : estConditionnelle(m) ? m.quand : [m.duree, m.debloque].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')
  return ligne(o, {
    cle,
    label: `${estLancee ? 'Recopier' : 'Lancer'} : ${m.titre}`,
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
        {m.debloque !== '' && dire(o, `Ce que ça débloque : ${m.debloque}`, { lignes: 4 })}
        {m.quand !== '' && dire(o, `Quand : ${m.quand}`, { couleur: GRIS, lignes: 3 })}
        {m.duree !== '' && dire(o, `Environ ${m.duree}`, { couleur: GRIS })}
        {m.fini !== '' && dire(o, `C'est fini quand ${m.fini}`, { couleur: GRIS, lignes: 4 })}
        {dire(o, 'Tes règles partent avec elle.', { taille: 'caption', couleur: GRIS })}
      </Box>
    ),
    geste: estLancee ? bouton(o, `${cle}-faite`, "C'est fait", () => c.missionFaite(m)) : bouton(o, `${cle}-lancer`, 'Lancer', () => c.lancerMission(m), estPremiere),
  })
}
