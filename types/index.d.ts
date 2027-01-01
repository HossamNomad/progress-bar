export type Attente = {
  id: string
  chantier: string
  texte: string
  lien?: string
  depuis: string
}

export type SessionLigne = {
  id: string
  titre: string
  groupe: string
  enCours: boolean
  activiteMs: number
  rapport: string
}

export type DepotLigne = {
  nom: string
  enAvance: number
  nonCommites: number
  erreur?: string
}

export type Releve = {
  attentes: Attente[]
  demandes: Demande[]
  fronts: FrontLigne[]
  sessions: SessionLigne[]
  depots: DepotLigne[]
  erreurSessions?: string
  faitA: number
}

export type Etape = { nom: string; fait: boolean; pct?: number; le?: string }

export type EtatProjet = 'a-faire' | 'en-cours' | 'developpe' | 'deploye' | 'fait' | 'bloque' | 'refuse'

// De qui dépend la suite : de la personne, de Claude, d'un tiers, ou de personne.
export type Attendu = 'toi' | 'claude' | 'tiers' | 'rien'

// Ce qui a été photographié : une page (de haut en bas, puis sur téléphone), un film (du début à la fin), des images.
export type GenreVues = 'page' | 'film' | 'images'

// Une version passée d'un livrable : ce qu'il montrait et où il vivait, jusqu'à la date « le ».
export type Version = { le: string; etat: EtatProjet; lien?: string; apercu?: string; note?: string }

// Une piste qu'un modèle propose pour la suite, que la personne prend ou écarte.
export type Idee = {
  titre: string
  le?: string
  pourquoi?: string
  effort?: 'petit' | 'moyen' | 'grand'
  par?: 'claude' | 'codex'
  geste?: string // la phrase prête à envoyer pour la prendre
  statut?: 'prise' | 'ecartee'
}

// Ce que vaut un livrable : une note sur dix, qui l'a donnée, et ce qui le rendrait meilleur.
export type Avis = { note: number; par: string; le?: string; mieux?: string[] }

// Un livrable dont la personne ne veut plus : quand, pourquoi, et où il en était, pour pouvoir le reprendre.
export type Refus = { le: string; raison?: string; avant: EtatProjet }

// La discussion où une demande a été dite, quand ce n'est pas celle qui la porte.
export type Origine = { app: string; titre?: string }

// Un sous-projet d'une demande : ce qui se développe et se met en ligne séparément.
export type Projet = {
  nom: string
  etat: EtatProjet
  avant?: EtatProjet // le jalon atteint avant d'être bloqué
  de?: EtatProjet // l'état d'où il vient, au dernier changement
  etatLe?: string // quand il a changé d'état
  pct?: number
  etapes?: Etape[]
  lien?: string
  apercu?: string
  vues?: number // grandes vues rangées à côté de l'aperçu, de 0 à 4
  genreVues?: GenreVues
  note?: string
  attend?: Attendu
  echeance?: string // AAAA-MM-JJ
  suite?: string // la phrase prête à envoyer ; « ▮ » marque ce que la personne complète
  versions?: Version[] // de la plus ancienne à la plus récente, sans celle d'aujourd'hui
  avis?: Avis
  refus?: Refus // présent tant que l'état est « refuse »
  maj?: string
}

export type Demande = {
  id: string
  titre: string
  session: string | null
  front: string | null
  lien?: string | null
  etapes?: Etape[]
  projets?: Projet[]
  apercu?: string
  vues?: number
  genreVues?: GenreVues
  pct?: number
  statut: 'en cours' | 'fini' | string
  note?: string
  attend?: Attendu
  echeance?: string
  suite?: string
  app?: string // la conversation de l'application, « local_… »
  impact?: string // ce que la finir change pour son projet, en une phrase
  debloque?: string[] // les demandes qui l'attendent pour avancer
  depuis?: string // quand elle a été demandée
  finiLe?: string
  idees?: Idee[]
  lies?: string[] // les demandes d'autres discussions que la personne a reliées à celle-ci
  nonLies?: string[] // celles qu'elle a écartées : on ne les propose plus
  origine?: Origine
  maj?: string
}

export type FrontLigne = {
  front: string
  faits: number
  restent: number
  bloques: number
  prochain: string
}

export type PagePubliee = { url: string; titre: string; source: string | null }

export type Creation = { nom: string; type: string; fichier: string; ts: number; png: string }

// Ce que bandeau.mjs rapporte sur une conversation.
export type Contexte = {
  id: string
  app: string | null
  titre: string
  front: string | null
  motif: string | null
  ids: string[]
  pages: PagePubliee[]
  apercus: Creation[]
}

export type EtatEtape = 'fait' | 'en-cours' | 'a-faire'

// La liste de tâches que la conversation tient elle-même à jour.
export type PlanVu = { etapes: { nom: string; etat: EtatEtape }[] }

// --- Ce que toutes les conversations partagent (commun.json) ---

// Une question posée à la personne dans une autre conversation, mot pour mot.
export type Question = { app: string; titre: string; projet: string; texte: string; depuis: number; type: string }

export type SessionVue = { app: string; titre: string; etat: string; tourne: boolean; vu: number; groupe: string }

export type Commun = {
  faitA: number
  questions: Question[]
  sessions: SessionVue[]
  credit: { pct: number; remise: string } | null
  muet?: boolean // les questions n'ont encore jamais été lues : une liste vide n'est pas une bonne nouvelle
}

// Une conversation de l'application, et celle d'où elle est née (familles.json).
export type Rameau = { app: string; titre: string; parent: string | null; rapport: string; vu: number; estArchivee: boolean }

// --- Les agents qu'une discussion a lancés, relevés par equipe.mjs ---

export type EtatAgent = 'encours' | 'fini' | 'echec' | 'arrete'
export type ActionDite = { quand: number; texte: string; fois?: number }
export type VueDAgent = { png: string; nom: string; fichier: string | null; quand: number | null }
export type AgentVu = {
  id: string
  nom: string
  genre: string | null
  phase: string | null
  parent: string | null
  etat: EtatAgent
  debut: number
  fin: number | null
  touche: number // la dernière fois qu'il a écrit
  mission: string | null
  actions: number
  dernieres: ActionDite[] // la plus récente en dernier
  obtenu: string | null
  note: string | null
  raison: string | null // pourquoi il s'est arrêté ou a échoué, en trois mots
  fichiers: string[]
  vues: VueDAgent[]
  modele: string | null
  jetons: number | null
  complet: boolean // faux : son journal n'a pas encore été lu jusqu'au bout
}
export type PhaseVue = { nom: string; detail: string | null }
export type Equipe = {
  id: string
  genre: 'envoi' | 'etapes'
  titre: string | null
  phases: PhaseVue[]
  etat: 'encours' | 'fini' | 'partiel' | 'arrete'
  debut: number
  fin: number | null
  agents: AgentVu[]
}
export type Equipes = { maj: number; dossiers: Record<string, string>; suite: boolean; plusAnciennes: number; equipes: Equipe[] }

// --- Ce que la personne règle dans la barre ---

// Ce dont elle parle : cette conversation, elle et son projet, ou tous ses projets.
export type Portee = 'conversation' | 'projet' | 'tous'

// Combien elle en dit : une ligne, l'essentiel, le tableau, ou toute la discussion en détail.
export type Niveau = 'ligne' | 'essentiel' | 'tout' | 'detail'

export type Bloc = 'etapes' | 'images' | 'impact' | 'demandes' | 'atoi'

// Comment elle le montre : le tableau, une liste à cocher, des colonnes par état, les créations en grand, les discussions liées,
// les agents lancés.
// « parcours » est une ancienne vue, qui se lit comme le tableau.
export type Disposition = 'retour' | 'parcours' | 'carte' | 'galerie' | 'liste' | 'kanban' | 'equipe'

// Le haut de la barre laisse voir la conversation qui passe derrière, ou non.
export type Fond = 'transparent' | 'plein'

// Un réglage, pour une conversation ou pour toutes. Ce qui manque garde le réglage du dessus.
export type Affichage = {
  portee?: Portee
  niveau?: Niveau
  disposition?: Disposition
  fond?: Fond
  noms?: boolean // la conversation prend le nom de ce qui s'y fait
  blocs?: Partial<Record<Bloc, boolean>>
  dossier?: string // le projet de cette conversation, quand il l'a choisi lui-même
  demande?: string // le travail qu'il veut suivre ici
}

// Une phrase préparée depuis une autre conversation : elle attend dans le champ de celle-ci.
export type Brouillon = { texte: string; curseur?: number; sujet: string; ts: number; de?: { app: string; titre: string } }
