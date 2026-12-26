// Là où un bouton ne contient pas d'image (téléphone, éditeur, terminal) : le même tableau, en texte.
import type { CommandesBandeau, EtatBandeau } from './bandeau'
import { GRIS, bouton, dire, enBoutons, fixe, souple } from './briques'
import type { Outils } from './briques'
import { combienAToi, decisionsDe, livrablesDIci } from './discussion'
import { nomDIci } from './entete'
import { direDecision } from './fiches'
import { TEINTE, direNote, etatDit } from './lignes'
import { enRang } from './rangees'
import { accorder, estArretee, estUrgent, pourcent } from './regle'
import { enBref } from './tableau'

const LIGNES = 4
const PERTE = 0.85 // un retour à la ligne laisse vide la fin de la sienne

export const simple = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const { Box } = o.el
  const { niveau, blocs } = e.reglages
  const { tete, estSuivie } = e.vue
  const bref = enBref(e)
  const livrables = livrablesDIci(e)
  const montres = livrables.slice(0, niveau === 'ligne' ? 0 : niveau === 'essentiel' ? 3 : 6)
  const decision = niveau === 'ligne' ? undefined : decisionsDe(e, o.maintenant)[0]
  const dite = decision ? direDecision(o, c, decision) : null
  const demande = dite ? [dite.origine, dite.titre].filter(Boolean).join(' · ') : ''
  return (
    <Box flexDirection="column" rowGap={0.6}>
      {enRang(o, [souple(o, dire(o, nomDIci(e), { graisse: 'semibold' })), tete && !estSuivie && fixe(o, dire(o, estArretee(tete) ? 'Stopped' : `${pourcent(tete)}%`, { couleur: GRIS }))])}
      {bref.texte !== '' && enRang(o, [fixe(o, dire(o, bref.mot, { couleur: TEINTE[bref.ton] })), souple(o, dire(o, bref.texte))])}
      {dite && dire(o, demande, { couleur: TEINTE[dite.ton], lignes: LIGNES })}
      {dite && enRang(o, enBoutons(o, dite.gestes(demande.length <= o.colonnes * LIGNES * PERTE)).map(g => fixe(o, g)))}
      {montres.map(l => {
        const etat = etatDit(l.projet)
        return enRang(o, [souple(o, dire(o, l.projet.nom)), fixe(o, dire(o, [etat.mot, l.avis ? direNote(l.avis.note) : ''].filter(Boolean).join(' · '), { couleur: TEINTE[etat.ton] }))])
      })}
      {livrables.length > montres.length && dire(o, montres.length > 0 ? `and ${accorder(livrables.length - montres.length, 'other creation', 'other creations')}` : accorder(livrables.length, 'creation', 'creations'), { taille: 'caption', couleur: GRIS })}
      {enRang(o, [
        souple(o, blocs.atoi && combienAToi(e, o.maintenant) > 0 ? dire(o, `Your turn ${combienAToi(e, o.maintenant)}`, { couleur: e.aToi.some(estUrgent) ? TEINTE.toi : GRIS }) : dire(o, '')),
        niveau !== 'ligne' && fixe(o, bouton(o, 'moins', 'Less', c.moins)),
        niveau !== 'tout' && niveau !== 'detail' && fixe(o, bouton(o, 'plus', 'More', c.plus)),
      ])}
    </Box>
  )
}
