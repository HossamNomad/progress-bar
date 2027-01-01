// Tourne dans l'application, sans rien montrer : dit à la barre sur quel élément la souris s'est arrêtée.
import type { ClientModule } from 'claude-code'

import { DEPART, PAUSE, REVOIR, lire } from './guet'

type Veille = { vu: string | null; dit: string | null; montree: string | null; arreter: () => void }
const veilles = new WeakMap<object, Veille>()

const Guetteur: ClientModule<{ cles: string[]; montree: string | null }> = ({ cles, montree }, surface) => {
  const v = veilles.get(surface) ?? { vu: null, dit: null, montree: null, arreter: () => undefined }
  veilles.set(surface, v)
  // Un nouveau dessin remplace l'élément sous la souris ; si elle est restée parfaitement immobile, le navigateur
  // peut ne pas s'en apercevoir et la fiche attendrait. Un second dessin suffit à le lui rappeler.
  if (montree && montree !== v.montree) {
    const arreter = surface.every(REVOIR, () => {
      arreter()
      if (v.vu === '' && v.montree === montree) surface.post({ survol: montree, relance: true })
    })
  }
  v.montree = montree
  const vu = lire(surface.columns, cles)
  // `montree` nul : la barre vient d'être rechargée et ne sait pas encore qu'on veille.
  if (vu !== null && (vu !== v.vu || montree === null)) {
    v.vu = vu
    v.arreter()
    const arreter = surface.every(vu === '' ? DEPART : PAUSE, () => {
      arreter()
      if (v.dit === vu && v.montree === vu) return
      v.dit = vu
      surface.post({ survol: vu })
    })
    v.arreter = arreter
  }
  const { Box } = surface.elements
  return <Box width={1} height={1} />
}

export default Guetteur
