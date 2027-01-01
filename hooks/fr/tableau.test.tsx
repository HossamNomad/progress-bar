// La première vue : le tableau de bord d'une discussion, et d'elle seule. Ce qu'elle montre, dans quel ordre, et ce que font ses gestes.
import { expect, test } from 'claude-code/testing'

import type { Demande, Projet } from '../../types'
import { carte, couper, mosaique } from './dessin'
import { principalDe } from './discussion'
import type { Livrable } from './discussion'
import { signeDuPoint } from './fiches'
import { plaque } from './icones'
import { BASE, MAINTENANT, SESSIONS, aLEcran, app, appuyer, auSurvol, contexte, demander, enTravail, essai, etapes, existe, finir, ilYA, imagesALEcran, marque, monterBarre, ouvrirMonde, redessine, registre, vu } from './monde'
import type { Cas, Monte, Moteur, Sur } from './monde'

const REGLAGE = `${BASE}/affichages/${app(SESSIONS.ballon)}.json`
const LARGE = 88
const ETROIT = 48
const PAGE = `La page est en ligne.

- **Le prix** : 590 € affiché en haut de page.
- **Le téléphone** : un clic appelle directement.`
const dit = (reponse: string, demande = 'Mets la page en ligne') => [{ role: 'user', text: demande }, { role: 'assistant', text: reponse }]

type Etendue = Partial<Demande> & { projets?: unknown[] }
const avec = (changer: (vol: Etendue, r: { demandes: Etendue[] }) => void) => {
  const r = registre() as unknown as { demandes: Etendue[] }
  changer(r.demandes[0]!, r)
  return r
}
const sansAttente = (vol: Etendue) => vol.projets!.splice(1, 1)
const ouvrir = ($: Moteur, on: Sur, cas: Cas = {}, colonnes = LARGE) => monterBarre($, ouvrirMonde(on, cas), colonnes)
const range = (mots: string[], ...attendus: string[]) => attendus.map(x => mots.findIndex(m => m.startsWith(x)))
const enOrdre = (mots: string[], ...attendus: string[]) => {
  const places = range(mots, ...attendus)
  expect(places.includes(-1) ? places : 'tout y est').toBe('tout y est')
  expect(places).toEqual([...places].sort((a, b) => a - b))
}

// --- Rien que cette discussion ---

// Tout ce qui se fait ailleurs : les autres demandes, leurs livrables, leurs questions, leurs images ; celles du même projet comprises.
const AILLEURS: Record<string, string[]> = {
  vitrine: ['Vitrine du couvreur', 'Vitrine ardoise', 'toiture en ardoise', marque('vitrine')],
  ventes: ['Pages de vente du voyage', 'Site de Basil', 'Voyage au Maroc', marque('basil'), marque('maroc')],
  outils: ['Outils maison', 'Maison Forge', "Banc d'essai", marque('forge'), marque('banc')],
  pub: ['Publicité de la semaine', 'Affiche du vendredi', 'Affiches de la semaine', 'Je lance la publicité', marque('affiche')],
  vol: ['Site de vols en ballon', 'Page de vente', 'Réservation', 'Vieux site', marque('ballon')],
}
const venuDAilleurs = (texte: string, ...sauf: string[]) => Object.entries(AILLEURS).filter(([cle]) => !sauf.includes(cle)).flatMap(([, noms]) => noms.filter(nom => texte.includes(nom)))

// Le dessin entier, survols compris ; de l'en-tête, seulement l'onglet de cette discussion : ses voisins disent, eux, le projet et ce qui attend.
const dessinDIci = async (monte: Monte) => {
  const parCle = (n: unknown, cle: string): unknown => {
    if (Array.isArray(n)) return n.map(x => parCle(x, cle)).find(Boolean)
    if (!n || typeof n !== 'object') return undefined
    const { props, children } = n as { props?: { key?: string }; children?: unknown }
    return (props?.key ?? (n as { key?: string }).key) === cle ? n : parCle(children, cle)
  }
  const entier = await monte.dessin.drawn()
  await vu(monte)
  const entete = parCle(entier, 'entete')
  return JSON.stringify(entier, (_, x) => (x === entete ? parCle(entete, 'zone-ici') : x)).replaceAll('\u00a0', ' ')
}

for (const colonnes of [LARGE, ETROIT]) {
  essai(`rien d’une autre discussion, dans aucune des trois vues (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, { messages: dit(PAGE) }, colonnes)
    expect(venuDAilleurs(await dessinDIci(monte), 'vol')).toEqual([])
    for (const vue of ['vue-carte', 'vue-galerie', 'vue-retour']) {
      await appuyer(monte, vue)
      expect([vue, ...venuDAilleurs(await dessinDIci(monte), 'vol')]).toEqual([vue])
    }
  })

  essai(`une discussion neuve n’emprunte rien aux autres, même dans leur projet (${colonnes} colonnes)`, async ($, on) => {
    const monte = await ouvrir($, on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'verger') }, colonnes)
    // Rien à montrer : une phrase dit quoi faire, et aucune vue vide ne s'offre.
    expect(await aLEcran(monte)).toEqual(['Décris ce que tu veux faire : les étapes et les créations se suivront ici.'])
    for (const vue of ['vue-retour', 'vue-liste', 'vue-kanban', 'vue-galerie', 'vue-carte']) expect([vue, await existe(monte, vue)]).toEqual([vue, false])
    expect(venuDAilleurs(await dessinDIci(monte))).toEqual([])
  })
}

essai('au travail non plus : ce qui se passe à côté reste à côté', async ($, on) => {
  const monte = await ouvrir($, on, { id: SESSIONS.neuve, contexte: contexte(SESSIONS.neuve, 'Textes de la retraite', 'demos') })
  await demander($, 'Écris les textes de la retraite')
  const auTravail = enTravail(monte)
  await redessine(auTravail)
  expect(await aLEcran(auTravail)).toContain('« Écris les textes de la retraite »')
  expect(venuDAilleurs(await dessinDIci(auTravail))).toEqual([])
})

essai('ses demandes pour un autre projet se comptent, sans se montrer', async ($, on) => {
  const r = avec((_, tout) => {
    Object.assign(tout.demandes[4]!, { session: SESSIONS.ballon, app: app(SESSIONS.ballon) }) // la publicité a été demandée ici
  })
  const monte = await ouvrir($, on, { registre: r })
  expect(await auSurvol(monte, 'zone-ici')).toContain('+ 1 demande pour un autre projet')
  expect(venuDAilleurs((await aLEcran(monte)).join('\n'), 'vol')).toEqual([])
})

essai('un travail d’ailleurs, suivi exprès, le dit', async ($, on) => {
  const monte = await ouvrir($, on, { fichiers: { [REGLAGE]: '{"demande":"vitrine"}' } })
  const mots = await aLEcran(monte)
  enOrdre(mots, 'Suivi ailleurs', 'Vitrine ardoise', 'Vitrine du couvreur')
  expect(mots).not.toContain('Continuer')
})

// --- L'ordre : décider, comprendre, voir, situer, agir ---

essai('la décision en haut, puis ce qui est fait et ce qui reste, le résultat, les livrables, les gestes', async ($, on) => {
  const monte = await ouvrir($, on, { messages: dit(PAGE) })
  enOrdre(await aLEcran(monte), 'Réservation', 'Dire oui', 'Étape 3 sur 4', 'Revue', '2 faits', '1 à faire', 'Fait', 'La page est en ligne', 'Le prix', 'Le téléphone', 'Ouvrir le site : Vieux site', 'Page de vente, Prêt', 'Continuer')
  // Ce qu'on a demandé, et ce qu'on a obtenu, se lisent au survol.
  enOrdre(await auSurvol(monte, 'retour-dit'), 'La page est en ligne', 'Le prix', '590 € affiché', 'Le téléphone', 'Demandé', 'Mets la page en ligne')
})

essai('dire oui se dépose dans le champ et ne part jamais seul', async ($, on) => {
  const monte = await ouvrir($, on)
  await appuyer(monte, 'decision-geste')
  expect(monte.monde.champ.texte).toContain('« Réservation »')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('une question se lit en entier, se répond d’un clic, et compte ce qui attend encore', async ($, on) => {
  const question = 'Je publie aussi la page des tarifs, avec les trois formules, les photos du matin et le bouton de réservation relié à ton agenda ?'
  const monte = await ouvrir($, on, { messages: dit(`${PAGE}\n\n${question}`) })
  const bandeau = await aLEcran(monte, 'decision')
  expect(bandeau[0]).toBe(question)
  enOrdre(bandeau, 'Je publie', 'Oui', 'Non', '+ 1')
  await appuyer(monte, 'decision-reste')
  expect(await existe(monte, 'retour-dit')).toBe(false)
  await appuyer(monte, 'onglet-ici')
  await appuyer(monte, 'retour-oui')
  expect(monte.monde.champ.texte).toMatch(/^Oui, pour cette seule action : « Je publie aussi la page des tarifs/)
  expect(monte.monde.champ.envois).toBe(0)
  expect(await existe(monte, 'decision')).toBe(false) // la réponse est partie dans le champ : la question ne se repose pas
})

essai('en haut, une question que ses lettres font déborder ne se tranche pas d’un clic', async ($, on) => {
  const question = `Je garde ${'MAMMOUTH WAGNER '.repeat(9)}?`
  expect(question.length <= 160).toBe(true)
  const monte = await ouvrir($, on, { messages: dit(`${PAGE}\n\n${question}`) }, ETROIT)
  expect([await existe(monte, 'retour-oui'), await existe(monte, 'retour-non'), await existe(monte, 'retour-repondre')]).toEqual([false, false, true])
})

for (const colonnes of [LARGE, ETROIT])
  essai(`un choix se répond par le nom de la voie, en phrase entière dans le champ (${colonnes} colonnes)`, async ($, on) => {
    const question = 'Je garde deux lignes de vignettes, ou une seule ?'
    const monte = await ouvrir($, on, { messages: dit(`${PAGE}\n\n${question}`) }, colonnes)
    expect(await aLEcran(monte, 'decision')).toEqual([question, 'Deux lignes de vignettes', 'Une seule', '+ 1'])
    await appuyer(monte, 'retour-choix-1')
    expect(monte.monde.champ.texte).toBe(`Je choisis « Une seule ». Je réponds à : « ${question} »`)
    expect(monte.monde.champ.envois).toBe(0)
  })

essai('une question posée dans une discussion née d’ici dit d’abord d’où elle vient', async ($, on) => {
  const rameau = (id: string, titre: string, parent: string | null) => ({ app: app(id), titre, parent, rapport: '', vu: MAINTENANT - 60_000, estArchivee: false })
  const famille = { maj: MAINTENANT, rameaux: [rameau(SESSIONS.ballon, 'Site de vols en ballon', null), rameau(SESSIONS.vitrine, 'Vitrine du couvreur', app(SESSIONS.ballon))] }
  const monte = await ouvrir($, on, { registre: avec(sansAttente), fichiers: { [`${BASE}/familles.json`]: JSON.stringify(famille) } })
  expect((await aLEcran(monte, 'decision')).slice(0, 4)).toEqual(['Vitrine du couvreur', 'Je garde la toiture en ardoise ?', 'Oui', 'Non'])
})

essai('un livrable bloqué attend une décision, et dit ce qui manque', async ($, on) => {
  const r = avec(vol => {
    sansAttente(vol)
    vol.projets!.push({ nom: 'Dépliant', etat: 'bloque', note: 'Il manque la photo.' })
  })
  const monte = await ouvrir($, on, { registre: r })
  expect((await aLEcran(monte, 'decision')).slice(0, 3)).toEqual(['Dépliant · Débloque 1 demande', 'Il manque la photo.', 'Débloquer']) // de quoi il s'agit, puis ce qui manque, en entier
  enOrdre(await auSurvol(monte, 'decision'), 'Dépliant', 'Bloqué', 'Il manque la photo.', 'Débloquer')
})

essai('rien n’attend : le bandeau de décision disparaît', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(sansAttente) })
  expect(await existe(monte, 'decision')).toBe(false)
  expect((await aLEcran(monte))[0]).toBe('Étape 3 sur 4')
})

// --- Pendant qu'il travaille, puis quand il a fini ---

essai('au travail : l’étape du moment, le temps passé, et sa question d’avant se tait', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(sansAttente), messages: dit(`${PAGE}\n\nJe publie la page ?`) })
  expect(await existe(monte, 'decision')).toBe(true)
  await demander($, 'Oui, publie')
  await monte.monde.horloge.advance(5 * 60_000)
  const auTravail = enTravail(monte)
  await redessine(auTravail)
  const mots = await aLEcran(auTravail)
  enOrdre(mots, 'Étape 3 sur 4', 'En cours', '5 min', 'Revue')
  expect(mots.filter(m => ['Niche', 'Page', 'Revue'].includes(m))).toEqual(['Revue']) // l'étape se dit une fois, et ce qui est fait se tait
  expect(mots).toContain('« Oui, publie »')
  for (const absent of ['Je publie la page ?', 'Continuer', 'La page est en ligne']) expect(mots).not.toContain(absent)
  await finir($, 'La page est publiée.\n\n- **Adresse** : vols-en-ballon.fr\n- **Prix** : 590 € en haut de page.')
  await redessine(monte)
  enOrdre(await aLEcran(monte), 'Fait', 'La page est publiée', 'Adresse', 'Continuer')
})

// --- Ce qui a été construit : comment c'est, comment c'est noté, quoi améliorer ---

const NOTEE = avec(vol => {
  sansAttente(vol)
  Object.assign(vol.projets![0]!, { avis: { note: 7.5, par: 'juge', le: ilYA(60), mieux: ['Titre plus court'] }, versions: [{ le: ilYA(9000), etat: 'en-cours', apercu: 'C:/a/ballon-un.png' }] })
  vol.projets!.push({ nom: 'Affiche', etat: 'fait' }, { nom: 'Dépliant', etat: 'a-faire', note: 'Après l’affiche.' })
  vol.idees = [{ titre: 'Une vidéo du vol', effort: 'petit' }]
})

essai('chaque livrable dit son état et sa note ; au survol, ce qui est fait, qui l’a jugé, quoi améliorer, comment c’était', async ($, on) => {
  const monte = await ouvrir($, on, { registre: NOTEE })
  enOrdre(await aLEcran(monte), 'Ouvrir le site : Vieux site', 'Page de vente, Prêt, 7,5 sur 10', 'Tout voir : 2 autres créations')
  enOrdre(await auSurvol(monte, 'les-autres'), '2 autres créations', 'Affiche', 'Fait', 'Dépliant', 'À faire')
  enOrdre(await auSurvol(monte, 'livrable-1'), 'Page de vente', '7,5/10', 'Prêt', 'juge', 'Prête à relire.', 'Titre plus court', 'Faire', 'Avant le', 'Valider', 'Voir', 'Refuser')
  await appuyer(monte, 'fiche-1-ameliorer-0')
  expect(monte.monde.champ).toMatchObject({ envois: 0, texte: 'Améliore « Page de vente » : Titre plus court. Garde le reste tel quel, puis montre-moi le résultat.' })
  await appuyer(monte, 'tout-voir')
  expect(await existe(monte, 'livrable-0')).toBe(false)
})

const LONG = 'Scènes authentiques filmées sous licence parfaitement ouverte'
essai('en étroit, un nom trop long perd des mots entiers, et sa fiche le dit en entier', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => void (vol.projets = [{ nom: LONG, etat: 'developpe', apercu: 'C:/projet vol/ballon.png' }])) }, ETROIT)
  const dits = [...(await vu(monte)).matchAll(/"(Scènes[^"]*)"/g)].map(m => m[1]!)
  const coupes = [...new Set(dits.filter(x => !x.startsWith(LONG)))]
  expect(coupes).toHaveLength(1)
  expect(LONG.startsWith(`${coupes[0]!} `) && coupes[0]!.startsWith('Scènes authentiques')).toBe(true)
  expect(await auSurvol(monte, 'livrable-0')).toContain(LONG)
})

essai('en large, une carte coupe de même : des mots entiers, sans points de suspension', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => void (vol.projets = ['Un', 'Deux', 'Trois'].map(n => ({ nom: `${LONG} ${n}`, etat: 'developpe', apercu: 'C:/projet vol/ballon.png' })) as Projet[])) })
  const ecrits = [...(await imagesALEcran(monte)).matchAll(/>([^<>]+)<\/text>/g)].map(m => m[1]!).join(' ')
  const noms = ecrits.split('Scènes ').slice(1).map(x => `Scènes ${x.split(' Prêt')[0]!}`)
  expect(noms).toHaveLength(3)
  for (const nom of noms) {
    expect(`${LONG} Un`.startsWith(nom) && /^( |$)/.test(`${LONG} Un`.slice(nom.length))).toBe(true)
    expect(nom.length >= 'Scènes authentiques'.length).toBe(true)
  }
})

// --- Tout ce qui est développé, en images, et le lien principal d'un clic ---

essai('le lien principal s’ouvre d’un clic, sur la première image, sans rien écrire ni envoyer', async ($, on) => {
  const monte = await ouvrir($, on)
  expect((await aLEcran(monte)).filter(m => m.startsWith('Ouvrir'))).toEqual(['Ouvrir le site : Vieux site'])
  await appuyer(monte, 'lien-principal')
  expect(monte.monde.lances.at(-1)).toContain('https://exemple.vercel.app')
  expect(monte.monde.champ).toMatchObject({ texte: '', envois: 0 })
})

test('le lien principal est celui dont parle la discussion, jamais un travail pas commencé', () => {
  const l = (nom: string, etat: string, lien?: string) => ({ demande: { id: 'd' }, projet: { nom, etat, ...(lien ? { lien } : {}) }, avis: null, estNeuf: false }) as unknown as Livrable
  const tous = [l('Plan du lit', 'fait', 'C:/p/lit.mp4'), l('Six plans', 'deploye', 'https://a.fr/x'), l('Bibliothèque de plans', 'deploye', 'https://a.fr/x'), l('Bibliothèque à venir', 'a-faire', 'https://a.fr/y')]
  expect(principalDe(tous, 'Bibliothèque de plans Alpes')?.livrable.projet.nom).toBe('Bibliothèque de plans')
  expect(principalDe(tous, 'Autre chose')?.livrable.projet.nom).toBe('Six plans')
  expect(principalDe([l('Affiche', 'fait')], 'Affiche')).toBe(null)
})

essai('le fond garde sa teinte, en laissant deviner ce qui est derrière', async ($, on) => {
  const monte = await ouvrir($, on)
  expect(await existe(monte, 'fond-de-page')).toBe(false)
  const teintes = [...plaque(400, 300).matchAll(/--[ab]:rgba\((\d+),(\d+),(\d+),(\.\d+)\)/g)].map(m => m.slice(1).map(Number))
  expect(teintes).toHaveLength(4)
  for (const [r, v, b, a] of teintes) {
    expect(Math.max(r!, v!, b!) - Math.min(r!, v!, b!) <= 1).toBe(true) // neutre : aucune couleur ne s'y ajoute
    expect(a! >= 0.7 && a! < 0.85).toBe(true) // subtil : le texte reste net
  }
})

essai('sans note, il propose de faire noter ; pas commencé, il n’y a rien à noter', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => void (vol.projets = [{ nom: 'Affiche', etat: 'fait' }, { nom: 'Dépliant', etat: 'a-faire', note: 'Après l’affiche.' }])) })
  expect(await auSurvol(monte, 'livrable-0')).toContain('Faire noter')
  const prevu = await auSurvol(monte, 'livrable-1')
  expect(prevu).not.toContain('Faire noter')
  enOrdre(prevu, 'Dépliant', 'À faire', 'Après l’affiche.')
  await appuyer(monte, 'fiche-0-noter')
  expect(monte.monde.champ.texte).toMatch(/^Fais évaluer « Affiche »/)
})

essai('la note rapportée par la réponse se montre aussitôt', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(sansAttente), messages: dit('La page est prête.\n\n- **Page de vente** : notée 8,4/10 par le juge visuel.') })
  expect((await aLEcran(monte)).some(m => m.startsWith('Page de vente, Prêt, 8,4 sur 10'))).toBe(true)
})

test('ce qui n’est pas encore essayé reste gris ; un échec est rouge', () => {
  const signe = (titre: string) => signeDuPoint({ genre: 'risque', titre } as Parameters<typeof signeDuPoint>[0]).ton
  expect([signe('Skydive pas encore essayé'), signe('Paiement refusé, pas encore relancé'), signe('La page est en panne')]).toEqual(['calme', 'mal', 'mal'])
})

// --- D'où elle vient, où elle va ---

essai('une barre dit ce qui est fait et ce qui reste ; au survol, chaque étape et le but en entier', async ($, on) => {
  const monte = await ouvrir($, on)
  // Les quatre étapes, et elles seules : les créations se voient à côté, chacune avec son état.
  expect(await aLEcran(monte, 'etapes')).toEqual(['Étape 3 sur 4', 'Revue', 'puis En ligne', '2 faits : voir', '1 en cours : voir', '1 à faire : voir'])
  enOrdre(await auSurvol(monte, 'avancee'), 'Étape 3 sur 4', 'Niche', 'Page', 'Revue', 'En ligne', 'Lancer', 'Une démo de plus à montrer aux clients.')
  await appuyer(monte, 'lancer-3')
  expect(monte.monde.champ.texte).toContain('« En ligne »')
  expect(monte.monde.champ.envois).toBe(0)
})

essai('l’étape du moment attend la personne : le compte, la fiche et le geste le disent', async ($, on) => {
  const monte = await ouvrir($, on, { registre: avec(vol => { vol.projets = []; vol.etapes = etapes('Relevé*', 'Ton accord', 'Coupures') }) })
  expect(await aLEcran(monte, 'etapes')).toEqual(['Étape 2 sur 3', 'Ton accord', 'puis Coupures', '1 fait : voir', '1 à toi : voir', '1 à faire : voir'])
  expect(await auSurvol(monte, 'compte-toi')).toContain('Ton accord')
  expect((await aLEcran(monte, 'gestes'))[0]).toBe('Répondre')
  await appuyer(monte, 'retour-etape')
  expect(monte.monde.champ.texte).toMatch(/Ma réponse : $/)
  expect(monte.monde.champ.envois).toBe(0)
})

essai('tout fini, la barre le dit ; bloqué, elle le compte', async ($, on) => {
  const bloque = await ouvrir($, on, { registre: avec(vol => void vol.projets!.push({ nom: 'Dépliant', etat: 'bloque', note: 'Il manque la photo.' })) })
  expect(await aLEcran(bloque, 'etapes')).toContain('1 bloqué : voir')
})

essai('un travail fini : plus rien à faire dans la barre', async ($, on) => {
  const r = avec(vol => {
    vol.etapes = (vol.etapes ?? []).map(x => ({ ...x, fait: true, le: ilYA(60) }))
    vol.projets = [{ nom: 'Page de vente', etat: 'deploye' }]
    vol.finiLe = ilYA(5)
  })
  const mots = await aLEcran(await ouvrir($, on, { registre: r }), 'etapes')
  expect(mots.filter(m => / (à faire|en cours|prêts?|bloqués?)$/.test(m))).toEqual([])
})

essai('née d’une autre discussion, elle le montre, et on y va d’un clic', async ($, on) => {
  const r = avec(vol => void (vol.origine = { app: app(SESSIONS.systeme), titre: 'Le grand voyage' }))
  const monte = await ouvrir($, on, { registre: r })
  enOrdre(await auSurvol(monte, 'avancee'), 'Étape 3 sur 4', 'Le grand voyage')
  await appuyer(monte, 'jalon-origine')
  expect(monte.monde.lances.at(-1)).toContain(`claude://claude.ai/epitaxy/${app(SESSIONS.systeme)}`)
})

// --- Les gestes utiles ---

essai('continuer, améliorer, creuser une idée : chaque geste écrit sa phrase, aucun ne l’envoie', async ($, on) => {
  const monte = await ouvrir($, on, { registre: NOTEE })
  expect(await aLEcran(monte, 'gestes')).toEqual(['Continuer', 'Améliorer : Titre plus court', 'Idée : Une vidéo du vol'])
  const depots: Record<string, RegExp> = { 'retour-etape': /^Passe à l'étape « Revue »/, 'propo-ameliorer': /^Améliore « Page de vente » : Titre plus court\./, 'propo-idee': /« Une vidéo du vol »/ }
  for (const [cle, phrase] of Object.entries(depots)) {
    monte.monde.champ.texte = ''
    await appuyer(monte, cle)
    expect(monte.monde.champ.texte).toMatch(phrase)
  }
  expect(monte.monde.champ.envois).toBe(0)
})

essai('un travail proche, fait ailleurs, se propose une seule fois : on relie, ou on n’en parle plus', async ($, on) => {
  const r = avec((vol, tout) => {
    sansAttente(vol)
    Object.assign(tout.demandes[1]!, { titre: 'Vols en ballon : les photos du matin', front: 'demos', maj: ilYA(21 * 24 * 60), depuis: ilYA(22 * 24 * 60), projets: [] })
  })
  const monte = await ouvrir($, on, { registre: r })
  expect((await aLEcran(monte, 'gestes')).some(m => m.startsWith('Relier à Vols en ballon'))).toBe(true)
  const fiche = await auSurvol(monte, 'propo-relier-zone')
  enOrdre(fiche, 'Vols en ballon : les photos du matin', 'Déjà développé il y a 3 semaines', 'Relier', 'Non')
  await appuyer(monte, 'propo-relier-non')
  expect(monte.monde.lances.some(x => / delier vol vitrine$/.test(x))).toBe(true)
  expect(monte.monde.champ.envois).toBe(0)
})

// --- Moins de choses, à la demande ---

essai('sans images, les mêmes livrables se nomment ; sans étapes, le chemin se tait', async ($, on) => {
  const sansImages = await ouvrir($, on, { fichiers: { [REGLAGE]: '{"blocs":{"images":false,"etapes":false}}' } })
  const texte = await vu(sansImages)
  expect(texte).not.toContain('"alt":"Page de vente"')
  expect(await existe(sansImages, 'etapes')).toBe(false)
  enOrdre(await aLEcran(sansImages), 'Ouvrir le site : Vieux site', 'Réservation, À toi', 'Page de vente, Prêt')
})

essai('le nom d\'une carte ne commence jamais une ligne par un signe, et se coupe avant ses deux-points', async () => {
  expect(couper('Nouveau casting : dix visages', 90, 12, 2)[0]).toBe('Nouveau')
  for (const largeur of [60, 80, 95, 110, 140]) for (const ligne of couper('Nouveau casting : dix visages à choisir', largeur, 12, 3)) expect(/^[:;!?»]/.test(ligne)).toBe(false)
  const source = carte({ largeur: 115, hauteur: 120, photo: null, nom: 'Nouveau casting : dix visages à choisir', etat: 'developpe', mot: 'Prêt', chiffre: '', segments: [], pct: 67 })
  expect(source).toContain('>Nouveau casting</text>')
  expect(source).not.toContain('dix')
})

essai('la carte des autres remplit sa place, quel que soit leur nombre', async () => {
  for (const n of [1, 2, 3, 4, 5, 6, 9]) {
    const source = mosaique(Array.from({ length: n }, () => ({ photo: null, etat: 'fait' as const, pct: 100, sorte: 'page' as const })), n, 115, 120)
    expect(source).toContain(`>${n} ${n > 1 ? 'autres' : 'autre'}</text>`)
    const bas = [...source.matchAll(/<rect[^>]* y="([\d.]+)"[^>]* height="([\d.]+)"/g)].map(m => Number(m[1]) + Number(m[2])).filter(y => y < 119)
    expect(Math.max(...bas)).toBeGreaterThan(84)
    expect(Math.max(...bas)).toBeLessThan(93)
  }
})

essai('en étroit, une décision prend la place des gestes, et la barre ne garde que ses chiffres', async ($, on) => {
  const monte = await ouvrir($, on, { messages: dit(PAGE) }, ETROIT)
  expect(await existe(monte, 'gestes')).toBe(false)
  expect(await aLEcran(monte, 'etapes')).toEqual(['58 %', 'Revue', '2 sur 4'])
  enOrdre(await auSurvol(monte, 'avancee'), 'Étape 3 sur 4', 'Niche', 'Page', 'Revue', 'En ligne')
})

essai('en étroit, sans décision, deux gestes au plus', async ($, on) => {
  const monte = await ouvrir($, on, { registre: NOTEE }, ETROIT)
  expect((await aLEcran(monte, 'gestes')).length).toBe(2)
})

essai('bloqué et en attente à la fois, une création se dit bloquée partout', async ($, on) => {
  const r = avec(vol => void (vol.projets = [{ nom: 'Dépliant', etat: 'bloque', attend: 'toi', note: 'Il manque la photo.' }, { nom: 'Page de vente', etat: 'developpe', apercu: 'C:/a/ballon.png' }]))
  const monte = await ouvrir($, on, { registre: r })
  const mots = await aLEcran(monte)
  expect(mots.some(m => m.startsWith('Dépliant, Bloqué'))).toBe(true)
  expect(mots.some(m => m.startsWith('Dépliant, À toi'))).toBe(false)
  expect(mots).toContain('1 bloqué : voir')
})

essai('dans la liste à cocher, une étape se lit en entier tant que la hauteur suffit', async ($, on) => {
  const longue = 'Comparer les prix des trois torréfacteurs du quartier avant de signer'
  const monte = await ouvrir($, on, { registre: avec(vol => { vol.projets = []; vol.etapes = etapes('Relevé*', longue, 'Ouvrir') }) })
  expect((await aLEcran(monte)).filter(m => m === longue).length > 0).toBe(true)
})
