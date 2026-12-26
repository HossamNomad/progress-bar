// « Crédit » : ce qui est parti de la semaine, ce que cette discussion y a pris, et jusqu'à quand ça tient.
// Un chiffre qui manque se dit simplement : jamais un « 0 % » inventé.
// Structure relevée sur Railway et Bonsai : une ligne par compteur, une barre fine, le nombre à droite.
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { GRIS, LARGEUR_FICHE, PISTE, ROUGE, SANS_BORD, VERT, avecFiche, bouton, dire, enLignes, souple } from './briques'
import type { Outils } from './briques'
import { nomNet } from './familles'
import { reponseA } from './blocs'
import { quand } from './fiches'
import { direCout, direDuree, direPart, direQuand, mesureDe, partDe, ronde, tenue } from './gps'
import type { Conso } from './gps'
import { partHiggsfield } from './higgsfield'
import type { Higgsfield } from './higgsfield'
import { EN_GESTE, corps, enColonnes, feuille, fort, large, legende, ligneDite, pile, rang, rangGestes } from './lignes'
import { AIR, entetePanneau, jusque, tenir } from './panneaux'
import { abreger, citer } from './phrases'
import { accorder, etapeCourante, heure, miennes } from './regle'
import { estEtroit } from './tableau'

const HEURE = 3_600_000
const JOUR = 24 * HEURE
const SEMAINE_SERREE = 70 // au-delà, un rythme trop vif devient une alerte
const SANS_RISQUE = "Rien ne part, rien n'est publié et rien n'est payé sans mon accord."

// --- Les dates, dites comme on parle ---

const repart = (ms: number, maintenant: number) => {
  const q = ronde(direQuand(ms, maintenant, false))
  if (/^\d/.test(q)) return `à ${q}`
  if (q.startsWith('demain')) return `demain à ${ronde(heure(ms))}`
  return q.startsWith('le ') ? q : `${q} à ${ronde(heure(ms))}`
}

// D'un seul tenant : « 13 h » ne passe pas seul à la ligne.
const vers = (ms: number, maintenant: number) => {
  const q = ronde(direQuand(ms, maintenant, true))
  return (q.startsWith('demain') ? `demain vers ${new Date(ms).getHours()} h` : q).replace(/ /g, '\u00a0')
}
const debutDe = (c: Conso) => c.debut ?? (c.retour === null ? null : c.retour - 7 * JOUR)

// --- La projection : elle dit toujours sur quoi elle s'appuie ---

// « tient » : la part du temps restant que la semaine peut tenir ; null quand rien ne se calcule.
export type Prevision = { phrase: string; suite: string; tient: number | null; fin: string; estAlerte: boolean }
export const prevoir = (conso: Conso | null, maintenant: number): Prevision => {
  const calme = { tient: null, fin: '', estAlerte: false }
  if (conso?.semaine == null) return { ...calme, phrase: "Ta semaine n'est pas encore mesurée.", suite: 'La barre la relève toute seule, toutes les cinq minutes.' }
  const { semaine, retour } = conso
  const quand = retour === null ? '' : repart(retour, maintenant)
  if (semaine >= 100) return { phrase: 'Ta semaine est vide.', suite: quand ? `Elle repart ${quand}.` : '', tient: 0, fin: quand ? `repart ${quand}` : '', estAlerte: true }
  const heures = tenue(conso)
  if (heures === null || retour === null) return { phrase: 'Rythme très calme en ce moment.', suite: quand ? `Il te reste ${Math.round(100 - semaine)} %, et ta semaine repart ${quand}.` : `Il te reste ${Math.round(100 - semaine)} %.`, tient: quand ? 1 : null, fin: quand ? `repart ${quand}` : '', estAlerte: false }
  const avantRetour = Math.max(0.1, (retour - maintenant) / HEURE)
  const fin = `repart ${quand}`
  if (heures >= avantRetour) {
    const avance = Math.round((100 - semaine) * (1 - avantRetour / heures))
    return { phrase: "À ce rythme, tu tiens jusqu'à la remise à zéro.", suite: `Elle arrive ${quand}${avance >= 1 ? `, avec encore ${avance} % d'avance` : ', tout juste'}.`, tient: 1, fin, estAlerte: false }
  }
  const vide = maintenant + heures * HEURE
  const debut = debutDe(conso)
  const estNeuve = debut !== null && maintenant > debut && maintenant - debut < JOUR
  return {
    phrase: `À ce rythme, ta semaine est vide ${vers(vide, maintenant)}.`,
    suite: estNeuve ? `${Math.round(semaine)} % partis en ${direDuree(maintenant - debut)}, tout compris.` : `Elle repart ${quand} : il manque ${direDuree(retour - vide)}.`,
    tient: heures / avantRetour,
    fin,
    estAlerte: semaine >= SEMAINE_SERREE,
  }
}

// --- Ce que les deux gestes écrivent ---

export const texteRepartir = (e: EtatBandeau) => {
  const d = e.vue.tete
  const etape = d ? etapeCourante(d) : undefined
  return [
    `Je reprends ${citer(d?.titre ?? (e.vue.titre || 'ce travail'))} dans une conversation neuve, pour repartir léger.`,
    ...(d?.impact ? [`Le but : ${abreger(d.impact, 200)}`] : []),
    ...(etape ? [`On en est à l'étape ${citer(etape)}.`] : []),
    ...(d?.note ? [`Dernière note : ${citer(abreger(d.note))}`] : []),
    `Lis d'abord la mémoire du projet et le suivi de cette demande${d ? ` (${d.id})` : ''}, sans relire toute l'ancienne conversation. Dis-moi en trois lignes où on en est et la prochaine chose à faire, puis fais-la jusqu'au bout. ${SANS_RISQUE}`,
  ].join('\n')
}
export const texteCodex = (e: EtatBandeau) => {
  const d = e.vue.tete
  const etape = d ? etapeCourante(d) : e.vue.plan?.courante
  return `Pour ménager ma semaine Claude, confie à Codex ${etape ? `l'étape ${citer(etape)}` : 'la suite'} de ${citer(d?.titre ?? (e.vue.titre || 'ce travail'))}. Donne-lui un dossier court : le but, les fichiers à lire, la preuve attendue. Relis toi-même son résultat, corrige ce qui cloche, puis montre-le-moi ici. ${SANS_RISQUE}`
}

// --- Les compteurs : ce qui est parti, et sur quoi ---

type Mesure = { pct: number; couleur: string; repere: number | null } // repère : où en serait un rythme régulier
type Compteur = {
  cle: string
  nom: string
  precision: JSX.Element
  mesure: Mesure | null // jamais mesuré : ni barre ni chiffre
  chiffre: string
  fiche: (() => JSX.Element) | null
}

const PLUS_LOURDES = 4
const DEPENSES_DITES = 5
const PAS_MESURE = 'Pas encore mesuré'
const VIENT_DE_REPARTIR = 'Vient de repartir'

const enBref = (ms: number, maintenant: number) => repart(ms, maintenant).replace(/(\S) à /, '$1 ')
const milliers = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u202f')
const mesureLe = (o: Outils, ms: number) => reponseA(o, 'Mesuré', corps(o, repart(ms, o.maintenant)))

// Est-ce que ça tient ? En trois mots, avec la couleur de la réponse ; rien quand rien ne se calcule.
const tientOuVide = (c: Conso, maintenant: number): { ton: 'bien' | 'mal'; mot: string } | null => {
  if (c.semaine !== null && c.semaine >= 100) return { ton: 'mal', mot: 'Vide' }
  const { tient } = prevoir(c, maintenant)
  if (tient === null || c.retour === null) return null
  if (tient >= 1) return { ton: 'bien', mot: `Tient ${jusque(enBref(c.retour, maintenant))}` }
  return { ton: 'mal', mot: `Vide ${vers(maintenant + tient * (c.retour - maintenant), maintenant)}` }
}

const repereDe = (c: Conso, maintenant: number) => {
  const debut = debutDe(c)
  if (debut === null || c.retour === null || c.retour <= debut) return null
  return Math.min(99, Math.max(1, ((maintenant - debut) / (c.retour - debut)) * 100))
}

const discussion = (o: Outils, e: EtatBandeau, conso: Conso | null, manque: string): Compteur => {
  const part = partDe(conso, e.ids)
  const vide = { cle: 'discussion', nom: 'Cette discussion', mesure: null, chiffre: '', fiche: null }
  if (!conso || !part) return { ...vide, precision: legende(o, manque) }
  const debut = debutDe(conso)
  const aUnJour = debut === null || o.maintenant - debut >= JOUR // plus jeune, ses dernières 24 h débordent sur la semaine d'avant
  const depuisHier = e.ids.reduce((t, id) => t + (conso.sessions[id]?.jour ?? []).reduce((a, b) => a + b, 0), 0) / (conso.parPourcent || 1)
  return {
    ...vide,
    precision: legende(o, part.cout === null ? 'Part de ta semaine' : `≈ ${direCout(part.cout)}`),
    mesure: { pct: part.part, couleur: GRIS, repere: null },
    chiffre: direPart(part.part),
    fiche: () =>
      feuille(o, 'Cette discussion', `${direPart(part.part)} de ta semaine Claude`, [
        part.cout === null ? null : reponseA(o, 'Coût', corps(o, `≈ ${direCout(part.cout)} de ton abonnement`)),
        aUnJour ? reponseA(o, 'En 24 h', corps(o, depuisHier > 0 ? direPart(depuisHier) : 'Rien')) : null,
        mesureLe(o, conso.maj),
      ]),
  }
}

// Les plus lourdes d'abord. Hors de la portée réglée, une discussion se compte sans se nommer : la barre d'un projet ne raconte pas les autres.
const lesPlusLourdes = (o: Outils, { ids, vue, reglages: { portee } }: EtatBandeau, conso: Conso) => {
  const partDes = (liste: string[]) => partDe(conso, liste)?.part ?? 0
  const seNomme = (id: string) => portee === 'tous' || (portee === 'projet' && miennes(vue.ouvertes, [id]).length > 0)
  const toutes = Object.keys(conso.sessions)
  const autres = toutes.filter(id => !ids.includes(id) && seNomme(id)).map(id => ({ nom: nomNet(conso.sessions[id]?.titre ?? '') || 'Sans titre', part: partDes([id]) }))
  const dites = [{ nom: 'Cette discussion', part: partDes(ids) }, ...autres].sort((a, b) => b.part - a.part).slice(0, PLUS_LOURDES)
  const reste = { nom: 'Toutes les autres', part: dites.reduce((t, x) => t - x.part, partDes(toutes)) }
  return [...dites, reste].filter(x => x.part >= 0.05).map(x => ligneDite(o, { icone: 'discussions', texte: x.nom, droite: direPart(x.part) }))
}

const semaine = (o: Outils, e: EtatBandeau, conso: Conso | null, manque: string): Compteur => {
  const vide = { cle: 'semaine', nom: 'Ta semaine Claude', mesure: null, chiffre: '', fiche: null }
  if (conso?.semaine == null) return { ...vide, precision: legende(o, manque) }
  const etat = tientOuVide(conso, o.maintenant)
  const repere = repereDe(conso, o.maintenant)
  const reprise = conso.retour !== null && etat?.ton !== 'bien' ? `Repart ${enBref(conso.retour, o.maintenant)}` : ''
  const dit = prevoir(conso, o.maintenant)
  return {
    ...vide,
    precision: rang(o, [etat && legende(o, etat.mot, etat.ton), reprise && legende(o, etat ? `· ${reprise.toLowerCase()}` : reprise)], { ecart: 4 }),
    mesure: { pct: conso.semaine, couleur: etat ? (etat.ton === 'bien' ? VERT : ROUGE) : GRIS, repere },
    chiffre: `${Math.round(conso.semaine)} %`,
    fiche: () =>
      feuille(o, dit.phrase, dit.suite, [
        repere === null ? null : reponseA(o, 'Repère', corps(o, `${Math.round(repere)} % à rythme régulier`)),
        pile(o, lesPlusLourdes(o, e, conso), 6),
        mesureLe(o, conso.maj),
      ]),
  }
}

const codex = (o: Outils, conso: Conso | null): Compteur => {
  const vide = { cle: 'codex', nom: 'Codex', mesure: null, chiffre: '', fiche: null }
  const mesure = conso?.codex
  if (!mesure) return { ...vide, precision: legende(o, PAS_MESURE) }
  const { pourcent, retour } = mesure
  if (retour !== null && retour <= o.maintenant) return { ...vide, precision: legende(o, VIENT_DE_REPARTIR) }
  return {
    ...vide,
    precision: legende(o, retour === null ? 'Sa semaine à part' : `Repart ${enBref(retour, o.maintenant)}`),
    mesure: { pct: pourcent, couleur: GRIS, repere: null },
    chiffre: `${Math.round(pourcent)} %`,
    fiche: () => feuille(o, 'Codex', 'Un autre abonnement, hors de ta semaine Claude', [reponseA(o, 'Reste', corps(o, `${Math.round(100 - pourcent)} %`)), mesureLe(o, conso.maj)]),
  }
}

const direCredits = (v: number) => (v >= 1000 ? `${milliers(v)} crédits` : accorder(Math.round(v * 10) / 10, 'crédit', 'crédits').replace('.', ','))

const higgsfield = (o: Outils, hf: Higgsfield | null, conso: Conso | null, ids: string[]): Compteur | null => {
  const ici = partHiggsfield(hf, conso, ids)
  if (!hf || (ici === null && hf.solde === null)) return null
  const reste = hf.solde === null ? '' : `reste ${direCredits(hf.solde)}`
  const dedans = ici === null ? '' : ici > 0 ? `${direCredits(ici)} ici` : 'Rien ici'
  const pct = ici !== null && hf.solde !== null && ici + hf.solde > 0 ? (ici / (ici + hf.solde)) * 100 : null
  return {
    cle: 'higgsfield',
    nom: 'Higgsfield',
    precision: legende(o, dedans ? [dedans, reste].filter(Boolean).join(' · ') : 'Crédits restants'),
    mesure: pct === null ? null : { pct, couleur: GRIS, repere: null },
    chiffre: pct !== null ? (pct > 0 ? direPart(pct) : '0 %') : ici === null && hf.solde !== null ? milliers(hf.solde) : '',
    fiche: () =>
      feuille(o, 'Higgsfield', hf.depenses.length > 0 ? 'Dernières dépenses, toutes discussions' : 'Aucune dépense relevée', [
        pile(
          o,
          hf.depenses.slice(0, DEPENSES_DITES).map(d => ligneDite(o, { icone: 'image', texte: d.quoi || 'Création', detail: quand(o, new Date(d.le).toISOString()), droite: direCredits(d.credits) })),
          6,
        ),
        mesureLe(o, hf.maj),
      ]),
  }
}

// --- Le dessin ---

const GAUCHE = 260
const GOUTTIERE = 24
const CHIFFRE = 64
const HAUT_LIGNE = 44

// Une barre fine, coupée par un trait là où un rythme régulier en serait aujourd'hui.
const barreFine = (o: Outils, { pct, couleur, repere }: Mesure) => {
  const { Box } = o.el
  const plein = pct <= 0 ? 0 : Math.max(2, Math.min(100, pct))
  const bout = (teinte: string, part: number) => part > 0 && <Box borderStyle="round" borderColor={SANS_BORD} backgroundColor={teinte} padding={0} height={enLignes(4)} minWidth={0} width={0} flexGrow={part} />
  const coupe = repere ?? plein
  return (
    <Box flexDirection="row" alignItems="center" flexGrow={1} width={0} minWidth={0} columnGap={enColonnes(2)}>
      {[
        bout(couleur, Math.min(plein, coupe)),
        bout(PISTE, coupe - plein),
        repere !== null && <Box flexShrink={0} width={enColonnes(2)} height={enLignes(10)} backgroundColor={GRIS} />,
        bout(couleur, plein - coupe),
        bout(PISTE, 100 - Math.max(plein, coupe)),
      ]}
    </Box>
  )
}

const ligneDe = (o: Outils, x: Compteur) => {
  const { Box } = o.el
  const chiffre = dire(o, x.chiffre, { taille: 'body', graisse: 'semibold' })
  const barre = x.mesure ? barreFine(o, x.mesure) : <Box flexGrow={1} />
  const dessin = estEtroit(o)
    ? pile(o, [rang(o, [souple(o, fort(o, x.nom)), x.chiffre !== '' && chiffre], { hauteur: 20 }), x.mesure && rang(o, [barre], { hauteur: 4 }), x.precision], 8)
    : rang(
        o,
        [
          large(o, GAUCHE, pile(o, [fort(o, x.nom), x.precision], 0)),
          barre,
          <Box flexDirection="row" justifyContent="flex-end" flexShrink={0} width={enColonnes(CHIFFRE)}>
            {chiffre}
          </Box>,
        ],
        { ecart: GOUTTIERE, hauteur: HAUT_LIGNE },
      )
  return x.fiche ? avecFiche(o, `compteur-${x.cle}`, dessin, x.fiche) : <Box key={`compteur-${x.cle}`} flexDirection="column">{dessin}</Box>
}

// Deux lignes au plus ; raccourcie, une phrase citée garde son guillemet fermant.
const extraitDe = (ligne: string) => {
  const dit = tenir(ligne, LARGEUR_FICHE, 12, 2)
  return dit.split('«').length > dit.split('»').length ? `${dit}\u00a0»` : dit
}

// Le seul geste, et seulement quand la semaine ne tient pas.
const repartir = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const texte = texteRepartir(e)
  const extrait = texte.split('\n').map(ligne => legende(o, extraitDe(ligne), 'calme', 2))
  const geste = avecFiche(
    o,
    'zone-repartir',
    bouton(o, 'repartir-leger', 'Repartir léger', () => c.nouvelle(texte), 'borde'),
    () => feuille(o, 'Une discussion neuve, avec ce texte', 'Un contexte court coûte bien moins', [pile(o, extrait, 8)]),
    EN_GESTE,
  )
  return rangGestes(o, [geste], 8, estEtroit(o) ? { marginTop: enLignes(8) } : {})
}

export const creditIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const conso = mesureDe(e.conso, o.maintenant)
  const manque = e.conso && !conso ? VIENT_DE_REPARTIR : PAS_MESURE
  const compteurs = [discussion(o, e, conso, manque), semaine(o, e, conso, manque), codex(o, e.conso), higgsfield(o, e.higgsfield, e.conso, e.ids)].filter((x): x is Compteur => x !== null)
  const estVide = conso !== null && tientOuVide(conso, o.maintenant)?.ton === 'mal'
  // Rien de mesuré nulle part : une ligne le dit, pas trois.
  if (compteurs.every(x => x.chiffre === '')) return [entetePanneau(o, e, c, 'credit'), rang(o, [legende(o, manque)], { hauteur: 24 })]
  return [
    entetePanneau(o, e, c, 'credit'),
    pile(o, compteurs.map(x => ligneDe(o, x)), e.confirmation ? 0 : estEtroit(o) ? 16 : 8, estEtroit(o) ? { marginTop: enLignes(AIR) } : {}),
    ...(estVide && !e.confirmation ? [repartir(o, e, c)] : []),
  ]
}
