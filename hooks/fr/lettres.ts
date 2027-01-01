// La place que prend un texte à l'écran, et ce qui en tient sans couper un mot. Rien ne s'affiche ici.

// La largeur des lettres, en part de leur taille, relevée dans la police de l'application. Comptée à la lettre, une colonne s'ajuste à
// son plus long mot et un texte prend toute la place qu'il a ; une largeur moyenne se trompait d'un mot.
const LARGEURS: [number, string][] = [
  [0.25, 'ijlîï'],
  [0.28, " \u00a0.,:;·!'’I"],
  [0.37, 'ft()/'],
  [0.4, 'r«»'],
  [0.45, '-'],
  [0.5, 'sz'],
  [0.555, 'acçkvxyàâJL?'],
  [0.585, 'ehnuéèêëùûü'],
  [0.665, 'BKRXYZ'],
  [0.74, 'AÀÂCÇDHNUÙV'],
  [0.81, 'wGOÔQ'],
  [0.88, 'mM'],
  [1, 'W%…'],
]
const LARGEUR = new Map(LARGEURS.flatMap(([n, lettres]) => [...lettres].map((l): [string, number] => [l, n])))
const AUTRE_LETTRE = 0.61 // les chiffres et les lettres rondes, qui ont toutes à peu près la même
const enPart = (lettre: string) => LARGEUR.get(lettre) ?? AUTRE_LETTRE

// La taille de chaque écriture : titre de 14 pixels, nom de 13, le même sans gras, légende de 12. Le gras élargit un peu.
export const LETTRE = { titre: 14.2, nom: 13.3, corps: 12.9, point: 12 }

export const largeurDe = (texte: string, lettre: number) => [...texte].reduce((t, l) => t + enPart(l), 0) * lettre

// Combien de lignes prend un texte qui passe à la ligne entre deux mots.
export const lignesPour = (texte: string, place: number, lettre: number) => {
  const vide = largeurDe(' ', lettre)
  return texte
    .trim()
    .split(/\s+/)
    .map(mot => largeurDe(mot, lettre))
    .reduce(
      ({ lignes, x }, l) => {
        const passe = x > 0 && x + l > place
        // Un mot plus large que sa ligne se poursuit sur les suivantes : il les prend toutes.
        const deborde = place > 0 ? Math.max(0, Math.ceil(l / place) - 1) : 0
        return { lignes: lignes + Number(passe) + deborde, x: (passe ? 0 : x) + l - deborde * place + vide }
      },
      { lignes: 1, x: 0 },
    ).lignes
}

// Une largeur estimée se trompe de peu : mieux vaut croire un texte trop long que le croire lu.
const PRUDENCE = 0.96

/** Vrai quand un texte s'affichera jusqu'à son dernier mot sur tant de lignes. Sinon, rien ne s'y répond d'un clic. */
export const seLitEn = (texte: string, lignes: number, place: number, lettre: number = LETTRE.corps) => lignesPour(texte, place * PRUDENCE, lettre) <= lignes

export const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1)

const lettresDans = (texte: string, place: number, lettre: number) => {
  let prise = 0
  for (let i = 0; i < texte.length; i++) {
    prise += enPart(texte[i]!) * lettre
    if (prise > place) return i
  }
  return texte.length
}

// Un nom trop long perd ses derniers mots, jamais une moitié de mot. Un mot qui attend la suite tombe avec elle :
// « Douze fichiers lus, aucun défaut » s'arrête à « Douze fichiers lus », jamais à « aucun ».
const LIAISONS =
  'à|a|ai|au|aucun|aucune|autre|autres|aux|avec|ce|ces|cet|cette|chaque|cinq|comme|contre|dans|de|depuis|des|deux|dix|dont|du|elle|elles|en|entre|est|et|huit|il|ils|je|la|laquelle|le|lequel|les|lesquelles|lesquels|leur|leurs|ma|mais|même|mêmes|mes|mon|ne|ni|nos|notre|on|ont|ou|où|par|plusieurs|pour|puis|quand|quatre|que|quel|quelle|quelles|quels|quelques|qui|sa|sans|se|selon|sept|ses|si|six|son|sont|sous|sur|ta|tes|ton|tous|tout|toute|toutes|très|trois|trop|tu|un|une|vers|vos|votre'
const MOTS_DE_LIAISON = new RegExp(
  `(?:[\\s,;:·(«]+(?:(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)['’])?(?:${LIAISONS})|\\s+(?:aux|ces|de|des|les|leurs|mes|nos|ses|tes|vos)\\s+\\d[\\d.,]*|\\s+[^\\p{L}\\p{N}]+)+$`,
  'iu',
)

// « Relue en 7 | min » : un nombre séparé de ce qu'il compte ne dit plus rien. « Version 12 | en ligne » : là, il finit le nom.
const COMPTE_LA_SUITE = new RegExp(`^(?:\\s\\d{3}(?!\\d)|\\s*(?:(?:à|et|ou|sur|x)\\s+\\d[\\d.,]*\\s*)*(?:[%€$฿]|(?!(?:${LIAISONS})(?!\\p{L}))\\p{L}))`, 'iu')
const NOMBRE_FINAL = /(?:^|\s+)\d[\d.,/]*(?:\s\d{3})*$/

const sansSuspens = (garde: string, nu: string): string => {
  const net = garde.replace(MOTS_DE_LIAISON, '').replace(/[\s,;:·(«]+$/, '')
  const juste = /\d$/.test(net) && COMPTE_LA_SUITE.test(nu.slice(net.length)) ? net.replace(NOMBRE_FINAL, '') : net
  return juste === garde ? garde : sansSuspens(juste, nu)
}

// « Trouver les vidéos libres (soirée, villa » : la parenthèse que la coupe laisse ouverte tombe avec ce qu'elle contient.
const estOuverte = (texte: string) => texte.lastIndexOf('(') > texte.lastIndexOf(')')
const sansParenthese = (texte: string) => {
  const avant = texte.slice(0, texte.lastIndexOf('(')).trimEnd()
  return estOuverte(texte) && /\p{L}{3}/u.test(avant) ? avant : texte
}

export const motsEntiers = (texte: string, lettres: number) => {
  const nu = texte.trim()
  if (nu.length <= lettres) return nu
  if (lettres < 3) return ''
  const fin = nu.slice(0, Math.floor(lettres) + 1).lastIndexOf(' ')
  if (fin < 0) return nu
  const garde = sansSuspens(sansParenthese(nu.slice(0, fin)), nu)
  return garde.includes('«') && !garde.includes('»') ? garde.replace(/«\s*/, '') : garde || nu.slice(0, fin)
}

// Ce qui tient sur une ligne de tant de pixels, à la vraie largeur des lettres. Sans taille : une légende.
export const motsQuiTiennent = (texte: string, place: number, lettre: number = LETTRE.point) => motsEntiers(texte, lettresDans(texte.trim(), place, lettre))

// Une phrase s'arrête d'abord à sa ponctuation, quand elle garde assez pour se comprendre ; sinon, au dernier mot qui tient.
const PAUSE = /(?<=[\p{L}\p{N})»%€]{2}|\d)\s?[.;:,](?= )| [—–·](?= )/gu
const ASSEZ_DIT = 0.4 // la part de la place que la phrase doit encore remplir

export const phraseQuiTient = (texte: string, place: number, lettre: number = LETTRE.point) => {
  const nu = texte.replace(/\s+/g, ' ').trim()
  if (largeurDe(nu, lettre) <= place) return nu
  const lettres = lettresDans(nu, place, lettre)
  const fin = [...nu.matchAll(PAUSE)].map(m => m.index).filter(i => i <= lettres && !estOuverte(nu.slice(0, i))).pop()
  return fin !== undefined && largeurDe(nu.slice(0, fin), lettre) >= place * ASSEZ_DIT ? nu.slice(0, fin) : motsEntiers(nu, lettres)
}

// La même, sur plusieurs lignes : chaque retour à la ligne perd un bout de place, elle raccourcit jusqu'à ce que tout y entre.
export const phraseEnLignes = (texte: string, lignes: number, place: number, lettre: number = LETTRE.corps) => {
  let total = lignes * place
  let dit = phraseQuiTient(texte, total, lettre)
  while (total > place && lignesPour(dit, place, lettre) > lignes) {
    total -= 12
    dit = phraseQuiTient(texte, total, lettre)
  }
  return dit
}

// Un nom trop long perd ses derniers mots sans bruit. Une question coupée, elle, le dit par ses trois points : il en manque un bout.
export const dansLaPlace = (texte: string, place: number, lettre: number = LETTRE.corps, lignes = 1, estQuestion = texte.includes('?')) => {
  const nu = texte.replace(/\s+/g, ' ').trim()
  if (place <= 0) return ''
  if (lignesPour(nu, place, lettre) <= lignes) return nu
  if (!estQuestion) return phraseEnLignes(nu, lignes, place, lettre)
  const debut = phraseEnLignes(nu, lignes, place - lettre, lettre)
  return debut === '' ? '' : `${debut.replace(/[\s,;:·—–-]+$/, '')}…`
}

// Une page porte souvent le nom du site après le sien : « Nos massages · Maison Lila ». Trop long, c'est le site qui tombe.
export const titreQuiTient = (nom: string, place: number, lettre: number = LETTRE.point) => {
  const titre = nom.split(/\s+[·|—–]\s+/)[0]!.trim()
  return largeurDe(nom, lettre) <= place ? nom : motsQuiTiennent(titre.length >= 3 ? titre : nom, place, lettre)
}
