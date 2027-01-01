// Ce que montre l'arbre d'une discussion : ce qui en est parti, dans l'ordre où l'on en a besoin, et le trait à suivre jusqu'au
// point à régler. Des données entrent, des lignes et des traits sortent ; arbre.tsx ne fait que les poser.
import type { Demande, Projet, Question } from '../../types'
import type { EtatBandeau } from './bandeau'
import { n2, svg } from './dessin'
import { bougeLe, demandesDIci, enfantsDIci, livrablesDIci, sesProjets } from './discussion'
import type { Decision, Livrable } from './discussion'
import { cheminVers, contient, descendants, nomNet } from './familles'
import type { EtatNoeud, Famille, Noeud } from './familles'
import { PART_LOURDE, partDe } from './gps'
import type { Ton } from './icones'
import { LETTRE, largeurDe, motsEntiers, motsQuiTiennent as auMot, phraseQuiTient } from './lettres'
import { attendu } from './phrases'
import { accorder, attendToi, dossierDe, enClair, estArretee, estFinie, estOuverte, etapeAToi, etapeCourante, gardes, ilYa, pourcent } from './regle'

// --- L'état, en un mot et une couleur ---

export type Etat = { ton: Ton; mot: string; estCreux: boolean }

const plein = (ton: Ton, mot: string): Etat => ({ ton, mot, estCreux: false })
const creux = (mot: string): Etat => ({ ton: 'calme', mot, estCreux: true })
const BLOQUE = plein('mal', 'Bloqué')
const A_TOI = plein('toi', 'À toi')
const EN_COURS = plein('encours', 'En cours')
const FAIT = plein('bien', 'Fait')
export const ETATS: Record<EtatNoeud, Etat> = { travaille: EN_COURS, attend: A_TOI, fini: FAIT, pause: creux('En pause'), archivee: creux('Rangée') }

// Une demande porte parfois un livrable d'un autre projet : ni son image ni son nom ne la présentent.
export const sesLivrables = (d: Demande): Projet[] => {
  const dossier = dossierDe(d.front)
  return gardes(dossier ? sesProjets(d, dossier) : d.projets)
}

const etatDemande = (d: Demande, estAttendue: boolean): Etat => {
  if (estArretee(d)) return creux('Arrêtée')
  if (estFinie(d)) return FAIT
  const siens = sesLivrables(d)
  if (siens.some(p => p.etat === 'bloque')) return BLOQUE
  return estAttendue || siens.some(attendToi) ? A_TOI : EN_COURS
}
// Pour celles d'ici, seule compte une attente déclarée, par la demande ou par son étape en cours : devinée dans une note, elle
// se trompe parfois, et un trait ambre doit toujours mener à une vraie question.
const etatDUneSienne = (d: Demande) => etatDemande(d, d.attend === 'toi' || etapeAToi(d))

const etatDecision = (d: Decision) => (d.genre === 'blocage' ? BLOQUE : A_TOI)
const porteur = (d: Decision): Noeud | null => ('de' in d ? d.de : null)

// Où en est celle-ci : ce qu'elle attend d'abord, puis ce qu'elle fait. Sans demande au suivi, null : sa dernière réponse le dit.
export const etatDIci = (e: EtatBandeau, decisions: Decision[]): Etat | null => {
  if (e.travaille) return EN_COURS
  const sienne = decisions.find(d => porteur(d) === null && d.genre !== 'brouillon')
  if (sienne) return etatDecision(sienne)
  const d = e.vue.estSuivie ? null : e.vue.tete
  return d ? etatDUneSienne(d) : null
}

// --- Une ligne de l'arbre ---

export type Mene =
  | { genre: 'discussion'; app: string; titre: string; noeud: Noeud | null; decision: Decision | null; question: Question | null }
  | { genre: 'demande'; demande: Demande }
  | { genre: 'livrable'; livrable: Livrable }

// Son dernier point, sous le mot qui dit de quoi il s'agit.
export type Dit = { mot: 'Obtenu' | 'Étape' | 'Note'; texte: string }

export type Branche = {
  cle: string
  nom: string
  point: string // ce qui s'y est dit en dernier, en une ligne
  dit: Dit | null // la même chose, en entier, pour la fiche
  etat: Etat | null // null : celui du livrable lui-même
  droite: string // depuis quand, ou combien : « 4 min », « 64 % »
  livrables: Livrable[] // ceux qui ont une image d'abord, puis le dernier sorti
  estIci: boolean
  mene: Mene // où un clic conduit
}

const instant = (iso?: string) => Date.parse(iso ?? '') || 0
// « il y a 4 min » se lit « 4 min » dans une colonne qui ne parle que de temps.
export const court = (ms: number, maintenant: number) => (ms > 0 ? ilYa(ms, maintenant).replace(/^il y a /, '') : '')
const enLigne = (...mots: string[]) => mots.filter(Boolean).join(' · ')
// Une étape s'écrit parfois sans majuscule : sous un nom, elle se lit comme une phrase. Un nom de fichier garde ses lettres.
const enPhrase = (s: string) => (/^\S*[/._]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1))

const imagesDAbord = (a: Livrable, b: Livrable) => Number(Boolean(b.projet.apercu)) - Number(Boolean(a.projet.apercu)) || bougeLe(b.projet) - bougeLe(a.projet)
export const livrablesDe = (demandes: Demande[]): Livrable[] =>
  demandes.flatMap(demande => sesLivrables(demande).map(projet => ({ demande, projet, avis: projet.avis ?? null, estNeuf: false }))).sort(imagesDAbord)

export const siennesDe = (e: EtatBandeau) => demandesDIci(e.vue).filter(d => !(e.vue.estSuivie && d === e.vue.tete))
// Ses livrables à elle : ni ceux du travail qu'elle suit ailleurs, ni ceux d'un autre projet.
export const livrablesDIciSeuls = (e: EtatBandeau): Livrable[] => {
  const siennes = siennesDe(e)
  return livrablesDIci(e).filter(l => siennes.includes(l.demande) && sesLivrables(l.demande).some(p => p.nom === l.projet.nom))
}

const unDit = (mot: Dit['mot'], texte: string): Dit => ({ mot, texte: enPhrase(texte) })
const ouEnEst = (d: Demande | undefined): Dit | null => {
  const etape = d && etapeCourante(d)
  if (etape) return unDit('Étape', etape)
  return d?.note ? unDit(estFinie(d) ? 'Obtenu' : 'Note', d.note) : null
}

// Le dernier point d'ici : sa réponse, sinon l'étape du moment. Jamais le nom d'un livrable : il est parfois d'un autre projet.
export const ditDIci = (e: EtatBandeau): Dit | null => {
  if (e.reponse && !e.travaille) return unDit('Obtenu', e.reponse.resultat)
  const courante = e.vue.plan?.courante
  return courante ? unDit('Étape', courante) : ouEnEst(siennesDe(e)[0])
}

// Un blocage dit sa cause ; sans note, au moins ce qu'il arrête.
export const objetDe = (d: Decision) => {
  if (d.genre === 'enfant') return d.question.texte
  if (d.genre === 'blocage') return attendu(d.livrable.projet.note) || d.livrable.projet.nom
  return d.genre === 'livrable' ? d.livrable.projet.nom : d.texte
}

const uneNee = (n: Noeud, decisions: Decision[], enHaut: Decision | null, maintenant: number): Branche => {
  // Ce qui attend dans une discussion née d'elle attend chez elle : c'est ce trait-là qu'il faut suivre.
  const decision = decisions.find(d => porteur(d) !== null && contient(n, porteur(d)!.app)) ?? null
  const de = decision && porteur(decision)
  const nees = descendants(n).filter(x => x.etat !== 'archivee').length
  const rapport = enClair(n.rapport)
  const dit = rapport ? unDit('Obtenu', rapport) : ouEnEst(n.demandes.find(estOuverte) ?? n.demandes[0])
  // La question du haut s'y lit déjà en entier ; la redire ici n'apprendrait rien.
  const point = !decision || decision === enHaut ? (dit?.texte ?? '') : [de && de !== n ? nomNet(de.titre) : '', objetDe(decision)].filter(Boolean).join(' : ')
  return {
    cle: `aller-${n.app}`,
    nom: nomNet(n.titre),
    point: enLigne(nees > 0 ? accorder(nees, 'discussion', 'discussions') : '', point),
    dit,
    etat: decision ? etatDecision(decision) : ETATS[n.etat],
    droite: court(n.vu, maintenant),
    livrables: livrablesDe(n.demandes),
    estIci: false,
    mene: { genre: 'discussion', app: n.app, titre: n.titre, noeud: n, decision, question: decision?.genre === 'enfant' ? decision.question : null },
  }
}

const uneDemande = (d: Demande, decisions: Decision[], maintenant: number): Branche => {
  const decision = decisions.find(x => (x.genre === 'livrable' || x.genre === 'blocage') && x.de === null && x.livrable.demande === d)
  const dit = ouEnEst(d)
  return {
    cle: `montrer-${d.id}`,
    nom: d.titre,
    point: decision?.genre === 'blocage' ? objetDe(decision) : (dit?.texte ?? ''),
    dit,
    etat: decision ? etatDecision(decision) : etatDUneSienne(d),
    droite: estFinie(d) ? court(instant(d.finiLe ?? d.maj), maintenant) : `${pourcent(d)} %`,
    livrables: livrablesDe([d]),
    estIci: false,
    mene: { genre: 'demande', demande: d },
  }
}

const unLivrable = (l: Livrable, maintenant: number): Branche => ({
  cle: `ouvrir-${l.demande.id}:${l.projet.nom}`,
  nom: l.projet.nom,
  point: enPhrase(l.projet.note ?? ''),
  dit: null, // la fiche d'un livrable est la même partout
  etat: null,
  droite: court(bougeLe(l.projet), maintenant),
  livrables: [l],
  estIci: false,
  mene: { genre: 'livrable', livrable: l },
})

// Ce qui bloque, puis ce qui attend une réponse, puis ce qui travaille, puis le reste, le fini en dernier.
const RANG: Record<Ton, number> = { mal: 0, toi: 1, encours: 2, calme: 3, autre: 3, bien: 4 }
const rangDe = (b: Branche) => (b.etat ? RANG[b.etat.ton] : RANG.encours)
const datee = (b: Branche) => (b.mene.genre === 'discussion' ? (b.mene.noeud?.vu ?? 0) : b.mene.genre === 'demande' ? instant(b.mene.demande.finiLe ?? b.mene.demande.maj) : bougeLe(b.mene.livrable.projet))

export const LIGNES_MAX = 4

// Les discussions nées d'ici ; s'il y en a peu, ses propres demandes complètent, et ce qui attend passe devant quoi qu'il en soit.
// Une seule demande, et rien d'autre : ce sont ses livrables qui disent où l'on en est, son nom est déjà écrit sur la carte d'ici.
export const branchesDIci = (e: EtatBandeau, decisions: Decision[], enHaut: Decision | null, maintenant: number): Branche[] => {
  const presse = (b: Branche) => (b.mene.genre === 'discussion' && b.mene.decision ? decisions.indexOf(b.mene.decision) : decisions.length)
  const nees = enfantsDIci(e.famille)
    .map(n => uneNee(n, decisions, enHaut, maintenant))
    .sort((a, b) => rangDe(a) - rangDe(b) || presse(a) - presse(b) || datee(b) - datee(a))
  if (nees.length >= LIGNES_MAX) return nees
  // Son nom est déjà écrit sur la carte d'ici : à côté de discussions nées d'elle, la demande en cours n'est pas une branche de plus.
  const siennes = siennesDe(e).filter(d => nees.length === 0 || d.id !== e.vue.tete?.id)
  if (nees.length === 0 && siennes.length === 1) {
    const presses = (l: Livrable) => (l.projet.etat === 'bloque' ? 2 : attendToi(l.projet) ? 1 : 0)
    const siens = livrablesDIciSeuls(e).sort((a, b) => presses(b) - presses(a))
    if (siens.length > 0) return siens.map(l => unLivrable(l, maintenant))
  }
  const demandes = siennes.map(d => uneDemande(d, decisions, maintenant)).sort((a, b) => (rangDe(a) === RANG.bien && rangDe(b) === RANG.bien ? datee(b) - datee(a) : 0))
  return [...nees, ...demandes].sort((a, b) => rangDe(a) - rangDe(b))
}

// --- La portée « Projet » : chaque discussion qui a quelque chose d'ouvert ---

export const noeudDe = (f: Famille | null, app: string | null): Noeud | null => (f && app ? (cheminVers(f.racine, app).pop() ?? null) : null)

export const branchesDuProjet = (e: EtatBandeau, app: string | null, celleCi: { nom: string; etat: Etat }): Branche[] => {
  const groupes = new Map<string, Demande[]>()
  for (const d of e.vue.ouvertes) {
    const cle = e.ici.includes(d) || (app !== null && d.app === app) ? 'ici' : (d.app ?? d.id)
    groupes.set(cle, [...(groupes.get(cle) ?? []), d])
  }
  const questions = e.aToi.flatMap(l => (l.genre === 'question' ? [l.question] : []))
  return [...groupes]
    .map(([cle, demandes]): Branche => {
      const premiere = demandes[0]!
      const estIci = cle === 'ici'
      const la = estIci ? app : (premiere.app ?? null)
      const noeud = noeudDe(e.famille, la)
      const question = questions.find(q => q.app === la) ?? null
      const titre = estIci ? celleCi.nom : nomNet(noeud?.titre || question?.titre || premiere.titre)
      const etats = demandes.map(d => etatDemande(d, attendToi(d)))
      const suite = demandes.length > 1 ? accorder(demandes.length, 'demande', 'demandes') : ''
      const dit = ouEnEst(premiere)
      return {
        cle: estIci ? 'arbre-ici' : la ? `aller-${la}` : `montrer-${premiere.id}`,
        nom: titre,
        point: enLigne(estIci ? 'Ici' : '', suite, question?.texte ?? dit?.texte ?? ''),
        dit,
        etat: estIci ? celleCi.etat : (etats.find(x => x === BLOQUE) ?? (question ? A_TOI : (etats.find(x => x === A_TOI) ?? EN_COURS))),
        droite: `${Math.round(demandes.reduce((t, d) => t + pourcent(d), 0) / demandes.length)} %`,
        livrables: livrablesDe(demandes),
        estIci,
        mene: la ? { genre: 'discussion', app: la, titre, noeud, decision: null, question } : { genre: 'demande', demande: premiere },
      }
    })
    .sort((a, b) => Number(b.estIci) - Number(a.estIci) || rangDe(a) - rangDe(b))
}

// --- La largeur d'un texte, et ce qui en tient ---

// Tout ce que la vue coupe passe par la règle commune de lettres.ts : le dernier point d'une ligne comme un nom trop long.
export { LETTRE, largeurDe, auMot, phraseQuiTient }

// La colonne du bout a la largeur de son plus long mot, précédé d'un point de 7 et d'un écart de 6.
export const RETRAIT_MOT = 13
export const colonneDe = (mots: string[]) => RETRAIT_MOT + Math.ceil(Math.max(0, ...mots.map(mot => largeurDe(mot, LETTRE.point))))

// --- Des noms courts qui se distinguent ---

// Sur deux lignes, chacune prend tous les mots entiers qu'elle peut. Un mot composé passe à la ligne après son trait d'union, comme à
// l'écran. Un premier mot trop large à lui seul reste tel quel : il n'y a rien de mieux à en garder.
export const enDeuxLignes = (texte: string, place: number, lettre: number) => {
  const mots = texte.split(/(?<=[ -])/)
  const uneLigne = () => {
    let ligne = ''
    while (mots.length > 0 && largeurDe((ligne + mots[0]!).trimEnd(), lettre) <= place) ligne += mots.shift()!
    return ligne
  }
  return motsEntiers(texte, (uneLigne() + uneLigne()).length) || texte
}

// « Version partageable : installer en un clic » se dit « Version partageable » quand la place manque. Sous une carte qui porte déjà
// ce début, c'est la suite qui apprend quelque chose.
const debutDe = (nom: string) => {
  const debut = nom.split(/\s*[:;,(]\s*/)[0]!.trim()
  return debut.length >= 4 ? debut : nom
}
const suiteDe = (nom: string) => nom.slice(debutDe(nom).length).replace(/^\s*[:;,(]\s*|\)$/g, '')
const enCourt = (nom: string, carte: string) => (suiteDe(nom).length >= 4 && debutDe(nom) === debutDe(carte) ? enPhrase(suiteDe(nom)) : debutDe(nom))

// S'il ne devait rester que « Carte » de « Carte des sous-conversations », c'est le complément qui dit la chose.
const COMPLEMENT = /^\S+\s+(?:de\s+la\s|de\s+l['’]|des\s|du\s|de\s|d['’])\s*(\S.*)$/iu
export const nomEnDeux = (nom: string, place: number, lettre: number, carte = '') => {
  const coupe = enDeuxLignes(nom, place, lettre)
  const complement = coupe.includes(' ') ? '' : enPhrase(COMPLEMENT.exec(nom)?.[1] ?? '')
  return [nom, enCourt(nom, carte), complement].find(x => x !== '' && enDeuxLignes(x, place, lettre) === x) ?? coupe
}

// Un nom d'une ligne laisse voir le dernier point dessous. Trop long, il en prend deux : mieux vaut son dernier mot que ce point-là,
// qui se lit au survol.
export type Nom = { texte: string; lignes: 1 | 2 }
const tient = (nom: string, place: number) => largeurDe(nom, LETTRE.nom) <= place
export const nomsCourts = (noms: { nom: string; place: number }[], carte = ''): Nom[] => {
  const courts = noms.map(({ nom, place }) => (tient(nom, place) ? nom : enCourt(nom, carte)))
  return noms.map(({ nom, place }, i) => {
    // Deux lignes qui se diraient pareil gardent leur nom entier, sinon la suite, qui les distingue.
    const ontUnJumeau = courts.filter(x => x === courts[i]).length > 1
    const texte = ontUnJumeau ? nom : courts[i]!
    if (tient(texte, place)) return { texte, lignes: 1 }
    const suite = ontUnJumeau && enDeuxLignes(nom, place, LETTRE.nom) !== nom && suiteDe(nom).length >= 4 ? enPhrase(suiteDe(nom)) : ''
    if (suite && tient(suite, place)) return { texte: suite, lignes: 1 }
    return { texte: suite ? enDeuxLignes(suite, place, LETTRE.nom) : nomEnDeux(nom, place, LETTRE.nom, carte), lignes: 2 }
  })
}
export const nomCourt = (nom: string, place: number) => (tient(nom, place) ? nom : auMot(debutDe(nom), place, LETTRE.nom))

// --- La place : combien de lignes tiennent, et à quelle hauteur ---

export type Mesures = { hauteur: number; entre: number }
export const HAUT_RESTE = 20 // « + N autres »

export const hauteurDe = (n: number, aReste: boolean, m: Mesures) => Math.max(0, n * m.hauteur + (n - 1) * m.entre) + (aReste ? m.entre + HAUT_RESTE : 0)

// La ligne « + N autres » se compte dès qu'il en manque une.
export const combienTiennent = (total: number, place: number, m: Mesures) => {
  for (let n = Math.min(total, LIGNES_MAX); n > 1; n--) if (hauteurDe(n, n < total, m) <= place) return n
  return Math.min(total, 1)
}

// --- Les traits : un tronc, des coudes ronds ; seul celui qui mène à une décision prend sa couleur ---

export type Bout = { y: number; ton: 'toi' | 'mal' | null; arret: number } // `arret` : l'air laissé avant ce qu'il montre
export const AVANT_UN_MOT = 6
export const boutsDe = (lignes: { etat: Etat; arret: number }[], aReste: boolean, m: Mesures): Bout[] => [
  ...lignes.map(({ etat: { ton }, arret }, i): Bout => ({ y: i * (m.hauteur + m.entre) + m.hauteur / 2, ton: ton === 'toi' || ton === 'mal' ? ton : null, arret })),
  ...(aReste ? [{ y: hauteurDe(lignes.length, false, m) + m.entre + HAUT_RESTE / 2, ton: null, arret: AVANT_UN_MOT }] : []),
]

const RAYON = 6
const GRIS_FIN = '#80808055'
// Les deux teintes des icônes, de jour et de nuit. Le tracé se découvre une fois, de gauche à droite.
const STYLE =
  ':root{--toi:#B4761B;--mal:#C0504F}@media (prefers-color-scheme:dark){:root{--toi:#DDB069;--mal:#E39A99}}' +
  '.t{animation:t .4s cubic-bezier(.2,.8,.2,1) backwards}@keyframes t{from{clip-path:inset(0 100% 0 0)}}'

// Un trait se pose au milieu d'un pixel : à cheval sur deux, il deviendrait gris et large.
const net = (v: number) => Math.floor(v) + 0.5

// Un trait touche l'image ou la carte qu'il montre, et s'arrête avant un mot ; jamais avant la fin de son coude.
const fin = (coude: number, l: number, arret: number) => `H${n2(Math.max(coude, l - arret))}`

const deCote = (l: number, depart: number) => (b: Bout) => {
  const [x, a, y] = [net(l / 2), net(depart), net(b.y)]
  if (a === y) return `M0 ${a}${fin(0, l, b.arret)}`
  const r = Math.min(RAYON, Math.abs(y - a) / 2)
  const sens = Math.sign(y - a)
  return `M0 ${a}H${n2(x - r)}Q${x} ${a} ${x} ${n2(a + sens * r)}V${n2(y - sens * r)}Q${x} ${y} ${n2(x + r)} ${y}${fin(x + r, l, b.arret)}`
}
const dEnHaut = (x: number, l: number) => (b: Bout) => {
  const y = net(b.y)
  return `M${net(x)} 0V${y - RAYON}Q${net(x)} ${y} ${net(x) + RAYON} ${y}${fin(net(x) + RAYON, l, b.arret)}`
}

// Les traits neutres forment un seul tracé : dessinés un à un, leur gris s'ajouterait là où ils se superposent. Au départ commun,
// la couleur du premier point à régler, celui qu'on lit en haut, passe devant l'autre.
const dessiner = (l: number, haut: number, bouts: Bout[], chemin: (b: Bout) => string) => {
  const trace = (ton: Bout['ton'], couleur: string, epais: number) => {
    const d = bouts.filter(b => b.ton === ton).map(chemin).join('')
    return d ? `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${epais}"/>` : ''
  }
  const enCouleur = [trace('toi', 'var(--toi)', 1.25), trace('mal', 'var(--mal)', 1.25)]
  if (bouts.find(b => b.ton)?.ton === 'toi') enCouleur.reverse()
  return svg(l, haut, `<g class="t">${trace(null, GRIS_FIN, 1.25)}${enCouleur.join('')}</g>`, STYLE)
}

// En grand : le trait part du milieu de la carte de gauche et rejoint le milieu de chaque ligne.
export const traitsDeCote = (l: number, haut: number, bouts: Bout[]) => dessiner(l, haut, bouts, deCote(l, haut / 2))
// En étroit : le tronc descend de la carte du dessus.
export const traitsDEnHaut = (x: number, l: number, haut: number, bouts: Bout[]) => dessiner(l, haut, bouts, dEnHaut(x, l))

// D'une étape à la suivante : tout ce qui finit à gauche se rejoint sur un tronc, puis repart vers chaque ligne de droite. Un seul
// tracé, pour la même raison.
const AIR = 5 // la durée écrite à gauche ne touche pas le trait
export const traitsEntre = (l: number, haut: number, gauches: number[], droites: Bout[]) => {
  const [x, m] = [net(l / 2 + AIR / 2), net(haut / 2)]
  const entre = (depart: number) => {
    const a = net(depart)
    if (a === m) return `M${AIR} ${a}H${x}`
    const r = Math.min(RAYON, Math.abs(m - a))
    return `M${AIR} ${a}H${n2(x - r)}Q${x} ${a} ${x} ${n2(a + Math.sign(m - a) * r)}V${m}`
  }
  const sort = (b: Bout) => {
    const y = net(b.y)
    if (y === m) return `M${x} ${m}${fin(x, l, b.arret)}`
    const r = Math.min(RAYON, Math.abs(y - m))
    return `M${x} ${m}V${n2(y - Math.sign(y - m) * r)}Q${x} ${y} ${n2(x + r)} ${y}${fin(x + r, l, b.arret)}`
  }
  return svg(l, haut, `<g class="t"><path d="${[...gauches.map(entre), ...droites.map(sort)].join('')}" fill="none" stroke="${GRIS_FIN}" stroke-width="1.25"/></g>`, STYLE)
}

// --- « Nouvelle discussion ? » ---

// Celle-ci a déjà beaucoup coûté, et porte une autre demande encore ouverte : la suite coûtera moins dans une neuve.
export const aRepartir = (e: EtatBandeau): { demande: Demande; part: number } | null => {
  const part = partDe(e.conso, e.ids)?.part ?? 0
  const autre = siennesDe(e).find(d => estOuverte(d) && d.id !== e.vue.tete?.id)
  return part >= PART_LOURDE && autre && !e.vue.estSuivie ? { demande: autre, part } : null
}
