// La barre repliée : une ligne, ou « L'essentiel ». Les mêmes faits que le tableau, dans le même ordre.
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { avecFiche, bouton, cliquable, dire, fixe, image, souple } from './briques'
import type { Outils } from './briques'
import { cleLivrable, combienAToi, decisionsDe, livrablesDIci, propositionsDe } from './discussion'
import { tuile } from './dessin'
import { avancement, nomDIci } from './entete'
import { direProposition, ficheLivrable, ficheRetour } from './fiches'
import { sorteDe } from './icones'
import { EN_GESTE, boutonIcone, corps, etatDit, iconeDe, legende, point, rang, rangGestes, retrecit, zone } from './lignes'
import { ECHEC } from './phrases'
import { estArretee, estUrgent, pourcentProjet } from './regle'
import { attente, enBref, estEtroit } from './tableau'

// Les derniers livrables, en tout petit : l'image se reconnaît avant le mot.
const miniatures = (o: Outils, e: EtatBandeau, c: CommandesBandeau, max: number) =>
  livrablesDIci(e)
    .filter(l => o.photos.timbre(l.projet.apercu))
    .slice(0, max)
    .map((l, i) =>
      avecFiche(
        o,
        `zone-mini-${i}`,
        cliquable(o, `mini-${cleLivrable(l)}`, `${l.projet.nom}, ${etatDit(l.projet).mot}`, () => c.ouvrirFiche(l.demande, l.projet), image(o, tuile({ photo: o.photos.timbre(l.projet.apercu), etat: l.projet.etat, pct: pourcentProjet(l.projet), sorte: sorteDe(iconeDe(l.projet)) }, 42, 26), l.projet.nom, 42, 26)),
        () => ficheLivrable(o, c, `fiche-mini-${i}`, l, true),
        { flexShrink: 0 },
      ),
    )

const phrase = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const { ton, mot, texte } = enBref(e)
  const ligne = rang(o, [point(o, ton), fixe(o, legende(o, mot)), souple(o, dire(o, texte, { graisse: 'medium' }))])
  return e.reponse && !e.travaille ? avecFiche(o, 'retour-dit', ligne, () => ficheRetour(o, c, e.reponse!, e.dit?.texte ?? '', livrablesDIci(e))) : ligne
}

export const enUneLigne = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const { tete, estSuivie } = e.vue
  const n = e.reglages.blocs.atoi ? combienAToi(e, o.maintenant) : 0
  const { ton, texte } = enBref(e)
  // Ce qu'un clic vient de faire prend la place de la phrase, le temps d'être lu.
  const dit = e.confirmation ? { ton: e.confirmation.texte === ECHEC ? ('mal' as const) : ('bien' as const), texte: e.confirmation.texte } : { ton, texte }
  return rangGestes(
    o,
    [
      ...miniatures(o, e, c, estEtroit(o) ? 1 : 3).map(m => fixe(o, m)),
      estEtroit(o) ? null : retrecit(o, dire(o, nomDIci(e), { graisse: 'semibold' })),
      point(o, dit.ton),
      souple(o, corps(o, dit.texte)),
      tete && !estSuivie && !estArretee(tete) ? avancement(o, tete) : null,
      n > 0 ? zone(o, 'ligne-atoi', `À toi : ${n}`, () => c.allerA('atoi'), rang(o, [e.aToi.some(estUrgent) && point(o, 'toi'), corps(o, `À toi ${n}`)], { ecart: 6, hauteur: 22 }), { marge: 6 }) : null,
      e.versionPrete && !e.travaille && !e.confirmation ? bouton(o, 'mettre-a-jour', 'Mettre à jour', c.mettreAJour, 'borde') : null,
      fixe(o, boutonIcone(o, 'plus', "Montrer plus d'infos", 'agrandir', c.plus)),
    ],
  )
}

// La décision s'il y en a une, puis une seule rangée : ce qui vient de sortir, ses images, le geste suivant.
export const essentiel = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  const suite = propositionsDe(e).find(p => p.genre === 'suite' || p.genre === 'etape')
  const dite = suite ? direProposition(o, c, suite) : null
  return [
    e.confirmation ? null : attente(o, c, decisionsDe(e, o.maintenant), e.reglages.blocs.images),
    rangGestes(o, [
      souple(o, phrase(o, e, c)),
      ...miniatures(o, e, c, estEtroit(o) ? 1 : 3).map(m => fixe(o, m)),
      dite && avecFiche(o, 'suite-zone', bouton(o, suite!.genre === 'suite' ? 'retour-suite-0' : 'retour-etape', dite.mot, dite.faire, 'borde'), dite.fiche, EN_GESTE),
    ]),
  ].filter((x): x is JSX.Element => Boolean(x))
}
