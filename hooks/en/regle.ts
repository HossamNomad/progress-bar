// Les règles du bandeau, sans dessin ni accès au disque : lisibles et testables seules.
import type {
  Affichage,
  Attendu,
  Avis,
  Bloc,
  Brouillon,
  Commun,
  Contexte,
  Creation,
  Demande,
  Disposition,
  EtatEtape,
  EtatProjet,
  Fond,
  Etape,
  GenreVues,
  Idee,
  Niveau,
  Origine,
  PlanVu,
  Portee,
  Projet,
  Question,
  Refus,
  SessionVue,
  Version,
} from '../../types'

// --- Le % : même règle que outils/demande.mjs ---

const JALONS: Record<string, number> = { 'a-faire': 0, 'en-cours': 1, developpe: 2, deploye: 3, fait: 3 }
const borner = (v: number) => Math.max(0, Math.min(100, Math.round(v)))
export const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const moyenne = (valeurs: number[]) =>
  valeurs.length ? Math.round(valeurs.reduce((s, v) => s + v, 0) / valeurs.length) : 0

export const pourcentEtape = (e: Etape) => (e.fait ? 100 : estNombre(e.pct) ? borner(e.pct) : 0)

// Bloqué ou refusé : `avant` retient le dernier jalon franchi.
const estSuspendu = (p: { etat?: EtatProjet }) => p.etat === 'bloque' || p.etat === 'refuse'
export const jalon = (p: Projet) => JALONS[(estSuspendu(p) ? p.avant : p.etat) ?? 'a-faire'] ?? 0

// Refusé : la personne n'en veut pas. Il garde sa place dans l'histoire, avec sa raison, mais ne compte dans aucun %, n'attend
// personne et passe après les autres.
export const estRefuse = (p: { etat?: EtatProjet }) => p.etat === 'refuse'
export const gardes = (projets: Projet[] | undefined): Projet[] => (projets ?? []).filter(p => !estRefuse(p))

export const pourcentProjet = (p: Projet) => {
  if (p.etat === 'deploye' || p.etat === 'fait') return 100
  if (estNombre(p.pct)) return borner(p.pct)
  if (p.etapes?.length) return moyenne(p.etapes.map(pourcentEtape))
  return Math.round((100 * jalon(p)) / 3)
}

export const pourcent = (d: Demande) => {
  if (d.statut === 'fini') return 100
  const morceaux = [...(d.etapes ?? []).map(pourcentEtape), ...gardes(d.projets).map(pourcentProjet)]
  const valeur = estNombre(d.pct) ? borner(d.pct) : moyenne(morceaux)
  return morceaux.some(v => v < 100) ? Math.min(99, valeur) : valeur
}

// Arrêtée : ni ouverte ni finie. Elle ne réclame plus rien et ne compte dans aucune moyenne. Le mot en capitales en tête de
// note vaut l'état : c'est ainsi que les sessions l'écrivaient avant `demande.mjs arreter`.
const ARRET = /^\s*(ARR[ÊE]T[ÉE]E?|ABANDONN[ÉE]E?|ANNUL[ÉE]E?)(?![\p{L}])/u
export const estArretee = (d: { statut?: string; note?: string }) => d.statut !== 'fini' && (d.statut === 'arrete' || ARRET.test(d.note ?? ''))
export const estOuverte = (d: Demande) => !estArretee(d) && pourcent(d) < 100
export const estFinie = (d: Demande) => !estArretee(d) && pourcent(d) >= 100

export const estFini = (p: Projet) => p.etat === 'deploye' || p.etat === 'fait'

// Le nom d'une conversation de l'application, le seul que ses liens acceptent.
export const estConversation = (app?: string | null): app is string => /^local_[A-Za-z0-9-]{1,64}$/.test(app ?? '')

// --- Le registre, relu sans confiance : une entrée abîmée ne doit jamais éteindre le bandeau ---

export const phrase = (v: unknown, max = 240) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
export const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const liste = (v: unknown) => (Array.isArray(v) ? v.filter(objet) : [])

// Deux écritures du même nom : apostrophe droite ou courbe, accents, majuscules, espaces.
export const memeNom = (a: string, b: string) => cleDuNom(a) === cleDuNom(b)
const cleDuNom = (nom: string) => sansAccents(nom).replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim()

// La même étape inscrite deux fois n'en fait qu'une, à sa première place ; faite d'un côté, elle est faite.
const fondre = (etapes: Etape[]): Etape[] =>
  etapes.flatMap((e, i) => {
    const jumelles = etapes.filter(x => memeNom(x.nom, e.nom))
    if (jumelles.length === 1) return [e]
    return etapes.findIndex(x => memeNom(x.nom, e.nom)) === i ? [{ ...(jumelles.find(x => x.fait) ?? e), nom: e.nom }] : []
  })

const lireEtapes = (v: unknown): Etape[] =>
  fondre(
    liste(v)
      .map(e => ({
        nom: phrase(e.nom),
        fait: e.fait === true,
        ...(estNombre(e.pct) ? { pct: e.pct } : {}),
        ...(phrase(e.le) ? { le: phrase(e.le) } : {}),
      }))
      .filter(e => e.nom !== ''),
  )

const ATTENDUS: Attendu[] = ['toi', 'claude', 'tiers', 'rien']
const GENRES_VUES: GenreVues[] = ['page', 'film', 'images']
// Ce qu'une demande et un sous-projet ont en commun : ses vues, qui doit agir, pour quand, et la phrase déjà prête.
const lireSuite = (v: Record<string, unknown>) => ({
  ...(estNombre(v.vues) ? { vues: Math.max(0, Math.min(4, Math.round(v.vues))) } : {}),
  ...(GENRES_VUES.includes(v.genreVues as GenreVues) ? { genreVues: v.genreVues as GenreVues } : {}),
  ...(ATTENDUS.includes(v.attend as Attendu) ? { attend: v.attend as Attendu } : {}),
  ...(/^\d{4}-\d{2}-\d{2}$/.test(phrase(v.echeance)) ? { echeance: phrase(v.echeance) } : {}),
  ...(phrase(v.suite, 1200) ? { suite: phrase(v.suite, 1200) } : {}),
})

const lireEtat = (v: unknown): EtatProjet =>
  typeof v === 'string' && (v === 'bloque' || v === 'refuse' || v in JALONS) ? (v as EtatProjet) : 'en-cours'

const lireVersions = (v: unknown): Version[] =>
  liste(v)
    .map(x => ({
      le: phrase(x.le),
      etat: lireEtat(x.etat),
      ...(phrase(x.lien, 2000) ? { lien: phrase(x.lien, 2000) } : {}),
      ...(phrase(x.apercu, 1000) ? { apercu: phrase(x.apercu, 1000) } : {}),
      ...(phrase(x.note, 600) ? { note: phrase(x.note, 600) } : {}),
    }))
    .filter(x => x.le !== '' && (x.lien !== undefined || x.apercu !== undefined))

const EFFORTS = ['petit', 'moyen', 'grand'] as const
const CONSEILLERS = ['claude', 'codex'] as const
const lireIdees = (v: unknown): Idee[] =>
  liste(v)
    .map(x => {
      const effort = EFFORTS.find(y => y === x.effort)
      const par = CONSEILLERS.find(y => y === x.par)
      const statut = (['prise', 'ecartee'] as const).find(y => y === x.statut)
      return {
        titre: phrase(x.titre, 120),
        ...(phrase(x.le) ? { le: phrase(x.le) } : {}),
        ...(phrase(x.pourquoi, 400) ? { pourquoi: phrase(x.pourquoi, 400) } : {}),
        ...(effort ? { effort } : {}),
        ...(par ? { par } : {}),
        ...(phrase(x.geste, 1200) ? { geste: phrase(x.geste, 1200) } : {}),
        ...(statut ? { statut } : {}),
      }
    })
    .filter(x => x.titre !== '')

// Une note sans son juge ne dit rien : l'avis s'écarte en entier.
const lireAvis = (v: unknown): { avis?: Avis } => {
  if (!objet(v) || !estNombre(v.note) || !phrase(v.par)) return {}
  const mieux = (Array.isArray(v.mieux) ? v.mieux : []).map(x => phrase(x, 80)).filter(Boolean).slice(0, 4)
  return {
    avis: {
      note: Math.round(Math.max(0, Math.min(10, v.note)) * 10) / 10,
      par: phrase(v.par, 60),
      ...(phrase(v.le) ? { le: phrase(v.le) } : {}),
      ...(mieux.length ? { mieux } : {}),
    },
  }
}

// Un refus écrit seulement dans la note (« Refusée le 24/12 : … ») en est un : ce qui a été écarté n'est plus à décider. Une version en ligne le reste.
const REFUS_NOTE = /^\s*(REFUS[ÉE]E?|[ÉE]CART[ÉE]E?)(?![\p{L}])/iu
const etatDit = (p: Record<string, unknown>): EtatProjet => {
  const etat = lireEtat(p.etat)
  return etat !== 'deploye' && etat !== 'fait' && REFUS_NOTE.test(phrase(p.note, 600)) ? 'refuse' : etat
}

// Un refus écrit avant ce champ n'a que sa note, sa date et son jalon : il se recompose d'eux, et la barre sait toujours le dire.
const lireRefus = (p: Record<string, unknown>): { refus?: Refus } => {
  if (etatDit(p) !== 'refuse') return {}
  const r: Record<string, unknown> = objet(p.refus) ? p.refus : { raison: p.note }
  const raison = phrase(r.raison, 600)
  const avant = lireEtat(r.avant ?? p.avant ?? p.etat)
  return { refus: { le: phrase(r.le) || phrase(p.etatLe) || phrase(p.maj), ...(raison ? { raison } : {}), avant: avant === 'refuse' ? 'en-cours' : avant } }
}

const lireProjets = (v: unknown): Projet[] =>
  liste(v)
    .map(p => ({
      nom: phrase(p.nom),
      etat: etatDit(p),
      ...(p.avant === undefined ? {} : { avant: lireEtat(p.avant) }),
      ...(p.de === undefined ? {} : { de: lireEtat(p.de) }),
      ...(phrase(p.etatLe) ? { etatLe: phrase(p.etatLe) } : {}),
      ...(estNombre(p.pct) ? { pct: p.pct } : {}),
      ...(Array.isArray(p.etapes) ? { etapes: lireEtapes(p.etapes) } : {}),
      ...(phrase(p.lien, 2000) ? { lien: phrase(p.lien, 2000) } : {}),
      ...(phrase(p.apercu, 1000) ? { apercu: phrase(p.apercu, 1000) } : {}),
      ...(phrase(p.note, 600) ? { note: phrase(p.note, 600) } : {}),
      ...lireSuite(p),
      ...(Array.isArray(p.versions) ? { versions: lireVersions(p.versions) } : {}),
      ...lireAvis(p.avis),
      ...lireRefus(p),
      ...(phrase(p.maj) ? { maj: phrase(p.maj) } : {}),
    }))
    .filter(p => p.nom !== '')

const lireIds = (v: unknown[]) => v.map(x => phrase(x)).filter(Boolean)
const lireOrigine = (v: unknown): { origine?: Origine } =>
  objet(v) && estConversation(phrase(v.app)) ? { origine: { app: phrase(v.app), ...(phrase(v.titre) ? { titre: phrase(v.titre) } : {}) } } : {}

// Une demande arrêtée n'attend plus personne, et ses dates ne pressent plus.
const sansAttente = <T extends { attend?: Attendu; echeance?: string }>({ echeance, ...reste }: T) => ({ ...reste, attend: 'rien' as const })
const apaiser = (d: Demande): Demande => (estArretee(d) ? { ...sansAttente(d), projets: (d.projets ?? []).map(sansAttente) } : d)

export const lireRegistre = (brut: unknown): Demande[] => {
  const demandes = lireDemandes(brut)
  for (const d of demandes) retenirNom(d.front)
  connus = dossiersDe(demandes)
  return demandes
}
const lireDemandes = (brut: unknown): Demande[] =>
  liste(objet(brut) ? brut.demandes : null)
    .filter(d => phrase(d.id) !== '')
    .map((d): Demande => ({
      id: phrase(d.id),
      titre: phrase(d.titre) || phrase(d.id),
      session: phrase(d.session) || null,
      front: phrase(d.front) || null,
      lien: phrase(d.lien, 2000) || null,
      statut: phrase(d.statut) || 'in progress',
      etapes: lireEtapes(d.etapes),
      projets: lireProjets(d.projets),
      ...(estNombre(d.pct) ? { pct: d.pct } : {}),
      ...(phrase(d.apercu, 1000) ? { apercu: phrase(d.apercu, 1000) } : {}),
      ...(phrase(d.note, 600) ? { note: phrase(d.note, 600) } : {}),
      ...lireSuite(d),
      ...(estConversation(phrase(d.app)) ? { app: phrase(d.app) } : {}),
      ...(phrase(d.impact) ? { impact: phrase(d.impact) } : {}),
      ...(Array.isArray(d.debloque) ? { debloque: lireIds(d.debloque) } : {}),
      ...(Array.isArray(d.lies) ? { lies: lireIds(d.lies) } : {}),
      ...(Array.isArray(d.nonLies) ? { nonLies: lireIds(d.nonLies) } : {}),
      ...lireOrigine(d.origine),
      ...(phrase(d.depuis) ? { depuis: phrase(d.depuis) } : {}),
      ...(phrase(d.finiLe) ? { finiLe: phrase(d.finiLe) } : {}),
      ...(Array.isArray(d.idees) ? { idees: lireIdees(d.idees) } : {}),
      ...(phrase(d.maj) ? { maj: phrase(d.maj) } : {}),
    }))
    .map(apaiser)

// --- Les projets : ceux de la personne, reconnus à leur nom, sans liste à tenir ---

export const dossierDe = (front?: string | null) => sansAccents(front ?? '').replace(/[\s_-]+/g, ' ').trim() || null

// Un nom de dossier (« mon-roman ») se lit comme un titre (« Mon Roman »). Un nom écrit par quelqu'un reste tel quel.
const NOM_DE_DOSSIER = /^[a-z0-9]+(?:[\s_-]+[a-z0-9]+)*$/
const SIGLES = new Set(['api', 'cli', 'cms', 'crm', 'ios', 'sdk', 'seo', 'ui', 'ux'])
const enTitre = (nom: string) =>
  nom
    .split(/[\s_-]+/)
    .map(m => (m === 'ios' ? 'iOS' : SIGLES.has(m) ? m.toUpperCase() : m.charAt(0).toUpperCase() + m.slice(1)))
    .join(' ')

const NOMS = new Map<string, string>()
export const retenirNom = (front?: string | null) => {
  const cle = dossierDe(front)
  if (cle === null) return
  const connu = NOMS.get(cle)
  if (connu === undefined || NOM_DE_DOSSIER.test(connu)) NOMS.set(cle, (front ?? '').trim())
}
export const nomDossier = (cle: string) => {
  const nom = NOMS.get(cle) ?? cle
  return NOM_DE_DOSSIER.test(nom) ? enTitre(nom) : nom
}

// Le groupe de la barre latérale où une conversation est rangée, quand il porte le nom d'un projet. Sinon, on ne devine pas.
export const dossierDuGroupe = (groupe: string) => {
  const cle = dossierDe(groupe)
  return cle !== null && NOMS.has(cle) ? cle : null
}

export const dossierDuProjet = ({ demande }: Avancee) => dossierDe(demande.front)

// Les projets des demandes, le dernier touché d'abord.
const PROJETS_MAX = 12
export const dossiersDe = (demandes: Demande[], premier: string | null = null, max = PROJETS_MAX) => {
  const cles = [...demandes].sort(parRecence).flatMap(d => dossierDe(d.front) ?? [])
  return [...new Set(premier ? [premier, ...cles] : cles)].slice(0, max)
}
let connus: string[] = []
export const projetsConnus = (premier: string | null = null) => [...new Set(premier ? [premier, ...connus] : connus)]

export type VueDossier = {
  cle: string
  nom: string
  pct: number
  enCours: number
  finies: number
  partFinie: number // part de la barre due aux demandes finies depuis 7 jours, de 0 à 100
  partEnCours: number // part due à l'avancement des demandes ouvertes
}

export const SEPT_JOURS = 7 * 24 * 3600 * 1000
const datee = (d: { maj?: string }) => Date.parse(d.maj ?? '') || 0
const parRecence = (a: { maj?: string }, b: { maj?: string }) => datee(b) - datee(a)

// La barre d'un dossier : ses demandes en cours, plus celles finies depuis 7 jours (comptées à 100).
export const bilanDossier = (cle: string | null, demandes: Demande[], maintenant: number): VueDossier => {
  const siennes = cle === null ? demandes : demandes.filter(d => dossierDe(d.front) === cle)
  const ouvertes = siennes.filter(estOuverte)
  const finies = siennes.filter(d => estFinie(d) && datee(d) >= maintenant - SEPT_JOURS).length
  const total = ouvertes.length + finies
  const partFinie = total ? (100 * finies) / total : 0
  const partEnCours = total ? ouvertes.reduce((s, d) => s + pourcent(d), 0) / total : 0
  return {
    cle: cle ?? 'tous',
    nom: cle === null ? 'All folders' : nomDossier(cle),
    pct: borner(partFinie + partEnCours),
    enCours: ouvertes.length,
    finies,
    partFinie,
    partEnCours,
  }
}

// --- Ce qu'une conversation change dans son projet ---

export type Impact = {
  dossier: string
  nom: string
  siennes: number // les demandes d'ici qui y comptent
  finies: number // celles d'ici, finies cette semaine
  enCours: number // toutes celles du projet qui restent ouvertes
  total: number
  // Les quatre morceaux de la barre du projet, de 0 à 100 ; leur somme fait 100.
  faitIci: number
  faitAilleurs: number
  resteIci: number
  resteAilleurs: number
  phrases: string[] // ce que la conversation dit elle-même de son effet
  debloque: Demande[] // les travaux du projet qui l'attendent
  debloqueAilleurs: number // ceux d'un autre projet : comptés, jamais nommés
}

export const debloqueesPar = (d: Demande, demandes: Demande[]) => (d.debloque ?? []).flatMap(id => demandes.find(x => x.id === id && estOuverte(x)) ?? [])

// Le même compte que la barre du dossier, séparé entre ce qui vient d'ici et ce qui vient d'ailleurs.
export const impactDe = (cle: string, demandes: Demande[], ici: Demande[], maintenant: number): Impact => {
  const comptees = demandes.filter(d => dossierDe(d.front) === cle && (estOuverte(d) || (estFinie(d) && datee(d) >= maintenant - SEPT_JOURS)))
  const siennes = comptees.filter(d => ici.includes(d))
  const part = (liste: Demande[]) => (comptees.length ? liste.reduce((s, d) => s + pourcent(d), 0) / comptees.length : 0)
  const faitIci = part(siennes)
  const faitAilleurs = part(comptees) - faitIci
  const resteIci = comptees.length ? (100 * siennes.length) / comptees.length - faitIci : 0
  const ouvertes = siennes.filter(estOuverte)
  const debloquees = [...new Set(ouvertes.flatMap(d => debloqueesPar(d, demandes)))].filter(d => !ici.includes(d))
  const debloque = debloquees.filter(d => dossierDe(d.front) === cle)
  return {
    dossier: cle,
    nom: nomDossier(cle),
    siennes: siennes.length,
    finies: siennes.length - ouvertes.length,
    enCours: comptees.filter(estOuverte).length,
    total: comptees.length,
    faitIci,
    faitAilleurs,
    resteIci,
    resteAilleurs: Math.max(0, 100 - faitIci - faitAilleurs - resteIci),
    phrases: [...ouvertes, ...siennes.filter(estFinie)].flatMap(d => (d.impact ? [d.impact] : [])),
    debloque,
    debloqueAilleurs: debloquees.length - debloque.length,
  }
}

export const accorder = (n: number, un: string, plusieurs: string) => `${n} ${n === 1 ? un : plusieurs}`

// Ce que ça change, en quelques mots, à droite de la barre du projet. Des comptes, jamais un % : celui d'un projet baisserait
// tout seul, dès qu'une demande s'y ajoute ou qu'une demande finie passe la semaine.
export const direImpact = (i: Impact, court = false) => {
  if (i.siennes === 0) return court ? '' : 'Nothing from here counts yet'
  const ici = i.siennes - i.finies
  if (ici === 0) return court ? `${accorder(i.finies, 'finished', 'finished')} here` : `${accorder(i.finies, 'task finished', 'tasks finished')} here this week`
  if (court) return `${accorder(ici, 'task', 'tasks')} of ${i.enCours} here`
  const n = i.debloque.length + i.debloqueAilleurs
  const suite = n > 0 ? ` · unblocks ${accorder(n, 'other job', 'other jobs')}` : ''
  return i.enCours === 1 ? `The only task in progress is here${suite}` : `${ici} of the ${i.enCours} tasks in progress here${suite}`
}

export const direPart = (i: Impact) =>
  i.siennes === 0
    ? 'Nothing from here counts yet.'
    : `${accorder(i.siennes, 'task', 'tasks')} of ${i.total} from here${i.finies > 0 && i.finies < i.siennes ? `, ${accorder(i.finies, 'finished', 'finished')} of them` : ''}.`

// La même barre, expliquée morceau par morceau.
export type PartImpact = 'faitIci' | 'faitAilleurs' | 'resteIci' | 'resteAilleurs'
const MOTS_IMPACT: Record<PartImpact, string> = { faitIci: 'Done here', resteIci: 'To finish here', faitAilleurs: 'Done elsewhere', resteAilleurs: 'To finish elsewhere' }
export const partsImpact = (i: Impact): { part: PartImpact; texte: string }[] =>
  (Object.keys(MOTS_IMPACT) as PartImpact[]).filter(part => i[part] >= 0.5).map(part => ({ part, texte: MOTS_IMPACT[part] }))

// Rien d'ouvert et rien de fini cette semaine : un pourcentage n'aurait pas de sens.
export const estCalme = (v: VueDossier) => v.enCours === 0 && v.finies === 0

export const direEtapes = (faites: number, total: number) => `${accorder(faites, 'step', 'steps')} of ${total}`

export const direEnCours = (v: VueDossier) => (v.enCours > 0 ? `${v.enCours} in progress` : 'nothing in progress')

export const compteDossier = (v: VueDossier, court = false) =>
  [`${v.enCours} in progress`, v.finies ? `${v.finies} ${v.finies > 1 ? 'finished' : 'finished'}${court ? '' : ' this week'}` : '']
    .filter(Boolean)
    .join(' · ')

// --- Les barres découpées ---

export type EtatSegment = EtatEtape | 'developpe' | 'bloque'
// part : ce qui est rempli, de 0 à 100. attend : l'étape en cours est à la personne, « ton accord ».
export type Segment = { nom: string; etat: EtatSegment; part: number; attend?: true }

export const segmentsEtapes = (x: { etapes?: Etape[]; attend?: Attendu; statut?: string; note?: string }, fini = false): Segment[] => {
  const etapes = x.etapes ?? []
  const courante = fini ? -1 : etapes.findIndex(e => !e.fait)
  // Un travail arrêté, ou qui attend quelqu'un d'autre, ne demande rien à la personne, quels que soient les mots de l'étape.
  const estASoi = !estArretee(x) && (!x.attend || x.attend === 'toi')
  return etapes.map((e, i) => {
    if (fini || e.fait) return { nom: e.nom, etat: 'fait', part: 100 }
    const part = pourcentEtape(e)
    return { nom: e.nom, etat: i === courante || part > 0 ? 'en-cours' : 'a-faire', part, ...(i === courante && estASoi && ditAToi(e.nom) ? { attend: true as const } : {}) }
  })
}

export const LIBELLES: Record<EtatProjet, string> = {
  'a-faire': 'To do',
  'en-cours': 'In progress',
  developpe: 'Built',
  deploye: 'Live',
  fait: 'Done',
  bloque: 'Blocked',
  refuse: 'Declined',
}

const segmentDe = (etat: EtatProjet): EtatSegment => (etat === 'deploye' || etat === 'fait' ? 'fait' : etat === 'refuse' ? 'a-faire' : etat)

// La sous-barre d'un sous-projet : ses étapes s'il en a, sinon les trois jalons commencé, développé, en ligne.
// null : un % a été donné à la main, la barre est alors continue.
export const segmentsProjet = (p: Projet): Segment[] | null => {
  if (estRefuse(p)) return [{ nom: LIBELLES.refuse, etat: 'a-faire', part: 0 }]
  const fini = p.etat === 'deploye' || p.etat === 'fait'
  if (p.etapes?.length) {
    return segmentsEtapes(p, fini).map(s => {
      if (p.etat === 'bloque' && s.etat === 'en-cours') return { ...s, etat: 'bloque' }
      // Développé mais pas en ligne : la barre garde la couleur de cet état, le vert reste à ce qui est fini.
      if (p.etat === 'developpe' && s.etat === 'fait') return { ...s, etat: 'developpe' }
      return s
    })
  }
  if (!fini && estNombre(p.pct)) return null
  const atteint = jalon(p)
  const etat = segmentDe(p.etat)
  return ['Started', 'Built', 'Live'].map((nom, i) => ({
    nom,
    etat: i < atteint ? etat : p.etat === 'bloque' && i === atteint ? 'bloque' : 'a-faire',
    part: i < atteint ? 100 : 0,
  }))
}

// Le morceau d'une création, quand elle compte comme une étape.
export const segmentDuProjet = (p: Projet, fini = false): Segment => ({ nom: p.nom, etat: fini ? 'fait' : segmentDe(p.etat), part: fini ? 100 : pourcentProjet(p), ...(!fini && attendToi(p) ? { attend: true as const } : {}) })

// Les étapes d'une demande, puis ceux de ses sous-projets qu'on lui donne : la vue d'une discussion ne passe que les siens.
export const segmentsDe = (d: Demande, projets: Projet[] | undefined): Segment[] => {
  const fini = estFinie(d)
  return [...segmentsEtapes(d, fini), ...gardes(projets).map(p => segmentDuProjet(p, fini))]
}

// La barre d'une demande : ses étapes puis ses sous-projets, comme dans son % ; null : barre continue au % donné à la main.
export const segmentsDemande = (d: Demande): Segment[] | null => {
  if (estNombre(d.pct) && !estFinie(d)) return null
  const tous = segmentsDe(d, d.projets)
  return tous.length > 0 ? tous : null
}

/** Ce qui dépend de la personne se dit « À toi » partout, jamais « en cours » ni « prêt ». Un blocage reste « bloqué » : c'est lui qu'il faut voir. */
export const estAToi = (s: Segment) => s.attend === true && s.etat !== 'fait' && s.etat !== 'bloque'

// Du plus avancé au moins avancé : la barre se lit d'un trait, ce qui est fait puis ce qui reste.
const DU_FAIT_AU_RESTE: EtatSegment[] = ['fait', 'developpe', 'en-cours', 'bloque', 'a-faire']
export const parAvancee = (segments: Segment[]) => DU_FAIT_AU_RESTE.map(etat => ({ etat, segments: segments.filter(s => s.etat === etat) })).filter(x => x.segments.length > 0)

// Une longue liste d'étapes ramenée à `max` lignes : les faites repliées en une seule, l'étape en cours toujours visible.
export type LigneEtape = { etat: EtatSegment; texte: string }
export const resumerEtapes = (segments: Segment[], max: number): LigneEtape[] => {
  const lignes = (liste: Segment[]) => liste.map(s => ({ etat: s.etat, texte: s.nom }))
  if (segments.length <= max) return lignes(segments)
  const courante = segments.findIndex(s => s.etat !== 'fait')
  const faites = courante < 0 ? segments.length : courante
  const repliees = faites === 0 ? 0 : Math.max(1, Math.min(faites, segments.length - max + 1))
  const tete: LigneEtape[] = repliees > 1 ? [{ etat: 'fait', texte: `${repliees} steps done` }] : lignes(segments.slice(0, repliees))
  const suite = segments.slice(repliees)
  const place = max - tete.length
  if (suite.length <= place) return [...tete, ...lignes(suite)]
  const reste = suite.length - place + 1
  return [...tete, ...lignes(suite.slice(0, place - 1)), { etat: 'a-faire', texte: `and ${reste} others` }]
}

export const etapeCourante = (d: Demande) => (estOuverte(d) ? (d.etapes ?? []).find(e => !e.fait)?.nom : undefined)

// Du plus avancé au moins avancé.
const ORDRE_ETATS: EtatProjet[] = ['deploye', 'fait', 'developpe', 'en-cours', 'bloque', 'a-faire', 'refuse']
export const compterEtats = (projets: { etat: EtatProjet }[]) =>
  ORDRE_ETATS.map(etat => ({ etat, n: projets.filter(p => p.etat === etat).length })).filter(c => c.n > 0)

const PLURIELS: Partial<Record<EtatProjet, string>> = { fait: 'done', developpe: 'built', bloque: 'blocked', refuse: 'declined' }
export const direCompte = (etat: EtatProjet, n: number) => `${n} ${(n > 1 && PLURIELS[etat]) || LIBELLES[etat].toLowerCase()}`

// « 2 en ligne, 1 développé, 1 en cours ».
export const bilanProjets = (projets: Projet[]) =>
  compterEtats(projets)
    .map(c => direCompte(c.etat, c.n))
    .join(', ')

// --- La liste de tâches de la conversation, reconstruite appel par appel ---

export type AppelPlan = { items?: unknown; todos?: unknown; advance?: unknown; done?: unknown; start?: unknown }

const ETATS_PLAN: Record<string, EtatEtape> = { completed: 'fait', in_progress: 'en-cours', pending: 'a-faire' }

export const appliquerPlan = (plan: PlanVu | null, appel: AppelPlan): PlanVu | null => {
  const neuve = Array.isArray(appel.items) ? appel.items : Array.isArray(appel.todos) ? appel.todos : null
  if (neuve) {
    const etapes = liste(neuve)
      .map(i => ({ nom: phrase(i.content), etat: ETATS_PLAN[String(i.status)] ?? 'a-faire' }))
      .filter(e => e.nom !== '')
    return etapes.length ? { etapes } : null
  }
  if (!plan) return null
  const etapes = plan.etapes.map(e => ({ ...e }))
  if (appel.advance === true) {
    const courante = etapes.findIndex(e => e.etat === 'en-cours')
    if (courante >= 0) etapes[courante]!.etat = 'fait'
    const suivante = etapes.find((e, i) => i > courante && e.etat === 'a-faire') ?? etapes.find(e => e.etat === 'a-faire')
    if (suivante) suivante.etat = 'en-cours'
  }
  if (Array.isArray(appel.done)) {
    for (const n of appel.done) if (estNombre(n) && etapes[n - 1]) etapes[n - 1]!.etat = 'fait'
  }
  if (estNombre(appel.start) && etapes[appel.start - 1]) {
    for (const e of etapes) if (e.etat === 'en-cours') e.etat = 'a-faire'
    etapes[appel.start - 1]!.etat = 'en-cours'
  }
  return { etapes }
}

// L'application coche la dernière étape quand le tour finit normalement : le bandeau aussi.
export const finirTour = (plan: PlanVu | null): PlanVu | null =>
  plan && plan.etapes.every(e => e.etat !== 'a-faire') ? { etapes: plan.etapes.map(e => ({ ...e, etat: 'fait' })) } : plan

export const segmentsPlan = (plan: PlanVu): Segment[] =>
  plan.etapes.map(e => ({ nom: e.nom, etat: e.etat, part: e.etat === 'fait' ? 100 : 0 }))

// --- Qui doit agir, et pour quand ---

// Sans mention explicite, seuls des mots sans ambiguïté valent « à toi ». Jamais sur ce qui est fini.
const MOTS_A_TOI =
  /(^|[^\p{L}])(waiting (?:for|on) you|your (?:turn|call|ok|okay|approval|go-ahead)|up to you|needs? you(?!\p{L})|attend(s|ent)? (ton|ta|tes|que tu)|ton (oui|feu vert|accord)|il (me )?manque (ton|ta|tes)|à toi([^\p{L}]|$))/iu

// Ce qui est cité n'attend personne : « À toi » est aussi le nom d'une vue.
const CITATIONS = /«[^»]*»|“[^”]*”|"[^"]*"/gu
const ditAToi = (texte: string) => MOTS_A_TOI.test(texte.replace(CITATIONS, ' '))

// L'étape en cours le dit parfois d'elle-même : « ton accord ». Déclarée par la demande, elle est sûre, à la différence d'une note.
export const etapeAToi = (x: { attend?: Attendu; etapes?: Etape[] }) => !x.attend && ditAToi(x.etapes?.find(s => !s.fait)?.nom ?? '')

export const attendToi = (x: { attend?: Attendu; note?: string; etat?: EtatProjet; etapes?: Etape[] }) =>
  !estRefuse(x) &&
  (x.attend
    ? x.attend === 'toi'
    : x.etat !== 'deploye' && x.etat !== 'fait' && (etapeAToi(x) || ditAToi(x.note ?? '')))

const JOUR = 24 * 3600 * 1000

// Jours entiers jusqu'à une date, à l'heure d'ici : 0 aujourd'hui, 1 demain, négatif une fois passée.
export const joursAvant = (echeance: string | undefined, maintenant: number): number | null => {
  const [, annee, mois, jour] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(echeance ?? '') ?? []
  if (!annee || !mois || !jour) return null
  const ici = new Date(maintenant)
  const aujourdhui = Date.UTC(ici.getFullYear(), ici.getMonth(), ici.getDate())
  return Math.round((Date.UTC(Number(annee), Number(mois) - 1, Number(jour)) - aujourdhui) / JOUR)
}

const joursDe = (p: { echeance?: string; etat?: EtatProjet }, maintenant: number) =>
  p.etat === 'deploye' || p.etat === 'fait' || estRefuse(p) ? null : joursAvant(p.echeance, maintenant)

const MOIS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const direEcheance = (echeance: string | undefined, maintenant: number): string => {
  const jours = joursAvant(echeance, maintenant)
  if (jours === null) return ''
  if (jours < 0) return jours === -1 ? 'Was due yesterday' : `${-jours} days overdue`
  if (jours === 0) return 'Today'
  if (jours === 1) return 'Tomorrow'
  if (jours < 7) return `In ${jours} days`
  const [, mois, jour] = (echeance ?? '').split('-')
  return `${MOIS[Number(mois) - 1] ?? ''} ${Number(jour)}`
}

// Une échéance qui se voit sans qu'on la cherche : passée depuis peu, ou dans les sept jours.
export const echeanceProche = (p: { echeance?: string; etat?: EtatProjet }, maintenant: number) => {
  const jours = joursDe(p, maintenant)
  return jours !== null && jours >= -7 && jours <= 7 ? jours : null
}

// --- L'ordre des sous-projets ---

export const quandProjet = (p: Projet) => Date.parse(p.etatLe ?? '') || datee(p)

// D'abord celui qui attend la personne, le plus pressé ; puis ceux qui viennent de bouger, avec leur photo ; puis le reste, et les refusés.
export const ordonnerProjets = (projets: Projet[], maintenant: number): Projet[] => {
  const recents = [...projets].sort((a, b) => quandProjet(b) - quandProjet(a))
  const pressant = (p: Projet) => joursDe(p, maintenant) ?? 1000
  const premier = recents.filter(attendToi).sort((a, b) => pressant(a) - pressant(b))[0]
  const reste = recents.filter(p => p !== premier)
  const rang = (p: Projet) => (estRefuse(p) ? 2 : p.apercu && p.etat !== 'a-faire' ? 0 : 1)
  return [...(premier ? [premier] : []), ...[0, 1, 2].flatMap(r => reste.filter(p => rang(p) === r))]
}

// L'ordre ne bouge pas sous les yeux de la personne : il est figé jusqu'à son prochain message, un nouveau venu se range au bout.
export const dansLOrdre = (projets: Projet[], ordre: string[]): Projet[] => {
  const rang = new Map(ordre.map((nom, i) => [nom, i]))
  return [...projets].sort((a, b) => (rang.get(a.nom) ?? ordre.length) - (rang.get(b.nom) ?? ordre.length))
}

// --- Ce qui a bougé depuis le dernier message de la personne ---

export type GenreNouvelle = 'finie' | 'deploye' | 'fait' | 'developpe' | 'bloque' | 'etape'
export type Nouvelle = { genre: GenreNouvelle; nom: string; quand: number; demande: string; projet?: string }

const apres = (date: string | undefined, seuil: number) => {
  const t = Date.parse(date ?? '')
  return Number.isFinite(t) && t > seuil ? t : null
}

export const nouvellesDepuis = (demandes: Demande[], seuil: number): Nouvelle[] => {
  if (seuil <= 0) return []
  const trouvees: Nouvelle[] = []
  for (const d of demandes) {
    const finie = estFinie(d) ? apres(d.finiLe, seuil) : null
    if (finie) trouvees.push({ genre: 'finie', nom: d.titre, quand: finie, demande: d.id })
    for (const e of d.etapes ?? []) {
      const t = e.fait ? apres(e.le, seuil) : null
      if (t) trouvees.push({ genre: 'etape', nom: e.nom, quand: t, demande: d.id })
    }
    for (const p of d.projets ?? []) {
      const t = apres(p.etatLe, seuil)
      // Un refus vient de la personne : ce n'est pas une nouvelle à lui annoncer.
      if (t && p.etat !== 'a-faire' && p.etat !== 'en-cours' && p.etat !== 'refuse') {
        trouvees.push({ genre: p.etat, nom: p.nom, quand: t, demande: d.id, projet: p.nom })
      }
      for (const e of p.etapes ?? []) {
        const te = e.fait ? apres(e.le, seuil) : null
        if (te) trouvees.push({ genre: 'etape', nom: e.nom, quand: te, demande: d.id, projet: p.nom })
      }
    }
  }
  return trouvees.sort((a, b) => b.quand - a.quand)
}

// Les étapes d'un même jour tiennent sur une ligne ; celles d'une demande finie, ou d'un sous-projet fini, ne se disent plus.
export const regrouper = (nouvelles: Nouvelle[]): (Nouvelle & { n: number })[] => {
  const lignes: (Nouvelle & { n: number })[] = []
  for (const x of nouvelles) {
    if (x.genre === 'etape') {
      const siens = lignes.filter(l => l.demande === x.demande)
      if (siens.some(l => l.genre === 'finie' || (x.projet && l.projet === x.projet && l.genre !== 'etape'))) continue
      const meme = siens.find(l => l.genre === 'etape' && l.projet === x.projet && minuit(l.quand) === minuit(x.quand))
      if (meme) {
        meme.n += 1
        continue
      }
    }
    lignes.push({ ...x, n: 1 })
  }
  return lignes
}

const GENRES: GenreNouvelle[] = ['finie', 'deploye', 'fait', 'developpe', 'bloque', 'etape']
const UNE: Record<GenreNouvelle, (nom: string) => string> = {
  finie: nom => `“${nom}” is finished`,
  deploye: nom => `“${nom}” is live`,
  fait: nom => `“${nom}” is done`,
  developpe: nom => `“${nom}” is built`,
  bloque: nom => `“${nom}” is blocked`,
  etape: nom => `step done, “${nom}”`,
}
const PLUSIEURS: Record<GenreNouvelle, (n: number) => string> = {
  finie: n => `${n} tasks finished`,
  deploye: n => `${n} live`,
  fait: n => `${n} deliverables done`,
  developpe: n => `${n} deliverables built`,
  bloque: n => `${n} blocked`,
  etape: n => `${n} steps done`,
}

// Deux sortes de nouvelles au plus, les plus importantes d'abord.
export const direNouvelles = (nouvelles: Nouvelle[]): string => {
  const sortes = GENRES.map(genre => nouvelles.filter(n => n.genre === genre)).filter(l => l.length > 0)
  return sortes
    .slice(0, 2)
    .map(l => (l.length === 1 ? UNE[l[0]!.genre](l[0]!.nom) : PLUSIEURS[l[0]!.genre](l.length)))
    .join(', ')
}

export const heure = (ms: number) => {
  const d = new Date(ms)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

// « ton message de 7 h 50 », « ton message d'hier à 7 h 50 », « ton message du 21/12 ».
export const direMessage = (ms: number, maintenant: number) => {
  const jour = (t: number) => {
    const d = new Date(t)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / JOUR
  }
  const ecart = jour(maintenant) - jour(ms)
  if (ecart === 0) return `your message of ${heure(ms)}`
  if (ecart === 1) return `your message of yesterday at ${heure(ms)}`
  const d = new Date(ms)
  return `your message of ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(String(d.getMonth() + 1).padStart(2, '0')) - 1]} ${d.getDate()}`
}

// --- Ce qui attend la personne ---

export type LigneAToi =
  | { genre: 'projet'; cle: string; demande: Demande; projet: Projet; jours: number | null; estIci: boolean }
  | { genre: 'question'; cle: string; question: Question }

const TROIS_JOURS = 3 * JOUR

export const estQuestion = (q: Question) => q.type === 'bloquee' || q.type === 'attend' || q.type === 'erreur'

export type EntreeAToi = {
  ici: Demande[]
  demandes: Demande[]
  commun: Commun | null
  app: string | null // cette conversation : ses propres questions sont déjà sous les yeux
  maintenant: number
  caches: ReadonlyMap<string, number> // « Pas maintenant » : jusqu'à quand
  portee: Portee
  dossier: string | null // le projet de cette conversation
}

// Le projet d'une question : celui des demandes de sa conversation, sinon le groupe où elle est rangée. Jamais son texte : une
// question d'un projet peut en citer un autre. Inconnu : elle ne se montre que dans la vue de tous les projets.
export const dossierDeQuestion = (q: Question, demandes: Demande[]): string | null => {
  const front = [...demandes].filter(d => d.app === q.app && d.front).sort(parRecence)[0]?.front
  return dossierDe(front) ?? dossierDuGroupe(q.projet)
}

// Une demande sans projet connu reste avec la conversation où elle a été faite.
export const estDuProjet = (d: Demande, portee: Portee, cle: string | null) => {
  const sien = dossierDe(d.front)
  return portee !== 'projet' || cle === null || sien === null || sien === cle
}

// Ce qui attend la personne, du plus pressé au plus calme : ce qui attend ici et les échéances des deux jours, les questions des
// trois derniers jours, puis ce qui l'attend ailleurs sans presser.
// Hors de cette conversation, seul son projet compte, sauf si la personne a demandé à tout voir.
export const lignesAToi = ({ ici, demandes, commun, app, maintenant, caches, portee, dossier }: EntreeAToi): LigneAToi[] => {
  const visible = (cle: string) => (caches.get(cle) ?? 0) <= maintenant
  const compte = (cle: string | null) => portee === 'tous' || (portee === 'projet' && cle !== null && cle === dossier)
  const projets = (d: Demande, estIci: boolean) =>
    (d.projets ?? []).map(projet => ({
      genre: 'projet' as const,
      cle: cleAToi(d, projet),
      demande: d,
      projet,
      jours: joursDe(projet, maintenant),
      estIci,
    }))
  const urgence = (l: { jours: number | null }) => l.jours ?? 1000
  const presse = (l: { jours: number | null }) => l.jours !== null && l.jours <= 2 && l.jours >= -7
  const miens = ici
    .filter(d => estDuProjet(d, portee, dossier))
    .flatMap(d => projets(d, true).filter(l => attendToi(l.projet) || (l.jours !== null && l.jours <= 2)))
  const ailleurs = demandes.filter(d => !ici.includes(d)).flatMap(d => projets(d, false).filter(l => compte(dossierDuProjet(l))))
  const calmes = ailleurs
    .filter(l => !presse(l) && !estArretee(l.demande) && attendToi(l.projet))
    .sort((a, b) => urgence(a) - urgence(b) || quandProjet(b.projet) - quandProjet(a.projet))
  const questions = (commun?.questions ?? [])
    .filter(q => estQuestion(q) && q.app !== app && maintenant - q.depuis <= TROIS_JOURS && compte(dossierDeQuestion(q, demandes)))
    .map(question => ({ genre: 'question' as const, cle: `question:${question.app}:${question.depuis}`, question }))
  return [
    ...[...miens, ...ailleurs.filter(presse)].sort((a, b) => urgence(a) - urgence(b) || Number(b.estIci) - Number(a.estIci)),
    ...questions,
    ...calmes,
  ].filter(l => visible(l.cle))
}

// --- Les réglages : ce dont la barre parle, combien elle en dit, ce qu'elle montre ---

export const PORTEES: Portee[] = ['conversation', 'projet', 'tous']
export const NIVEAUX: Niveau[] = ['ligne', 'essentiel', 'tout', 'detail']
export const FONDS: Fond[] = ['transparent', 'plein']
export const BLOCS: Bloc[] = ['etapes', 'images', 'impact', 'demandes', 'atoi']
export const DISPOSITIONS: Disposition[] = ['retour', 'parcours', 'carte', 'galerie', 'liste', 'kanban', 'equipe']

export type Reglages = {
  portee: Portee
  niveau: Niveau
  disposition: Disposition
  blocs: Record<Bloc, boolean>
  noms: boolean
  fond: Fond
  dossier: string | null
  demande: string | null
}

const parmi = <T extends string>(v: unknown, choix: readonly T[]) => choix.find(x => x === v)

// Un réglage vient d'un fichier que n'importe quelle conversation peut écrire : seul ce qui a un sens est gardé.
export const lireAffichage = (brut: unknown): Affichage => {
  if (!objet(brut)) return {}
  const portee = parmi(brut.portee, PORTEES)
  const niveau = parmi(brut.niveau, NIVEAUX)
  const disposition = parmi(brut.disposition, DISPOSITIONS)
  const fond = parmi(brut.fond, FONDS)
  const dossier = dossierDe(phrase(brut.dossier))
  const demande = phrase(brut.demande)
  const lus = objet(brut.blocs) ? brut.blocs : {}
  const blocs: Affichage['blocs'] = {}
  for (const b of BLOCS) if (typeof lus[b] === 'boolean') blocs[b] = lus[b]
  return {
    ...(portee ? { portee } : {}),
    ...(niveau ? { niveau } : {}),
    ...(disposition ? { disposition } : {}),
    ...(Object.keys(blocs).length > 0 ? { blocs } : {}),
    ...(typeof brut.noms === 'boolean' ? { noms: brut.noms } : {}),
    ...(fond ? { fond } : {}),
    ...(dossier ? { dossier } : {}),
    ...(demande ? { demande } : {}),
  }
}

// D'origine : la conversation et son projet, avec tout. Puis le réglage général, puis celui de la conversation.
export const reglagesDe = (partout: Affichage, ici: Affichage): Reglages => ({
  portee: ici.portee ?? partout.portee ?? 'projet',
  niveau: ici.niveau ?? partout.niveau ?? 'tout',
  disposition: ici.disposition ?? partout.disposition ?? 'retour',
  blocs: { etapes: true, images: true, impact: true, demandes: true, atoi: true, ...partout.blocs, ...ici.blocs },
  noms: ici.noms ?? partout.noms ?? true,
  fond: ici.fond ?? partout.fond ?? 'transparent',
  dossier: ici.dossier ?? null,
  demande: ici.demande ?? null,
})

// « null » efface : le réglage du dessus reprend la main.
export type Changement = {
  portee?: Portee | null
  niveau?: Niveau | null
  disposition?: Disposition | null
  blocs?: Affichage['blocs'] | null
  noms?: boolean | null
  fond?: Fond | null
  dossier?: string | null
  demande?: string | null
}
export const changerAffichage = (a: Affichage, c: Changement): Affichage =>
  lireAffichage({ ...a, ...c, ...(c.blocs ? { blocs: { ...a.blocs, ...c.blocs } } : {}) })

// Les flèches passent par trois hauteurs : une ligne, normale, détaillée. « L'essentiel » se choisit dans les réglages.
const HAUTEURS: Niveau[] = ['ligne', 'tout', 'detail']
export const doser = (niveau: Niveau, pas: 1 | -1): Niveau =>
  niveau === 'essentiel' ? (pas > 0 ? 'tout' : 'ligne') : (HAUTEURS[HAUTEURS.indexOf(niveau) + pas] ?? niveau)

export const MOTS_PORTEE: Record<Portee, string> = { conversation: 'This conversation', projet: 'With its project', tous: 'All my projects' }
export const MOTS_NIVEAU: Record<Niveau, string> = { ligne: 'One line', essentiel: 'Essential', tout: 'Normal', detail: 'Detailed' }
export const MOTS_DISPOSITION: Record<Disposition, string> = { retour: 'Board', parcours: 'Board', carte: 'Chats', galerie: 'Previews', liste: 'List', kanban: 'Kanban', equipe: 'Team' }
export const MOTS_BLOC: Record<Bloc, string> = { etapes: 'Steps', images: 'Images', impact: 'Impact', demandes: 'Other tasks', atoi: 'Your turn' }

// « /progress moins », « /progress projet » : la barre se règle aussi au clavier. Tout autre mot se cherche dans le tableau de bord.
export type Ordre = { genre: 'regler'; changement: Changement } | { genre: 'reglages' } | { genre: 'depart' }
const DITS: [string[], Changement][] = [
  [['ligne', 'une ligne', 'line', 'one line'], { niveau: 'ligne' }],
  [['essentiel', "l'essentiel", 'essential'], { niveau: 'essentiel' }],
  [['tout', 'normale', 'all', 'normal'], { niveau: 'tout' }],
  [['detail', 'en detail', 'detaille', 'detaillee', 'detailed', 'details'], { niveau: 'detail' }],
  [['ici', 'conversation', 'cette conversation', 'here', 'this conversation'], { portee: 'conversation' }],
  [['projet', 'son projet', 'avec son projet', 'project'], { portee: 'projet' }],
  [['tous', 'tous mes projets', 'everything', 'all projects'], { portee: 'tous' }],
  [['tableau', 'board', 'retour', 'reponse', 'derniere reponse', 'answer'], { disposition: 'retour' }],
  [['liste', 'en liste', 'list'], { disposition: 'liste' }],
  [['kanban', 'colonnes', 'en colonnes', 'columns'], { disposition: 'kanban' }],
  [['parcours', 'route', 'road'], { disposition: 'parcours' }],
  [['discussions', 'chats', 'carte', 'carte mentale', 'map'], { disposition: 'carte' }],
  [['equipe', 'equipes', 'agents', 'sous-agents', 'team', 'subagents'], { disposition: 'equipe' }],
  [['apercus', 'galerie', 'images', 'creations', 'vitrine', 'previews', 'gallery', 'showcase'], { disposition: 'galerie' }],
]
export const lireOrdre = (dit: string, niveau: Niveau): Ordre | null => {
  const mots = sansAccents(dit).replace(/’/g, "'").trim()
  if (['moins', 'less', 'plus', 'more'].includes(mots)) return { genre: 'regler', changement: { niveau: doser(niveau, mots === 'plus' || mots === 'more' ? 1 : -1) } }
  if (mots === 'settings' || mots === 'regler' || mots === 'reglages') return { genre: 'reglages' }
  if (mots === 'depart' || mots === 'reset') return { genre: 'depart' }
  const changement = DITS.find(([facons]) => facons.includes(mots))?.[1]
  return changement ? { genre: 'regler', changement } : null
}

export const direReglages = (r: Reglages) =>
  `The bar speaks about ${{ conversation: 'cette conversation', projet: 'this conversation and its project', tous: 'all your projects' }[r.portee]}, ${{ ligne: 'on one line', essentiel: 'with the essential', tout: 'at normal size', detail: 'with every detail' }[r.niveau]}${r.niveau === 'ligne' ? '' : `, in the ${MOTS_DISPOSITION[r.disposition]} view`}.`

// --- La vue : tout ce que le bandeau montre, décidé avant de dessiner ---

export type Onglet = 'ici' | 'dossier' | 'atoi' | 'tout' | 'reglages' | 'credit' | 'idees' | 'versions'

export const miennes = (demandes: Demande[], ids: string[]) =>
  demandes.filter(d => {
    const session = d.session
    return session !== null && session.length >= 6 && ids.some(id => id.startsWith(session))
  })

export type Avancee = { demande: Demande; projet: Projet }

export type Vue = {
  titre: string
  dossier: VueDossier
  estDossierConnu: boolean
  dossiers: VueDossier[] // la vue d'ensemble
  tete: Demande | null // la demande montrée en grand
  projets: Projet[] // ses sous-projets, dans l'ordre où ils se montrent
  autres: Demande[] // les autres demandes de la conversation : ouvertes d'abord, puis finies
  horsProjet: number // celles qu'elle porte pour un autre projet : comptées, jamais nommées
  plan: (PlanVu & { faites: number; courante: string | undefined }) | null
  impact: Impact | null // ce que la conversation change dans son projet
  estSuivie: boolean // la demande montrée se construit dans une autre conversation
  ouvertes: Demande[] // tout ce qui est ouvert dans le projet, celles d'ici d'abord
  voisines: Demande[] // les demandes ouvertes du même dossier, dans les autres conversations
  avancees: Avancee[] // les derniers sous-projets du dossier qui ont une image
}

export type Entree = {
  demandes: Demande[]
  ids: string[]
  contexte: Contexte | null
  front: string | null
  plan: PlanVu | null
  maintenant: number
  tete?: string | null // la demande que la personne a remontée d'un clic
  suivie?: string | null // le travail qu'il a choisi de suivre ici, d'où qu'il vienne
  ordres?: ReadonlyMap<string, string[]>
  portee?: Portee
  dossier?: string | null // le projet qu'il a choisi pour cette conversation
}

// Ce qui passe d'abord dans un projet : ce qui en débloque d'autres, puis une date proche, puis ce qui vient de bouger.
export const parPriorite = (demandes: Demande[], maintenant: number) => {
  const presse = (d: Demande) => {
    const jours = joursAvant(d.echeance, maintenant)
    return jours !== null && jours <= 7 ? 7 - Math.max(0, jours) + 1 : 0
  }
  return (a: Demande, b: Demande) => debloqueesPar(b, demandes).length - debloqueesPar(a, demandes).length || presse(b) - presse(a) || parRecence(a, b)
}

// Les derniers sous-projets en image, un par demande d'abord : on voit large avant de voir profond.
export const avanceesDe = (demandes: Demande[], garder: (a: Avancee) => boolean = () => true): Avancee[] => {
  const parDemande = [...demandes].sort(parRecence).map(demande =>
    gardes(demande.projets)
      .filter(p => p.apercu && p.etat !== 'a-faire')
      .sort((a, b) => quandProjet(b) - quandProjet(a))
      .map(projet => ({ demande, projet }))
      .filter(garder),
  )
  const profondeur = Math.max(0, ...parDemande.map(l => l.length))
  return Array.from({ length: profondeur }, (_, i) => parDemande.flatMap(l => l[i] ?? [])).flat()
}

export const composer = ({ demandes, ids, contexte, front, plan, maintenant, tete, suivie, ordres, portee = 'projet', dossier = null }: Entree): Vue => {
  const ici = miennes(demandes, ids).sort(parRecence)
  // Tout est fini ici : la dernière demande finie reste montrée en grand, c'est ce qui a été fait. Les arrêtées ferment la marche.
  const rangees = [...ici.filter(estOuverte), ...ici.filter(estFinie), ...ici.filter(estArretee)]
  // Le travail suivi, une fois fini ou arrêté, laisse la barre reprendre son choix à elle.
  const choisie = suivie ? demandes.find(d => d.id === suivie && estOuverte(d)) : undefined
  // Un projet choisi pour cette conversation passe avant ce qui a bougé en dernier.
  const premiere = rangees.find(d => d.id === tete) ?? choisie ?? (dossier ? rangees.find(d => dossierDe(d.front) === dossier) : undefined) ?? rangees[0] ?? null
  const cle = dossier ?? dossierDe(premiere?.front) ?? dossierDe(contexte?.front) ?? dossierDe(front)
  // Une conversation touche parfois à deux projets : la barre de l'un ne raconte pas l'autre.
  const suivantes = rangees.filter(d => d !== premiere)
  const siennes = suivantes.filter(d => estDuProjet(d, portee, cle))
  // Projet inconnu : rien des autres projets ne s'invite, sauf dans la vue de tous.
  const duDossier = demandes.filter(d => (cle === null ? portee === 'tous' : dossierDe(d.front) === cle))
  const ailleurs = duDossier.filter(d => !ici.includes(d) && d !== premiere)
  // Les images du projet, d'où qu'elles viennent, celles des autres conversations d'abord. Ce qui est arrêté ne se montre plus.
  const enImage = (liste: Demande[]) =>
    cle === null && portee !== 'tous' ? [] : avanceesDe(liste.filter(d => !estArretee(d)), a => cle === null || dossierDuProjet(a) === cle)
  const imagesDAilleurs = enImage(demandes.filter(d => !ici.includes(d) && d !== premiere))
  const priorite = parPriorite(demandes, maintenant)
  const faites = plan?.etapes.filter(e => e.etat === 'fait').length ?? 0
  const projets = premiere?.projets ?? []
  const ordre = premiere ? ordres?.get(premiere.id) : undefined
  return {
    titre: contexte?.titre ?? '',
    dossier: bilanDossier(cle, duDossier, maintenant),
    estDossierConnu: cle !== null,
    dossiers: portee === 'tous' ? dossiersDe(demandes, cle).map(c => bilanDossier(c, demandes, maintenant)) : [],
    tete: premiere,
    projets: ordre ? dansLOrdre(projets, ordre) : ordonnerProjets(projets, maintenant),
    autres: siennes.sort((a, b) => Number(dossierDe(b.front) === cle) - Number(dossierDe(a.front) === cle)),
    horsProjet: suivantes.filter(d => !siennes.includes(d) && !estArretee(d)).length,
    plan: plan && plan.etapes.length ? { ...plan, faites, courante: plan.etapes.find(e => e.etat === 'en-cours')?.nom } : null,
    impact: cle !== null ? impactDe(cle, demandes, ici, maintenant) : null,
    estSuivie: premiere !== null && !ici.includes(premiere),
    ouvertes: duDossier.filter(estOuverte).sort((a, b) => Number(ici.includes(b)) - Number(ici.includes(a)) || priorite(a, b)),
    voisines: ailleurs.filter(estOuverte).sort(priorite),
    avancees: imagesDAilleurs.length > 0 ? imagesDAilleurs : enImage(demandes),
  }
}

// Ce qui presse d'abord : les questions et les échéances de la semaine. Le reste attend dans un repli, et ne compte pas.
const JOURS_PRESSANTS = 7
export const estPressant = (l: LigneAToi) => l.genre === 'question' || (l.jours !== null && l.jours <= JOURS_PRESSANTS)
// Dans la barre, ce qui attend dans la conversation même presse toujours.
export const estUrgent = (l: LigneAToi) => (l.genre === 'projet' && l.estIci) || estPressant(l)
// La même clé partout : « Plus tard » vaut dans chaque vue.
export const cleAToi = (d: Demande, p: Projet) => `projet:${d.id}:${p.nom}`

// --- La place ---

// Une colonne fait la largeur d'un zéro dans la police de l'application.
export const PX_PAR_COLONNE = 8.4
const ECART = 8
export const CARTE_MAX = { largeur: 200, hauteur: 108 }
const CARTE_PROPORTION = 108 / 174

export type Format = { places: number; largeur: number; hauteur: number }

// La vraie largeur tombe entre deux colonnes : on compte la suivante, et ce qui dépasse rétrécit d'un cheveu.
export const largeurPleine = (colonnes: number) => Math.floor((colonnes + 1) * PX_PAR_COLONNE)

// Combien de cartes tiennent côte à côte, et à quelle taille.
export const formatCartes = (colonnes: number): Format => {
  const utile = largeurPleine(colonnes)
  const places = utile >= 600 ? 4 : utile >= 400 ? 3 : 2
  const largeur = Math.min(CARTE_MAX.largeur, Math.max(96, Math.floor((utile - ECART * (places - 1)) / places)))
  return { places, largeur, hauteur: Math.min(CARTE_MAX.hauteur, Math.round(largeur * CARTE_PROPORTION)) }
}

// --- Les liens et les aperçus ---

const EXTENSIONS_OUVRABLES = /\.(html?|png|jpe?g|webp|gif|mp4|webm|mov|pdf|md|txt)$/i

// Une conversation de l'application, par sa seule adresse officielle.
const LIEN_CONVERSATION = /^claude:\/\/claude\.ai\/epitaxy\/local_[A-Za-z0-9-]{1,64}$/
export const lienConversation = (app?: string | null) => (estConversation(app) ? `claude://claude.ai/epitaxy/${app}` : null)

// Ce qu'un clic peut ouvrir : une adresse web, une conversation de l'application, ou un fichier du disque d'un type sans
// danger. Jamais un programme, ni une autre commande de l'application.
export const adresseOuvrable = (lien?: string | null): string | null => {
  const brut = (lien ?? '').trim()
  if (/^https?:\/\/[^\s"'<>]+$/i.test(brut) || LIEN_CONVERSATION.test(brut)) return brut
  const chemin = brut.replace(/^file:\/\/\//i, '').replace(/\\/g, '/')
  if (!/^[a-z]:\/[^"<>|?*]+$/i.test(chemin) || !EXTENSIONS_OUVRABLES.test(chemin)) return null
  const deja = /^file:/i.test(brut)
  return `file:///${deja ? chemin : chemin.split('/').map((m, i) => (i === 0 ? m : encodeURIComponent(m))).join('/')}`
}

// Une page publiée sur claude.ai s'ouvre dans la fenêtre de l'application, comme une conversation. Une adresse qui porte autre
// chose que son identifiant (une clé de partage, un ancrage) garde sa forme, comme tout le reste du web.
const PAGE_PUBLIEE = /^https:\/\/claude\.ai\/(?:code\/)?artifacts?\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/i
export const pagePubliee = (adresse: string) => PAGE_PUBLIEE.exec(adresse.trim())?.[1]?.toLowerCase() ?? null
export const dansLApp = (adresse: string) => {
  const id = pagePubliee(adresse)
  return id ? `claude://claude.ai/artifact/${id}` : adresse
}

const FILM = /\.(mp4|webm|mov)(\?|$)/i
export const estFilm = (p: { lien?: string; genreVues?: GenreVues }) => (p.genreVues ? p.genreVues === 'film' : FILM.test(p.lien ?? ''))

// Le nom de chaque vue, dans l'ordre où apercus.mjs les photographie : une page de haut en bas puis sur téléphone, un film
// du début à la fin. Des images fournies à la main, ou d'origine inconnue, ne portent qu'un numéro.
export const nomsVues = (p: { vues?: number; genreVues?: GenreVues }): string[] => {
  const n = p.vues ?? 0
  if (n > 1 && p.genreVues === 'film') return ['Start', 'First third', 'Second third', 'End'].slice(0, n)
  if (n > 1 && p.genreVues === 'page') return ['Top', ...[[], ['Lower down'], ['Middle', 'Bottom']][n - 2]!, 'Phone']
  return Array.from({ length: n }, (_, i) => `View ${i + 1}`)
}

// L'étiquette posée sur une carte : une seule, la plus utile.
export type Etiquette = { texte: string; genre: 'toi' | 'neuf' | 'date' }
export const etiquetteDe = (p: Projet, estNeuf: boolean, maintenant: number): Etiquette | null => {
  const jours = echeanceProche(p, maintenant)
  const quand = jours === null ? '' : direEcheance(p.echeance, maintenant)
  if (attendToi(p)) return { texte: jours !== null && jours <= 2 ? `Your turn · ${quand.toLowerCase()}` : 'Your turn', genre: 'toi' }
  if (estNeuf) return { texte: 'New', genre: 'neuf' }
  return quand ? { texte: quand, genre: 'date' } : null
}

// Une création publiée s'ouvre par sa page en ligne, sinon par son fichier.
export const lienDeCreation = (c: Creation, contexte: Contexte) =>
  contexte.pages.find(p => (p.source ?? '').replace(/\\/g, '/').toLowerCase() === c.fichier.toLowerCase())?.url ?? c.fichier

// Un nom de fichier sorti d'une machine (« hf 20261223 044843 0c3a08ab… ») ne dit rien : sa nature et son heure, si.
const NOM_DE_MACHINE = /\d{8}[\s_-]*\d{6}|[0-9a-f]{8}[\s_-][0-9a-f]{4}|[0-9a-f]{12,}|^(img|image|dsc|vid|video|capture|screenshot|sans titre|untitled)[\s_-]*\d*$/i
export const nomCreation = (c: { nom: string; fichier: string; ts: number }) => {
  if (!NOM_DE_MACHINE.test(c.nom)) return c.nom
  const genre = /\.(mp4|webm|mov)$/i.test(c.fichier) ? 'Video' : /\.html?$/i.test(c.fichier) ? 'Page' : /\.pdf$/i.test(c.fichier) ? 'Document' : 'Image'
  if (!c.ts) return genre
  const d = new Date(c.ts)
  return `${genre} of ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(String(d.getMonth() + 1).padStart(2, '0')) - 1]} ${d.getDate()} at ${heure(c.ts)}`
}

export const ilYa = (ms: number, maintenant: number) => {
  const minutes = Math.max(0, Math.round((maintenant - ms) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const heures = Math.round(minutes / 60)
  if (heures < 24) return `${heures} h ago`
  return `${Math.round(heures / 24)} d ago`
}

export const depuis = (d: { maj?: string }, maintenant: number) => (datee(d) ? ilYa(datee(d), maintenant) : '')

// Le contexte rapporté par bandeau.mjs, relu sans confiance lui aussi.
export const lireContexte = (brut: unknown): Contexte | null => {
  if (!objet(brut) || phrase(brut.id) === '') return null
  return {
    id: phrase(brut.id),
    app: phrase(brut.app) || null,
    titre: phrase(brut.titre),
    front: phrase(brut.front) || null,
    motif: phrase(brut.motif) || null,
    ids: Array.isArray(brut.ids) ? brut.ids.filter((x): x is string => typeof x === 'string') : [],
    pages: liste(brut.pages).map(p => ({
      url: phrase(p.url, 2000),
      titre: phrase(p.titre),
      source: phrase(p.source, 1000) || null,
    })),
    apercus: liste(brut.apercus)
      .map(a => ({
        nom: phrase(a.nom),
        type: phrase(a.type),
        fichier: phrase(a.fichier, 1000),
        ts: estNombre(a.ts) ? a.ts : 0,
        png: phrase(a.png, 1000),
      }))
      .filter(a => a.nom !== '' && a.png !== ''),
  }
}


// --- Ce que toutes les conversations partagent ---

// Une conversation dont le programme s'est fermé ne demande rien : le message de la machine se traduit, et la suite est de la relancer.
export const ARRETEE_SEULE = 'It stopped on its own'
const PROGRAMME_FERME = /exited with code|process exited/i
// Une question se relit plusieurs fois : déjà traduite, elle reste comme elle est.
export const direErreur = (texte: string) =>
  texte.startsWith(ARRETEE_SEULE) ? texte : `${ARRETEE_SEULE}: ${texte === '' || PROGRAMME_FERME.test(texte) ? 'the program closed.' : texte}`

const lireQuestions = (v: unknown): Question[] =>
  liste(v)
    .map(q => ({
      app: phrase(q.app ?? q.id),
      titre: phrase(q.titre),
      projet: phrase(q.projet),
      texte: q.type === 'erreur' ? direErreur(phrase(q.texte ?? q.question, 400)) : enClair(phrase(q.texte ?? q.question, 500)),
      depuis: estNombre(q.depuis) ? q.depuis : 0,
      type: phrase(q.type),
    }))
    .filter(q => estConversation(q.app) && q.texte !== '' && q.type !== 'depot')

const lireSessions = (v: unknown): SessionVue[] =>
  liste(v)
    .filter(s => s.isArchived !== true)
    .map(s => ({
      app: phrase(s.app ?? s.sessionId),
      titre: phrase(s.titre ?? s.title),
      etat: phrase(s.etat ?? s.state),
      tourne: s.tourne === true || s.isRunning === true,
      vu: estNombre(s.vu) ? s.vu : Date.parse(phrase(s.lastActivityAt)) || 0,
      groupe: phrase(s.groupe ?? (objet(s.group) ? s.group.name : '')),
    }))
    .filter(s => estConversation(s.app))

const lireCredit = (v: unknown): Commun['credit'] =>
  objet(v) && estNombre(v.pct) ? { pct: borner(v.pct), remise: phrase(v.remise) } : null

export const lireCommun = (brut: unknown): Commun | null =>
  objet(brut) && estNombre(brut.faitA)
    ? {
        faitA: brut.faitA,
        questions: lireQuestions(brut.questions),
        sessions: lireSessions(brut.sessions),
        credit: lireCredit(brut.credit),
        ...(brut.muet === true ? { muet: true } : {}),
      }
    : null

const jsonDe = (v: unknown): unknown => {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return null
  }
}

// Le crédit de la semaine, tous modèles confondus, dans la réponse de get_usage.
const creditDe = (usage: unknown): Commun['credit'] => {
  const u = jsonDe(usage)
  const semaine = liste(objet(u) ? u.windows : null).find(w => /^weekly · all models$/i.test(phrase(w.label)))
  return semaine && estNombre(semaine.percentUsed) ? { pct: borner(semaine.percentUsed), remise: phrase(semaine.resetsAt) } : null
}

const QUESTIONS_MAX = 200
const SESSIONS_MAX = 150

// Le Fil (questions) et le relevé de l'application (conversations, crédit) réunis. Une source muette garde ce qu'on savait :
// une panne ne doit jamais se lire « rien ne t'attend ».
export const assemblerCommun = (atoi: unknown, releve: unknown, avant: Commun | null, maintenant: number): Commun => {
  const lignes = objet(atoi) && Array.isArray(atoi.lignes) ? lireQuestions(atoi.lignes) : null
  const sessionsLues = objet(releve) ? jsonDe(releve.sessions) : null
  const brutes = Array.isArray(sessionsLues) ? sessionsLues : objet(sessionsLues) ? sessionsLues.sessions : null
  const app = objet(atoi) && objet(atoi.app) ? atoi.app : null
  return {
    faitA: maintenant,
    // Les plus récentes d'abord : chaque conversation n'en garde que celles de son projet.
    questions: (lignes ? lignes.filter(q => maintenant - q.depuis <= SEPT_JOURS).sort((a, b) => b.depuis - a.depuis) : (avant?.questions ?? [])).slice(0, QUESTIONS_MAX),
    sessions: Array.isArray(brutes) ? lireSessions(brutes).slice(0, SESSIONS_MAX) : (avant?.sessions ?? []),
    credit: creditDe(app?.usage) ?? creditDe(objet(releve) ? releve.usage : null) ?? avant?.credit ?? null,
    ...(lignes === null && (avant === null || avant.muet === true) ? { muet: true } : {}),
  }
}

// Une conversation écrit en Markdown, parfois coupé au milieu d'un lien : on ne garde que les mots.
export const enClair = (s: string) =>
  s
    .replace(/!?\[([^\]]*)\]\((?:<[^>]*>|[^()<]|\([^()]*\))*\)?/g, '$1')
    .replace(/^\s*(?:#{1,6}|>|[-*•]|\d+\.)\s+/gm, '')
    .replace(/\*\*|__|`+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

// Ce qu'une conversation laisse à une autre : un texte à relire, et d'où vient la personne, pour l'y ramener. Un jour, pas plus.
export const lireBrouillon = (brut: unknown, maintenant: number): Brouillon | null => {
  if (!objet(brut) || !estNombre(brut.ts) || maintenant - brut.ts > JOUR) return null
  const texte = typeof brut.texte === 'string' && brut.texte.trim() !== '' ? brut.texte.slice(0, 4000) : ''
  const app = objet(brut.de) ? phrase(brut.de.app) : ''
  if (texte === '' && !estConversation(app)) return null
  return {
    texte,
    sujet: phrase(brut.sujet),
    ts: brut.ts,
    ...(objet(brut.de) && estConversation(app) ? { de: { app, titre: phrase(brut.de.titre) } } : {}),
    ...(estNombre(brut.curseur) ? { curseur: Math.max(0, Math.round(brut.curseur)) } : {}),
  }
}

// --- Chercher ---

export const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Chaque mot tapé doit se retrouver dans le nom, la note, la demande ou le dossier.
export const correspond = (a: Avancee, recherche: string) => {
  const mots = sansAccents(recherche).split(/\s+/).filter(Boolean)
  if (mots.length === 0) return true
  const dossier = dossierDe(a.demande.front)
  const texte = sansAccents([a.projet.nom, a.projet.note, a.demande.titre, dossier ? nomDossier(dossier) : ''].join(' '))
  return mots.every(m => texte.includes(m))
}

// --- Le tableau de bord : tout, rangé par dossier ---

// Une demande sans dossier connu se range dans « Autres ».
export const AUTRES = 'autres'
export const familleDe = (d: { front?: string | null }) => dossierDe(d.front) ?? AUTRES
export const famillesDe = (demandes: Demande[]) => [...dossiersDe(demandes, null, Infinity), ...(demandes.some(d => dossierDe(d.front) === null) ? [AUTRES] : [])]
export const familleDuProjet = (a: Avancee) => familleDe({ front: dossierDuProjet(a) })
export const nomFamille = (cle: string) => (cle === AUTRES ? 'Others' : nomDossier(cle))

// Tous les sous-projets, le dernier qui a bougé en tête.
export const tousLesProjets = (demandes: Demande[]): Avancee[] =>
  demandes.flatMap(demande => (demande.projets ?? []).map(projet => ({ demande, projet }))).sort((a, b) => quandProjet(b.projet) - quandProjet(a.projet))

export const correspondDemande = (d: Demande, recherche: string) =>
  correspond({ demande: d, projet: { nom: '', etat: 'a-faire' } }, recherche) || (d.projets ?? []).some(projet => correspond({ demande: d, projet }, recherche))

const minuit = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

// Ce qui a avancé chaque jour, du plus ancien à aujourd'hui.
export const compterJours = (demandes: Demande[], maintenant: number, jours = 7): number[] => {
  const nouvelles = nouvellesDepuis(demandes, minuit(maintenant) - (jours - 1) * JOUR).filter(n => n.genre !== 'bloque')
  return Array.from({ length: jours }, (_, i) => {
    const jour = minuit(minuit(maintenant) - (jours - 1 - i) * JOUR + JOUR / 2)
    return nouvelles.filter(n => minuit(n.quand) === jour).length
  })
}

const SEMAINE = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const direJour = (ms: number, maintenant: number) => {
  const ecart = Math.round((minuit(maintenant) - minuit(ms)) / JOUR)
  if (ecart <= 0) return 'Today'
  if (ecart === 1) return 'Yesterday'
  const d = new Date(ms)
  return `${SEMAINE[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`
}
