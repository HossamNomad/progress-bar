// Le crédit d'une conversation, son rythme, son arrivée, ce qui l'éloigne du but. Des données entrent, des phrases sortent.
import type { Demande } from '../../types'
import { abreger, citer } from './phrases'
import { accorder, estArretee, estFinie, estOuverte, etapeCourante, heure } from './regle'
import type { LigneAToi } from './regle'

const MINUTE = 60_000
const HEURE = 60 * MINUTE
const JOUR = 24 * HEURE

// Un signal dit « attention » ; « hors » veut dire que le travail s'éloigne de son but.
export type EtatDuCap = 'bon' | 'attention' | 'hors'

// --- Le crédit : la part de la semaine prise par chaque conversation, relevée par conso.mjs ---

export type Conso = {
  maj: number
  semaine: number | null // la part de la semaine déjà partie, toutes conversations comprises
  debut: number | null // quand elle a commencé : une remise à zéro peut tomber n'importe quand
  retour: number | null // quand elle repart à zéro
  parPourcent: number | null // la valeur, au tarif public, d'un pour cent de la semaine
  plan: { nom: string; parMois: number } | null
  sessions: Record<string, { usd: number; jour: number[]; titre?: string; app?: string; creations?: number[] }>
  codex: { pourcent: number; retour: number | null } | null
}

const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const objet = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

// Relu sans confiance : une mesure abîmée éteint la jauge, jamais la barre.
export const lireConso = (texte: string): Conso | null => {
  let brut: unknown
  try {
    brut = JSON.parse(texte)
  } catch {
    return null
  }
  const x = objet(brut)
  const maj = nombre(x.maj)
  if (maj === null) return null
  const plan = objet(x.plan)
  const codex = objet(x.codex)
  const parMois = nombre(plan.parMois)
  const pourcent = nombre(codex.pourcent)
  return {
    maj,
    semaine: nombre(x.semaine),
    debut: nombre(x.debut),
    retour: nombre(x.retour),
    parPourcent: nombre(x.parPourcent),
    plan: typeof plan.nom === 'string' && parMois !== null && parMois > 0 ? { nom: plan.nom, parMois } : null,
    sessions: Object.fromEntries(
      Object.entries(objet(x.sessions)).flatMap(([id, v]) => {
        const s = objet(v)
        const usd = nombre(s.usd)
        if (usd === null) return []
        const nombres = (l: unknown) => (Array.isArray(l) ? l.map(j => nombre(j) ?? 0) : [])
        return [
          [
            id,
            {
              usd,
              jour: nombres(s.jour),
              ...(typeof s.titre === 'string' ? { titre: s.titre } : {}),
              ...(typeof s.app === 'string' ? { app: s.app } : {}),
              ...(Array.isArray(s.creations) ? { creations: nombres(s.creations) } : {}),
            },
          ],
        ]
      }),
    ),
    codex: pourcent === null ? null : { pourcent, retour: nombre(codex.retour) },
  }
}

export type Part = { part: number; cout: number | null; usd: number }
const SEMAINES_PAR_MOIS = 52 / 12
// Une mesure d'avant la remise à zéro ne dit plus rien de cette semaine.
export const mesureDe = (conso: Conso | null, maintenant: number) => (conso?.retour != null && conso.retour <= maintenant ? null : conso)

export const partDe = (c: Conso | null, ids: string[]): Part | null => {
  if (!c?.parPourcent) return null
  const usd = ids.reduce((t, id) => t + (c.sessions[id]?.usd ?? 0), 0)
  if (usd <= 0) return null
  const part = usd / c.parPourcent
  return { part, usd, cout: c.plan ? (part / 100) * (c.plan.parMois / SEMAINES_PAR_MOIS) : null }
}

const RECENTES = 3
const PROCHE = 6
// Dans combien d'heures la semaine est vide. Une journée entière donne le vrai rythme, nuit comprise ;
// tout près du bout, ce sont les dernières heures qui disent ce qui arrive.
export const tenue = (c: Conso | null): number | null => {
  const { parPourcent, semaine } = c ?? {}
  if (!c || !parPourcent || semaine == null) return null
  const auRythmeDe = (heures: number) => {
    const usd = Object.values(c.sessions).reduce((t, s) => t + s.jour.slice(-heures).reduce((a, b) => a + b, 0), 0)
    const parHeure = usd / heures / parPourcent
    return parHeure < 0.05 ? null : (100 - semaine) / parHeure
  }
  const vite = auRythmeDe(RECENTES)
  return vite !== null && vite <= PROCHE ? vite : auRythmeDe(24)
}

const virgule = (v: number, chiffres: number) => v.toFixed(chiffres)
export const direPart = (part: number) => (part < 0.1 ? '< 0.1%' : `${virgule(part, part >= 10 ? 0 : 1)}%`)
export const direCout = (cout: number) => (cout < 0.01 ? '< $0.01' : `\$${virgule(cout, cout >= 100 ? 0 : 2)}`)
export const direHeures = (h: number) => (h < 1 ? 'less than an hour' : h < 36 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`)

// --- L'arrivée : au rythme des étapes déjà passées ---

const PAUSE = 2 * HEURE // une nuit ou une attente ne compte pas pour du travail
const LONGTEMPS = 3 * HEURE
const passages = (d: Demande) => {
  const debut = Date.parse(d.depuis ?? '')
  const faites = (d.etapes ?? []).flatMap(e => (e.fait && e.le ? [Date.parse(e.le)] : []))
  return [debut, ...faites].filter(t => Number.isFinite(t)).sort((a, b) => a - b)
}
// Le temps de travail divisé par les étapes passées, l'étape en cours comprise : une étape qui s'allonge repousse l'arrivée.
export const rythme = (d: Demande, maintenant: number): number | null => {
  const t = passages(d)
  if (t.length < 2) return null
  const travail = [...t.slice(1), maintenant].reduce((somme, v, i) => somme + Math.max(0, Math.min(v - t[i]!, PAUSE)), 0)
  return travail / (t.length - 1)
}

const arrondi = (ms: number, pas: number) => Math.round(ms / pas) * pas
const JOURS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const jourDe = (ms: number) => {
  const d = new Date(ms)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / JOUR
}
export const ronde = (s: string) => s
export const direQuand = (ms: number, maintenant: number, estPrevu: boolean): string => {
  const ecart = jourDe(ms) - jourDe(maintenant)
  if (ecart === 0) return `${estPrevu ? 'around ' : ''}${heure(estPrevu ? arrondi(ms, (ms - maintenant > LONGTEMPS ? 30 : 10) * MINUTE) : ms)}`
  const d = new Date(ms)
  if (ecart === 1) return `tomorrow, ${d.getHours()}:00`
  if (ecart === -1) return `yesterday, ${heure(ms)}`
  if (ecart > 1 && ecart < 7) return JOURS[d.getDay()]!
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(String(d.getMonth() + 1).padStart(2, '0')) - 1]} ${d.getDate()}`
}

export type Arrivee = { titre: string; valeur: string; raison: string }
export const arrivee = (d: Demande | null, restantes: number, etape: number, attendReponse: boolean, maintenant: number): Arrivee => {
  if (!d) return { titre: 'Arrival', valeur: 'to be measured', raison: 'Once a step is done, the arrival time works itself out.' }
  if (estFinie(d)) {
    const fini = Date.parse(d.finiLe ?? d.maj ?? '')
    return { titre: 'Arrival', valeur: Number.isFinite(fini) ? direQuand(fini, maintenant, false) : 'done', raison: 'All the steps are done.' }
  }
  if (estArretee(d)) return { titre: 'Arrival', valeur: 'stopped', raison: 'This work is stopped.' }
  if (attendReponse) return { titre: 'Arrival', valeur: 'depends on you', raison: 'What comes next waits for your answer: the clock restarts with it.' }
  const pas = rythme(d, maintenant)
  if (pas === null) return { titre: 'Arrival', valeur: 'to be measured', raison: 'Once a step is done, the arrival time works itself out.' }
  const minimum = Math.max(pas, 5 * MINUTE)
  const reste = minimum * Math.max(0.3, restantes - etape / 100)
  return {
    titre: 'Arrival',
    valeur: direQuand(maintenant + reste, maintenant, true),
    raison: `${accorder(restantes, 'step', 'steps')} to go, at ${direDuree(minimum)} each on average here.`,
  }
}

export const direDuree = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / MINUTE))
  if (minutes < 60) return `${minutes} min`
  const heures = Math.floor(minutes / 60)
  const reste = minutes % 60
  return heures >= 24 ? accorder(Math.round(heures / 24), 'day', 'days') : reste < 5 ? `${heures} h` : `${heures} h ${reste} min`
}

// --- Le cap : ce qui écarte du but, dit franchement, avec quoi faire ---

export type Signal = { etat: Exclude<EtatDuCap, 'bon'>; mot: string; texte: string; geste: 'atoi' | 'recentrer' | 'credit' }
type PourLeCap = { tete: Demande | null; ici: Demande[]; aToi: LigneAToi[]; conso: Conso | null; ids: string[]; maintenant: number }

const OUVERTES_MAX = 3
export const PART_LOURDE = 4 // en pour cent de la semaine, pour une seule conversation
const SEMAINE_SERREE = 70
// L'ambre ne sort que si la semaine risque vraiment de manquer.
export const pesLourd = (part: number, semaine: number | null | undefined) => part >= PART_LOURDE && (semaine ?? 0) >= SEMAINE_SERREE

export const signaux = ({ tete, ici, aToi, conso, ids, maintenant }: PourLeCap): Signal[] => {
  const liste: Signal[] = []
  const presses = aToi.flatMap(l => (l.genre === 'projet' && l.jours !== null && l.jours <= 0 ? [l] : []))
  const ailleurs = presses.find(l => !l.estIci)
  const dIci = presses.find(l => l.estIci)
  if (ailleurs) {
    const { nom } = ailleurs.projet
    liste.push({ etat: 'hors', mot: 'Urgent elsewhere', texte: `${citer(abreger(nom, 60))} ${ailleurs.jours! < 0 ? 'is past its date' : 'is due today'}: this is the way to go.`, geste: 'atoi' })
  }
  if (dIci) {
    liste.push({ etat: 'attention', mot: dIci.jours! < 0 ? 'Late' : 'Due today', texte: `${citer(abreger(dIci.projet.nom, 60))} ${dIci.jours! < 0 ? 'is past its date' : 'plays out today'}, and the rest depends on you.`, geste: 'atoi' })
  }
  if (tete && estOuverte(tete)) {
    const etape = etapeCourante(tete)
    const bouge = Date.parse(tete.maj ?? '')
    const dernier = passages(tete).at(-1)
    const pas = rythme(tete, dernier ?? maintenant)
    if (Number.isFinite(bouge) && maintenant - bouge > JOUR) {
      liste.push({ etat: 'attention', mot: 'Asleep', texte: `Nothing has moved for ${direDuree(maintenant - bouge)}: restart this work, or put it away.`, geste: 'recentrer' })
    } else if (etape && dernier !== undefined && maintenant - dernier > Math.max(LONGTEMPS, 3 * (pas ?? HEURE))) {
      liste.push({ etat: 'attention', mot: 'Long step', texte: `Already ${direDuree(maintenant - dernier)} on ${citer(etape)}: split it in two, or settle what blocks.`, geste: 'recentrer' })
    }
  }
  const ouvertes = ici.filter(estOuverte).length
  if (ouvertes > OUVERTES_MAX) {
    liste.push({ etat: 'attention', mot: 'Scattered', texte: `${ouvertes} jobs open in this conversation: finish one before opening another.`, geste: 'recentrer' })
  }
  const heures = tenue(conso)
  const avantRetour = conso?.retour ? (conso.retour - maintenant) / HEURE : null
  if (conso?.semaine != null && conso.semaine >= SEMAINE_SERREE && heures !== null && avantRetour !== null && heures < avantRetour) {
    liste.push({ etat: 'attention', mot: 'Low credit', texte: `At this pace, your week runs out in ${direHeures(heures)}. It resets ${direQuand(conso.retour!, maintenant, false)}.`, geste: 'credit' })
  }
  const part = partDe(conso, ids)
  if (part && part.part >= PART_LOURDE) {
    liste.push({ etat: 'attention', mot: 'Heavy conversation', texte: `This conversation took ${direPart(part.part)} of your week. A new subject costs much less in a new conversation.`, geste: 'credit' })
  }
  return liste.sort((a, b) => Number(b.etat === 'hors') - Number(a.etat === 'hors'))
}

export const capDe = (liste: Signal[], estArrive: boolean): { titre: string; valeur: string; etat: EtatDuCap } =>
  liste[0] ? { titre: 'Course', valeur: liste[0].mot, etat: liste[0].etat } : { titre: 'Course', valeur: estArrive ? 'Goal reached' : 'On track', etat: 'bon' }

// Le message de recalcul : il s'écrit dans le champ, la personne le relit et l'envoie.
export const phraseRecentrer = (d: Demande | null, liste: Signal[]) => {
  const etape = d ? etapeCourante(d) : undefined
  return [
    `Let's refocus${d ? ` on ${citer(d.titre)}` : ''}.${d?.impact ? ` The goal: ${abreger(d.impact, 160)}` : ''}${etape ? ` We are at the step ${citer(etape)}.` : ''}`,
    ...(liste.length > 0 ? [`What the bar says: ${liste.map(s => s.texte).join(' ')}`] : []),
    'Tell me in three lines what is pulling us away from the goal, the one thing to do now and what we set aside. Then do it to the end. Nothing gets sent, published or paid for without my OK.',
  ].join('\n')
}
