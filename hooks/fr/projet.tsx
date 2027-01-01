// Le tableau du projet : à gauche ce qu'un associé pousserait d'abord et où en est le reste ; à droite les demandes ouvertes.
// Même charpente que le tableau de la discussion : 300 pixels, une gouttière, le reste.
import type { Demande, Projet } from '../../types'
import { AIR_DU_BOUTON, TIMBRE, aDroiteDe, deuxColonnes, direDebloque, enUneColonne, ficheReste, leReste, ligneAClic, ligneGrise, lignesDe, nomCourt, tenir, timbre } from './atoi'
import type { Bout } from './atoi'
import type { CommandesBandeau, EtatBandeau, Rangees } from './bandeau'
import { LARGEUR_FICHE, avecFiche, bouton, dire, enLignes, fixe, image, largeurUtile, souple } from './briques'
import type { Outils } from './briques'
import { sesProjets } from './discussion'
import { descendants, nomNet } from './familles'
import { grise } from './fiches'
import { COTE_PASTILLE, morceau, pastilleEtape, vignette } from './icones'
import type { EtatEtape, Icone, Ton } from './icones'
import { TEINTE, corps, empile, enColonnes, enEcart, feuille, iconeDe, large, legende, pile, point, rang, rangGestes, titre } from './lignes'
import { attendu, gesteDemande } from './phrases'
import { accorder, attendToi, avanceesDe, debloqueesPar, depuis, direEcheance, dossierDe, dossierDuProjet, echeanceProche, estArretee, estConversation, etapeCourante, gardes, joursAvant, nomDossier, pourcent, pourcentEtape, pourcentProjet, projetsConnus, resumerEtapes, segmentsEtapes } from './regle'
import type { EtatSegment, LigneAToi } from './regle'
import { LETTRE, largeurDe } from './lettres'
import { gesteSur } from './reponses'
import { jaugeRelief, panneau, puceTon, tuileDe } from './relief'
import { cellule } from './tableau'

const GAUCHE = 300
const LIGNE = 40
const LIGNE_ETROITE = 32
const LIGNES_MAX = 6
const LIGNES_ETROITES = 3
const CONFIRMATION = 48 // ce qu'un clic vient de faire se dit au-dessus, et prend la place d'une ligne
const HAUT = 284 // la place d'une vue
const MARGE = 12 // dans le panneau de la priorité
const BARRE = 8

// --- La priorité ---

export type Raison = 'reponse' | 'blocage' | 'echeance' | 'debloque' | 'avance'
export type Priorite = { demande: Demande; projet: Projet | null; question: Extract<LigneAToi, { genre: 'question' }> | null; raison: Raison; jours: number | null; debloque: Demande[] }

const RANGS: Raison[] = ['reponse', 'blocage', 'echeance', 'debloque', 'avance']
const PRESSE = 2 // jours

// Une demande touche parfois à deux projets : on ne montre d'elle que ce qu'elle construit pour le sien.
export const siens = (d: Demande): Projet[] => {
  const dossier = dossierDe(d.front)
  return gardes(dossier === null ? d.projets : sesProjets(d, dossier))
}

const estSienne = (l: LigneAToi, d: Demande) => (l.genre === 'projet' ? l.demande.id === d.id && attendToi(l.projet) : l.question.app === d.app)

// Ce qu'un associé pousserait : une réponse attendue, un blocage, une date proche, ce qui en débloque d'autres, sinon le plus avancé.
export const prioriteDe = (ouvertes: Demande[], aToi: LigneAToi[], maintenant: number): Priorite | null => {
  const pesees = ouvertes.map(demande => {
    const place = aToi.findIndex(l => estSienne(l, demande))
    const ligne = aToi[place]
    const projets = siens(demande)
    const bloque = projets.find(p => p.etat === 'bloque') ?? null
    const dates = projets.flatMap(p => { const jours = echeanceProche(p, maintenant); return jours === null ? [] : [{ p, jours }] }).sort((a, b) => a.jours - b.jours)
    const propre = joursAvant(demande.echeance, maintenant)
    const jours = [dates[0]?.jours, propre !== null && propre >= -7 && propre <= 7 ? propre : undefined].filter(x => x !== undefined).sort((a, b) => a - b)[0] ?? null
    const debloque = debloqueesPar(demande, ouvertes)
    const attend = ligne !== undefined || attendToi(demande)
    const raison: Raison = attend ? 'reponse' : bloque ? 'blocage' : jours !== null ? 'echeance' : debloque.length > 0 ? 'debloque' : 'avance'
    const projet = ligne ? (ligne.genre === 'projet' ? ligne.projet : null) : raison === 'blocage' ? bloque : raison === 'echeance' ? (dates[0]?.p ?? null) : null
    return { demande, projet, question: ligne?.genre === 'question' ? ligne : null, raison, jours, debloque, place: place < 0 ? aToi.length : place }
  })
  const presse = (x: { jours: number | null }) => Number(x.jours !== null && x.jours <= PRESSE)
  pesees.sort(
    (a, b) =>
      RANGS.indexOf(a.raison) - RANGS.indexOf(b.raison) ||
      presse(b) - presse(a) ||
      b.debloque.length - a.debloque.length ||
      (a.jours ?? 1000) - (b.jours ?? 1000) ||
      a.place - b.place ||
      pourcent(b.demande) - pourcent(a.demande),
  )
  const [premiere] = pesees
  if (!premiere) return null
  const { place: _, ...priorite } = premiere
  return priorite
}

// --- L'état d'une demande, et la répartition du projet ---

type EtatDemande = { ton: Ton; mot: string; estCreux: boolean }

// Le même mot et la même couleur sur sa carte, sa ligne, sa fiche et dans la répartition.
// Ce qui attend la personne passe devant ; il se dit « Bloqué » quand c'est lui qui l'est.
export const etatDemande = (d: Demande, aToi: LigneAToi[]): EtatDemande => {
  const ligne = aToi.find(l => estSienne(l, d))
  const attend = ligne !== undefined || attendToi(d)
  const estBloquee = ligne?.genre === 'projet' ? ligne.projet.etat === 'bloque' : !attend && siens(d).some(p => p.etat === 'bloque')
  if (estBloquee) return { ton: 'mal', mot: 'Bloqué', estCreux: false }
  if (attend) return { ton: 'toi', mot: 'À toi', estCreux: false }
  if (pourcent(d) === 0) return { ton: 'calme', mot: 'À faire', estCreux: true }
  return { ton: 'encours', mot: 'En cours', estCreux: false }
}

export type Part = { ton: Ton; n: number; mot: string }

// Chaque demande dans une seule case, et ce qui s'est fini cette semaine.
export const repartir = (ouvertes: Demande[], finies: number, aToi: LigneAToi[]): Part[] => {
  const tons = ouvertes.map(d => etatDemande(d, aToi).ton)
  const compter = (ton: Ton) => tons.filter(t => t === ton).length
  const [encours, toi, mal, calme] = [compter('encours'), compter('toi'), compter('mal'), compter('calme')]
  return [
    { ton: 'bien' as const, n: finies, mot: accorder(finies, 'finie', 'finies') },
    { ton: 'encours' as const, n: encours, mot: `${encours} en cours` },
    { ton: 'toi' as const, n: toi, mot: `${toi} à toi` },
    { ton: 'mal' as const, n: mal, mot: accorder(mal, 'bloquée', 'bloquées') },
    { ton: 'calme' as const, n: calme, mot: `${calme} à faire` },
  ].filter(p => p.n > 0)
}

// Ce qui attend la personne avance aussi : même matière, en ambre.
const MATIERES: Record<Ton, EtatSegment> = { bien: 'fait', encours: 'en-cours', toi: 'en-cours', mal: 'bloque', autre: 'developpe', calme: 'a-faire' }
const NOMS_AU_SURVOL = 6

// Un morceau par état, large comme son nombre ; la part faite de ses demandes le remplit, leurs noms se lisent au survol.
const barreRepartie = (o: Outils, e: EtatBandeau, parts: Part[], largeur: number) => {
  const { Box } = o.el
  const [ecart, moins] = [3, 14]
  const total = parts.reduce((n, p) => n + p.n, 0)
  const libre = largeur - ecart * (parts.length - 1) - moins * parts.length
  return (
    <Box key="repartition" flexDirection="row" columnGap={enColonnes(ecart)}>
      {parts.map((p, i) => {
        const siennes = e.vue.ouvertes.filter(d => etatDemande(d, e.aToi).ton === p.ton)
        const l = moins + Math.floor((Math.max(0, libre) * p.n) / total)
        const faite = siennes.length > 0 ? siennes.reduce((n, d) => n + pourcent(d), 0) / siennes.length : 100
        return avecFiche(
          o,
          `repartition-${p.ton}`,
          <Box flexDirection="row" alignItems="center" height={enLignes(14)}>
            {image(o, morceau(MATIERES[p.ton], faite, l, BARRE, i * 60, p.ton), p.mot, l, BARRE)}
          </Box>,
          () =>
            feuille(o, p.mot, p.ton === 'bien' ? 'Cette semaine' : `${Math.round(faite)} % en moyenne`, [
              ...siennes.slice(0, NOMS_AU_SURVOL).map((d, i) => rang(o, [souple(o, corps(o, nomsDe(siennes)[i] ?? d.titre)), fixe(o, legende(o, `${pourcent(d)} %`, p.ton))])),
              siennes.length > NOMS_AU_SURVOL && legende(o, `+ ${accorder(siennes.length - NOMS_AU_SURVOL, 'autre', 'autres')}`),
            ]),
          { width: enColonnes(l), flexShrink: 1 },
          240,
        )
      })}
    </Box>
  )
}

const repartition = (o: Outils, e: EtatBandeau, largeur: number) => {
  const parts = repartir(e.vue.ouvertes, e.vue.dossier.finies, e.aToi)
  // Les pastilles tant qu'elles tiennent ; puis les mêmes mots sans leur fond.
  const enPuces = parts.reduce((t, p) => t + largeurDe(p.mot, LETTRE.point) + 20, -4) <= largeur
  return empile(o, [barreRepartie(o, e, parts, largeur), rang(o, parts.map(p => (enPuces ? puceTon(o, p.ton, p.mot) : fixe(o, legende(o, p.mot, p.ton)))), { ecart: enPuces ? 4 : 8 })], 6)
}

// --- D'où vient une demande, et ce qu'un clic en fait ---

const estDIci = (o: Outils, e: EtatBandeau, d: Demande) => e.ici.some(x => x.id === d.id) || (d.app !== undefined && d.app === o.app)

// La discussion qui porte une demande ; rien quand son nom ne ferait que répéter le sien.
const discussionDe = (o: Outils, e: EtatBandeau, d: Demande) => {
  if (estDIci(o, e, d)) return 'Ici'
  const noeud = e.famille ? [e.famille.racine, ...descendants(e.famille.racine)].find(n => n.app === d.app) : undefined
  const posee = e.aToi.find(l => l.genre === 'question' && l.question.app === d.app)
  const nom = noeud?.titre ?? (posee?.genre === 'question' ? posee.question.titre : undefined)
  return nom && nomCourt(nom) !== nomCourt(d.titre) ? nomCourt(nom) : ''
}

const montrer = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande) =>
  estDIci(o, e, d) ? c.remonter(d) : estConversation(d.app) ? c.aller(d.app, d.titre) : c.tableau({ onglet: 'projets', parDemande: true, recherche: d.titre })

const agirSur = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Priorite, cle: string, estPlein: boolean, estLue: boolean) => {
  const { demande: d, projet: p, question: l } = x
  // Foncé quand une décision attend la personne ; sinon, un geste parmi d'autres.
  if (l) return bouton(o, cle, 'Y aller', () => c.aller(l.question.app, l.question.titre), estPlein)
  if (p && (attendToi(p) || p.etat === 'bloque')) {
    const geste = gesteSur(c, d, p, estLue)
    return bouton(o, cle, geste.mot, geste.faire, estPlein)
  }
  if (!estDIci(o, e, d) && estConversation(d.app)) return bouton(o, cle, 'Y aller', () => montrer(o, e, c, d), estPlein && 'borde')
  return bouton(o, cle, gesteDemande(d).verbe, () => c.gesteDemande(d), estPlein && (attendToi(d) || 'borde'))
}

// Ce qu'une demande construit, en une image : son premier livrable montrable, sinon le signe de ce qu'elle réclame.
const timbreDe = (o: Outils, e: EtatBandeau, d: Demande) => {
  const { ton } = etatDemande(d, e.aToi)
  return timbre(o, siens(d).find(p => p.apercu)?.apercu, SIGNES[ton] ?? 'suite', ton)
}

// --- La fiche d'une demande : ses étapes, ce qu'elle construit, y aller ou la suivre d'ici ---

const PASTILLES: Partial<Record<EtatSegment, EtatEtape>> = { fait: 'fait', developpe: 'pret', 'en-cours': 'ici', bloque: 'bloque' }
const IMAGES = { nombre: 3, largeur: 100, hauteur: 62 }

const ligneEtape = (o: Outils, px: number, etat: EtatEtape, texte: string, pct = 0) => {
  const dit = tenir(texte, px - COTE_PASTILLE - 8)
  return rang(o, [fixe(o, image(o, pastilleEtape(etat, pct), '', COTE_PASTILLE, COTE_PASTILLE)), souple(o, etat === 'avenir' ? grise(o, dit) : corps(o, dit))])
}

const ficheDemande = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande, cle: string) => {
  const etat = etatDemande(d, e.aToi)
  const vus = siens(d).filter(p => p.apercu).slice(0, IMAGES.nombre)
  const estSuivie = e.vue.tete?.id === d.id
  const estIci = estDIci(o, e, d)
  return feuille(o, d.titre, [etat.mot, `${pourcent(d)} %`, discussionDe(o, e, d), depuis(d, o.maintenant)].filter(Boolean).join(' · '), [
    (d.etapes ?? []).length > 0 && empile(o, resumerEtapes(segmentsEtapes(d), 5).map(x => ligneEtape(o, LARGEUR_FICHE, PASTILLES[x.etat] ?? 'avenir', x.texte)), 4),
    vus.length > 0 &&
      rang(
        o,
        vus.map(p => fixe(o, large(o, IMAGES.largeur, empile(o, [image(o, vignette(o.photos.petite(p.apercu), IMAGES.largeur, IMAGES.hauteur, iconeDe(p)), p.nom, IMAGES.largeur, IMAGES.hauteur), legende(o, tenir(p.nom, IMAGES.largeur, 12, 2), 'calme', 2)], 4)))),
        { aligne: 'flex-start' },
      ),
    rangGestes(o, [
      estIci ? bouton(o, `${cle}-geste`, gesteDemande(d).verbe, () => c.gesteDemande(d), attendToi(d) || 'borde') : estConversation(d.app) && bouton(o, `${cle}-aller`, 'Y aller', () => montrer(o, e, c, d), 'borde'),
      !estSuivie && bouton(o, `${cle}-suivre`, estIci ? 'Montrer ici' : 'Suivre ici', () => (estIci ? c.remonter(d) : c.suivre(d.id))),
    ]),
  ])
}

// --- À gauche : la priorité ---

const dateDe = (x: Priorite, maintenant: number): Bout | false => {
  if (x.jours === null) return false
  const dates = [x.demande.echeance, x.projet?.echeance, ...siens(x.demande).map(p => p.echeance)]
  const echeance = dates.find(d => joursAvant(d, maintenant) === x.jours)
  return { texte: direEcheance(echeance, maintenant), ton: x.jours <= 0 ? 'mal' : 'calme' }
}

// Ce qu'on attend de la personne, dans ses mots ; vide quand rien n'est à décider.
const demandeeA = ({ projet: p, question: l }: Priorite) => (l ? l.question.texte.replace(/\s+/g, ' ').trim() : p && attendToi(p) ? attendu(p.note) : '')

const jauge = (o: Outils, d: Demande, ton: Ton, largeur: number) => jaugeRelief(o, pourcent(d), MATIERES[ton], largeur, 6, ton)

const aFaire = (o: Outils, x: Priorite, px: number, lignes: number) => {
  const { demande: d, projet: p } = x
  const demandee = demandeeA(x)
  if (demandee !== '') return dire(o, tenir(demandee, px, 13, lignes), { graisse: 'medium', lignes })
  if (p) return ligneEtape(o, px, p.etat === 'bloque' ? 'bloque' : p.etat === 'a-faire' ? 'avenir' : 'ici', p.nom, pourcentProjet(p))
  const courante = etapeCourante(d)
  const etape = (d.etapes ?? []).find(y => y.nom === courante)
  return courante ? ligneEtape(o, px, 'ici', courante, etape ? pourcentEtape(etape) : 0) : null
}

// Le titre entier s'il tient, sinon son début.
const TITRE = 15
const nomPlein = (d: Demande, px: number, lignes: number) => (lignesDe(nomNet(d.titre), px, TITRE) <= lignes ? nomNet(d.titre) : tenir(nomCourt(d.titre), px, TITRE, lignes))

// L'icône dit ce qu'elle réclame : ta réponse, un déblocage, un pas de plus.
const POUR_CENT = 36
const SIGNES: Partial<Record<Ton, Icone>> = { toi: 'attention', mal: 'attention', calme: 'reste' }
const TUILE = 20

// Son image, à droite du titre : celle du livrable en cause, sinon la première qui se montre.
const PHOTO = { largeur: 96, hauteur: 60 }
const photoDe = (o: Outils, x: Priorite) => {
  const p = x.projet?.apercu ? x.projet : siens(x.demande).find(y => y.apercu)
  return p && image(o, vignette(o.photos.petite(p.apercu), PHOTO.largeur, PHOTO.hauteur, iconeDe(p)), p.nom, PHOTO.largeur, PHOTO.hauteur)
}

const priorite = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Priorite, px: number) => {
  const { Box } = o.el
  const etat = etatDemande(x.demande, e.aToi)
  const estEtroit = enUneColonne(o)
  // Ce qu'un clic vient de faire se dit au-dessus : le panneau lui laisse la place.
  const estSerre = estEtroit || e.confirmation !== null
  const dedans = px - 2 * MARGE - 2
  const raisons: (Bout | false)[] = [
    // Sa demande a pris la place de son nom : il se dit ici.
    x.projet !== null && demandeeA(x) !== '' && { texte: x.projet.nom, cede: true },
    dateDe(x, o.maintenant),
    x.debloque.length > 0 && { texte: direDebloque(x.debloque), enPlus: true },
  ]
  // Le panneau a une hauteur : un titre court, ou rien à dire sur la jauge, laissent une ligne de plus à ce qui est demandé.
  const demandee = demandeeA(x)
  const lignesA = (l: number) => (estEtroit ? 2 : estSerre ? 1 : 5 - Math.min(2, lignesDe(nomPlein(x.demande, l, 2), l, TITRE)) + (raisons.some(Boolean) ? 0 : 1))
  const seLitA = (l: number) => demandee === '' || lignesDe(demandee, l * 0.96, 13) <= lignesA(l)
  // L'image ne prend jamais la place d'une question ou d'un nom : elle ne vient que s'ils se lisent encore en entier.
  const aCoteDeLImage = dedans - PHOTO.largeur - 12
  const photo = !estSerre && e.reglages.blocs.images && lignesDe(nomNet(x.demande.titre), aCoteDeLImage, TITRE) <= 2 && seLitA(aCoteDeLImage) && photoDe(o, x)
  const place = photo ? aCoteDeLImage : dedans
  const pourDemander = estEtroit ? dedans - 116 : place // à l'étroit, le bouton se tient à côté
  const quoi = [fixe(o, tuileDe(o, SIGNES[etat.ton] ?? 'suite', etat.ton, TUILE)), fixe(o, dire(o, etat.mot, { graisse: 'semibold', couleur: TEINTE[etat.ton] })), fixe(o, legende(o, 'Priorité'))]
  const entre = estEtroit ? ligneGrise(o, dedans - 190, raisons) : null // entre l'état et le pourcentage
  const part = legende(o, `${pourcent(x.demande)} %`, etat.ton)
  const geste = rangGestes(o, [agirSur(o, e, c, x, 'priorite-geste', true, seLitA(pourDemander))], 8, { flexShrink: 0 })
  const etape = aFaire(o, x, pourDemander, lignesA(place))
  const dit = empile(o, [rang(o, quoi), empile(o, [titre(o, nomPlein(x.demande, place, estSerre ? 1 : 2)), etape], 4)], 8)
  const contenu = estEtroit
    ? [rang(o, [...quoi, entre ? souple(o, entre) : <Box flexGrow={1} />, fixe(o, part)]), titre(o, nomPlein(x.demande, dedans, 1), 1), rang(o, [etape && souple(o, etape), geste])]
    : [
        photo ? rang(o, [souple(o, dit), fixe(o, photo)], { ecart: 12, aligne: 'flex-start' }) : dit,
        empile(o, [ligneGrise(o, dedans, raisons), rang(o, [jauge(o, x.demande, etat.ton, dedans - POUR_CENT - 8), fixe(o, part)])], 4),
        geste,
      ]
  return avecFiche(o, 'priorite', panneau(o, etat.ton, contenu, { marge: MARGE, air: estEtroit ? 8 : 10, ecart: estEtroit ? 4 : 8 }), () => ficheDemande(o, e, c, x.demande, 'fiche-priorite'))
}

// --- À droite : les autres demandes ouvertes ---

const JAUGE = 80
const PLACE_POUR_JAUGE = 380 // en dessous, le pourcentage suffit et laisse sa place au nom

const avancement = (o: Outils, d: Demande, etat: EtatDemande, avecJauge: boolean) => {
  const { Box } = o.el
  return rang(
    o,
    [
      avecJauge && jauge(o, d, etat.ton, JAUGE),
      <Box flexDirection="row" justifyContent="flex-end" width={enColonnes(POUR_CENT)} flexShrink={0}>
        {legende(o, `${pourcent(d)} %`, etat.ton)}
      </Box>,
      // Sur une ligne serrée, l'état ne tient qu'en couleur ; ailleurs il est écrit sous le nom.
      !avecJauge && point(o, etat.ton, etat.estCreux),
    ],
    { reste: { flexShrink: 0 } },
  )
}

const ligneDemande = (o: Outils, e: EtatBandeau, c: CommandesBandeau, d: Demande, i: number, nom: string, px: number, estSerree: boolean) => {
  const etat = etatDemande(d, e.aToi)
  const signe = !estSerree && e.reglages.blocs.images && fixe(o, timbreDe(o, e, d))
  const avecJauge = px >= PLACE_POUR_JAUGE
  const place = px - (avecJauge ? JAUGE + 8 : 15) - (12 + POUR_CENT) - (signe ? TIMBRE.largeur + 12 : 0)
  const dit = estSerree ? corps(o, tenir(nom, place)) : pile(o, [corps(o, tenir(nom, place)), ligneGrise(o, place, [{ texte: etat.mot, ton: etat.ton }, { texte: discussionDe(o, e, d), cede: true }, { texte: depuis(d, o.maintenant), enPlus: true }])], 0)
  return ligneAClic(
    o,
    `demande-${i}`,
    `${d.titre}, ${etat.mot}, ${pourcent(d)} %`,
    () => montrer(o, e, c, d),
    [signe, souple(o, dit), avancement(o, d, etat, avecJauge)],
    () => ficheDemande(o, e, c, d, `fiche-demande-${i}`),
    estSerree ? LIGNE_ETROITE : LIGNE,
  )
}

// Le début du titre suffit ; quand deux demandes commencent pareil, c'est la suite qui les distingue.
const suiteDe = (titre: string) => {
  const suite = nomNet(titre).split(/\s+:\s+/).slice(1).join(' : ')
  return suite.length >= 9 || /\S\s+\S/.test(suite) ? suite.charAt(0).toUpperCase() + suite.slice(1) : ''
}
const nomsDe = (demandes: Demande[]) => {
  const [courts, suites] = [demandes.map(d => nomCourt(d.titre)), demandes.map(d => suiteDe(d.titre))]
  const estSeul = (noms: string[], i: number) => noms[i] !== '' && noms.filter(n => n === noms[i]).length === 1
  return demandes.map((d, i) => (estSeul(courts, i) ? courts[i]! : estSeul(suites, i) ? suites[i]! : nomNet(d.titre)))
}

const demandes = (o: Outils, e: EtatBandeau, c: CommandesBandeau, autres: Demande[], px: number, max: number) => {
  const { Box } = o.el
  const { dossier } = e.vue
  const estSerree = enUneColonne(o)
  const noms = nomsDe(autres)
  const toutes = () => c.tableau({ onglet: 'projets', parDemande: true, dossier: projetsConnus().includes(dossier.cle) ? dossier.cle : null })
  const caches = () =>
    ficheReste(
      o,
      'Aussi en cours',
      autres.slice(max).map((d, i) => {
        const etat = etatDemande(d, e.aToi)
        return { cle: `demande-${max + i}`, nom: noms[max + i] ?? d.titre, signe: timbreDe(o, e, d), bout: rang(o, [legende(o, `${pourcent(d)} %`), point(o, etat.ton, etat.estCreux)]), regarder: () => montrer(o, e, c, d) }
      }),
    )
  return empile(
    o,
    [
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" height={enLignes(17)}>
        {legende(o, accorder(autres.length, 'autre demande', 'autres demandes'))}
        {leReste(o, 'toutes-demandes', Math.max(0, autres.length - max), toutes, caches)}
      </Box>,
      pile(o, autres.slice(0, max).map((d, i) => ligneDemande(o, e, c, d, i, noms[i] ?? d.titre, px, estSerree)), 0),
    ],
    estSerree ? 4 : 8,
  )
}

// --- Ce qui vient d'être livré, en images : quand la priorité est seule, ou quand rien n'est ouvert ---

const IMAGE_LISIBLE = 64
const COTE_ETROIT = 160 // sous une image plus étroite, un nom a droit à une troisième ligne

// La barre met de côté les images des autres discussions : celles d'ici comptent aussi, une par demande d'abord.
const derniers = (e: EtatBandeau) => {
  const demandes = new Set([...e.vue.avancees.map(a => a.demande), ...e.ici.filter(d => !estArretee(d))])
  return avanceesDe([...demandes], a => !e.vue.estDossierConnu || dossierDuProjet(a) === e.vue.dossier.cle)
}

const NOM = 17 // une ligne sous une image, après 6 pixels d'air
const livres = (o: Outils, e: EtatBandeau, c: CommandesBandeau, px: number, max: number, libre = Infinity) => {
  const cote = Math.floor((px - 12 * (max - 1)) / max)
  const haut = Math.min(Math.round((cote * 5) / 8), libre - 6 - NOM)
  // Ce qu'un clic vient de faire prend la place des noms ; l'image dit encore ce que c'est.
  const lignesDuNom = e.confirmation && enUneColonne(o) ? 0 : Math.min(cote < COTE_ETROIT ? 3 : 2, Math.max(1, Math.floor((libre - haut - 6) / NOM)))
  const vues = e.reglages.blocs.images ? derniers(e).slice(0, max) : []
  // Une rangée pleine va d'un bord à l'autre ; à moitié vide, ses images restent à gauche.
  const reste = vues.length === max ? { justifyContent: 'space-between' } : {}
  return vues.length > 0 && rang(o, vues.map(({ demande, projet }, i) => cellule(o, c, { demande, projet, avis: projet.avis ?? null, estNeuf: false }, i, cote, haut, lignesDuNom)), { ecart: 12, aligne: 'flex-start', reste })
}

const calme = (o: Outils, e: EtatBandeau, c: CommandesBandeau) => {
  const { finies } = e.vue.dossier
  const px = largeurUtile(o)
  return empile(o, [ligneGrise(o, px, [{ texte: 'Rien en cours' }, finies > 0 && { texte: `${accorder(finies, 'finie', 'finies')} cette semaine` }], point(o, 'calme', true)), livres(o, e, c, px, enUneColonne(o) ? 2 : 4)], 8)
}

// Chaque demande ne se dit qu'une fois : la priorité d'un côté, les autres de l'autre.
const aCote = (o: Outils, e: EtatBandeau, c: CommandesBandeau, x: Priorite, px: number, max: number) => {
  const autres = e.vue.ouvertes.filter(d => d.id !== x.demande.id)
  const ensemble = (libre?: number) => {
    const images = livres(o, e, c, px, 3, libre)
    return images && empile(o, [legende(o, 'Dernières créations'), images], 8)
  }
  if (autres.length === 0) return ensemble()
  const lignes = demandes(o, e, c, autres, px, max)
  // Peu de demandes laissent un vide dessous : les dernières images le prennent, si elles y restent lisibles.
  const libre = HAUT - (e.confirmation ? CONFIRMATION : 0) - (NOM + 8 + LIGNE * Math.min(max, autres.length)) - 12 - (NOM + 8)
  return enUneColonne(o) || libre < IMAGE_LISIBLE + 6 + NOM ? lignes : empile(o, [lignes, ensemble(libre)], 12)
}

// --- Le projet inconnu : une question, un bouton par projet ---

const quelProjet = (o: Outils, c: CommandesBandeau) => {
  const projets = projetsConnus().map(cle => bouton(o, `projet-${cle}`, nomDossier(cle), () => c.regler({ dossier: cle })))
  const aucun = bouton(o, 'projet-aucun', 'Aucun', () => c.regler({ portee: 'conversation' }))
  // Le mot du premier bouton commence sous la question ; son fond, au survol, dépasse.
  const choix = rangGestes(o, [...projets, aucun], 4, { flexWrap: 'wrap', rowGap: enEcart(8), marginLeft: enColonnes(-AIR_DU_BOUTON) })
  return empile(o, [dire(o, 'De quel projet parle cette discussion ?', { graisse: 'semibold' }), choix], 8)
}

// --- Le tout ---

export const projetIci = (o: Outils, e: EtatBandeau, c: CommandesBandeau): Rangees => {
  if (!e.vue.estDossierConnu && e.reglages.portee !== 'tous' && projetsConnus().length > 0) return [quelProjet(o, c)]
  const x = prioriteDe(e.vue.ouvertes, e.aToi, o.maintenant)
  if (!x) return [calme(o, e, c)]
  const px = largeurUtile(o)
  const moins = e.confirmation ? Math.ceil(CONFIRMATION / (enUneColonne(o) ? LIGNE_ETROITE : LIGNE)) : 0
  if (enUneColonne(o)) return [empile(o, [priorite(o, e, c, x, px), repartition(o, e, px), aCote(o, e, c, x, px, LIGNES_ETROITES - moins)], 12)]
  const droite = aCote(o, e, c, x, aDroiteDe(o, GAUCHE), LIGNES_MAX - moins)
  if (!droite) return [empile(o, [priorite(o, e, c, x, px), repartition(o, e, px)], 16)]
  // La répartition descend jusqu'en bas : les deux colonnes finissent sur la même ligne de texte.
  const gauche = empile(o, [priorite(o, e, c, x, GAUCHE), repartition(o, e, GAUCHE)], 16, { flexGrow: 1, justifyContent: 'space-between' })
  return [deuxColonnes(o, 'projet', GAUCHE, gauche, droite)]
}
