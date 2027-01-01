// L'attente au survol. L'application ouvre une fiche dès que la souris l'effleure et n'a pas de réglage pour patienter.
// Une ligne invisible sert donc de témoin : chaque élément survolé y prend une place à lui, et ce qui reste dit lequel c'est.
export const GUETTEUR = 'guetteur'
export const PAUSE = 200 // millisecondes d'arrêt avant d'ouvrir un aperçu
export const DEPART = 400 // plus rien dessous depuis ce temps : la souris est partie
export const REVOIR = 60 // après avoir posé une fiche : le navigateur voit-il encore la souris sur son élément ?
export const PAS = 2 // colonnes par rang : un arrondi d'une colonne ne désigne jamais le voisin

export type Guet = { ancres: string[]; montree: string | null; relance: number }

export const groupe = (rang: number) => `s${rang}`
export const largeurGuet = (n: number) => PAS * (n + 2)

// null : pas encore posé ; '' : rien sous la souris ; sinon la clé de l'élément.
export const lire = (colonnes: number, cles: readonly string[]): string | null => {
  const rang = Math.floor((largeurGuet(cles.length) - colonnes) / PAS + 0.25)
  return colonnes <= 0 || rang < 0 || rang > cles.length ? null : (cles[rang - 1] ?? '')
}
