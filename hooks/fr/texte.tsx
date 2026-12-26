// Le même avancement en texte et en barres simples : dans un terminal, et là où l'on ne dessine pas de cartes.
import type { Demande, Portee } from '../../types'
import type { Elements } from './briques'
import { LIBELLES, compteDossier, direEtapes, estArretee, estFinie, etapeCourante, pourcent } from './regle'
import type { Vue } from './regle'

const couleurPct = (p: number) => (p >= 100 ? '#16a34a' : '#2563eb')

// La table des éléments peut ne pas énumérer ses clés : on lit Progress directement.
export const progressDe = (el: Elements) => (el as { Progress?: Extract<Elements, { Progress: unknown }>['Progress'] }).Progress

// Une barre d'avancement : l'élément Progress où la surface l'a, sinon une barre de deux Box.
export const barre = (el: Elements, cle: string, label: string, p: number, texte: string) => {
  const { Box } = el
  const Progress = progressDe(el)
  if (Progress) {
    return <Progress key={cle} label={label} value={p} max={100} valueText={texte} color={couleurPct(p)} />
  }
  return (
    <Box key={cle} flexDirection="row" height={1}>
      <Box width={`${Math.max(p, 2)}%`} backgroundColor={couleurPct(p)} />
      <Box flexGrow={1} backgroundColor="promptBorder" />
    </Box>
  )
}

// Les sous-projets en une ligne.
const texteProjets = (el: Elements, d: Demande) => {
  const { Text } = el
  if (!d.projets?.length) return null
  return <Text dimColor>{`  ${d.projets.map(p => `${p.nom} : ${LIBELLES[p.etat].toLowerCase()}`).join(' · ')}`}</Text>
}

export const ligneDemande = (el: Elements, d: Demande, estCompacte: boolean) => {
  const { Box, Text, Link } = el
  const p = pourcent(d)
  const etapes = d.etapes ?? []
  const faites = etapes.filter(e => e.fait).length
  const suite = etapeCourante(d)
  const detail = estArretee(d) ? 'Arrêtée' : etapes.length ? `${p} % · ${direEtapes(faites, etapes.length)}` : `${p} %`
  const titre = d.front ? `${d.titre} · ${d.front}` : d.titre
  return (
    <Box key={`demande-${d.id}`} flexDirection="column" gap={0}>
      {!progressDe(el) && (
        <Text>
          <Text bold color={couleurPct(p)}>{`${String(p).padStart(3)} %  `}</Text>
          <Text bold={!estCompacte}>{titre}</Text>
        </Text>
      )}
      {barre(el, `barre-${d.id}`, titre, p, detail)}
      {texteProjets(el, d)}
      {!estCompacte && p < 100 && suite && <Text dimColor>{`Prochaine étape : ${suite}`}</Text>}
      {!estCompacte && d.note && <Text dimColor>{d.note}</Text>}
      {!estCompacte && d.lien && /^https?:/.test(d.lien) && <Link href={d.lien} label="Ouvrir la page" />}
    </Box>
  )
}

const LIGNES_MAX = 4

// Le bandeau d'un terminal.
export const bandeauTexte = (el: Elements, vue: Vue, portee: Portee) => {
  const { Box, Text } = el
  const toutes = vue.tete ? [vue.tete, ...vue.autres] : []
  const lignes = (toutes.length > 0 ? toutes : vue.voisines).slice(0, LIGNES_MAX)
  const reste = Math.max(0, toutes.length - lignes.length)
  const comptees = toutes.filter(d => !estArretee(d))
  const moyenne = Math.round(comptees.reduce((s, d) => s + pourcent(d), 0) / Math.max(1, comptees.length))
  const ici = comptees.length > 0 ? `${moyenne} % en moyenne · ${comptees.filter(estFinie).length} sur ${comptees.length} finies` : ''
  const projet = portee === 'tous' || (portee === 'projet' && vue.estDossierConnu) ? `${vue.dossier.nom} : ${compteDossier(vue.dossier)}` : ''
  const tete = [projet, ici && (projet ? `ici ${ici}` : ici)].filter(Boolean).join(' · ')
  return (
    <Box flexDirection="column" gap={0} paddingX={1}>
      {tete !== '' && <Text dimColor>{tete}</Text>}
      {lignes.map(d => ligneDemande(el, d, true))}
      {reste > 0 && <Text dimColor>{`… et ${reste} autres dans le Tableau de bord`}</Text>}
      {vue.plan && <Text dimColor>{`En ce moment : ${vue.plan.courante ?? '…'} (${direEtapes(vue.plan.faites, vue.plan.etapes.length)})`}</Text>}
    </Box>
  )
}
