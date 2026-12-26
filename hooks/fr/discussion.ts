// Ce qui appartient à cette discussion, et à elle seule : son dernier retour, ses livrables, ses étapes, ce qui attend une réponse,
// d'où elle vient, ce qu'elle propose. Rien d'une autre conversation n'entre ici sans dire d'où il vient.
// Des données entrent, des données sortent : la vue ne fait que les poser.
import type { Avis, Brouillon, Commun, Demande, Idee, Projet, Question } from '../../types'
import { cheminDe } from './chemin'
import { cheminVers, descendants, nomNet } from './familles'
import type { Famille, Noeud } from './familles'
import type { EtatEtape } from './icones'
import type { Rapprochement } from './liens'
import { aLancer } from './missions'
import type { MissionVue } from './missions'
import { lienDe } from './phrases'
import { SEPT_JOURS, attendToi, cleAToi, debloqueesPar, dossierDe, dossierDuProjet, estOuverte, estRefuse, gardes, sansAccents } from './regle'
import type { LigneAToi, Vue } from './regle'
import type { Reponse } from './retours'

// Ce que la vue lit de la conversation. Ni voisines ni images d'ailleurs : elles ne sont pas demandées, elles ne peuvent pas entrer.
export type Matiere = {
  vue: Pick<Vue, 'tete' | 'projets' | 'autres' | 'ouvertes' | 'plan' | 'estSuivie' | 'estDossierConnu' | 'dossier'>
  reponse: Reponse | null
  dernierMessage: number
  brouillon: Brouillon | null
  famille: Famille | null
  aToi: LigneAToi[]
  remis?: ReadonlySet<string> // « Plus tard » : ce qui ne revient pas avant son heure
  missions: MissionVue[]
  travaille: boolean
  lien: Rapprochement | null // un travail d'une autre discussion qui touche au même sujet
}

// --- Les livrables d'ici ---

export type Livrable = { demande: Demande; projet: Projet; avis: Avis | null; estNeuf: boolean }

const cle = (nom: string) => sansAccents(nom).replace(/[^a-z0-9]+/g, ' ').trim()
const instant = (iso?: string) => Date.parse(iso ?? '') || 0
export const bougeLe = (p: Projet) => Math.max(instant(p.maj), instant(p.etatLe))
export const cleLivrable = (l: Pick<Livrable, 'demande' | 'projet'>) => `${l.demande.id}:${l.projet.nom}`

// Ce qu'une demande construit pour un projet donné : une conversation touche parfois à deux projets.
export const sesProjets = (demande: Demande, dossier: string) => (demande.projets ?? []).filter(projet => dossierDuProjet({ demande, projet }) === dossier)
// Les livrables qui la présentent en image : ceux de son projet, jamais ceux d'un autre rangés sous elle.
export const enImage = (demande: Demande): Projet[] => {
  const dossier = dossierDe(demande.front)
  return gardes(dossier ? sesProjets(demande, dossier) : demande.projets).filter(p => p.apercu)
}

// La demande montrée d'abord, les autres d'ici ensuite. Une demande suivie d'ailleurs y est parce que la personne l'a choisie.
export const demandesDIci = ({ tete, autres }: Pick<Vue, 'tete' | 'autres'>): Demande[] => (tete ? [tete, ...autres] : autres)

// Un livrable d'un autre projet n'y paraît pas, même rangé sous la demande montrée. Suivie d'ailleurs, elle garde ceux de son projet.
const projetsDe = (vue: Matiere['vue'], demande: Demande) => {
  const siens = demande === vue.tete ? vue.projets : (demande.projets ?? [])
  const dossier = demande === vue.tete && vue.estSuivie ? dossierDe(demande.front) : vue.estDossierConnu ? vue.dossier.cle : null
  // Une demande sans projet déclaré appartient à la conversation : ses livrables aussi.
  return dossier && demande.front ? siens.filter(projet => dossierDuProjet({ demande, projet }) === dossier) : siens
}

// La note écrite au suivi l'emporte ; sinon celle que la dernière réponse rapporte, montrée sans s'y écrire seule.
const avisDe = (p: Projet, r: Reponse | null): Avis | null => {
  if (p.avis) return p.avis
  const lu = r?.avis?.find(a => cle(a.livrable) === cle(p.nom))
  return lu ? { note: lu.note, par: lu.par, mieux: lu.mieux } : null
}

// Ce qui vient de sortir d'abord, puis ce qui se voit, puis le plus récent. Ce qui n'est pas commencé ferme la marche.
export const livrablesDIci = ({ vue, reponse, dernierMessage }: Pick<Matiere, 'vue' | 'reponse' | 'dernierMessage'>): Livrable[] => {
  const seuil = reponse?.demandeLe ?? dernierMessage
  const nommes = new Set((reponse?.points ?? []).flatMap(p => (p.livrable ? [cle(p.livrable)] : [])))
  const rang = (l: Livrable) => (l.projet.etat === 'a-faire' ? 4 : 0) + (l.estNeuf ? 0 : 2) + (l.projet.apercu ? 0 : 1)
  return demandesDIci(vue)
    .flatMap(demande =>
      gardes(projetsDe(vue, demande)).map((projet): Livrable => {
        const estNeuf = projet.etat !== 'a-faire' && (nommes.has(cle(projet.nom)) || (seuil > 0 && bougeLe(projet) >= seuil))
        return { demande, projet, avis: avisDe(projet, reponse), estNeuf }
      }),
    )
    .sort((a, b) => rang(a) - rang(b) || bougeLe(b.projet) - bougeLe(a.projet))
}

// Le lien principal : ce que cette discussion construit avant tout, prêt à ouvrir. Son nom parle comme le titre, d'autres livrables
// mènent à la même adresse, il est en ligne : c'est lui qu'on vient chercher.
const motsForts = (texte: string) => new Set(cle(texte).split(' ').filter(mot => mot.length > 3))

export const principalDe = (livrables: Livrable[], titre: string): { livrable: Livrable; lien: string } | null => {
  const dits = motsForts(titre)
  const ouvrables = livrables.flatMap(livrable => {
    const lien = livrable.projet.etat === 'a-faire' ? null : lienDe(livrable.projet)
    return lien ? [{ livrable, lien }] : []
  })
  const notes = ouvrables.map(({ livrable: { projet: p }, lien }) => {
    const communs = [...motsForts(p.nom)].filter(mot => dits.has(mot)).length
    return 3 * communs + Math.min(3, ouvrables.filter(x => x.lien === lien).length - 1) + (p.etat === 'deploye' ? 2 : 0) + (p.apercu ? 1 : 0)
  })
  return ouvrables[notes.indexOf(Math.max(...notes))] ?? null
}

export const refusesDIci = (vue: Matiere['vue']): Livrable[] =>
  demandesDIci(vue).flatMap(demande => projetsDe(vue, demande).filter(estRefuse).map(projet => ({ demande, projet, avis: projet.avis ?? null, estNeuf: false })))

// --- Ce qui attend une réponse, le plus pressé d'abord ---

export type Decision =
  | { genre: 'brouillon'; texte: string } // ce que la personne écrivait quand un bouton a pris le champ
  | { genre: 'question'; texte: string; options: string[]; enjeu?: string } // posée par la dernière réponse ; « enjeu » : ce qu'elle engage
  | { genre: 'livrable'; livrable: Livrable; de: Noeud | null; libere?: number } // un livrable attend un geste ; « de » : la discussion née d'ici qui le porte
  | { genre: 'enfant'; question: Question; de: Noeud } // une question posée dans une discussion née d'ici
  | { genre: 'blocage'; livrable: Livrable; de: Noeud | null; libere?: number } // « libere » : combien de demandes il débloque

const trouver = (n: Noeud): Noeud | null => (n.estIci ? n : (n.enfants.map(trouver).find(Boolean) ?? null))
export const noeudDIci = (f: Famille | null): Noeud | null => (f ? trouver(f.racine) : null)
export const enfantsDIci = (f: Famille | null): Noeud[] => noeudDIci(f)?.enfants.filter(n => n.etat !== 'archivee') ?? []

export const decisionsDe = (m: Matiere, maintenant: number): Decision[] => {
  const siens = livrablesDIci(m)
  const ici = noeudDIci(m.famille)
  const nees = ici ? descendants(ici).filter(n => n.etat !== 'archivee' && maintenant - n.vu <= SEPT_JOURS) : []
  const questions = m.aToi.flatMap(l => (l.genre === 'question' ? [l.question] : []))
  const leurs = nees.flatMap(de => de.demandes.filter(estOuverte).flatMap(demande => gardes(demande.projets).map(projet => ({ de, livrable: { demande, projet, avis: projet.avis ?? null, estNeuf: false } }))))
  // « Plus tard » vaut partout, pas seulement dans la liste où l'on a cliqué.
  const enVue = (x: { livrable: Livrable }) => !m.remis?.has(cleAToi(x.livrable.demande, x.livrable.projet))
  const libere = (d: Demande) => debloqueesPar(d, m.vue.ouvertes).length
  const reclament = (ceux: { de: Noeud | null; livrable: Livrable }[]) => [
    ...ceux.filter(x => x.livrable.projet.etat !== 'bloque' && attendToi(x.livrable.projet)).map(x => ({ genre: 'livrable' as const, ...x, libere: libere(x.livrable.demande) })),
    ...ceux.filter(x => x.livrable.projet.etat === 'bloque').map(x => ({ genre: 'blocage' as const, ...x, libere: libere(x.livrable.demande) })),
  ]
  // Cette discussion d'abord, en entier ; puis ce que réclament celles qui en sont nées.
  return [
    ...(m.brouillon ? [{ genre: 'brouillon' as const, texte: m.brouillon.texte }] : []),
    // Pendant que Claude travaille, sa question d'avant n'attend plus : la demande suivante y a répondu.
    ...(m.reponse?.question && !m.travaille ? [{ genre: 'question' as const, texte: m.reponse.question, options: m.reponse.options, enjeu: m.reponse.enjeu ?? '' }] : []),
    ...reclament(siens.map(livrable => ({ de: null, livrable })).filter(enVue)),
    ...nees.flatMap(de => questions.filter(q => q.app === de.app).slice(0, 1).map(question => ({ genre: 'enfant' as const, question, de }))),
    ...reclament(leurs.filter(enVue)),
  ]
}

// Ce que la liste « À toi » ne porte pas : la question du dernier message, un texte mis de côté, ce qui bloque ici ou dans une
// discussion née d'ici. La question d'une autre discussion y est déjà.
export const decisionsHorsListe = (m: Matiere, maintenant: number): Decision[] =>
  decisionsDe(m, maintenant).filter(d =>
    d.genre === 'livrable' || d.genre === 'blocage'
      ? !m.aToi.some(l => l.genre === 'projet' && l.cle === cleAToi(d.livrable.demande, d.livrable.projet))
      : d.genre !== 'enfant',
  )

/** Le nombre d'« À toi » : le même dans l'onglet, la ligne et la page. */
export const combienAToi = (m: Matiere, maintenant: number) => m.aToi.length + decisionsHorsListe(m, maintenant).length + aLancer(m.missions).length

// --- D'où elle vient ---

export type Origine = { app: string | null; titre: string }

export const origineDe = (tete: Demande | null, famille: Famille | null, app: string | null, sessions: Commun['sessions'] = []): Origine | null => {
  const chemin = famille && app ? cheminVers(famille.racine, app) : []
  const parent = chemin[chemin.length - 2]
  if (parent) return { app: parent.app, titre: nomNet(parent.titre) }
  const dite = tete?.origine
  if (!dite || dite.app === app) return null
  const titre = dite.titre || sessions.find(s => s.app === dite.app)?.titre || ''
  return titre ? { app: dite.app, titre: nomNet(titre) } : null
}

// --- Les étapes : d'où l'on vient, ce qui est fait, où l'on en est, ce qui suit, le but ---

export type Jalon = {
  cle: string
  genre: 'origine' | 'etape' | 'but'
  etat: EtatEtape
  nom: string
  pct: number
  avant: string[] // les étapes faites que la ligne tait, juste avant celle-ci
  apres: string[] // celles à venir qu'elle tait, juste après
}

// Quand la place manque, restent l'étape du moment et ses voisines, chacune sous son vrai nom. Le fait se tait le premier :
// ce qui vient compte plus que ce qui est derrière.
export const jalonsDe = (vue: Matiere['vue'], origine: Origine | null, max: number): Jalon[] => {
  const chemin = cheminDe(vue)
  if (!chemin) return []
  const { faites, ici, avenir } = chemin
  const jalon = (genre: Jalon['genre'], cle: string, etat: EtatEtape, nom: string, pct = 0): Jalon => ({ genre, cle, etat, nom, pct, avant: [], apres: [] })
  const debut = origine ? [jalon('origine', 'origine', 'fait', origine.titre)] : []
  const fin = vue.tete ? [jalon('but', 'but', ici || avenir.length > 0 ? 'avenir' : 'fait', vue.tete.impact || vue.tete.titre)] : []
  const estBloquee = ici !== null && gardes(vue.projets).some(p => p.etat === 'bloque' && p.nom === ici.nom)
  const milieu = ici ? [jalon('etape', `etape-${faites.length}`, estBloquee ? 'bloque' : 'ici', ici.nom, ici.pct)] : []
  const place = max - debut.length - fin.length - milieu.length
  const apres = Math.min(avenir.length, Math.max(1, place - Math.min(1, faites.length)))
  const avant = Math.min(faites.length, Math.max(0, place - apres))
  const tues = faites.length - avant
  const etapes = [
    ...faites.slice(tues).map((x, i) => jalon('etape', `etape-${tues + i}`, 'fait', x.nom, 100)),
    ...milieu,
    ...avenir.slice(0, apres).map((x, i) => jalon('etape', `etape-${faites.length + milieu.length + i}`, 'avenir', x.nom, x.pct)),
  ]
  const noms = (liste: { nom: string }[]) => liste.map(x => x.nom)
  return [
    ...debut,
    ...etapes.map((j, i) => ({ ...j, avant: i === 0 ? noms(faites.slice(0, tues)) : [], apres: i === etapes.length - 1 ? noms(avenir.slice(apres)) : [] })),
    ...fin,
  ]
}

// --- Ce qu'elle propose ensuite : la suite, ce qu'on délègue, ce qu'on relie, ce qu'on améliore ---

export type Proposition =
  | { genre: 'suite'; mot: string; texte: string }
  | { genre: 'etape'; demande: Demande; nom: string }
  | { genre: 'skydive'; mission: MissionVue }
  | { genre: 'relier'; demande: Demande; lien: Rapprochement }
  | { genre: 'ameliorer'; livrable: Livrable; mieux: string }
  | { genre: 'idee'; demande: Demande; idee: Idee }

const REPRENDRE = { mot: 'Reprendre', texte: "Reprends là où tu t'es arrêté." }

export const propositionsDe = (m: Matiere): Proposition[] => {
  const siennes = demandesDIci(m.vue)
  const chemin = cheminDe(m.vue)
  const tete = m.vue.estSuivie ? null : m.vue.tete
  const prochaine = chemin?.ici ?? chemin?.avenir[0]
  // Une question ouverte se répond avant d'aller plus loin, et Claude au travail n'a pas besoin qu'on relance.
  const peutContinuer = !m.travaille && !m.reponse?.question
  // Coupée en route, la réponse n'a pas de suite à elle : reprendre passe avant tout.
  const suite = m.reponse?.par === 'arret' ? REPRENDRE : m.reponse?.suites[0]
  const [aReprendre] = livrablesDIci(m)
    .filter(l => (l.avis?.mieux?.length ?? 0) > 0)
    .sort((a, b) => Number(b.estNeuf) - Number(a.estNeuf) || (a.avis?.note ?? 0) - (b.avis?.note ?? 0))
  const [piste] = siennes.filter(estOuverte).flatMap(demande => (demande.idees ?? []).filter(x => !x.statut).map(idee => ({ demande, idee })))
  const [mission] = aLancer(m.missions).filter(x => siennes.some(d => d.id === x.demande?.id))
  return [
    ...(!peutContinuer ? [] : suite ? [{ genre: 'suite' as const, ...suite }] : tete && prochaine ? [{ genre: 'etape' as const, demande: tete, nom: prochaine.nom }] : []),
    ...(mission ? [{ genre: 'skydive' as const, mission }] : []),
    ...(m.lien && tete ? [{ genre: 'relier' as const, demande: tete, lien: m.lien }] : []),
    ...(aReprendre?.avis?.mieux?.[0] ? [{ genre: 'ameliorer' as const, livrable: aReprendre, mieux: aReprendre.avis.mieux[0] }] : []),
    ...(piste ? [{ genre: 'idee' as const, ...piste }] : []),
  ]
}
