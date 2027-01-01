// La barre au-dessus du champ : ce dont elle parle, combien elle en dit, et ce que font ses boutons.
import { expect } from 'claude-code/testing'

import { BASE, MAINTENANT, PROPRE, SESSIONS, aLEcran, app, appuyer, auSurvol, commander, contexte, essai, existe, fiche, ilYA, imagesALEcran, intrus, lignesPermises, lu, marque, monterBarre, ouvrirMonde, poser, redessine, registre, vu } from './monde'
import type { Monte, Moteur } from './monde'

const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`
const PARTOUT = `${BASE}/affichages/defaut.json`

// --- Elle ne parle que de cette conversation et de son projet ---

essai("aucun autre projet dans la barre d'une conversation", async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  const ici = await vu(monte)
  for (const attendu of ['Site de vols en ballon', 'Page de vente', marque('ballon')]) expect(ici).toContain(attendu)
  expect(intrus(ici, 'demos')).toEqual([])

  await appuyer(monte, 'onglet-dossier')
  const projet = await vu(monte)
  for (const attendu of ['Vitrine du couvreur', marque('vitrine')]) expect(projet).toContain(attendu)
  expect(intrus(projet, 'demos')).toEqual([])

  await appuyer(monte, 'onglet-atoi')
  const aToi = await vu(monte)
  for (const attendu of ['Réservation', 'toiture en ardoise']) expect(aToi).toContain(attendu)
  expect(intrus(aToi, 'demos')).toEqual([])
})

// La conversation du ballon (Démos) porte aussi une demande de Verger.
const deuxProjets = () => {
  const r = registre()
  const ventes = r.demandes.find(d => d.id === 'ventes') as unknown as { session: string; app: string; titre: string }
  Object.assign(ventes, { session: SESSIONS.ballon, app: app(SESSIONS.ballon) })
  return { r, titre: ventes.titre }
}

essai('une conversation qui sert deux projets n’en raconte qu’un, et dit combien elle en porte', async ($, on) => {
  const { r, titre } = deuxProjets()
  const monte = await monterBarre($, ouvrirMonde(on, { registre: r }))
  expect(await auSurvol(monte, 'zone-ici')).toContain('+ 1 demande pour un autre projet')
  expect((await vu(monte)).includes(titre)).toBe(false)
  for (const onglet of ['onglet-ici', 'onglet-dossier', 'onglet-atoi']) {
    await appuyer(monte, onglet)
    expect(intrus(await vu(monte), 'demos')).toEqual([])
  }
})

essai('réglée sur la conversation seule, elle montre les deux', async ($, on) => {
  const { r, titre } = deuxProjets()
  const monde = ouvrirMonde(on, { registre: r })
  poser(monde, REGLAGE, { niveau: 'tout', portee: 'conversation' })
  const ici = await vu(await monterBarre($, monde))
  expect(ici).toContain(titre)
  expect(ici.includes('pour un autre projet')).toBe(false)
})

essai('ses livrables, tous, avec leur état, et la fiche de chacun', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  const ici = await aLEcran(monte)
  for (const attendu of ['Page de vente, Prêt', 'Réservation, À toi', 'Ouvrir le site : Vieux site']) expect(ici).toContain(attendu)
  // Quatre étapes (deux faites) et trois livrables (67, 40 et 100) : un seul compte, dit dans l'en-tête.
  expect(await vu(monte)).toContain('58 %')
  await appuyer(monte, 'ouvrir-vol:Page de vente')
  expect(await existe(monte, 'fiche-fermer')).toBe(true)
  expect(await aLEcran(monte)).toContain('Page de vente')
  await appuyer(monte, 'fiche-fermer')
  expect(await existe(monte, 'fiche-fermer')).toBe(false)
})

essai('un livrable refusé sort de la barre et du compte, et se reprend d’un clic', async ($, on) => {
  const r = registre()
  const vol = r.demandes[0] as unknown as { projets: unknown[] }
  vol.projets.unshift({ nom: 'Affiche rose', etat: 'refuse', avant: 'developpe', apercu: 'C:/a/rose.png', note: 'Trop rose.', etatLe: ilYA(5), maj: ilYA(5) })
  const monte = await monterBarre($, ouvrirMonde(on, { registre: r }))
  expect(await vu(monte)).toContain('58 %')
  for (const onglet of ['onglet-ici', 'onglet-dossier', 'onglet-atoi']) {
    await appuyer(monte, onglet)
    expect((await aLEcran(monte)).filter(texte => texte.includes('Affiche rose'))).toEqual([])
  }
  await appuyer(monte, 'onglet-ici')
  await appuyer(monte, 'vue-galerie')
  await appuyer(monte, 'montrer-grille')
  expect(await aLEcran(monte)).toContain('1 création refusée')
  await appuyer(monte, 'filtre-refuse')
  expect(await aLEcran(monte)).toContain('Affiche rose, Refusé')
  expect(await existe(monte, 'reprendre-0')).toBe(true)
})

essai("tous les projets, seulement quand il l'a demandé", async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { fichiers: { [REGLAGE]: '{"portee":"tous"}' } }))
  await appuyer(monte, 'onglet-atoi')
  const aToi = await vu(monte)
  expect(aToi).toContain('Affiche du vendredi')
  expect(aToi).toContain('Je lance la publicité')
  expect(aToi).toContain('toiture en ardoise')
})

essai('une conversation Verger ne montre rien de Forge, ni ses images ni ses questions', async ($, on) => {
  const id = SESSIONS.neuve
  const monte = await monterBarre($, ouvrirMonde(on, { id, contexte: contexte(id, 'Une autre page', 'verger') }))
  for (const vue of ['vue-retour', 'vue-carte', 'vue-galerie']) {
    await appuyer(monte, 'onglet-dossier')
    await appuyer(monte, vue)
    expect(intrus(await vu(monte), 'verger')).toEqual([])
  }
  expect(await vu(monte)).toContain(marque('maroc'))
  await appuyer(monte, 'onglet-atoi')
  const aToi = await vu(monte)
  expect(aToi).toContain('À toi : 1')
  expect(aToi).toContain('Site de Basil')
  expect(intrus(aToi, 'verger')).toEqual([])
})

essai('une conversation Forge ne voit que les siens', async ($, on) => {
  const id = SESSIONS.neuve
  const monte = await monterBarre($, ouvrirMonde(on, { id, contexte: contexte(id, 'Suite des affiches', 'forge') }))
  await appuyer(monte, 'onglet-dossier')
  await appuyer(monte, 'vue-galerie')
  const images = await vu(monte)
  expect(images).toContain(marque('affiche'))
  expect([marque('basil'), marque('forge'), marque('maroc'), marque('banc'), marque('ballon')].filter(nom => images.includes(nom))).toEqual([])
  await appuyer(monte, 'onglet-atoi')
  const aToi = await vu(monte)
  for (const attendu of ['Je lance la publicité', 'Affiche du vendredi']) expect(aToi).toContain(attendu)
  expect(intrus(aToi, 'forge')).toEqual([])
})

// --- Plus ou moins d'infos ---

const enVerger = (suite: object = {}) => ({ id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Une autre page', 'verger'), ...suite })

essai('ce qui attend sans date dans son projet se compte aussi', async ($, on) => {
  const r = registre()
  const ventes = r.demandes.find(d => d.id === 'ventes') as unknown as { projets: { nom: string; attend?: string }[] }
  ventes.projets.find(p => p.nom === 'Voyage au Maroc')!.attend = 'toi'
  const monte = await monterBarre($, ouvrirMonde(on, enVerger({ registre: r })))
  await appuyer(monte, 'onglet-atoi')
  const aToi = await vu(monte)
  expect(aToi).toContain('À toi : 2')
  expect(aToi).toContain('Voyage au Maroc')
  expect(intrus(aToi, 'verger')).toEqual([])
})

const LARGEURS = [60, 85, 140]
const QUESTIONS = [
  'Je garde la toiture en ardoise ?',
  'Je remplace la photo du haut par celle du toit en ardoise, avec un cadrage plus large et la lumière du matin, et je garde le reste ?',
  `Je refais la page entière, ${'avec les photos du chantier, les prix et les avis des clients, '.repeat(8)}sans te la montrer avant ?`,
]
const pose = (texte: string, heures = 1) => ({ app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur', projet: 'Démos', texte, depuis: MAINTENANT - heures * 3600_000, type: 'attend' })
const enCommun = (questions: object[], faitA = MAINTENANT) => ({ faitA, questions, sessions: [], credit: null })

for (const colonnes of [45, ...LARGEURS])
  essai(`« Oui » et « Non » seulement sous une question lue en entier, à ${colonnes} colonnes`, async ($, on) => {
    const seule = { ...pose(''), app: 'local_99999999-0000-4000-8000-000000000009', titre: 'Film du matin', projet: 'Films' }
    const monde = ouvrirMonde(on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Un film', 'films'), commun: enCommun([]) })
    const monte = await monterBarre($, monde, colonnes)
    await appuyer(monte, 'onglet-atoi')
    for (const [i, texte] of QUESTIONS.entries()) {
      poser(monde, `${BASE}/commun.json`, enCommun([{ ...seule, texte }], MAINTENANT + i + 1))
      await monde.horloge.advance(2100)
      await redessine(monte)
      const estEntiere = (await aLEcran(monte)).includes(texte)
      const lignes = await lignesPermises(monte, texte.slice(0, 24), 'zone-atoi-0')
      const estLue = estEntiere && lignes !== null && lignes * colonnes * 1.3 >= texte.length
      // Un « Oui » ne se propose que sous la phrase entière ; à défaut, de quoi répondre avec ses mots.
      expect([i, (await existe(monte, 'atoi-0-oui')) && !estLue]).toEqual([i, false])
      expect(await existe(monte, i === 2 ? 'atoi-0-repondre' : 'atoi-0-oui')).toBe(true)
      expect(await existe(monte, 'atoi-0-non')).toBe(i !== 2)
    }
  })

essai('dans une liste, une question se lit au survol, puis « Oui » ou « Non »', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { commun: enCommun(QUESTIONS.map((texte, i) => pose(texte, i + 1))) }))
  await appuyer(monte, 'onglet-atoi')
  // « Réservation » passe d'abord : les questions attendent en dessous, sans « Oui » sous une phrase coupée.
  for (const i of [1, 2, 3]) expect(await existe(monte, `atoi-${i}-oui`)).toBe(false)
  for (const [i, texte] of QUESTIONS.entries()) {
    const fiche = await auSurvol(monte, `zone-atoi-${i + 1}`)
    if (fiche.length === 0) continue
    expect([i, fiche.includes('Oui') && !fiche.includes(texte)]).toEqual([i, false])
  }
  expect(await auSurvol(monte, 'zone-atoi-1')).toContain('Oui')
})

essai('rien à faire se dit, des questions jamais lues aussi', async ($, on) => {
  const enForge = (commun: unknown) => ({ id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Une autre page', 'films'), commun })
  const calme = await monterBarre($, ouvrirMonde(on, enForge({ faitA: MAINTENANT, questions: [], sessions: [], credit: null })))
  await appuyer(calme, 'onglet-atoi')
  expect(await vu(calme)).toContain("Rien d'urgent pour toi dans Films.")
})

essai('des questions jamais lues ne passent pas pour « rien »', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Une autre page', 'films'), commun: { faitA: MAINTENANT, questions: [], sessions: [], credit: null, muet: true } }))
  await appuyer(monte, 'onglet-atoi')
  const texte = await vu(monte)
  expect(texte).toContain('pas encore lues')
})

essai('les images d’un projet, une à une : jamais celle d’un autre', async ($, on) => {
  // « Site de Basil » (Forge) est rangé sous la demande de Verger, à côté de deux morceaux de Verger.
  const r = registre()
  const ventes = r.demandes.find(d => d.id === 'ventes') as unknown as { projets: unknown[] }
  ventes.projets.unshift({ nom: 'Invitation Verger', etat: 'developpe', apercu: 'C:/a/maroc.png', etatLe: ilYA(10), maj: ilYA(10) })
  const monte = await monterBarre($, ouvrirMonde(on, enVerger({ registre: r })))
  await appuyer(monte, 'onglet-dossier')
  await appuyer(monte, 'vue-galerie')
  await appuyer(monte, 'montrer-grille')
  await appuyer(monte, 'ouvrir-ventes:Invitation Verger')
  expect(await aLEcran(monte)).toContain('Invitation Verger')
  for (let pas = 0; pas < 3 && (await existe(monte, 'fiche-apres')); pas++) {
    await appuyer(monte, 'fiche-apres')
    expect(intrus(await vu(monte), 'verger')).toEqual([])
  }
})

essai('une question va au projet de sa conversation, pas à celui qu’elle cite', async ($, on) => {
  const texte = 'Je reprends la mise en page de Verger pour cette affiche ?'
  const question = { app: app(SESSIONS.forge), titre: 'Affiches de la semaine', projet: 'Forge', texte, depuis: Date.parse(ilYA(60)), type: 'attend' as const }
  const commun = { faitA: Date.parse(ilYA(0)), questions: [question], sessions: [], credit: null }
  const monte = await monterBarre($, ouvrirMonde(on, enVerger({ commun })))
  await appuyer(monte, 'onglet-atoi')
  expect(await vu(monte)).not.toContain('Je reprends la mise en page')
})

essai('la même question se voit dans la barre de son projet', async ($, on) => {
  const texte = 'Je reprends la mise en page de Verger pour cette affiche ?'
  const question = { app: app(SESSIONS.forge), titre: 'Affiches de la semaine', projet: 'Forge', texte, depuis: Date.parse(ilYA(60)), type: 'attend' as const }
  const commun = { faitA: Date.parse(ilYA(0)), questions: [question], sessions: [], credit: null }
  const monte = await monterBarre($, ouvrirMonde(on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Autre', 'forge'), commun }))
  await appuyer(monte, 'onglet-atoi')
  expect(await vu(monte)).toContain('Je reprends la mise en page')
})

essai('« Régler » laisse le nom de la conversation suivre le travail, ou le fige', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'regler')
  expect(await aLEcran(monte)).toContain('Noms')
  await appuyer(monte, 'noms-non')
  expect(lu(monde, REGLAGE)).toEqual({ noms: false })
  await appuyer(monte, 'noms-oui')
  expect(lu(monde, REGLAGE)).toEqual({ noms: true })
  expect(monde.champ.envois).toBe(0)
})

essai('Réduire va droit à une ligne ; Agrandir revient à la vue normale, puis ouvre tout le détail', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  const normale = await vu(monte)
  const tout = normale.length
  await appuyer(monte, 'moins')
  expect(lu(monde, REGLAGE)).toEqual({ niveau: 'ligne' })
  const ligne = await vu(monte)
  expect(ligne).toContain('Site de vols en ballon')
  expect(ligne.length < tout).toBe(true)
  await appuyer(monte, 'plus')
  expect((await vu(monte)).length).toBe(tout)
  await appuyer(monte, 'plus')
  expect(lu(monde, REGLAGE)).toEqual({ niveau: 'detail' })
  const detaillee = await vu(monte)
  for (const enPlus of ['Ce qui reste', 'Avancées', 'À décider']) {
    expect(normale).not.toContain(enPlus)
    expect(detaillee).toContain(enPlus)
  }
})

essai('Régler : cette conversation seule, sans images, puis tout remis comme au départ', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'regler')
  await appuyer(monte, 'portee-conversation')
  await appuyer(monte, 'bloc-images')
  expect(lu(monde, REGLAGE)).toEqual({ portee: 'conversation', blocs: { images: false } })
  await appuyer(monte, 'onglet-ici')
  const seule = await vu(monte)
  expect(seule).toContain('Réservation')
  expect(seule).not.toContain('Vitrine du couvreur')
  // Les noms remplacent les images ; elles restent au survol.
  expect(await imagesALEcran(monte)).not.toContain(marque('ballon'))
  expect(await existe(monte, 'onglet-dossier')).toBe(false)
  await appuyer(monte, 'regler')
  await appuyer(monte, 'depart')
  expect(monde.disque.has(REGLAGE)).toBe(false)
  await appuyer(monte, 'onglet-ici')
  expect(await imagesALEcran(monte)).toContain(marque('ballon'))
})

essai('Régler : suivre un autre travail, puis le même réglage partout', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'regler')
  await appuyer(monte, 'suivre-vitrine')
  expect(lu(monde, REGLAGE)).toEqual({ demande: 'vitrine' })
  await appuyer(monte, 'niveau-essentiel')
  await appuyer(monte, 'partout')
  expect(lu(monde, PARTOUT)).toMatchObject({ niveau: 'essentiel' })
  await appuyer(monte, 'onglet-ici')
  expect(await vu(monte)).toContain('Vitrine ardoise')
})

essai('réglée avec des mots, par la commande ou par le script', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  expect((await commander($, 'une ligne')).text).toBe('La barre parle de cette conversation et de son projet, sur une ligne.')
  expect((await commander($, 'cette conversation')).text).toBe('La barre parle de cette conversation, sur une ligne.')
  expect(lu(monde, REGLAGE)).toEqual({ niveau: 'ligne', portee: 'conversation' })
  // Une autre main change le fichier : la barre le voit au tour suivant.
  poser(monde, REGLAGE, { niveau: 'tout' })
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(await existe(monte, 'progression')).toBe(true)
})

essai('un projet se dit en comptes, jamais en pourcentage', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on))
  expect(await auSurvol(monte, 'zone-dossier')).toContain('2 demandes ouvertes')
  await appuyer(monte, 'onglet-dossier')
  expect((await aLEcran(monte)).some(texte => /\d (en cours|à toi)/.test(texte))).toBe(true)
})

// --- Ses boutons écrivent, ils n'envoient jamais ---

essai('un geste écrit dans le champ, sans rien envoyer, et se retire', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'atoi-0-geste')
  expect(monde.champ.texte).toContain('Réservation')
  expect(await vu(monte)).toContain('Écrit dans ton champ. Relis, puis envoie.')
  await appuyer(monte, 'retirer')
  expect(monde.champ.texte).toBe('')
  expect(monde.champ.envois).toBe(0)
})

essai('« Retirer » dit quand la phrase a changé, au lieu de ne rien faire', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'atoi-0-geste')
  monde.champ.texte = monde.champ.texte.replace('Réservation', 'Réservation du matin')
  const garde = monde.champ.texte
  await appuyer(monte, 'retirer')
  expect(monde.champ.texte).toBe(garde)
  expect(await vu(monte)).toContain('elle reste dans ton champ')
})

essai('un brouillon déjà tapé n’est jamais perdu', async ($, on) => {
  const monde = ouvrirMonde(on, { champ: 'Mon idée du matin' })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'atoi-0-geste')
  expect(monde.champ.texte.startsWith('Mon idée du matin')).toBe(true)
  expect(monde.champ.texte).toContain('Réservation')
  await appuyer(monte, 'retirer')
  expect(monde.champ.texte).toBe('Mon idée du matin')
})

essai('ce qu’il tape pendant qu’un bouton écrit n’est ni recouvert, ni retiré', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  monde.champ.frappe = 'Attends, '
  await appuyer(monte, 'atoi-0-geste')
  expect(monde.champ.texte.startsWith('Attends, ')).toBe(true)
  expect(monde.champ.texte).toContain('Réservation')
  await appuyer(monte, 'retirer')
  expect(monde.champ.texte).toBe('Attends, ')
})

essai('deux réponses à la même conversation y attendent toutes les deux', async ($, on) => {
  const monde = ouvrirMonde(on, { commun: enCommun([pose('Je garde la toiture en ardoise ?'), pose('Je remets la photo du chantier ?', 2)]) })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'fiche-atoi-1-oui')
  await monde.horloge.advance(1000)
  await appuyer(monte, 'fiche-atoi-2-oui')
  const attend = lu(monde, `${BASE}/brouillons/${app(SESSIONS.vitrine)}.json`) as { texte: string; curseur: number }
  for (const mot of ['toiture en ardoise', 'photo du chantier']) expect(attend.texte).toContain(mot)
  expect(attend.curseur <= attend.texte.length).toBe(true)
})

essai('répondre à une autre conversation : la phrase y attend, et la conversation s’ouvre', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-atoi')
  await appuyer(monte, 'fiche-atoi-1-oui')
  const ailleurs = app(SESSIONS.vitrine)
  expect(lu(monde, `${BASE}/brouillons/${ailleurs}.json`)).toMatchObject({ de: { app: app(SESSIONS.ballon) } })
  expect(monde.lances.some(l => l.endsWith(`claude://claude.ai/epitaxy/${ailleurs}`))).toBe(true)
  expect(monde.champ.texte).toBe('')
  expect(monde.champ.envois).toBe(0)
})

essai('une phrase venue d’ailleurs se pose dans un champ vide, et se propose sinon', async ($, on) => {
  const depose = { texte: 'Oui, garde l’ardoise.', sujet: 'Vitrine', ts: Date.parse(ilYA(1)), de: { app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur' } }
  const chemin = `${BASE}/brouillons/${app(SESSIONS.ballon)}.json`
  const monde = ouvrirMonde(on, { champ: 'Déjà tapé', fichiers: { [chemin]: JSON.stringify(depose) } })
  const monte = await monterBarre($, monde)
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(monde.champ.texte).toBe('Déjà tapé')
  await appuyer(monte, 'decision-brouillon')
  expect(monde.champ.texte).toContain('Déjà tapé')
  expect(monde.champ.texte).toContain('garde l’ardoise')
  expect(monde.disque.has(chemin)).toBe(false)
})

essai('un disque qui refuse une lecture ne fait pas perdre la phrase qui attend', async ($, on) => {
  const depose = { texte: 'Oui, garde l’ardoise.', sujet: 'Vitrine', ts: Date.parse(ilYA(1)), de: { app: app(SESSIONS.vitrine), titre: 'Vitrine du couvreur' } }
  const chemin = `${BASE}/brouillons/${app(SESSIONS.ballon)}.json`
  const monde = ouvrirMonde(on, { fichiers: { [chemin]: JSON.stringify(depose) } })
  monde.pannes.add(chemin)
  const monte = await monterBarre($, monde)
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(monde.disque.has(chemin)).toBe(true)
  expect(monde.champ.texte).toBe('')
  monde.pannes.delete(chemin)
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(monde.champ.texte).toContain('garde l’ardoise')
  expect(monde.disque.has(chemin)).toBe(false)
})

// --- Se mettre à jour ---

const DIX_SECONDES = 10_000
const NEUVE = 'mettre-a-jour'

// Une nouvelle version vient d'être installée, et la barre l'a vue.
const avecNeuve = async ($: Parameters<typeof monterBarre>[0], monde: ReturnType<typeof ouvrirMonde>, colonnes = 85) => {
  const monte = await monterBarre($, monde, colonnes)
  monde.fiche = fiche('1.1.0')
  await monde.horloge.advance(2 * DIX_SECONDES)
  await redessine(monte)
  return monte
}

essai('une nouvelle version s’annonce une fois copiée, jamais avant', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  const apres = async (ms: number) => {
    await monde.horloge.advance(ms)
    await redessine(monte)
    return existe(monte, NEUVE)
  }
  expect(await apres(3 * DIX_SECONDES)).toBe(false)
  monde.fiche = '{"version": "1.1'
  expect(await apres(3 * DIX_SECONDES)).toBe(false)
  monde.fiche = fiche('1.1.0')
  expect(await apres(DIX_SECONDES)).toBe(false)
  expect(await apres(DIX_SECONDES)).toBe(true)
  // Un fichier illisible un instant ne la fait pas disparaître ; l'ancienne version remise, si.
  monde.fiche = ''
  expect(await apres(2 * DIX_SECONDES)).toBe(true)
  monde.fiche = fiche('1.0.0')
  expect(await apres(DIX_SECONDES)).toBe(false)
})

essai('« Mettre à jour » écrit la commande, sans rien envoyer', async ($, on) => {
  const monde = ouvrirMonde(on, { champ: '\n ' }) // une ligne vide traîne dans le champ
  const monte = await avecNeuve($, monde)
  await appuyer(monte, NEUVE)
  expect(monde.champ.texte).toBe('/reload-plugins')
  expect(monde.champ.envois).toBe(0)
  expect(await vu(monte)).toContain('Appuie sur Entrée')
  // Un second clic ne l'écrit pas deux fois.
  await monde.horloge.advance(DIX_SECONDES)
  await redessine(monte)
  await appuyer(monte, NEUVE)
  expect(monde.champ.texte).toBe('/reload-plugins')
})

essai('« Mettre à jour » ne touche pas à un brouillon, et dit quoi faire sans champ', async ($, on) => {
  const monde = ouvrirMonde(on, { champ: 'Un brouillon' })
  const monte = await avecNeuve($, monde)
  await appuyer(monte, NEUVE)
  expect(monde.champ.texte).toBe('Un brouillon')
  expect(await vu(monte)).toContain('Ton champ doit être vide')
  Object.assign(monde.champ, { texte: '', estFerme: true })
  await monde.horloge.advance(DIX_SECONDES)
  await redessine(monte)
  await appuyer(monte, NEUVE)
  expect(monde.champ.texte).toBe('')
  expect(await vu(monte)).toContain('Tape /reload-plugins dans ton champ')
})

essai('« Mettre à jour » attend que Claude ait fini', async ($, on) => {
  const monte = await avecNeuve($, ouvrirMonde(on))
  await redessine({ ...monte, props: { ...monte.props, isWorking: true } })
  expect(await existe(monte, NEUVE)).toBe(false)
  await redessine(monte)
  expect(await existe(monte, NEUVE)).toBe(true)
})

for (const colonnes of [45, ...LARGEURS])
  essai(`« Mettre à jour » et la version, à ${colonnes} colonnes`, async ($, on) => {
    const monde = ouvrirMonde(on)
    const monte = await avecNeuve($, monde, colonnes)
    expect(await existe(monte, NEUVE)).toBe(true)
    await appuyer(monte, 'regler')
    expect(await aLEcran(monte)).toContain(colonnes < 60 ? '1.0.0 → 1.1.0' : 'Version 1.0.0 → 1.1.0')
    await appuyer(monte, 'onglet-ici')
    await appuyer(monte, 'moins')
    if (await existe(monte, 'moins')) await appuyer(monte, 'moins')
    expect(await existe(monte, 'moins')).toBe(false)
    await appuyer(monte, NEUVE)
    expect(await vu(monte)).toContain('Appuie sur Entrée')
  })

// --- Vivante, légère, solide ---

essai('une étape cochée ailleurs se voit en deux secondes', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  const suite = registre()
  const vol = suite.demandes[0] as unknown as { etapes: { fait: boolean; le?: string }[] }
  vol.etapes[2] = { ...vol.etapes[2]!, fait: true, le: ilYA(0) }
  poser(monde, `${BASE}/demandes.json`, suite)
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(await vu(monte)).toContain('72 %')
})

essai('un registre abîmé garde la dernière barre', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  poser(monde, `${BASE}/demandes.json`, '{"demandes": [')
  await monde.horloge.advance(2100)
  await redessine(monte)
  expect(await vu(monte)).toContain('Site de vols en ballon')
})

essai('/clear : la barre passe à la nouvelle conversation', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterBarre($, monde)
  poser(monde, `${BASE}/contextes/${SESSIONS.systeme}.json`, contexte(SESSIONS.systeme, 'Outils maison', 'systeme'))
  monde.id = SESSIONS.systeme
  await redessine(monte)
  const neuve = await vu(monte)
  expect(neuve).toContain('Outils maison')
  expect(neuve).not.toContain('Site de vols en ballon')
})

essai("une conversation neuve tient dans la page d'accueil", async ($, on) => {
  const id = SESSIONS.neuve
  const monte = await monterBarre($, ouvrirMonde(on, { id, neuve: true, contexte: null, cwd: 'C:/Users/test/Documents/forge' }))
  const texte = await vu(monte)
  expect(texte).toContain('Forge')
  expect(texte.length <= 65_536).toBe(true)
  expect(['Voyage au Maroc', "Banc d'essai", 'Site de vols en ballon'].filter(nom => texte.includes(nom))).toEqual([])
})

essai('un projet inconnu se choisit d’un clic', async ($, on) => {
  const id = SESSIONS.neuve
  const monde = ouvrirMonde(on, { id, contexte: contexte(id, 'Une idée', null), cwd: 'C:/Users/test' })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-dossier')
  expect(await aLEcran(monte)).toContain('De quel projet parle cette discussion ?')
  await appuyer(monte, 'projet-verger')
  expect(lu(monde, `${BASE}/affichages/${app(id)}.json`)).toEqual({ dossier: 'verger' })
  const texte = await vu(monte)
  expect(texte).toContain('Pages de vente du voyage')
  expect(intrus(texte, 'verger')).toEqual([])
})

essai('« Aucun » ne garde que la conversation, et la question ne revient pas', async ($, on) => {
  const id = SESSIONS.neuve
  const monde = ouvrirMonde(on, { id, contexte: contexte(id, 'Une idée', null), cwd: 'C:/Users/test' })
  const monte = await monterBarre($, monde)
  await appuyer(monte, 'onglet-dossier')
  await appuyer(monte, 'projet-aucun')
  expect(lu(monde, `${BASE}/affichages/${app(id)}.json`)).toEqual({ portee: 'conversation' })
  expect(await vu(monte)).not.toContain('De quel projet parle cette discussion ?')
})

for (const colonnes of [45, 60, 140])
  essai(`elle tient à ${colonnes} colonnes`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on), colonnes)
    expect(await vu(monte)).toContain('Site de vols en ballon')
    for (const cle of ['onglet-dossier', 'vue-carte', 'vue-galerie', 'onglet-atoi', 'regler', 'onglet-ici', 'moins', 'plus']) {
      if (cle === 'onglet-dossier' && !(await existe(monte, cle))) continue
      await appuyer(monte, cle)
      await vu(monte)
    }
  })

essai('au terminal et sur un téléphone, les mêmes faits', async ($, on) => {
  const monde = ouvrirMonde(on)
  const terminal = await vu(await monterBarre($, monde, 100, 'terminal'))
  expect(terminal).toContain('58 %')
  expect(intrus(terminal, 'demos')).toEqual([])
  const telephone = await vu(await monterBarre($, monde, 42, 'mobile'))
  expect(telephone).toContain('Site de vols en ballon')
  expect(intrus(telephone, 'demos')).toEqual([])
  expect(PROPRE.demos.some(nom => telephone.includes(nom))).toBe(true)
})

// --- La feuille translucide derrière la barre ---

const derriere = async ($: Moteur, monte: Monte, surface: 'desktop' | 'terminal' = 'desktop') => {
  const dessin = (await $.ui.mount({ plugin: 'pilotage', component: 'BesidePrompt', surface, props: monte.props } as never)) as unknown as Monte['dessin']
  return JSON.stringify(await dessin.drawn())
}

essai('une feuille translucide dépasse derrière la barre ; « Fond : Plein » l’enlève', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on), 88)
  const feuille = await derriere($, monte)
  expect(feuille).toContain('"anchor":"above"')
  // Translucide, donc jamais une couleur pleine ; et rien à y presser.
  expect(feuille).toMatch(/"backgroundColor":"#808080[0-9A-F]{2}"/)
  expect(feuille).not.toContain('"Button"')
  await appuyer(monte, 'regler')
  await appuyer(monte, 'fond-plein')
  expect(await derriere($, monte)).toContain('"type":"engine"')
  await appuyer(monte, 'fond-transparent')
  expect(await derriere($, monte)).toContain('"anchor":"above"')
})

essai('pas de feuille sans barre : sur un terminal, ou quand l’application pose une question', async ($, on) => {
  const monte = await monterBarre($, ouvrirMonde(on), 88)
  expect(await derriere($, monte, 'terminal')).toContain('"type":"engine"')
  await monte.dessin.redraw({ ...monte.props, hasSurvey: true })
  expect(await derriere($, monte)).toContain('"type":"engine"')
})

essai('« Réduire » referme d’abord la vue ouverte en passant, puis réduit la barre', async ($, on) => {
  const monde = ouvrirMonde(on, { fichiers: { [REGLAGE]: '{"niveau":"essentiel"}' } })
  const monte = await monterBarre($, monde, 88)
  const depart = await aLEcran(monte)
  await appuyer(monte, 'vue-kanban')
  expect(await aLEcran(monte)).not.toEqual(depart)
  await appuyer(monte, 'moins')
  expect(await aLEcran(monte)).toEqual(depart)
  expect(monde.disque.get(REGLAGE)?.texte).toBe('{"niveau":"essentiel"}')
  await appuyer(monte, 'moins')
  expect(monde.disque.get(REGLAGE)?.texte).toContain('"ligne"')
})
