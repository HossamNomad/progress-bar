// « Aujourd'hui » : l'état des dossiers, ce qui attend la personne, ce qui a bougé, qui travaille, et le fil des avancées.
import type { Demande, EtatProjet, Projet, SessionVue } from '../../types'
import { AMBRE, BLEU, COULEUR_ETAT, GRIS, PISTE, ROUGE, barreContinue, barreDossier, bouton, cliquable, dire, fixe, image, signe, souple } from './briques'
import type { Outils } from './briques'
import { elan, tuile } from './dessin'
import { abreger, estOuiNon, gesteDe, lienDe, verbeOuvrir } from './phrases'
import { LARGE, aDroite, boutons, carton, deQuelProjet, deuxLignes, enDeux, largeurDe, lien, mur, pile, placesPour, rang, repli, rien, titre } from './poste-pieces'
import type { CommandesPoste, Contenu, EtatPoste } from './poste-pieces'
import { enBarre, enRang, paquets, suite } from './rangees'
import { ligneMission } from './skydive'
import {
  LIBELLES,
  nomDossier,
  avanceesDe,
  compteDossier,
  compterJours,
  direEcheance,
  direJour,
  estArretee,
  estCalme,
  estOuverte,
  estPressant,
  etapeCourante,
  heure,
  ilYa,
  nouvellesDepuis,
  pourcent,
  pourcentProjet,
  quandProjet,
  regrouper,
} from './regle'
import type { Avancee, GenreNouvelle, LigneAToi, Nouvelle } from './regle'

const JOUR = 24 * 3600_000

// --- Les dossiers : un clic montre leurs projets ---

const dossiers = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const { Box } = o.el
  // Deux de front quand la page est étroite : « 14 en cours · 21 finies » tient alors sur sa ligne.
  const parRangee = largeurDe(o) >= LARGE ? 6 : largeurDe(o) >= 540 ? 3 : 2
  return paquets(e.dossiers, parRangee).map(ligne => (
    <Box flexDirection="row" columnGap="xs">
      {ligne.map(v => {
        const compte = estCalme(v) ? 'Rien en cours' : compteDossier(v, true)
        return souple(
          o,
          cliquable(
            o,
            `dossier-${v.cle}`,
            `${v.nom}, ${compte}`,
            () => c.montrer({ dossier: v.cle }),
            <Box key={`dossier-${v.cle}-fond`} flexDirection="column" borderStyle="round" borderColor={PISTE} padding={0} paddingX={1} paddingY={0.7} hover={{ borderColor: GRIS }}>
              {dire(o, v.nom, { graisse: 'medium' })}
              {enBarre(o, barreDossier(o, v))}
              {dire(o, compte, { taille: 'caption', couleur: GRIS, lignes: 2 })}
            </Box>,
          ),
        )
      })}
    </Box>
  ))
}

// --- « À toi » : une carte par geste attendu ---

// Sa photo, ou seulement le signe de son état : une tuile vide ne dirait rien.
const portrait = (o: Outils, p: Projet, label: string) => {
  const photo = o.photos.petite(p.apercu)
  return photo ? image(o, tuile({ photo, etat: p.etat, pct: pourcentProjet(p) }, 112, 70), label, 112, 70) : signe(o, p.etat, 12)
}

const attente = (o: Outils, c: CommandesPoste, l: LigneAToi, cle: string) => {
  const { Box } = o.el
  const plusTard = bouton(o, `${cle}-plus-tard`, 'Plus tard', () => c.plusTard(l.cle))
  if (l.genre === 'question') {
    const q = l.question
    const aChoix = estOuiNon(q.texte)
    return carton(o, [
      cliquable(o, cle, `Aller à ${q.titre}`, () => c.aller(q.app, q.titre), enRang(o, [souple(o, dire(o, q.texte, { taille: 'body', lignes: 5 }))])),
      dire(o, [q.type === 'erreur' ? 'Arrêtée sur une erreur' : '', q.titre, ilYa(q.depuis, o.maintenant)].filter(Boolean).join(' · '), { couleur: q.type === 'erreur' ? ROUGE : GRIS }),
      boutons(o, [
        aChoix && bouton(o, `${cle}-oui`, 'Oui', () => c.repondre(q, 'oui'), true),
        aChoix && bouton(o, `${cle}-non`, 'Non', () => c.repondre(q, 'non')),
        bouton(o, `${cle}-repondre`, 'Répondre', () => c.repondre(q, 'autre'), !aChoix),
        plusTard,
      ]),
    ])
  }
  const { demande: d, projet: p } = l
  const quand = direEcheance(p.echeance, o.maintenant)
  const adresse = lienDe(p)
  const label = `${p.nom}, ${LIBELLES[p.etat]}`
  return carton(o, [
    cliquable(
      o,
      cle,
      label,
      () => c.ouvrirFiche(d, p),
      enRang(o, [
        fixe(o, portrait(o, p, label)),
        <Box flexDirection="column" flexGrow={1} flexShrink={1} width={0} minWidth={0}>
          {dire(o, p.nom, { taille: 'body', graisse: 'semibold', lignes: 2 })}
          {quand !== '' && dire(o, quand, { couleur: l.jours !== null && l.jours <= 2 ? ROUGE : AMBRE, graisse: 'medium' })}
          {dire(o, abreger(p.note, 240) || d.titre, { couleur: GRIS, lignes: 6 })}
        </Box>,
      ]),
    ),
    boutons(o, [
      bouton(o, `${cle}-geste`, gesteDe(d, p, undefined, (p.note ?? '').length <= 240).verbe, () => c.geste(d, p, undefined, (p.note ?? '').length <= 240), true),
      adresse !== null && bouton(o, `${cle}-ouvrir`, verbeOuvrir(adresse), () => c.ouvrir(adresse)),
      plusTard,
    ]),
  ])
}

const ATTENTES = 4
const ATTENTES_DEPLIEES = 12

const aToi = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const pressants = e.aToi.filter(estPressant)
  const calmes = e.aToi.filter(l => !estPressant(l))
  const estDeplie = e.poste.deplies.includes('atoi')
  const montres = pressants.slice(0, estDeplie ? pressants.length : ATTENTES)
  const reste = pressants.length - montres.length
  return [
    titre(o, 'À toi', pressants.length > 0 ? `${pressants.length} ${pressants.length > 1 ? 'choses attendent' : 'chose attend'} ton geste` : ''),
    e.aToi.length === 0 && rien(o, e.commun === null || e.commun.muet ? 'Les questions de tes conversations ne sont pas encore lues.' : "Rien ne t'attend. Tout avance sans toi."),
    ...montres.map((l, i) => attente(o, c, l, `attente-${i}`)),
    reste > 0 && suite(o, 'atoi-reste', `et ${reste} ${reste > 1 ? 'autres' : 'autre'}`, () => c.deplier('atoi')),
    calmes.length + e.aRelire.length > 0 &&
      pile(
        o,
        [
          repli(
            o,
            e,
            c,
            'calmes',
            'Quand tu veux',
            calmes.length,
            () => [
              ...calmes.slice(0, ATTENTES_DEPLIEES).map((l, i) => attente(o, c, l, `calme-${i}`)),
              calmes.length > ATTENTES_DEPLIEES && rien(o, `et ${calmes.length - ATTENTES_DEPLIEES} de plus`),
            ],
            pressants.length === 0,
          ),
          repli(o, e, c, 'relire', 'Conversations finies, à relire', e.aRelire.length, () => [
            pile(
              o,
              e.aRelire.slice(0, ATTENTES_DEPLIEES).map((q, i) =>
                rang(
                  o,
                  `relire-${i}`,
                  `Aller à ${q.titre}`,
                  () => c.aller(q.app, q.titre),
                  [deuxLignes(o, q.titre || 'Conversation', abreger(q.texte, 160)), fixe(o, dire(o, ilYa(q.depuis, o.maintenant), { taille: 'caption', couleur: GRIS }))],
                  40,
                ),
              ),
              0,
            ),
          ]),
        ],
        0,
      ),
  ]
}

// --- « Du nouveau » : les dernières créations, en grand ---

const duNouveau = (o: Outils, e: EtatPoste, c: CommandesPoste, vivantes: Demande[]): Contenu => {
  const places = placesPour(largeurDe(o))
  const estNeuf = (a: Avancee) => quandProjet(a.projet) > e.visiteAvant
  const toutes = avanceesDe(vivantes)
  const neuves = toutes.filter(estNeuf)
  const montrees = [...neuves, ...toutes.filter(a => !estNeuf(a))].slice(0, places * 2)
  if (montrees.length === 0) return []
  return [
    titre(
      o,
      neuves.length > 0 ? 'Du nouveau' : 'Tes dernières créations',
      neuves.length > 0 ? `${neuves.length} depuis ta dernière visite` : '',
      lien(o, 'tout-voir', 'Tout voir', () => c.montrer({})),
    ),
    pile(o, mur(o, c, 'nouveau', montrees, places, estNeuf), 1.2),
  ]
}

// --- « Au travail » : les conversations qui avancent en ce moment ---

// La dernière création d'une conversation, en tout petit ; sans photo, un simple signe.
const timbre = (o: Outils, d: Demande | undefined) => {
  const { Box } = o.el
  const p = d && avanceesDe([d]).map(a => a.projet).find(x => x.apercu)
  const photo = o.photos.timbre(p?.apercu)
  return (
    <Box flexDirection="row" flexShrink={0} justifyContent="center" width={5}>
      {p && photo ? image(o, tuile({ photo, etat: p.etat, pct: pourcentProjet(p) }, 42, 26), '', 42, 26) : signe(o, 'en-cours', 12)}
    </Box>
  )
}

const auTravail = (o: Outils, e: EtatPoste, c: CommandesPoste, max: number): Contenu => {
  const { Box } = o.el
  const sessions = e.commun?.sessions ?? []
  const actives = sessions.filter(s => s.tourne && s.app !== o.app)
  const enErreur = sessions.filter(s => s.etat === 'failed')
  const montrees = e.poste.deplies.includes('travail') ? actives : actives.slice(0, max)
  const reste = actives.length - montrees.length
  const demandeDe = (s: SessionVue) => e.demandes.filter(d => d.app === s.app && estOuverte(d)).sort((a, b) => Date.parse(b.maj ?? '') - Date.parse(a.maj ?? ''))[0]
  if (actives.length === 0 && enErreur.length === 0) return []
  return [
    titre(o, 'Au travail', actives.length > 0 ? `${actives.length} ${actives.length > 1 ? 'conversations avancent' : 'conversation avance'}` : 'aucune conversation en ce moment'),
    pile(
      o,
      montrees.map((s, i) => {
        const d = demandeDe(s)
        return rang(
          o,
          `travail-${i}`,
          `Aller à ${s.titre}`,
          () => c.aller(s.app, s.titre),
          [
            timbre(o, d),
            deuxLignes(o, s.titre || 'Conversation', d ? (etapeCourante(d) ?? d.titre) : ilYa(s.vu, o.maintenant)),
            d !== undefined && (
              <Box flexDirection="row" width={10} flexShrink={0}>
                {barreContinue(o, pourcent(d), BLEU)}
              </Box>
            ),
            d !== undefined && aDroite(o, dire(o, `${pourcent(d)} %`, { graisse: 'semibold' }), 5),
          ],
          40,
        )
      }),
      0,
    ),
    reste > 0 && suite(o, 'travail-reste', `et ${reste} de plus`, () => c.deplier('travail')),
    repli(o, e, c, 'erreurs', enErreur.length > 1 ? 'Conversations arrêtées sur une erreur' : 'Conversation arrêtée sur une erreur', enErreur.length, () => [
      pile(
        o,
        enErreur.slice(0, ATTENTES_DEPLIEES).map((s, i) =>
          rang(o, `erreur-${i}`, `Aller à ${s.titre}`, () => c.aller(s.app, s.titre), [fixe(o, signe(o, 'bloque')), souple(o, dire(o, s.titre || 'Conversation')), fixe(o, dire(o, ilYa(s.vu, o.maintenant), { taille: 'caption', couleur: GRIS }))]),
        ),
        0,
      ),
    ]),
  ]
}

// --- Le journal : ce qui s'est fait, jour par jour ---

const MOTS: Record<GenreNouvelle, { mot: string; etat: EtatProjet }> = {
  finie: { mot: 'Demande finie', etat: 'fait' },
  deploye: { mot: 'En ligne', etat: 'deploye' },
  fait: { mot: 'Fini', etat: 'fait' },
  developpe: { mot: 'Développé', etat: 'developpe' },
  bloque: { mot: 'Bloqué', etat: 'bloque' },
  etape: { mot: 'Étape faite', etat: 'fait' },
}

const ligneJournal = (o: Outils, c: CommandesPoste, cle: string, n: Nouvelle & { n: number }, d: Demande | undefined) => {
  const { Box } = o.el
  const p = d?.projets?.find(x => x.nom === n.projet)
  const { etat } = MOTS[n.genre]
  const mot = n.n > 1 ? `${n.n} étapes faites` : MOTS[n.genre].mot
  const quoi = n.projet ?? d?.titre ?? ''
  const nom = n.genre !== 'etape' ? n.nom : n.n > 1 ? quoi : [n.nom, quoi].filter(Boolean).join(' · ')
  return rang(o, cle, `${nom}, ${mot}`, () => (d && p ? c.ouvrirFiche(d, p) : c.montrer({ parDemande: true, recherche: d?.titre ?? n.nom })), [
    <Box width={6.5} flexShrink={0}>
      {dire(o, heure(n.quand), { taille: 'caption', couleur: GRIS })}
    </Box>,
    fixe(o, signe(o, etat)),
    souple(o, dire(o, nom)),
    d !== undefined && deQuelProjet(o, { demande: d, projet: p }),
    fixe(o, dire(o, mot, { taille: 'caption', couleur: n.genre === 'etape' ? GRIS : COULEUR_ETAT[etat] })),
  ])
}

const JOURS_ACTIFS = 3 // en dessous, une courbe ne dirait rien

const journal = (o: Outils, e: EtatPoste, c: CommandesPoste, vivantes: Demande[]): Contenu => {
  const estDeplie = e.poste.deplies.includes('journal')
  const max = estDeplie ? 60 : largeurDe(o) >= 600 ? 10 : 6
  const toutes = regrouper(nouvellesDepuis(vivantes, o.maintenant - 2 * JOUR))
  if (toutes.length === 0) return []
  const parId = new Map(vivantes.map(d => [d.id, d]))
  const montrees = toutes.slice(0, max)
  const jours = [...new Set(montrees.map(n => direJour(n.quand, o.maintenant)))]
  const semaine = compterJours(vivantes, o.maintenant)
  return [
    titre(
      o,
      'Le fil des avancées',
      '',
      semaine.filter(n => n > 0).length >= JOURS_ACTIFS ? image(o, elan(semaine, 84, 20), `Avancées des sept derniers jours : ${semaine.join(', ')}`, 84, 20) : null,
    ),
    ...jours.map((jour, j) =>
      pile(
        o,
        [
          dire(o, jour, { taille: 'caption', couleur: GRIS, graisse: 'medium' }),
          ...montrees.flatMap((n, i) => (direJour(n.quand, o.maintenant) === jour ? [ligneJournal(o, c, `journal-${j}-${i}`, n, parId.get(n.demande))] : [])),
        ],
        0,
      ),
    ),
    toutes.length > max && suite(o, 'journal-reste', `et ${toutes.length - max} de plus depuis deux jours`, () => c.deplier('journal')),
  ]
}

// --- Ce que Skydive peut faire à sa place, tous projets confondus ---

const aLancerIci = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const vivantes = e.missions.filter(m => !m.faiteA)
  if (vivantes.length === 0) return []
  const montrees = vivantes.slice(0, e.poste.deplies.includes('missions') ? ATTENTES_DEPLIEES : ATTENTES)
  const reste = vivantes.length - montrees.length
  return [
    titre(o, 'À lancer sur Skydive', largeurDe(o) >= 420 ? 'la mission est copiée, tu la colles' : ''),
    pile(o, montrees.map((m, i) => ligneMission(o, c, m, i, false, m.dossier ? nomDossier(m.dossier) : '')), 0.6),
    reste > 0 && suite(o, 'missions-reste', `et ${reste} ${reste > 1 ? 'autres' : 'autre'}`, () => c.deplier('missions')),
  ]
}

// --- La page ---

export const pageJour = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const vivantes = e.demandes.filter(d => !estArretee(d))
  const haut = pile(o, dossiers(o, e, c), 0.8)
  const skydive = (g: Outils) => (e.missions.some(m => !m.faiteA) ? [pile(g, aLancerIci(g, e, c))] : [])
  if (largeurDe(o) < LARGE) {
    return [haut, pile(o, aToi(o, e, c)), ...skydive(o), pile(o, duNouveau(o, e, c, vivantes)), pile(o, auTravail(o, e, c, 5)), pile(o, journal(o, e, c, vivantes))]
  }
  return [
    haut,
    enDeux(
      o,
      36,
      g => [pile(g, aToi(g, e, c)), ...skydive(g), pile(g, auTravail(g, e, c, 10))],
      d => [pile(d, duNouveau(d, e, c, vivantes)), pile(d, journal(d, e, c, vivantes))],
      2.4,
    ),
  ]
}
