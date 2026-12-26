// « Atelier » : les coulisses, dans l'application. Le crédit, ce qui attend un oui, le prochain geste de chaque dossier,
// les conversations et leur dernier compte rendu, les dépôts.
import type { Releve, SessionLigne } from '../../types'
import { attentes, depots, direFaits, enteteReleve, estVieille, lignesAttentes } from './atelier'
import { AMBRE, BLEU, GRIS, VERT, barreContinue, dire, fixe, souple } from './briques'
import type { Outils } from './briques'
import { LARGE, deuxLignes, enDeux, largeurDe, pile, rang, repli, titre } from './poste-pieces'
import type { CommandesPoste, Contenu, EtatPoste } from './poste-pieces'
import { enBarre, enRang, suite } from './rangees'
import { enClair, estQuestion, ilYa, nomDossier } from './regle'

const JOUR = 24 * 3600_000
const TROIS_JOURS = 3 * JOUR
const CREDIT_BAS = 80
const CONVERSATIONS = 8
const ANCIENNES = 20

const direRemise = (remise: string, maintenant: number) => {
  const t = Date.parse(remise)
  if (!Number.isFinite(t) || t <= maintenant) return ''
  const jours = Math.ceil((t - maintenant) / JOUR)
  return jours <= 1 ? "remis à zéro dans moins d'un jour" : `remis à zéro dans ${jours} jours`
}

const credit = (o: Outils, e: EtatPoste) => {
  const c = e.commun?.credit
  if (!c) return null
  return pile(
    o,
    [titre(o, `Crédit de la semaine : ${c.pct} % utilisé`, direRemise(c.remise, o.maintenant)), enBarre(o, barreContinue(o, c.pct, c.pct >= CREDIT_BAS ? AMBRE : BLEU))],
    0.2,
  )
}

const dossiers = (o: Outils, { fronts }: Releve) =>
  fronts.length > 0 &&
  pile(o, [
    titre(o, 'Par dossier', 'fait récemment et reste à faire'),
    ...fronts.map(f =>
      pile(
        o,
        [
          enRang(o, [souple(o, dire(o, nomDossier(f.front), { graisse: 'medium' })), fixe(o, dire(o, direFaits(f), { taille: 'caption', couleur: GRIS }))]),
          f.prochain !== '' && dire(o, `Prochain geste : ${f.prochain}`, { taille: 'caption', couleur: GRIS, lignes: 2 }),
        ],
        0,
      ),
    ),
  ])

// Ce qu'on sait de plus d'une conversation : son dernier compte rendu, sinon son groupe, sinon rien.
const SANS_GROUPE = 'Sans groupe'
const dessousDe = (s: SessionLigne) => enClair(s.rapport) || (s.groupe === SANS_GROUPE ? '' : s.groupe)

const conversations = (o: Outils, e: EtatPoste, c: CommandesPoste, { sessions, erreurSessions }: Releve) => {
  const autres = sessions.filter(s => s.id !== o.app).sort((a, b) => Number(b.enCours) - Number(a.enCours) || b.activiteMs - a.activiteMs)
  const montrees = e.poste.deplies.includes('conversations') ? autres : autres.slice(0, CONVERSATIONS)
  const reste = autres.length - montrees.length
  return pile(o, [
    titre(o, 'Conversations', `${autres.filter(s => s.enCours).length} au travail sur ${autres.length}`),
    erreurSessions ? dire(o, `Conversations illisibles : ${erreurSessions}`, { couleur: AMBRE, lignes: 2 }) : null,
    pile(
      o,
      montrees.map((s, i) => {
        const dessous = dessousDe(s)
        return rang(
          o,
          `conversation-${i}`,
          `Aller à ${s.titre}`,
          () => c.aller(s.id, s.titre),
          [
            dessous ? deuxLignes(o, s.titre, dessous) : souple(o, dire(o, s.titre, { graisse: 'medium' })),
            fixe(o, dire(o, s.enCours ? 'travaille' : ilYa(s.activiteMs, o.maintenant), { taille: 'caption', couleur: s.enCours ? VERT : GRIS })),
          ],
          dessous ? 40 : undefined,
        )
      }),
      0,
    ),
    reste > 0 && suite(o, 'conversations-reste', `et ${reste} de plus`, () => c.deplier('conversations')),
  ])
}

const anciennes = (o: Outils, e: EtatPoste, c: CommandesPoste) => {
  const questions = (e.commun?.questions ?? []).filter(q => estQuestion(q) && q.app !== o.app && o.maintenant - q.depuis > TROIS_JOURS)
  return repli(o, e, c, 'anciennes', 'Questions de plus de trois jours', questions.length, () => [
    pile(
      o,
      questions.slice(0, ANCIENNES).map((q, i) =>
        rang(o, `ancienne-${i}`, `Aller à ${q.titre}`, () => c.aller(q.app, q.titre), [
          souple(o, dire(o, q.texte)),
          fixe(o, dire(o, ilYa(q.depuis, o.maintenant), { taille: 'caption', couleur: GRIS })),
        ]),
      ),
      0,
    ),
  ])
}

export const pageAtelier = (o: Outils, e: EtatPoste, c: CommandesPoste): Contenu => {
  const { releve } = e
  const tete = [enteteReleve(o.el, releve, e.releveEnCours, o.maintenant, c), credit(o, e)]
  const vieilles = releve?.attentes.filter(a => estVieille(a, o.maintenant)) ?? []
  const aFaire = (x: Outils): Contenu =>
    releve
      ? [
          attentes(x.el, releve.attentes.filter(a => !vieilles.includes(a)), o.maintenant, c),
          repli(x, e, c, 'attentes', 'Demandé il y a plus de trois semaines', vieilles.length, () => lignesAttentes(x.el, vieilles, o.maintenant, c)),
          dossiers(x, releve),
        ]
      : []
  const enCours = (x: Outils): Contenu => [...(releve ? [conversations(x, e, c, releve), depots(x.el, releve)] : []), anciennes(x, e, c)]
  return largeurDe(o) < LARGE ? [...tete, ...aFaire(o), ...enCours(o)] : [...tete, enDeux(o, 44, aFaire, enCours, 2)]
}
