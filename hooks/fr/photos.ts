// Les photos du bandeau et du tableau de bord. Un dessin demande une image et note ce qui lui manque ; on la lit ensuite,
// puis on redessine. Rien n'est lu qui ne se voie.
import type { EngineInterface as Dollar } from 'claude-code'

// Les fichiers rangés à côté d'un aperçu « x.png » par outils/apercus.mjs.
const base = (png: string) => png.replace(/\.png$/i, '')

export type Album = {
  vignette: (png?: string | null) => string | null // 320 × 200
  petite: (png?: string | null) => string | null // 192 × 120
  timbre: (png?: string | null) => string | null // 96 × 60
  grandes: (png: string | null | undefined, n: number) => (string | null)[] // les vues, 560 × 350
  petites: (png: string | null | undefined, n: number, debut?: number) => (string | null)[] // les mêmes, 192 × 120
  manquantes: ReadonlySet<string> // ce que ce dessin attendait sans l'avoir
}

type Image = { uri: string | null; lueA: number } // null : absente ou illisible, on réessaiera

const TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const IMAGE_MAX = 400_000 // caractères
const MEMOIRE_MAX = 4_000_000
const REESSAI = 60_000

const memoire = new Map<string, Image>() // la moins récemment montrée en tête
const lectures = new Map<string, Promise<void>>()
let poids = 0

const oublier = (chemin: string) => {
  poids -= memoire.get(chemin)?.uri?.length ?? 0
  memoire.delete(chemin)
}

const ranger = (chemin: string, image: Image) => {
  oublier(chemin)
  memoire.set(chemin, image)
  poids += image.uri?.length ?? 0
  for (const [ancien] of memoire) {
    if (poids <= MEMOIRE_MAX || ancien === chemin) break
    oublier(ancien)
  }
}

// Un album par dessin : au-delà du budget, les cartes suivantes se dessinent sans photo. « legeres » : une page neuve a peu
// de place, ses cartes prennent la petite image.
export type Budget = { caracteres: number; legeres?: boolean }

export const album = (budget: Budget, maintenant: number): Album => {
  let reste = budget.caracteres
  const manquantes = new Set<string>()
  // La première image présente, dans l'ordre donné ; une absence confirmée passe à la suivante.
  const prendre = (...chemins: string[]): string | null => {
    for (const chemin of chemins) {
      const image = memoire.get(chemin)
      if (!image) {
        manquantes.add(chemin)
        return null
      }
      if (image.uri === null) {
        if (maintenant - image.lueA > REESSAI) manquantes.add(chemin)
        continue
      }
      if (image.uri.length > reste) return null
      reste -= image.uri.length
      memoire.delete(chemin)
      memoire.set(chemin, image)
      return image.uri
    }
    return null
  }
  const une = (png: string | null | undefined, ...suffixes: string[]) =>
    png ? prendre(...suffixes.map(s => (s === '.png' ? png : `${base(png)}${s}`))) : null
  const rangs = (n: number, debut = 1) => Array.from({ length: Math.max(0, Math.min(4, n) - debut + 1) }, (_, i) => i + debut)
  return {
    vignette: png => (budget.legeres ? une(png, '-1p.webp', '.webp', '.png') : une(png, '.webp', '.png')),
    petite: png => une(png, '-1p.webp', '.webp', '.png'),
    timbre: png => une(png, '-t.webp', '.webp', '.png'),
    grandes: (png, n) => rangs(n).map(i => une(png, `-${i}.webp`)),
    petites: (png, n, debut) => rangs(n, debut).map(i => une(png, `-${i}p.webp`)),
    manquantes,
  }
}

// Une même image demandée par deux dessins ne se lit qu'une fois.
function lire($: Dollar, chemin: string, maintenant: number) {
  const deja = lectures.get(chemin)
  if (deja) return deja
  const type = TYPES[chemin.slice(chemin.lastIndexOf('.') + 1).toLowerCase()]
  const lecture = (type ? $.fs.read(chemin, { as: 'bytes' }) : Promise.reject(new Error('type inconnu')))
    .then(
      ({ base64 }) => `data:${type};base64,${base64}`,
      () => null,
    )
    .then(uri => ranger(chemin, { uri: uri !== null && uri.length <= IMAGE_MAX ? uri : null, lueA: maintenant }))
    .finally(() => lectures.delete(chemin))
  lectures.set(chemin, lecture)
  return lecture
}

function charger($: Dollar, photos: Album, maintenant: number) {
  return Promise.all([...photos.manquantes].map(chemin => lire($, chemin, maintenant))).then(() => undefined)
}

const ATTENTE_MAX = 400

// Dessine avec les photos : celles qui manquent se lisent, et le dessin repart avec. Passé 0,4 s, il se montre sans elles et
// revient complet dès qu'elles sont là : un disque lent ne retient jamais le bandeau.
export async function enPhotos(
  $: Dollar,
  budget: Budget,
  dessiner: (photos: Album, maintenant: number) => JSX.Element,
  revenir: () => void,
): Promise<JSX.Element> {
  const maintenant = await $.clock.now()
  const photos = album(budget, maintenant)
  const arbre = dessiner(photos, maintenant)
  if (photos.manquantes.size === 0) return arbre
  const lecture = charger($, photos, maintenant)
  const aTemps = await new Promise<boolean>(rendre => {
    const limite = $.clock.after(ATTENTE_MAX, () => rendre(false))
    void lecture.then(() => {
      limite.cancel()
      rendre(true)
    })
  })
  if (aTemps) return dessiner(album(budget, maintenant), maintenant)
  void lecture.then(revenir)
  return arbre
}
