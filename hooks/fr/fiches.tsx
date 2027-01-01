// Ce qui s'ouvre sous la souris : pour chaque chose, un aperçu, puis des lignes courtes. Une fiche répond toujours aux mêmes
// questions, dans le même ordre : ce qui est fait, comment c'est noté, quoi améliorer, comment c'était avant.
import type { Demande, Projet, Version } from '../../types'
import type { CommandesBandeau } from './bandeau'
import { A_DROITE, EN_LIGNE, IMAGE_ENTIERE, blocGestes, blocLignes, blocListe, blocNom, blocQuestion, blocReponse, blocTexte, blocTitre, enFiche, placeApres, reponseA, seLitEntiere } from './blocs'
import type { Bloc } from './blocs'
import { GRIS, LARGEUR_FICHE, bouton, cliquable, dire, fixe, image, souple } from './briques'
import type { Commandes, Outils } from './briques'
import { enImage } from './discussion'
import type { Decision, Livrable, Origine, Proposition } from './discussion'
import { planche } from './dessin'
import { nomNet } from './familles'
import { pastilleEtape, vignette } from './icones'
import type { Icone, Ton } from './icones'
import { LETTRE, lignesPour, majuscule, phraseEnLignes, seLitEn } from './lettres'
import { auBordDroit, avecNombre, corps, direNote, empile, enColonnes, etatDit, feuille, iconeDe, large, legende, lienDit, ligneDite, point, rang, trace } from './lignes'
import type { LigneDite } from './lignes'
import { CURSEUR, abreger, attendu, citer, estPressant, lienDe, seValide } from './phrases'
import { accorder, attendToi, direEcheance, estAToi, estConversation, estFini, estRefuse, ilYa, nomsVues, resumerEtapes, sansAccents, segmentsEtapes } from './regle'
import type { EtatSegment, Segment } from './regle'
import { direSorte, gesteSur, gestesDeReponse } from './reponses'
import type { GesteDit, Sorte } from './reponses'
import type { Point, Reponse } from './retours'

const instant = (iso?: string) => Date.parse(iso ?? '') || 0
export const quand = (o: Outils, iso?: string) => (instant(iso) ? ilYa(instant(iso), o.maintenant) : '')
export const jour = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
const TEXTE_MAX = 480

// --- Un livrable ---

const faireNoter = (d: Demande, nom: string) =>
  `Fais évaluer ${citer(nom)} (${citer(d.titre)}) par un regard indépendant : une note sur 10, ce qui tient, trois améliorations concrètes. Range la note au suivi avec « demande.mjs avis ».`

// Les versions d'avant, en images, chacune avec le jour où elle a été remplacée ; sans image, une ligne suffit.
const AVANT = { largeur: 100, hauteur: 62, mot: 21 }
const imagesDAvant = (o: Outils, versions: Version[]) => versions.slice(-3).reverse().flatMap((v, i) => {
  const photo = o.photos.petite(v.apercu)
  return photo ? [{ v, i, photo }] : []
})

const blocAvant = (o: Outils, c: Commandes, cle: string, versions: Version[]): Bloc => {
  const vues = imagesDAvant(o, versions)
  if (vues.length === 0) {
    const derniere = versions.at(-1)!
    const dit = versions.length > 1 ? `${versions.length} versions avant` : `Avant le ${jour(derniere.le)}`
    const lien = lienDe(derniere)
    return { haut: 18, dessin: rang(o, [trace(o, 'versions', null, 14), lien ? lienDit(o, `${cle}-avant-0`, dit, () => c.ouvrir(lien)) : souple(o, legende(o, dit))]) }
  }
  const { largeur: l, hauteur, mot } = AVANT
  return {
    haut: hauteur + mot,
    dessin: rang(o, vues.map(({ v, i, photo }) => {
      const nom = `Version du ${jour(v.le)}`
      const sonLien = lienDe(v)
      const mini = empile(o, [image(o, vignette(photo, l, hauteur, 'versions', 6), nom, l, hauteur), legende(o, `Avant le ${jour(v.le)}`)], 4)
      return fixe(o, sonLien ? cliquable(o, `${cle}-avant-${i}`, nom, () => c.ouvrir(sonLien), mini) : mini)
    }), { aligne: 'flex-start' }),
  }
}

const PETITES = 69 // la rangée des autres vues, et son écart
const GRANDE_MIN = 112 // en dessous, elles prendraient trop à la première
const NOTE_ENTIERE = 11 // les lignes d'une note qui attend une réponse : la fiche les tient encore, sans image

export const ficheLivrable = (o: Outils, c: CommandesBandeau, cle: string, { demande: d, projet: p, avis }: Livrable, estLegere = false) => {
  const etat = etatDit(p)
  const lien = lienDe(p)
  const ailleurs = estConversation(d.app) && d.app !== o.app ? d.app : null
  const versions = p.versions ?? []
  const deuxLignes = lignesPour(p.nom, LARGEUR_FICHE - (avis ? 52 : 0), LETTRE.titre) > 1
  // Les versions d'avant se montrent en images : les mots leur laissent la place.
  // Ce qu'on attend de la personne se lit d'abord, en entier : ni conseil ni version d'avant ne lui prend sa place.
  const demandee = attendToi(p) ? attendu(p.note) : ''
  const seCompare = demandee === '' && imagesDAvant(o, versions).length > 0
  const mieux = demandee !== '' ? [] : (avis?.mieux ?? []).slice(0, 2 - (deuxLignes ? 1 : 0) - (seCompare ? 1 : 0))
  const lignesDeNote = demandee !== '' ? NOTE_ENTIERE : seCompare ? 1 : mieux.length > 0 || versions.length > 0 ? 2 : 3
  const note = phraseEnLignes(demandee || (p.note ?? ''), lignesDeNote, LARGEUR_FICHE)
  const geste = gesteSur(c, d, p, demandee === '' || seLitEn(demandee, NOTE_ENTIERE, LARGEUR_FICHE))
  // Pas encore noté : le demander tient au bout de la ligne, là où sera le nom de qui l'a noté.
  const seNote = !avis && (estFini(p) || p.etat === 'developpe')
  const noter = seNote && auBordDroit(o, lienDit(o, `${cle}-noter`, 'Faire noter', () => c.recentrer(faireNoter(d, p.nom))))
  const situation = [etat.mot, estFini(p) ? '' : direEcheance(p.echeance, o.maintenant), quand(o, p.etatLe ?? p.maj)].filter(Boolean).join(' · ')

  const grande = o.photos.vignette(p.apercu)
  const noms = nomsVues(p)
  const petites = estLegere || !grande ? [] : o.photos.petites(p.apercu, p.vues ?? 0, 2).flatMap((photo, i) => (photo ? [{ photo, nom: noms[i + 1] ?? '' }] : []))
  const imager = (haut: number) => {
    const avecPetites = petites.length > 0 && haut - PETITES >= GRANDE_MIN
    const vues = planche(grande, avecPetites ? petites : [], LARGEUR_FICHE, Math.min(IMAGE_ENTIERE, haut - (avecPetites ? PETITES : 0)))
    return image(o, vues.source, `Aperçu de ${p.nom}`, LARGEUR_FICHE, vues.hauteur)
  }

  const refuser: GesteDit = estRefuse(p) ? { cle: `${cle}-reprendre`, mot: 'Remettre', faire: () => c.reprendre(d, p) } : { cle: `${cle}-refuser`, mot: 'Refuser', faire: () => c.refuser(d, p) }
  const voir: GesteDit[] = lien ? [{ cle: `${cle}-ouvrir`, mot: 'Voir', faire: () => c.ouvrir(lien) }] : []
  const agir: GesteDit = { cle: `${cle}-geste`, ...geste, ...(estPressant(p) ? { style: 'plein' } : seValide(p) ? {} : { style: 'borde' }) }
  const gestes: GesteDit[] = [
    ...(seValide(p) ? [{ cle: `${cle}-valider`, mot: 'Valider', faire: () => c.valider(d, p), style: 'borde' } as const, ...(lien ? voir : [agir])] : [agir, ...voir]),
    ...(ailleurs ? [{ cle: `${cle}-aller`, mot: 'Y aller', faire: () => c.aller(ailleurs, d.titre) }] : []),
    refuser,
  ]
  return enFiche(
    o,
    [
      blocNom(o, p.nom, rang(o, [point(o, etat.ton, etat.estCreux), souple(o, legende(o, situation)), avis ? fixe(o, legende(o, avis.par)) : noter], { ecart: 6 }), avis),
      note && blocTexte(o, note, Math.max(3, lignesDeNote)),
      mieux.length > 0 && blocLignes(o, mieux.map((texte, i): LigneDite => ({ texte, icone: 'idee', ton: 'autre', geste: lienDit(o, `${cle}-ameliorer-${i}`, 'Faire', () => c.ameliorer(d, p, texte)) }))),
      demandee === '' && versions.length > 0 && blocAvant(o, c, cle, versions),
      blocGestes(o, gestes),
    ],
    grande ? imager : null,
    IMAGE_ENTIERE + (petites.length > 0 ? PETITES : 0),
  )
}

// --- Le dernier retour ---

const ICONES_POINT = { fait: ['fait', 'bien'], preuve: ['fait', 'bien'], decision: ['attention', 'toi'], risque: ['attention', 'mal'], chiffre: ['note', 'calme'], suite: ['suite', 'calme'], note: ['note', 'calme'] } as const
// Le rouge dit un échec. Ce qui reste seulement à essayer se marque d'un rond vide.
const PAS_ENCORE = /(?<!\p{L})(?:pas encore|reste(?:nt)? (?:à|un|une|deux|trois|\d)|(?:pas|non|jamais)(?: été)? (?:essay|test|vérifi|regard|mesur|contrôl|commenc|termin|branch|(?:vue?s?|relue?s?|lue?s?|faite?s?|finie?s?)(?!\p{L}))|à (?:essayer|tester|vérifier|regarder|revoir|relire|mesurer|contrôler|faire|finir|terminer|brancher|confirmer)(?!\p{L}))/iu
const ECHEC = /(?<!\p{L})(?:bloqu|cass|panne|erreur|éch(?:ou|ec)|refus|impossible|perdu|mort)/iu
export const signeDuPoint = (p: Point): { icone: Icone; ton: Ton } => {
  if (p.genre === 'risque' && PAS_ENCORE.test(p.titre) && !ECHEC.test(p.titre)) return { icone: 'reste', ton: 'calme' }
  const [icone, ton] = ICONES_POINT[p.genre]
  return { icone, ton }
}

export const simplifier = (titre: string) => `Explique-moi plus simplement ce point de ta réponse : « ${titre} ». Trois phrases, avec un exemple.`

const memeNom = (a: string, b: string) => sansAccents(a).trim() === sansAccents(b).trim()

const livrableDe = (p: Point, livrables: Livrable[]) => (p.livrable ? livrables.find(l => memeNom(l.projet.nom, p.livrable!)) : undefined)

export const fichePoint = (o: Outils, c: CommandesBandeau, r: Reponse, p: Point, i: number, livrables: Livrable[]) => {
  const livrable = livrableDe(p, livrables)
  const photo = livrable ? o.photos.vignette(livrable.projet.apercu) : null
  const estChoix = r.forme === 'choix'
  const lettre = String.fromCharCode(65 + i)
  const tete = blocTitre(o, avecNombre(p))
  const detail = p.detail ? blocTexte(o, p.detail, 5) : null
  const gestes = blocGestes(o, [
    estChoix
      ? { cle: `retour-point-${i}`, mot: `Choisir ${lettre}`, faire: () => c.recentrer(`Je choisis la voie ${lettre} : ${p.titre}. Vas-y.`), style: 'plein' }
      : { cle: `retour-point-${i}`, mot: 'Plus simplement', faire: () => c.recentrer(simplifier(p.titre)) },
  ])
  const liste = blocListe(o, (p.liste ?? []).map(texte => ({ icone: 'note', ton: 'calme', texte })), placeApres([tete, detail, gestes]) - 8, 4)
  return enFiche(o, [tete, detail, liste, gestes], photo ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, 'image'), livrable!.projet.nom, LARGEUR_FICHE, haut) : null, 176)
}

export const ficheRetour = (o: Outils, c: CommandesBandeau, r: Reponse, dit: string, livrables: Livrable[] = []) => {
  const demande = phraseEnLignes(dit || r.demande, 2, A_DROITE)
  const but = phraseEnLignes(r.pourquoi, 2, A_DROITE)
  const tete = blocTitre(o, r.resultat)
  const contexte = [demande && blocReponse(o, 'Demandé', demande, 2), but && blocReponse(o, 'Pour', but, 2)]
  const gestes = blocGestes(o, [{ cle: 'retour-simple', mot: 'Plus simplement', faire: () => c.recentrer('Redis-moi ta dernière réponse plus simplement : trois phrases, et ce que je dois faire.') }])
  // Un point qui parle d'un livrable le montre.
  const lignes = r.points.map((p): LigneDite => {
    const livrable = livrableDe(p, livrables)
    const photo = livrable ? o.photos.petite(livrable.projet.apercu) : null
    const { largeur: l, hauteur } = EN_LIGNE
    return { ...(photo ? { photo: image(o, vignette(photo, l, hauteur, 'image', 5), livrable!.projet.nom, l, hauteur) } : signeDuPoint(p)), texte: avecNombre(p), ...(p.detail ? { detail: p.detail } : {}) }
  })
  const creneau = lignes.some(l => l.photo) ? EN_LIGNE.largeur : 0
  return enFiche(o, [tete, blocListe(o, lignes.map(l => (creneau && !l.photo ? { ...l, creneau } : l)), placeApres([tete, ...contexte, gestes]) - 8), ...contexte, gestes])
}

// --- Où l'on en est, étape par étape : ce qui est fait, ce qui reste, le but, et d'où l'on vient ---

const PASTILLE_DE: Record<EtatSegment, Parameters<typeof pastilleEtape>[0]> = { fait: 'fait', developpe: 'fait', 'en-cours': 'ici', bloque: 'bloque', 'a-faire': 'avenir' }

// `avant` distingue les clés de ses boutons quand la même fiche s'ouvre depuis deux endroits : une clé dessinée deux fois ne répond plus.
export const ficheEtapes = (o: Outils, c: CommandesBandeau, titre: string, etapes: Segment[], d: Demande | null, but: string, origine: Origine | null, avant = '') =>
  feuille(o, titre, '', [
    empile(o, resumerEtapes(etapes, 7).map((l, i) => {
      const sienne = etapes.find(s => s.nom === l.texte)
      const seLance = d !== null && l.etat === 'a-faire' && sienne !== undefined
      return rang(o, [
        fixe(o, image(o, pastilleEtape(PASTILLE_DE[l.etat], sienne?.part ?? 0, sienne && estAToi(sienne) ? 'toi' : 'encours'), '', 14, 14)),
        souple(o, dire(o, l.texte, l.etat === 'fait' || l.etat === 'a-faire' ? { couleur: GRIS } : { graisse: 'medium' })),
        seLance && auBordDroit(o, lienDit(o, `${avant}lancer-${i}`, 'Lancer', () => c.lancerEtape(d, l.texte))),
      ], { hauteur: 20 })
    }), 4),
    but && ligneDite(o, { icone: 'but', texte: but, detail: 'Le but' }),
    origine && ligneDite(o, { icone: 'origine', texte: origine.titre, detail: 'Vient de là', ...(origine.app ? { geste: lienDit(o, `${avant}jalon-origine`, 'Y aller', () => c.aller(origine.app!, origine.titre)) } : {}) }),
  ])

// --- Ce qui attend une réponse ---

const LUE_EN_FICHE = 480 // au-delà, aucune fiche ne montre une question en entier

// La fiche compte elle-même ce qu'elle montre : une question ou une voie coupée ne propose ni « Oui » ni « Non », seulement d'écrire.
export const ficheQuestion = (o: Outils, sous: string, texte: string, options: string[], gestes: (estLue: boolean) => GesteDit[]) => {
  const tete = blocTitre(o, 'À toi de décider', sous)
  const voies = options.slice(0, 4).map((x, i) => `${String.fromCharCode(65 + i)}. ${x}`)
  const choix = voies.length > 0 && blocLignes(o, voies.map(voie => ({ texte: voie })))
  const toutes = blocGestes(o, gestes(true))
  const estLue = texte.length <= LUE_EN_FICHE && voies.every(voie => seLitEn(voie, 2, LARGEUR_FICHE)) && seLitEntiere(texte, placeApres([tete, choix, toutes]))
  const reponses = estLue ? toutes : blocGestes(o, gestes(false))
  return enFiche(o, [tete, blocQuestion(o, abreger(texte, LUE_EN_FICHE), placeApres([tete, choix, reponses])), choix, reponses])
}

// D'où elle vient, puis ce qu'elle demande, en entier, puis de quoi répondre. `origine` est vide quand elle vient de la dernière réponse d'ici.
// Seul celui qui la dessine sait si elle est lue en entier : il le dit, et reçoit les gestes qui vont avec.
// « bref » : la question seule, quand ce qu'elle engage ne tient pas avec elle.
export type DecisionDite = { ton: 'toi' | 'mal' | 'calme'; origine: string; titre: string; estQuestion: boolean; bref?: string; gestes: (estLue: boolean) => GesteDit[]; fiche: () => JSX.Element }

const LUE_EN_HAUT = 160 // au-delà, la question ne tient plus dans le bandeau

export const direDecision = (o: Outils, c: CommandesBandeau, d: Decision, cle = 'decision'): DecisionDite => {
  if (d.genre === 'brouillon') {
    const gestes = (k: string): GesteDit[] => [
      { cle: `${k}-brouillon`, mot: 'Reprendre', faire: c.prendreBrouillon, style: 'plein' },
      { cle: `${k}-jeter`, mot: 'Jeter', faire: c.jeterBrouillon },
    ]
    return { ton: 'calme', origine: 'Ton texte, mis de côté', titre: abreger(d.texte, 90), estQuestion: false, gestes: () => gestes('retour'), fiche: () => enFiche(o, [blocTitre(o, 'Ton texte, mis de côté'), blocTexte(o, abreger(d.texte, TEXTE_MAX), 14), blocGestes(o, gestes(cle))]) }
  }
  if (d.genre === 'question' || d.genre === 'enfant') {
    const texte = d.genre === 'question' ? d.texte : d.question.texte
    // Ce que la question engage se lit avec elle : un prix, une suppression.
    const entiere = [d.genre === 'question' ? d.enjeu : '', texte].filter(Boolean).join(' ')
    const options = d.genre === 'question' && d.options.length > 0 ? d.options : undefined
    const faire = (s: Sorte) => (d.genre === 'enfant' ? c.repondre(d.question, s) : c.recentrer(direSorte(texte, s)))
    const de = d.genre === 'enfant' ? nomNet(d.de.titre) : ''
    return {
      ton: 'toi',
      origine: de,
      titre: majuscule(entiere),
      estQuestion: true,
      ...(entiere === texte ? {} : { bref: majuscule(texte) }),
      gestes: estLue => gestesDeReponse('retour', texte, estLue && entiere.length <= LUE_EN_HAUT, faire, options),
      fiche: () =>
        ficheQuestion(o, [de && `De ${citer(de)}`, d.genre === 'enfant' ? ilYa(d.question.depuis, o.maintenant) : ''].filter(Boolean).join(' · '), entiere, options ?? [], estLue => [
          ...gestesDeReponse(cle, texte, estLue, faire, options, options !== undefined),
          ...(d.genre === 'enfant' ? [{ cle: `${cle}-aller`, mot: 'Y aller', faire: () => c.aller(d.de.app, d.de.titre) }] : []),
        ]),
    }
  }
  const { livrable, de } = d
  const { demande, projet } = livrable
  const lien = lienDe(projet)
  const note = attendu(projet.note)
  return {
    ton: d.genre === 'blocage' ? 'mal' : 'toi',
    origine: [de ? nomNet(de.titre) : '', note ? projet.nom : d.genre === 'blocage' ? 'Bloqué' : direEcheance(projet.echeance, o.maintenant), d.libere ? `Débloque ${accorder(d.libere, 'demande', 'demandes')}` : ''].filter(Boolean).join(' · '),
    titre: note || projet.nom,
    estQuestion: false,
    gestes: estLue => [{ cle: 'decision-geste', ...gesteSur(c, demande, projet, estLue), style: 'plein' }, ...(lien ? [{ cle: 'decision-ouvrir', mot: 'Ouvrir', faire: () => c.ouvrir(lien) }] : [])],
    fiche: () => ficheLivrable(o, c, `${cle}-livrable`, livrable, true),
  }
}

// --- Ce que la barre propose ---

// Deux travaux proches se jugent à l'œil : celui d'ici, et celui d'avant.
const COTE = { largeur: 154, hauteur: 96 }
const coteACote = (o: Outils, paires: { photo: string; nom: string; mot: string }[]): Bloc => ({
  haut: COTE.hauteur + 4 + 17,
  dessin: rang(o, paires.map(({ photo, nom, mot }) => large(o, COTE.largeur, empile(o, [image(o, vignette(photo, COTE.largeur, COTE.hauteur, 'lien'), nom, COTE.largeur, COTE.hauteur), legende(o, mot)]))), { aligne: 'flex-start' }),
})

const jours = (n: number) => (n < 1 ? "aujourd'hui" : n < 14 ? `il y a ${n} j` : `il y a ${Math.round(n / 7)} semaines`)

export type PropositionDite = { icone: 'suite' | 'ecran' | 'lien' | 'idee'; ton: Ton | null; mot: string; sujet: string; faire: () => unknown; fiche: () => JSX.Element }

export const direProposition = (o: Outils, c: CommandesBandeau, p: Proposition): PropositionDite => {
  const { Box } = o.el
  const seul = (b: JSX.Element) => <Box flexDirection="row">{b}</Box>
  switch (p.genre) {
    case 'suite': {
      const faire = () => c.recentrer(p.texte)
      return { icone: 'suite', ton: 'encours', mot: p.mot, sujet: '', faire, fiche: () => feuille(o, p.mot, 'Se pose dans le champ, tu relis, tu envoies', [corps(o, abreger(p.texte.replace(CURSEUR, '…'), 320), 7)]) }
    }
    case 'etape': {
      // « Ton accord » ne se lance pas : il se donne, dans ses mots.
      if (segmentsEtapes(p.demande).some(s => estAToi(s) && s.nom === p.nom)) {
        const repondre = () => c.gesteDemande(p.demande)
        return { icone: 'suite', ton: 'toi', mot: 'Répondre', sujet: '', faire: repondre, fiche: () => feuille(o, p.nom, 'Attend ta réponse', [corps(o, `Une phrase se pose dans le champ pour ${citer(p.demande.titre)}, tu la finis, tu envoies.`, 3)]) }
      }
      const faire = () => c.lancerEtape(p.demande, p.nom)
      return { icone: 'suite', ton: 'encours', mot: 'Continuer', sujet: '', faire, fiche: () => feuille(o, p.nom, 'Prochaine étape', [corps(o, `Lance cette étape de ${citer(p.demande.titre)}.`, 3)]) }
    }
    case 'skydive': {
      const { mission } = p
      const faire = () => c.lancerMission(mission)
      return {
        icone: 'ecran',
        ton: null,
        mot: 'Skydive',
        sujet: mission.titre,
        faire,
        fiche: () => feuille(o, mission.titre, ['À déléguer à Skydive', mission.duree].filter(Boolean).join(' · '), [mission.debloque ? reponseA(o, 'Débloque', corps(o, mission.debloque, 3)) : null, mission.fini ? reponseA(o, 'Fini si', corps(o, mission.fini, 3)) : null, seul(bouton(o, 'propo-skydive-lancer', 'Lancer', faire, true))]),
      }
    }
    case 'relier': {
      const { demande: autre, mots } = p.lien
      const faire = () => c.relier(p.demande, autre)
      const enVue = (x: Projet | undefined, mot: string) => {
        const photo = x ? o.photos.vignette(x.apercu) : null
        return x && photo ? [{ photo, nom: x.nom, mot }] : []
      }
      return {
        icone: 'lien',
        ton: 'autre',
        mot: 'Relier à',
        sujet: nomNet(autre.titre),
        faire,
        fiche: () => {
          const la = enVue(enImage(autre)[0], majuscule(jours(p.lien.jours)))
          const ici = la.length > 0 ? enVue(enImage(p.demande)[0], 'Ici') : []
          const [seule] = la
          return enFiche(
            o,
            [
              ici.length > 0 && coteACote(o, [...ici, ...la]),
              blocTitre(o, nomNet(autre.titre), `Déjà développé ${jours(p.lien.jours)}, sur le même sujet`),
              mots.length > 0 && blocReponse(o, 'En commun', mots.join(', '), 2),
              blocGestes(o, [
                { cle: 'propo-relier-oui', mot: 'Relier', faire, style: 'borde' },
                ...(autre.app ? [{ cle: 'propo-relier-voir', mot: 'Voir', faire: () => c.aller(autre.app!, autre.titre) }] : []),
                { cle: 'propo-relier-non', mot: 'Non', faire: () => c.nePasRelier(p.demande, autre) },
              ]),
            ],
            seule && ici.length === 0 ? haut => image(o, vignette(seule.photo, LARGEUR_FICHE, haut, 'lien'), seule.nom, LARGEUR_FICHE, haut) : null,
            160,
          )
        },
      }
    }
    case 'ameliorer': {
      const { demande, projet, avis } = p.livrable
      const faire = () => c.ameliorer(demande, projet, p.mieux)
      const photo = o.photos.vignette(projet.apercu)
      return {
        icone: 'idee',
        ton: 'autre',
        mot: 'Améliorer',
        sujet: p.mieux,
        faire,
        fiche: () =>
          enFiche(
            o,
            [blocTitre(o, p.mieux, [projet.nom, avis ? `${direNote(avis.note)} sur 10` : '', avis?.par].filter(Boolean).join(' · ')), blocGestes(o, [{ cle: 'propo-ameliorer-faire', mot: 'Améliorer', faire, style: 'borde' }])],
            photo ? haut => image(o, vignette(photo, LARGEUR_FICHE, haut, iconeDe(projet)), projet.nom, LARGEUR_FICHE, haut) : null,
          ),
      }
    }
    case 'idee': {
      const faire = () => c.prendreIdee(p.demande, p.idee)
      return {
        icone: 'idee',
        ton: 'autre',
        mot: 'Idée',
        sujet: p.idee.titre,
        faire,
        fiche: () =>
          feuille(o, p.idee.titre, p.idee.par ? `Proposée par ${majuscule(p.idee.par)}` : 'Idée', [
            p.idee.pourquoi ? corps(o, p.idee.pourquoi, 4) : null,
            <Box flexDirection="row" columnGap={enColonnes(6)}>
              {bouton(o, 'propo-idee-prendre', 'Prendre', faire, 'borde')}
              {bouton(o, 'propo-idee-ecarter', 'Écarter', () => c.ecarterIdee(p.demande, p.idee))}
            </Box>,
          ]),
      }
    }
  }
}

export const sansImage = (l: Livrable) => iconeDe(l.projet)
export const grise = (o: Outils, texte: string, lignes = 1) => dire(o, texte, { couleur: GRIS, lignes })
