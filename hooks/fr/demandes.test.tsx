// Les règles, seules : pourcentages, projets, ce qui attend la personne, réglages dits avec des mots, phrases préparées.
import type { EngineInterface as Dollar } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import type { Demande, EtatProjet, Projet } from '../../types'
import { su } from './etat'
import { commandesBandeau } from './gestes'
import { MAINTENANT, SESSIONS, app, commun, contexte, etapes, ilYA, registre } from './monde'
import { situer } from './lieux'
import { abreger, estOuiNon, gesteDe, lienDe, nouvelleConversation, poserCurseur, reponse, seServirDe } from './phrases'
import {
  adresseOuvrable,
  attendToi,
  changerAffichage,
  direEcheance,
  direImpact,
  direNouvelles,
  direReglages,
  dossierDe,
  dossierDuProjet,
  enClair,
  estAToi,
  estArretee,
  estFinie,
  etiquetteDe,
  formatCartes,
  impactDe,
  lienConversation,
  lignesAToi,
  lireAffichage,
  lireBrouillon,
  lireCommun,
  lireOrdre,
  lireRegistre,
  nomDossier,
  retenirNom,
  miennes,
  nomsVues,
  nouvellesDepuis,
  ordonnerProjets,
  pourcent,
  pourcentProjet,
  reglagesDe,
  regrouper,
  segmentsDemande,
  segmentsEtapes,
} from './regle'
import { projetDuDossier } from './lieux'
import type { Reglages } from './regle'

const DEMANDES = lireRegistre(registre())
const ICI = miennes(DEMANDES, [SESSIONS.ballon])
const reglages = (a: Parameters<typeof reglagesDe>[1] = {}): Reglages => reglagesDe({}, a)

test('le pourcentage : fini, dit, sinon les étapes et les sous-projets comptés ensemble', async () => {
  const [vol, vitrine] = DEMANDES
  expect(pourcent(vol!)).toBe(Math.round((100 + 100 + 0 + 0 + 67 + 40 + 100) / 7))
  expect(segmentsDemande(vol!)!.length).toBe(7)
  expect(pourcent(vitrine!)).toBe(70)
  expect(pourcent({ ...vol!, statut: 'fini' })).toBe(100)
  expect(pourcent({ ...vol!, etapes: undefined })).toBe(Math.round((67 + 40 + 100) / 3))
  expect(pourcentProjet({ nom: 'x', etat: 'bloque', avant: 'developpe' })).toBe(67)
  expect(pourcentProjet({ nom: 'x', etat: 'deploye', pct: 20 })).toBe(100)
})

test('jamais 100 % ni « finie » tant qu’un morceau reste ouvert', async () => {
  const cochees = [{ nom: 'Plan', fait: true }, { nom: 'Page', fait: true }]
  const d = { ...DEMANDES[0]!, etapes: cochees, projets: [{ nom: 'Page de vente', etat: 'en-cours' as const }] }
  expect(pourcent(d) < 100).toBe(true)
  expect(estFinie(d)).toBe(false)
  expect(pourcent({ ...d, pct: 100 })).toBe(99)
  expect(pourcent({ ...d, projets: [{ nom: 'Page de vente', etat: 'deploye' as const }] })).toBe(100)
})

test('un registre douteux ne casse rien', async () => {
  expect(lireRegistre(null)).toEqual([])
  const lues = lireRegistre({ demandes: [{ titre: 'sans nom de code' }, { id: 'x', titre: 'X', projets: [{ etat: 'fait' }, { nom: 'Page', etat: 'inconnu', echeance: 'demain' }], app: 'ailleurs' }] })
  expect(lues).toHaveLength(1)
  expect(lues[0]?.projets?.map(p => [p.nom, p.etat, p.echeance])).toEqual([['Page', 'en-cours', undefined]])
  expect(lues[0]?.app).toBe(undefined)
})

test('une demande arrêtée ne compte plus, sauf si le mot parle d’autre chose', async () => {
  expect(estArretee({ statut: 'en cours', note: 'ARRÊTÉ le 24/12 : trop cher.' })).toBe(true)
  expect(estArretee({ statut: 'arrete' })).toBe(true)
  expect(estArretee({ statut: 'en cours', note: 'Film 3 arrêté à la relecture, corrigé depuis.' })).toBe(false)
  expect(estArretee({ statut: 'fini', note: 'ARRÊTÉ' })).toBe(false)
})

test('chaque livrable va au projet de sa demande', async () => {
  const ou = (id: string, nom: string) => {
    const demande = DEMANDES.find(d => d.id === id)!
    return dossierDuProjet({ demande, projet: demande.projets!.find(p => p.nom === nom)! })
  }
  expect(ou('ventes', 'Site de Basil')).toBe('verger')
  expect(ou('ventes', 'Voyage au Maroc')).toBe('verger')
  expect(ou('outils', 'Maison Forge')).toBe('systeme')
  expect(ou('outils', "Banc d'essai")).toBe('systeme')
  expect(ou('vol', 'Page de vente')).toBe('demos')
  expect(dossierDe('Démos')).toBe('demos')
  expect(dossierDe('  ')).toBe(null)
})

test('un projet se lit dans le dossier de travail, sur tous les systèmes', async () => {
  const lu = (chemin: string, maison = 'C:/Users/test') => projetDuDossier(chemin, maison)?.nom ?? null
  expect(['C:\\Users\\test\\Documents\\Mon roman', 'C:/code/mon-app/.claude/worktrees/brave-otter', 'D:\\Mariage\\'].map(c => lu(c))).toEqual(['Mon roman', 'mon-app', 'Mariage'])
  expect(['/Users/lea/dev/app-courses', '/Users/lea/dev/boutique/api', '/Users/lea/dev/api'].map(c => lu(c, '/Users/lea'))).toEqual(['app-courses', 'boutique api', 'api'])
  // Ni la maison, ni un rangement, ni un dossier de passage n'est un projet.
  expect(['C:\\Users\\test', 'C:/Users/test/Documents', 'C:/', 'C:/Users/test/AppData/Local/Temp/x', '', '/tmp/essai'].map(c => lu(c))).toEqual([null, null, null, null, null, null])
  expect(['mon-app', 'Mon roman', 'ios_app'].map(n => (retenirNom(n), nomDossier(dossierDe(n)!)))).toEqual(['Mon App', 'Mon roman', 'iOS App'])
})

test('un nom entre guillemets n’attend personne', async () => {
  const attend = (note: string) => attendToi({ note, etat: 'en-cours' })
  expect(attend('« À toi » bouclée et essayée ; assemblage en cours')).toBe(false)
  expect(attend('La vue “À toi” est prête, le bouton "ton accord" aussi')).toBe(false)
  expect(attend('Attend ton « oui » pour partir')).toBe(true)
  expect(attend('Tout est prêt, c’est à toi')).toBe(true)
  expect(attend('Il manque ton accord sur la vue « Carte »')).toBe(true)
})

test('l’étape en cours peut attendre la personne, sauf si la demande dit le contraire', async () => {
  const etapes = (...noms: string[]) => noms.map(nom => ({ nom: nom.replace('*', ''), fait: nom.endsWith('*') }))
  expect(attendToi({ etapes: etapes('Relevé des coûts*', 'Ton accord', 'Coupures') })).toBe(true)
  expect(attendToi({ etapes: etapes('Relevé des coûts*', 'Ton accord*', 'Coupures') })).toBe(false)
  expect(attendToi({ etapes: etapes('Relevé des coûts', 'Ton accord') })).toBe(false)
  expect(attendToi({ attend: 'rien', etapes: etapes('Ton accord') })).toBe(false)
})

test('seule l’étape du moment se dit « À toi », jamais une étape faite ou à venir', async () => {
  const aToi = (...noms: string[]) => segmentsEtapes({ etapes: noms.map(nom => ({ nom: nom.replace('*', ''), fait: nom.endsWith('*') })) }).filter(estAToi).map(s => s.nom)
  expect(aToi('Relevé*', 'Ton accord', 'Coupures')).toEqual(['Ton accord'])
  expect(aToi('Relevé', 'Ton accord')).toEqual([])
  expect(aToi('Ton accord*', 'Coupures')).toEqual([])
})

test('« À toi » suit ce dont la barre parle', async () => {
  const lignes = (portee: 'conversation' | 'projet' | 'tous') =>
    lignesAToi({ ici: ICI, demandes: DEMANDES, commun: lireCommun(commun()), app: app(SESSIONS.ballon), maintenant: MAINTENANT, caches: new Map(), portee, dossier: 'demos' }).map(l =>
      l.genre === 'projet' ? l.projet.nom : l.question.texte,
    )
  expect(lignes('conversation')).toEqual(['Réservation'])
  expect([...lignes('projet')].sort()).toEqual(['Je garde la toiture en ardoise ?', 'Réservation'])
  expect(lignes('tous')).toHaveLength(5)
})

test('« À toi » dit tout ce qui attend dans le projet, le plus pressé d’abord', async () => {
  const r = registre()
  const vitrine = r.demandes.find(d => d.id === 'vitrine') as unknown as { projets: unknown[] }
  vitrine.projets.push({ nom: 'Choix de la photo', etat: 'developpe', attend: 'toi', etatLe: ilYA(10), maj: ilYA(10) })
  const demandes = lireRegistre(r)
  const lignes = (portee: 'conversation' | 'projet') =>
    lignesAToi({ ici: miennes(demandes, [SESSIONS.ballon]), demandes, commun: lireCommun(commun()), app: app(SESSIONS.ballon), maintenant: MAINTENANT, caches: new Map(), portee, dossier: 'demos' }).map(l =>
      l.genre === 'projet' ? l.projet.nom : l.question.texte,
    )
  expect(lignes('projet')).toEqual(['Réservation', 'Je garde la toiture en ardoise ?', 'Choix de la photo'])
  expect(lignes('conversation')).toEqual(['Réservation'])
})

test("l'effet sur le projet : ce qui s'y fait ici, ce que ça débloque", async () => {
  expect(direImpact(impactDe('demos', DEMANDES, ICI, MAINTENANT))).toBe('1 des 2 demandes en cours se fait ici · débloque 1 autre travail')
  expect(direImpact(impactDe('demos', DEMANDES, ICI, MAINTENANT), true)).toBe('1 demande sur 2 ici')
  expect(direImpact(impactDe('demos', DEMANDES, [], MAINTENANT))).toBe("Rien d'ici n'y compte encore")
  const finie = DEMANDES.map(d => (ICI.includes(d) ? { ...d, statut: 'fini', finiLe: ilYA(60), maj: ilYA(60) } : d))
  expect(direImpact(impactDe('demos', finie, finie.slice(0, ICI.length), MAINTENANT))).toBe('1 demande finie ici cette semaine')
})

test('un livrable repart dans le projet de sa demande', async () => {
  const demande = DEMANDES.find(d => d.id === 'ventes')!
  const basil = demande.projets!.find(p => p.nom === 'Site de Basil')!
  expect(nouvelleConversation(demande, basil, gesteDe(demande, basil))).toContain('Dossier : Verger')
})

test('un travail débloqué dans un autre projet se compte sans être nommé', async () => {
  const r = registre()
  ;(r.demandes[0] as unknown as { debloque: string[] }).debloque = ['vitrine', 'pub']
  const demandes = lireRegistre(r)
  const i = impactDe('demos', demandes, miennes(demandes, [SESSIONS.ballon]), MAINTENANT)
  expect(i.debloque.map(d => d.id)).toEqual(['vitrine'])
  expect(direImpact(i)).toContain('débloque 2 autres travaux')
})

test('un livrable refusé garde sa place et sa raison, sans peser ni rien demander', async () => {
  const avecRefus = (etat: string) => {
    const r = registre()
    const vol = r.demandes[0] as unknown as { projets: unknown[] }
    vol.projets.unshift({ nom: 'Affiche rose', etat, avant: 'developpe', apercu: 'C:/a/rose.png', attend: 'toi', echeance: '2026-12-24', note: 'Trop rose.', etatLe: ilYA(5), maj: ilYA(5) })
    return lireRegistre(r)
  }
  const refusees = avecRefus('refuse')
  const [vol] = refusees
  const affiche = vol!.projets![0]!
  expect(affiche.etat).toBe('refuse')
  // Ni dans le %, ni dans la barre.
  expect(pourcent(vol!)).toBe(pourcent(DEMANDES[0]!))
  expect(segmentsDemande(vol!)!.length).toBe(7)
  // Il ne réclame rien et ne s'annonce pas : la décision vient de la personne. Le même livrable non refusé, si.
  const aToi = (demandes: typeof refusees) =>
    lignesAToi({ ici: miennes(demandes, [SESSIONS.ballon]), demandes, commun: lireCommun(commun()), app: app(SESSIONS.ballon), maintenant: MAINTENANT, caches: new Map(), portee: 'conversation', dossier: 'demos' }).map(l =>
      l.genre === 'projet' ? l.projet.nom : l.question.texte,
    )
  expect(aToi(refusees)).toEqual(['Réservation'])
  expect(aToi(avecRefus('developpe'))).toEqual(['Affiche rose', 'Réservation'])
  expect(nouvellesDepuis(refusees, MAINTENANT - 3600_000)).toEqual([])
  expect(nouvellesDepuis(avecRefus('developpe'), MAINTENANT - 3600_000)).toHaveLength(1)
  expect(etiquetteDe(affiche, false, MAINTENANT)).toBe(null)
  // Dernier, malgré son image et sa date toute fraîche.
  expect(ordonnerProjets(vol!.projets!, MAINTENANT).at(-1)?.nom).toBe('Affiche rose')
  // Un seul geste : le refaire autrement, en repartant de la raison.
  const geste = gesteDe(vol!, affiche)
  expect(geste.verbe).toBe('Refaire autrement')
  expect(geste.texte).toContain('Trop rose.')
})

test('l’avis, le refus et les liens se lisent sans confiance', async () => {
  const lire = (projet: Record<string, unknown>, demande: Record<string, unknown> = {}) => {
    const [d] = lireRegistre({ demandes: [{ id: 'a', titre: 'Affiche', projets: [{ nom: 'Page', etat: 'developpe', ...projet }], ...demande }] })
    return { ...d!, page: d!.projets![0]! }
  }
  const avis = (v: unknown) => lire({ avis: v }).page.avis
  expect(avis({ note: 8.24, par: ' Juge  visuel ', le: ilYA(5), mieux: ['Aérer le bas', '', 3, 'x'.repeat(90), 'c', 'd', 'e'] })).toEqual({
    note: 8.2, par: 'Juge visuel', le: ilYA(5), mieux: ['Aérer le bas', 'x'.repeat(80), 'c', 'd'],
  })
  expect([avis({ note: 14, par: 'x'.repeat(70) }), avis({ note: -3, par: 'Astra', mieux: 'tout' })]).toEqual([{ note: 10, par: 'x'.repeat(60) }, { note: 0, par: 'Astra' }])
  for (const abime of [null, 8, [], {}, { note: '8', par: 'Astra' }, { note: 8 }, { note: 8, par: ' ' }, { note: NaN, par: 'Astra' }]) expect(avis(abime)).toBe(undefined)

  // Un refus ne vaut que tant que le livrable est refusé ; abîmé ou écrit avant ce champ, il se recompose.
  const refus = { le: ilYA(5), raison: 'Trop rose.', avant: 'bloque', garde: { note: 'Il manque le logo.' } }
  expect(lire({ refus }).page.refus).toBe(undefined)
  expect(lire({ etat: 'refuse', refus }).page.refus).toEqual({ le: ilYA(5), raison: 'Trop rose.', avant: 'bloque' })
  expect(lire({ etat: 'refuse', refus: { le: ilYA(5), avant: 'fait' }, note: 'Page prête.' }).page.refus).toEqual({ le: ilYA(5), avant: 'fait' })
  expect(lire({ etat: 'refuse', avant: 'developpe', note: 'Trop rose.', etatLe: ilYA(9) }).page.refus).toEqual({ le: ilYA(9), raison: 'Trop rose.', avant: 'developpe' })
  for (const abime of [null, 'non', [], {}, { avant: 'refuse' }]) expect(lire({ etat: 'refuse', refus: abime, maj: ilYA(3) }).page.refus).toEqual({ le: ilYA(3), avant: 'en-cours' })

  const ailleurs = app(SESSIONS.ballon)
  const liee = lire({}, { lies: ['b', '', 3], nonLies: ['c'], origine: { app: ailleurs, titre: 'Campagne', ordre: 'x' } })
  expect([liee.lies, liee.nonLies, liee.origine]).toEqual([['b'], ['c'], { app: ailleurs, titre: 'Campagne' }])
  for (const abime of [null, 'b', {}, 4]) {
    const d = lire({}, { lies: abime, nonLies: abime, origine: abime })
    expect([d.lies, d.nonLies, d.origine]).toEqual([undefined, undefined, undefined])
  }
  for (const faux of ['https://exemple.fr', 'local_', 'local_a/b', '']) expect(lire({}, { origine: { app: faux, titre: 'Campagne' } }).origine).toBe(undefined)
})

test('une demande dont tout est refusé, sauf ce qui est fait, est finie', async () => {
  const d = { ...DEMANDES[0]!, etapes: undefined, projets: [{ nom: 'Page', etat: 'fait' as const }, { nom: 'Affiche', etat: 'refuse' as const }] }
  expect(pourcent(d)).toBe(100)
  expect(estFinie(d)).toBe(true)
  expect(pourcent({ ...d, projets: [{ nom: 'Affiche', etat: 'refuse' as const }] })).toBe(0)
})

test('les réglages, au clic ou avec des mots', async () => {
  expect(reglages()).toEqual({ portee: 'projet', niveau: 'tout', disposition: 'retour', blocs: { etapes: true, images: true, impact: true, demandes: true, atoi: true }, dossier: null, demande: null, noms: true, fond: 'transparent' })
  expect(reglagesDe({ niveau: 'ligne', blocs: { images: false } }, { niveau: 'tout' })).toMatchObject({ niveau: 'tout', blocs: { images: false, etapes: true } })
  expect(changerAffichage({ niveau: 'ligne', blocs: { images: false } }, { niveau: null, blocs: { impact: false } })).toEqual({ blocs: { images: false, impact: false } })
  expect(lireAffichage({ niveau: 'énorme', portee: 'tous', blocs: 3 })).toEqual({ portee: 'tous' })
  expect(lireOrdre('moins', 'tout')).toEqual({ genre: 'regler', changement: { niveau: 'ligne' } })
  expect(lireOrdre('plus', 'ligne')).toEqual({ genre: 'regler', changement: { niveau: 'tout' } })
  expect(lireOrdre('plus', 'tout')).toEqual({ genre: 'regler', changement: { niveau: 'detail' } })
  expect(lireOrdre('plus', 'detail')).toEqual({ genre: 'regler', changement: { niveau: 'detail' } })
  expect(lireOrdre('moins', 'detail')).toEqual({ genre: 'regler', changement: { niveau: 'tout' } })
  expect(lireOrdre('cette conversation', 'tout')).toEqual({ genre: 'regler', changement: { portee: 'conversation' } })
  expect(lireOrdre('Réglages', 'tout')).toEqual({ genre: 'reglages' })
  expect(lireOrdre('parcours', 'tout')).toEqual({ genre: 'regler', changement: { disposition: 'parcours' } })
  expect(lireOrdre('en liste', 'tout')).toEqual({ genre: 'regler', changement: { disposition: 'liste' } })
  expect(lireAffichage({ disposition: 'galerie' })).toEqual({ disposition: 'galerie' })
  expect(lireAffichage({ disposition: 'cercle' })).toEqual({})
  expect(reglagesDe({ disposition: 'galerie' }, { disposition: 'parcours' }).disposition).toBe('parcours')
  expect(lireOrdre('montgolfière', 'tout')).toBe(null)
  expect(direReglages(reglages({ portee: 'tous', niveau: 'essentiel' }))).toBe("La barre parle de tous tes projets, avec l'essentiel, en vue Tableau.")
})

test('les nouvelles : ce qui a bougé depuis, regroupé', async () => {
  const demandes = lireRegistre({
    demandes: [
      {
        id: 'n',
        titre: 'Nouvelle page',
        etapes: ['Un', 'Deux', 'Trois'].map(nom => ({ nom, fait: true, le: ilYA(30) })).concat([{ nom: 'Quatre', fait: false, le: ilYA(30) }]),
        projets: [{ nom: 'Page du matin', etat: 'deploye', etatLe: ilYA(20) }],
      },
    ],
  })
  expect(direNouvelles(nouvellesDepuis(demandes, MAINTENANT - 3600_000))).toBe('« Page du matin » est en ligne, 3 étapes faites')
  expect(regrouper(nouvellesDepuis(demandes, MAINTENANT - 3600_000)).map(n => n.n)).toEqual([1, 3])
  expect(nouvellesDepuis(demandes, 0)).toEqual([])
  expect(nouvellesDepuis(demandes, MAINTENANT - 60_000)).toEqual([])
})

test('les dates et les étiquettes se lisent sans calcul', async () => {
  const dit = (jour: string) => direEcheance(jour, MAINTENANT)
  expect(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28', '2027-01-06'].map(dit)).toEqual(['Passée hier', "Aujourd'hui", 'Demain', 'Dans 4 jours', 'Le 6 janvier'])
  const p: Projet = { nom: 'Affiche', etat: 'developpe', attend: 'toi', echeance: '2026-12-25' }
  expect(etiquetteDe(p, true, MAINTENANT)?.texte).toBe('À toi · demain')
  expect(etiquetteDe({ nom: 'Affiche', etat: 'developpe' }, true, MAINTENANT)?.texte).toBe('Nouveau')
  expect(etiquetteDe({ nom: 'Affiche', etat: 'developpe' }, false, MAINTENANT)).toBe(null)
})

test('le nom des vues ne se devine pas', async () => {
  expect(nomsVues({ vues: 2, genreVues: 'page' })).toEqual(['Haut', 'Téléphone'])
  expect(nomsVues({ vues: 4, genreVues: 'film' })).toEqual(['Début', 'Premier tiers', 'Deuxième tiers', 'Fin'])
  expect(nomsVues({ vues: 2, genreVues: 'images' })).toEqual(['Vue 1', 'Vue 2'])
})

test('seules des adresses connues s’ouvrent', async () => {
  expect(adresseOuvrable('https://exemple.vercel.app')).toBe('https://exemple.vercel.app')
  expect(adresseOuvrable('C:/projet vol/index.html')).toBe('file:///C:/projet%20vol/index.html')
  for (const refusee of ['javascript:alert(1)', 'C:/outils/lancer.exe', 'claude://code/new?q=x', 'file://serveur/partage/a.html', '', null]) expect(adresseOuvrable(refusee)).toBe(null)
  expect(lienConversation(app(SESSIONS.forge))).toBe(`claude://claude.ai/epitaxy/${app(SESSIONS.forge)}`)
  expect(lienConversation('local_x"&calc')).toBe(null)
  expect(lienDe({ lien: 'https://exemple.vercel.app', note: 'Ne pas cliquer : page de test.' })).toBe(null)
})

test('les phrases préparées disent quoi faire, et rien ne part sans accord', async () => {
  const vol = DEMANDES[0]!
  const [page, reservation] = vol.projets!
  expect(gesteDe(vol, reservation!).texte).toContain('Réservation')
  expect(gesteDe(vol, page!, 'Téléphone')).toMatchObject({ verbe: 'Corriger cette vue' })
  expect(gesteDe(vol, page!, 'Téléphone').texte).toContain('Téléphone')
  expect(estOuiNon('Je lance la publicité ce soir ?')).toBe(true)
  expect(estOuiNon('Tu préfères la bleue ou la verte ?')).toBe(false)
  expect(estOuiNon('Quel prix je mets ?')).toBe(false)
  for (const fermee of ['Tu la montres au client ce soir ?', 'La page te va-t-elle ?', 'Alors, on publie ?', 'C’est bon pour toi ?', 'Peut-on couper la musique ?']) expect([fermee, estOuiNon(fermee)]).toEqual([fermee, true])
  for (const ouverte of ['Tu en penses quoi ?', 'Tu me donnes la date ?', 'On publie quand ?', 'Une préférence ?', 'Tu préfères laquelle ?', 'Que veux-tu garder ?', 'À qui l’envoies-tu ?', 'Qu’en penses-tu ?']) expect([ouverte, estOuiNon(ouverte)]).toEqual([ouverte, false])
  expect(reponse('Je lance la publicité ce soir ?', true)).toContain('Je lance la publicité ce soir ?')
  expect(poserCurseur('Avant ▮ après')).toEqual({ texte: 'Avant  après', curseur: 6 })
})

test('la phrase qui relie dit quoi lire, et où', async () => {
  const autre: Demande = { id: 'phare', titre: 'Carte du phare', session: null, front: null, statut: 'fini' }
  const ou = (suite: Partial<Demande>) => /\((.*)\) et sers/.exec(seServirDe(DEMANDES[0]!, { ...autre, ...suite }))?.[1]
  const page = (etat: EtatProjet) => ({ nom: etat, etat, lien: `https://${etat}.fr` })
  expect(ou({ lien: 'C:/phare/index.html', app: 'local_phare' })).toBe('C:/phare/index.html, conversation local_phare')
  // Ce qui est fini d'abord ; ce qui est refusé, jamais, ni un lien que sa note demande de laisser.
  expect(ou({ projets: [page('refuse'), page('en-cours'), page('fait')] })).toBe('https://fait.fr')
  expect(ou({ projets: [page('refuse'), page('en-cours')] })).toBe('https://en-cours.fr')
  expect(ou({ lien: 'https://exemple.fr', note: 'Ne pas cliquer.', projets: [page('refuse')] })).toBe('« phare » dans le suivi')
})

test('les textes longs se coupent proprement', async () => {
  const long = `Première phrase utile. ${'mot '.repeat(120)}`
  expect(abreger(long, 80).length <= 81).toBe(true)
  expect(abreger('Courte.')).toBe('Courte.')
  expect(enClair('**Gras** et [lien](https://a.fr/b)')).toBe('Gras et lien')
  expect(lireBrouillon({ texte: 'Oui', sujet: 'x', ts: MAINTENANT - 2 * 24 * 3600_000 }, MAINTENANT)).toBe(null)
  expect(lireBrouillon({ texte: 'Oui', sujet: 'x', ts: MAINTENANT - 60_000 }, MAINTENANT)?.texte).toBe('Oui')
})

test('les images gardent leur taille, du plus étroit au plus large', async () => {
  for (const colonnes of [20, 30, 45, 60, 85, 140]) {
    const f = formatCartes(colonnes)
    expect(f.places >= 2 && f.places <= 4 && f.largeur <= 200 && f.hauteur <= 108).toBe(true)
  }
})

// --- Ce qu'un clic écrit au registre ---

// Un moteur imité : l'outil du registre y change le livrable comme le vrai, et rien ne se lance. L'heure ne revient jamais en
// arrière d'un essai à l'autre : deux clics trop proches n'en font qu'un.
let heure = MAINTENANT
const cliquer = async () => {
  const r = registre() as unknown as { demandes: Demande[] }
  const m = { enPanne: false, lances: [] as string[], champ: '', depots: [] as string[] }
  const run = async (argv: string[]) => {
    m.lances.push(argv.slice(2).join(' '))
    heure += 1000
    const p = r.demandes.find(d => d.id === argv[3])?.projets?.find(x => x.nom === argv[4])
    if (p && !m.enPanne) p.etat = argv[2] === 'refuser' ? 'refuse' : 'developpe'
    return { exitCode: m.enPanne ? 1 : 0, stdout: '', stderr: '' }
  }
  const fill = async ({ text, mode }: { text: string; mode: string }) => {
    m.champ = mode === 'append' ? m.champ + text : text
    return { isFilled: true, text: m.champ }
  }
  const $ = {
    env: { get: async (nom: string) => (nom === 'USERPROFILE' ? 'C:/Users/test' : undefined) },
    session: { info: async () => ({ platform: 'windows' }) },
    clock: { now: async () => (heure += 1000), after: () => ({ cancel: () => undefined }) },
    fs: { stat: async () => ({ mtimeMs: heure, size: 1 }), read: async () => JSON.stringify(r), write: async (_: string, texte: string) => void m.depots.push(texte), rename: async () => undefined },
    plugin: { root: Promise.resolve('C:/mods/progress-bar') },
    process: { run },
    prompt: { read: async () => ({ text: m.champ, cursor: m.champ.length }), fill },
    store: { get: async () => true },
    ui: { invalidate: async () => undefined },
  } as unknown as Dollar
  await situer($)
  su.contexte = contexte(SESSIONS.ballon, 'Site de vols en ballon', 'demos')
  su.demandes = lireRegistre(r)
  su.confirmation = null
  const [vol, vitrine] = su.demandes
  return { m, c: commandesBandeau($), vol: vol!, page: vol!.projets![0]!, vitrine: vitrine! }
}
const dit = () => su.confirmation?.texte
const ECHEC = "Ça n'a pas marché. Réessaie dans un instant."

test('refuser un livrable le retire aussitôt, ferme sa fiche, et se défait', async () => {
  const { m, c, vol, page } = await cliquer()
  const etat = () => su.demandes[0]!.projets![0]!.etat
  c.ouvrirFiche(vol, page)
  await c.refuser(vol, page)
  expect([etat(), su.ecran.fiche, dit()]).toEqual(['refuse', null, 'Retiré de la barre.'])
  await c.retirer()
  expect([etat(), dit()]).toEqual(['developpe', 'Remis dans la barre.'])
  expect(m.lances).toEqual(['refuser vol Page de vente', 'reprendre vol Page de vente'])
  // La fiche d'un autre livrable reste ouverte.
  c.ouvrirFiche(vol, vol.projets![1]!)
  await c.refuser(vol, page)
  expect(su.ecran.fiche?.projet).toBe('Réservation')
  // L'annulation peut rater, elle aussi : elle le dit.
  m.enPanne = true
  await c.retirer()
  expect([etat(), dit()]).toEqual(['refuse', ECHEC])
})

test('valider dit le livrable fait ; se dédire lui rend tout ce qu’il portait', async () => {
  const { m, c, vol, page } = await cliquer()
  Object.assign(page, { suite: 'Relire le bas', echeance: '2026-12-28' })
  await c.valider(vol, page)
  expect([m.lances, dit(), m.champ]).toEqual([['projet vol Page de vente --etat fait'], 'Validé.', ''])
  await c.retirer()
  expect(m.lances.at(-1)).toBe('projet vol Page de vente --etat developpe --suite Relire le bas --echeance 2026-12-28')
})

test('relier garde le lien et pose la phrase ; écarter ne pose rien', async () => {
  const { m, c, vol, vitrine } = await cliquer()
  await c.relier(vol, vitrine)
  expect(m.champ).toBe(`Lis « Vitrine du couvreur » (conversation ${app(SESSIONS.vitrine)}) et sers-t'en ici, pour « Site de vols en ballon ». Dis-moi d'abord en trois lignes ce qu'on en reprend, puis continue.`)
  expect(dit()).toBe('Écrit dans ton champ. Relis, puis envoie.')
  // La phrase se retire, le lien reste.
  await c.retirer()
  expect([m.champ, m.lances]).toEqual(['', ['relier vol vitrine']])
  await c.nePasRelier(vol, vitrine)
  expect([m.champ, m.lances.at(-1), dit()]).toEqual(['', 'delier vol vitrine', 'Je ne le proposerai plus.'])
})

test('améliorer pose une phrase là où le livrable se travaille, sans rien écrire au registre', async () => {
  const { m, c, vol, page, vitrine } = await cliquer()
  const phrase = 'Améliore « Page de vente » : Aérer le bas. Garde le reste tel quel, puis montre-moi le résultat.'
  await c.ameliorer(vol, page, 'Aérer le bas.')
  expect([m.champ, m.lances]).toEqual([phrase, []])
  await c.ameliorer(vitrine, vitrine.projets![0]!, 'Agrandir la photo')
  expect(m.champ).toBe(phrase)
  expect(m.depots.at(-1)).toContain('Améliore « Vitrine ardoise » : Agrandir la photo. Garde le reste tel quel')
  expect(m.lances).toEqual([`claude://claude.ai/epitaxy/${app(SESSIONS.vitrine)}`])
})

test('un outil qui échoue le dit, et rien ne change', async () => {
  const { m, c, vol, page, vitrine } = await cliquer()
  m.enPanne = true
  for (const geste of [() => c.refuser(vol, page), () => c.reprendre(vol, page), () => c.relier(vol, vitrine), () => c.nePasRelier(vol, vitrine)]) {
    su.confirmation = null
    await geste()
    expect(dit()).toBe(ECHEC)
  }
  expect([m.champ, su.demandes[0]!.projets![0]!.etat]).toEqual(['', 'developpe'])
})

test('n’attend la personne que ce qui l’attend vraiment : ni un mot cité, ni un travail arrêté, ni ce que Claude doit faire', () => {
  const siennes = (suite: Partial<Demande> = {}) => segmentsEtapes({ etapes: etapes('Relevé*', 'Ton accord', 'Coupures'), ...suite }).filter(estAToi).map(s => s.nom)
  for (const suite of [{}, { attend: 'toi' }] as Partial<Demande>[]) expect(siennes(suite)).toEqual(['Ton accord'])
  for (const suite of [{ attend: 'claude' }, { attend: 'rien' }, { statut: 'arrete' }] as Partial<Demande>[]) expect(siennes(suite)).toEqual([])
  const citee = etapes('Relevé*', 'Corriger « À toi » dans la barre')
  expect(segmentsEtapes({ etapes: citee }).some(estAToi)).toBe(false)
  expect(attendToi({ etapes: citee })).toBe(false)
})
