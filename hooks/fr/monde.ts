// Un petit monde pour les essais : un disque en mémoire, une horloge arrêtée, un champ de saisie, et la barre par-dessus.
import { mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

export type Moteur = Parameters<TestBody>[0]
export type Sur = Parameters<TestBody>[1]
export type Surface = 'desktop' | 'terminal' | 'mobile'

export const MAINTENANT = Date.parse('2026-12-24T05:00:00.000Z')
export const BASE = 'C:/Users/test/.claude/progress-bar'

const session = (n: number) => `${String(n).repeat(8)}-2222-4333-8444-555555555555`
export const SESSIONS = { ballon: session(1), vitrine: session(2), forge: session(3), verger: session(4), systeme: session(5), neuve: session(6) }
export const app = (id: string) => `local_${id}`

export const ilYA = (minutes: number) => new Date(MAINTENANT - minutes * 60_000).toISOString()

// « Page* » : une étape faite.
export const etapes = (...noms: string[]) => noms.map(nom => (nom.endsWith('*') ? { nom: nom.slice(0, -1), fait: true, le: ilYA(4000) } : { nom, fait: false }))

// L'ordinateur peut être chargé par d'autres travaux : chaque essai a le temps qu'il lui faut.
export const essai = (nom: string, corps: TestBody) => test(nom, { timeoutMs: 30_000, options: { language: 'Français' } }, corps)

// Chaque image du monde d'essai porte son nom : on sait laquelle est dessinée.
export const marque = (nom: string) => `AAAA${nom}`.padEnd(Math.ceil((nom.length + 4) / 4) * 4, 'A')

const demande = (id: string, titre: string, front: string, qui: string, suite: object) => ({ id, titre, front, session: qui, app: app(qui), statut: 'en cours', maj: ilYA(3000), ...suite })
const projet = (nom: string, etat: string, suite: object = {}) => ({ nom, etat, etatLe: ilYA(3000), maj: ilYA(3000), ...suite })

// Cinq demandes, cinq conversations, quatre projets. Deux sous-projets portent le nom d'un autre projet que leur demande.
export const registre = () => ({
  demandes: [
    demande('vol', 'Site de vols en ballon', 'Démos', SESSIONS.ballon, {
      etapes: etapes('Niche*', 'Page*', 'Revue', 'En ligne'),
      impact: 'Une démo de plus à montrer aux clients.',
      debloque: ['vitrine'],
      projets: [
        projet('Page de vente', 'developpe', { apercu: 'C:/a/ballon.png', vues: 2, genreVues: 'page', lien: 'C:/projet vol/index.html', note: 'Prête à relire.' }),
        projet('Réservation', 'en-cours', { pct: 40, attend: 'toi', note: 'Attend ton accord sur le prix.' }),
        projet('Vieux site', 'deploye', { lien: 'https://exemple.vercel.app' }),
      ],
    }),
    demande('vitrine', 'Vitrine du couvreur', 'demos', SESSIONS.vitrine, { pct: 70, projets: [projet('Vitrine ardoise', 'en-cours', { apercu: 'C:/a/vitrine.png' })] }),
    demande('ventes', 'Pages de vente du voyage', 'verger', SESSIONS.verger, {
      pct: 60,
      projets: [projet('Site de Basil', 'developpe', { apercu: 'C:/a/basil.png', echeance: '2026-12-26' }), projet('Voyage au Maroc', 'en-cours', { apercu: 'C:/a/maroc.png' })],
    }),
    demande('outils', 'Outils maison', 'Système', SESSIONS.systeme, {
      pct: 30,
      projets: [projet('Maison Forge', 'developpe', { apercu: 'C:/a/forge.png' }), projet("Banc d'essai", 'en-cours', { apercu: 'C:/a/banc.png' })],
    }),
    demande('pub', 'Publicité de la semaine', 'forge', SESSIONS.forge, {
      pct: 80,
      projets: [projet('Affiche du vendredi', 'developpe', { apercu: 'C:/a/affiche.png', attend: 'toi', echeance: '2026-12-25' })],
    }),
  ],
})

export const commun = () => ({
  faitA: MAINTENANT - 5000,
  questions: [
    { app: app(SESSIONS.forge), titre: 'Affiches de la semaine', projet: 'Forge', texte: 'Je lance la publicité ce soir ?', depuis: MAINTENANT - 3600_000, type: 'attend' },
    { app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur', projet: 'Démos', texte: 'Je garde la toiture en ardoise ?', depuis: MAINTENANT - 7200_000, type: 'attend' },
  ],
  sessions: [
    { app: app(SESSIONS.forge), titre: 'Affiches de la semaine', etat: 'attend', tourne: false, vu: MAINTENANT - 3600_000, groupe: 'Forge' },
    { app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur', etat: 'travaille', tourne: true, vu: MAINTENANT - 60_000, groupe: 'Démos' },
  ],
  credit: { pct: 41, remise: '2026-12-27T00:00:00.000Z' },
})

export const contexte = (id: string, titre: string, front: string | null) => ({ id, app: app(id), titre, front, motif: null, ids: [id], pages: [], apercus: [] })

// Ce que chaque projet a en propre : ses noms, ses questions, ses images.
export const PROPRE: Record<'demos' | 'verger' | 'forge' | 'systeme', string[]> = {
  demos: ['Site de vols en ballon', 'Vitrine du couvreur', 'Page de vente', 'Vitrine ardoise', 'toiture en ardoise', marque('ballon'), marque('vitrine')],
  verger: ['Pages de vente du voyage', 'Voyage au Maroc', 'Site de Basil', marque('maroc'), marque('basil')],
  forge: ['Publicité de la semaine', 'Affiche du vendredi', 'Affiches de la semaine', 'Je lance la publicité', marque('affiche')],
  systeme: ['Outils maison', "Banc d'essai", 'Maison Forge', marque('banc'), marque('forge')],
}

export type Cas = {
  id?: string
  registre?: unknown
  commun?: unknown
  contexte?: unknown
  neuve?: boolean // aucun message encore
  champ?: string // ce qui est déjà tapé dans le champ
  fichiers?: Record<string, string>
  cwd?: string
  messages?: { role: string; text: string }[] // ce qui s'est déjà dit ici
  modele?: string // ce que répond le petit modèle ; absent, il ne répond pas
  programmes?: (mots: string[]) => string | null // ce qu'écrit un programme lancé ; rien, il échoue
}

// La barre s'ouvre sur « Retour » : les essais de la liste la demandent partout, comme on le ferait dans « Régler ».
export const EN_LISTE = { [`${BASE}/affichages/defaut.json`]: '{"disposition":"liste"}' }

export type Monde = {
  id: string
  cwd: string
  horloge: ReturnType<typeof mock.clock>
  disque: Map<string, { texte: string; version: number }>
  champ: { texte: string; envois: number; frappe?: string; estFerme?: boolean } // frappe : ce qu'il tape juste après une lecture du champ
  fiche: string // plugin.json, tel qu'il est installé
  pannes: Set<string> // les fichiers que le disque refuse de lire
  lances: string[] // les programmes lancés
  releves: string[] // les relevés d'équipes, lancés en fond sans que personne ne clique
  copies: string[]
  ouverts: string[]
  appels: string[]
  modeles: string[] // ce qu'on a demandé au petit modèle
}

export const poser = (monde: Monde, chemin: string, contenu: unknown) => {
  const texte = typeof contenu === 'string' ? contenu : JSON.stringify(contenu)
  monde.disque.set(chemin, { texte, version: (monde.disque.get(chemin)?.version ?? 0) + 1 })
}
export const lu = (monde: Monde, chemin: string) => {
  const fichier = monde.disque.get(chemin)
  return fichier ? (JSON.parse(fichier.texte) as unknown) : undefined
}

const enBarres = (chemin: unknown) => String(chemin).replaceAll('\\', '/')
const IMAGE = /^C:\/a\/([a-z]+)(?:-[a-z0-9]+)?\.(?:png|webp)$/

export const fiche = (version: string) => JSON.stringify({ name: 'progress-bar', version })

export function ouvrirMonde(on: Sur, cas: Cas = {}): Monde {
  const id = cas.id ?? SESSIONS.ballon
  const monde: Monde = {
    id,
    cwd: cas.cwd ?? 'C:/Users/test/Documents/Démos',
    horloge: mock.clock(on, { now: MAINTENANT }),
    disque: new Map(),
    champ: { texte: cas.champ ?? '', envois: 0 },
    fiche: fiche('1.0.0'),
    pannes: new Set(),
    lances: [],
    releves: [],
    copies: [],
    ouverts: [],
    appels: [],
    modeles: [],
  }
  poser(monde, `${BASE}/demandes.json`, cas.registre ?? registre())
  poser(monde, `${BASE}/commun.json`, cas.commun ?? commun())
  if (cas.contexte !== null) poser(monde, `${BASE}/contextes/${id}.json`, cas.contexte ?? contexte(id, 'Site de vols en ballon', 'demos'))
  for (const [chemin, texte] of Object.entries(cas.fichiers ?? {})) poser(monde, chemin, texte)

  const libre = on as unknown as (evenement: string, crochet: (moteur: unknown, e: Record<string, unknown>) => unknown) => void
  const magasin = new Map<string, unknown>([[`vu:${id}`, MAINTENANT - 60_000]])
  const fichierDe = (chemin: unknown) => {
    const trouve = monde.disque.get(enBarres(chemin))
    if (!trouve) throw new Error(`absent : ${String(chemin)}`)
    return trouve
  }
  libre('session.start', (_, e) => ({ cwd: e.cwd }))
  libre('env.get', (_, e) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : undefined }))
  libre('session.info', () => ({ value: { platform: 'windows' } }))
  libre('session.repo', () => ({ value: null }))
  libre('session.root', () => ({ value: monde.cwd }))
  libre('session.surfaces', () => ({ value: ['desktop'] }))
  libre('session.id', () => ({ value: monde.id }))
  libre('session.cwd', () => ({ value: monde.cwd }))
  const deja = cas.messages ?? [{ role: 'user', text: '' }, { role: 'assistant', text: '' }]
  libre('session.messages', () => ({ value: cas.neuve ? [] : deja.map(m => ({ ...m, toolUses: [] })) }))
  libre('model.complete', (_, e) => {
    monde.modeles.push(String(e.prompt))
    return { value: cas.modele === undefined ? { isAnswered: false, reason: 'error', usage: {} } : { isAnswered: true, text: cas.modele, usage: {} } }
  })
  libre('command.register', () => ({ value: { command: 'progress' } }))
  libre('tool.register', () => ({ value: { tool: 'mcp__progress-bar__progress' } }))
  libre('ui.open', (_, e) => {
    monde.ouverts.push(String(e.placement ?? e.id))
    return { value: { isPlaced: true } }
  })
  libre('ui.scroll', () => ({ value: undefined }))
  libre('ui.copy', (_, e) => {
    monde.copies.push(String(e.text))
    return { value: { isCopied: true } }
  })
  libre('mcp.call', (_, e) => {
    monde.appels.push(String(e.tool))
    return { value: { content: [], isError: true } }
  })
  libre('prompt.read', () => {
    const texte = monde.champ.texte
    monde.champ.texte += monde.champ.frappe ?? ''
    monde.champ.frappe = undefined
    return { value: { text: texte, cursor: texte.length } }
  })
  libre('prompt.fill', (_, e) => {
    if (monde.champ.estFerme) return { isFilled: false, refusal: 'no_composer' }
    monde.champ.texte = e.mode === 'append' || e.mode === 'insert' ? monde.champ.texte + String(e.text) : String(e.text)
    return { isFilled: true }
  })
  libre('turn.complete', (_, e) => ({ text: e.answer }))
  libre('prompt.submit', (_, e) => {
    monde.champ.envois += 1
    return { text: e.text }
  })
  libre('store.get', (_, e) => ({ value: magasin.get(String(e.key)) }))
  libre('store.set', (_, e) => {
    magasin.set(String(e.key), e.value)
    return { value: undefined }
  })
  libre('store.delete', (_, e) => {
    magasin.delete(String(e.key))
    return { value: undefined }
  })
  libre('process.run', (_, e) => {
    const mots = e.argv as string[]
    ;(mots.some(m => enBarres(m).endsWith('/equipe.mjs')) ? monde.releves : monde.lances).push(mots.join(' '))
    const dit = cas.programmes?.(mots) ?? null
    return { value: { exitCode: dit === null ? 1 : 0, stdout: dit ?? '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  libre('http.fetch', () => ({ value: { status: 500, ok: false, headers: {}, text: '' } }))
  libre('fs.stat', (_, e) => {
    const { texte, version } = fichierDe(e.path)
    return { value: { kind: 'file', size: texte.length, mtimeMs: MAINTENANT - 60_000 + version } }
  })
  libre('fs.read', (_, e) => {
    if (monde.pannes.has(enBarres(e.path))) throw new Error(`illisible : ${String(e.path)}`)
    if (enBarres(e.path).endsWith('/.claude-plugin/plugin.json')) return { value: monde.fiche }
    const image = IMAGE.exec(enBarres(e.path))
    return { value: image ? { base64: marque(image[1] ?? '') } : fichierDe(e.path).texte }
  })
  libre('fs.write', (_, e) => {
    poser(monde, enBarres(e.path), String(e.text ?? ''))
    return { value: undefined }
  })
  libre('fs.rename', (_, e) => {
    poser(monde, enBarres(e.to), fichierDe(e.from).texte)
    monde.disque.delete(enBarres(e.from))
    return { value: undefined }
  })
  libre('fs.remove', (_, e) => {
    fichierDe(e.path)
    monde.disque.delete(enBarres(e.path))
    return { value: undefined }
  })
  return monde
}

// Ce qu'un essai fait d'un dessin monté : le relire, y chercher, y appuyer.
export type Dessin = {
  drawn: () => Promise<unknown>
  redraw: (props: object) => Promise<unknown>
  find: (query: { key?: string; type?: string; text?: string }) => Promise<{ text?: string; props?: Record<string, unknown> } | undefined>
  press: (cible: { key: string }) => Promise<unknown>
  input: (cible: { key: string; text: string }) => Promise<unknown>
  select: (cible: { key: string; value: string }) => Promise<unknown>
  resize: (taille: { columns: number; rows: number; in: string }) => Promise<unknown>
  advance: (ms: number) => Promise<unknown>
  unmount: () => Promise<unknown>
}
export type Monte = { dessin: Dessin; props: object; monde: Monde }

export async function redessine({ dessin, props, monde }: Monte) {
  await monde.horloge.settle()
  await dessin.redraw(props)
  await monde.horloge.settle()
  await dessin.redraw(props)
}

export async function monterBarre($: Moteur, monde: Monde, colonnes = 85, surface: Surface = 'desktop'): Promise<Monte> {
  await $.session.start({ cwd: monde.cwd, surface, isInteractive: true } as never)
  const props = { hasSurvey: false, isFocused: false, isWorking: false, maxRows: 12, bodyColumns: colonnes, scroll: { offset: 0, bodyRows: 12 }, view: {} }
  const dessin = (await $.ui.mount({ plugin: 'progress-bar', component: 'AbovePrompt', surface, props } as never)) as unknown as Dessin
  const monte = { dessin, props, monde }
  await redessine(monte)
  return monte
}

export async function monterPoste($: Moteur, monde: Monde, placement: 'dock' | 'full' | 'widget' = 'dock', surface: Surface = 'desktop'): Promise<Monte> {
  await $.session.start({ cwd: monde.cwd, surface, isInteractive: true } as never)
  const colonnes = { dock: 53, full: 150, widget: 34 }[placement]
  const props = { title: 'Tableau de bord', isFocused: false, bodyColumns: colonnes, placement, scroll: { offset: 0, bodyRows: 40 }, view: {} }
  const dessin = (await $.ui.mount({ plugin: 'progress-bar', component: 'Pane', requestId: 'progress', surface, props } as never)) as unknown as Dessin
  const monte = { dessin, props, monde }
  await redessine(monte)
  return monte
}

export async function commander($: Moteur, args: string) {
  return (await $.command.run({ command: 'progress', args, origin: { kind: 'composer' }, presentation: 'interactive' } as never)) as { text?: string }
}

// Un appui, laissé à distance du précédent : deux appuis trop proches n'en font qu'un.
export async function appuyer(monte: Monte, cle: string) {
  await monte.monde.horloge.advance(700)
  await monte.dessin.press({ key: cle })
  await redessine(monte)
}

// La conversation elle-même : Claude au travail, une demande tapée ici, une réponse rendue.
export const enTravail = (monte: Monte): Monte => ({ ...monte, props: { ...monte.props, isWorking: true } })
export const demander = ($: Moteur, text: string) => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)
export const finir = ($: Moteur, answer: string, reason = 'answer') => $.turn.complete({ answer, durationMs: 60_000, isAborted: reason === 'aborted', turnId: 't1', reason } as never)

// Le dessin entier, en texte. Un crochet qui échoue rend l'élément du moteur : l'essai doit alors tomber.
export async function vu({ dessin }: Monte) {
  const texte = JSON.stringify(await dessin.drawn()).replaceAll('\u00a0', ' ')
  if (texte.includes('"type":"engine"')) throw new Error(`la barre n'a rien dessiné : ${texte.slice(0, 200)}`)
  return texte
}

// Le nombre de lignes laissées à un texte dessiné : 1 s'il se coupe au bout de la première, null s'il n'est pas là.
export async function lignesPermises({ dessin }: Monte, debut: string, sous?: string): Promise<number | null> {
  const mots = (n: unknown): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(mots).join('') : n && typeof n === 'object' ? mots((n as { children?: unknown }).children) : '')
  const chercher = (n: unknown): number | null => {
    if (Array.isArray(n)) return n.reduce<number | null>((trouve, x) => trouve ?? chercher(x), null)
    if (!n || typeof n !== 'object') return null
    const { type, props, children } = n as { type?: string; props?: Record<string, unknown>; children?: unknown }
    if (type === 'Text' && mots(children).replaceAll('\u00a0', ' ').startsWith(debut)) return Number(props?.maxLines ?? 1)
    return chercher(children)
  }
  const arbre = await dessin.drawn()
  return chercher(sous ? trouver(arbre, sous) : arbre)
}

export async function existe({ dessin }: Monte, cle: string) {
  return (await dessin.find({ key: cle })) !== undefined
}

// Ce qu'on lit d'un coup d'œil : les textes, dans l'ordre, un bouton par son étiquette. Sans l'en-tête, ni ce qui n'apparaît qu'au survol.
const lignesDe = (n: unknown): string[] => {
  if (typeof n === 'string') return n.trim() ? [n.replaceAll('\u00a0', ' ')] : []
  if (!estNoeud(n)) return Array.isArray(n) ? n.flatMap(lignesDe) : []
  if (cleDe(n) === 'entete' || !seMontre(n)) return []
  if (n.type === 'Button') return [String(n.props?.label)]
  if (n.type === 'Text') return [enfantsDe(n).flatMap(lignesDe).join('')].filter(Boolean)
  return enfantsDe(n).flatMap(lignesDe)
}
const trouver = (n: unknown, cle: string): Noeud | null => {
  for (const x of enNoeuds(n).filter(estNoeud)) {
    const la = cleDe(x) === cle ? x : trouver(x.children, cle)
    if (la) return la
  }
  return null
}

// Tout le bandeau, ou seulement ce qui se trouve sous cette clé.
export async function aLEcran({ dessin }: Monte, cle?: string): Promise<string[]> {
  const arbre = await dessin.drawn()
  return enNoeuds(cle ? trouver(arbre, cle) : arbre).flatMap(lignesDe)
}

// Les images qui se voient sans passer la souris.
export async function imagesALEcran({ dessin }: Monte): Promise<string> {
  const images = (n: unknown): string[] => {
    if (!estNoeud(n)) return Array.isArray(n) ? n.flatMap(images) : []
    if (!seMontre(n)) return []
    return n.type === 'Svg' ? [String(n.props?.source ?? '')] : enfantsDe(n).flatMap(images)
  }
  return enNoeuds(await dessin.drawn()).flatMap(images).join('\n')
}

// La fiche qui s'ouvre quand la souris passe sur cette clé.
export async function auSurvol({ dessin }: Monte, cle: string): Promise<string[]> {
  const la = trouver(await dessin.drawn(), cle)
  return la ? enfantsDe(la).filter(x => estNoeud(x) && x.props?.position === 'absolute').flatMap(x => enfantsDe(x as Noeud).flatMap(lignesDe)) : []
}

// Ce qui, dans ce dessin, appartient à un autre projet.
export const intrus = (texte: string, ici: keyof typeof PROPRE) =>
  (Object.keys(PROPRE) as (keyof typeof PROPRE)[]).filter(cle => cle !== ici).flatMap(cle => PROPRE[cle].filter(nom => texte.includes(nom)))

// --- Les boutons, tels que l'app les redessine ---

type Noeud = { type?: string; props?: Record<string, unknown>; children?: unknown }
const enNoeuds = (n: unknown): unknown[] => (Array.isArray(n) ? n.flatMap(enNoeuds) : n === null || n === undefined || typeof n === 'boolean' ? [] : [n])
const estNoeud = (n: unknown): n is Noeud => typeof n === 'object' && n !== null
const enfantsDe = (n: Noeud) => enNoeuds(n.children)
const cleDe = (n: Noeud) => String(n.props?.key ?? (n as { key?: string }).key ?? '')
const PEINTS = new Set(['Button', 'Input', 'Select', 'Svg', 'Image', 'Client', 'Code'])

// Dans un bouton, l'app écarte une boîte posée en absolu, défilante, floutée ou montrée au survol.
const estRefusee = ({ type, props = {} }: Noeud) =>
  type === 'Box' && (props.position === 'absolute' || props.overflowX === 'scroll' || props.blur !== undefined || (props.hover as { display?: string } | undefined)?.display !== undefined)

// Un bouton dont rien n'est peint reçoit son étiquette, écrite par-dessus : un fond, une bordure, une image ou un texte l'évitent.
const estPeint = (n: unknown): boolean => {
  if (!estNoeud(n)) return String(n).trim() !== ''
  const { type = '', props = {} } = n
  const aUnFond = typeof props.backgroundColor === 'string' || (type === 'Box' ? Boolean(props.borderStyle) : props.inverse === true)
  return PEINTS.has(type) || aUnFond || enfantsDe(n).some(estPeint)
}

const estCarte = (bouton: Noeud) => enfantsDe(bouton).some(x => estNoeud(x) && ['Box', 'Image', 'Svg'].includes(x.type ?? ''))
const contient = (n: unknown, test: (x: Noeud) => boolean): boolean => estNoeud(n) && (test(n) || enfantsDe(n).some(x => contient(x, test)))
const estColonne = (n: unknown): n is Noeud => estNoeud(n) && n.type === 'Box' && n.props?.flexDirection === 'column'
const seMontre = (n: unknown) => !estNoeud(n) || (n.props?.display !== 'none' && n.props?.position !== 'absolute')
const aChampOuBouton = (n: unknown): boolean =>
  estNoeud(n) && (n.type === 'Box' ? enfantsDe(n).some(x => seMontre(x) && aChampOuBouton(x)) : n.type === 'Input' || n.type === 'Select' || (n.type === 'Button' && n.props?.plain !== true))

// Ce que l'app dessinerait mal : un bouton-carte vide ou amputé, un bouton simple écrasé à la hauteur d'une ligne.
export const boutonsMalDessines = (arbre: unknown): string[] => {
  const defauts: string[] = []
  const parcourir = (n: unknown, ecrase: string) => {
    if (!estNoeud(n)) return
    const { type, props = {} } = n
    const siens = enfantsDe(n)
    if (type === 'Button') {
      const nom = cleDe(n) || String(props.label)
      if (!estCarte(n)) return void (ecrase && defauts.push(`${nom} : écrasé (${ecrase})`))
      if (!siens.some(estPeint)) defauts.push(`${nom} : rien n'y est peint`)
      if (siens.some(x => contient(x, estRefusee))) defauts.push(`${nom} : une boîte refusée`)
      return
    }
    // Dans l'en-tête, haut d'une ligne et demie, un bouton d'une ligne est voulu.
    if (cleDe(n) === 'entete') return
    const colonnes = props.flexDirection === 'column' ? [] : siens.filter(estColonne)
    const avecPlein = colonnes.filter(aChampOuBouton)
    const cause = type !== 'Box' ? '' : typeof props.height === 'number' ? 'hauteur fixe' : props.overflowX === 'scroll' ? 'défilement' : avecPlein.length > 0 && avecPlein.length < colonnes.length ? 'colonnes inégales' : ''
    for (const x of siens) parcourir(x, ecrase || cause)
  }
  for (const n of enNoeuds(arbre)) parcourir(n, '')
  // Deux boutons de même clé : l'app ne sait plus lequel répond.
  const cles = new Map<string, number>()
  const compter = (n: unknown) => {
    if (!estNoeud(n)) return
    const cle = n.type === 'Button' || n.type === 'Link' ? cleDe(n) : ''
    if (cle) cles.set(cle, (cles.get(cle) ?? 0) + 1)
    enfantsDe(n).forEach(compter)
  }
  enNoeuds(arbre).forEach(compter)
  for (const [cle, fois] of cles) if (fois > 1) defauts.push(`${cle} : ${fois} boutons de même clé`)
  return defauts
}
