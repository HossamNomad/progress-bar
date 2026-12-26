// Le tableau de bord : tous les projets, la recherche, les fiches, les conversations ; et sa version en texte.
import { expect } from 'claude-code/testing'

import { dernierRapport, lireSaisie } from './barre'
import { lireRegistre } from './regle'
import { BASE, MAINTENANT, SESSIONS, app, appuyer, commander, essai, existe, ilYA, marque, monterPoste, ouvrirMonde, redessine, registre, vu } from './monde'

const PAGES = ['page-aujourdhui', 'page-projets', 'page-atelier']

for (const place of ['dock', 'full'] as const)
  essai(`toutes les pages se dessinent, ${place === 'dock' ? 'à côté' : 'en grand'}`, async ($, on) => {
    const monte = await monterPoste($, ouvrirMonde(on), place)
    expect(await vu(monte)).toContain('À toi')
    for (const page of PAGES) {
      await appuyer(monte, page)
      await vu(monte)
    }
    await appuyer(monte, 'page-projets')
    const projets = await vu(monte)
    for (const nom of ['Démos', 'Verger', 'Forge', 'Système']) expect(projets).toContain(nom)
    for (const nom of ['ballon', 'vitrine', 'maroc', 'basil', 'affiche']) expect(projets).toContain(marque(nom))
  })

essai('le petit format dit combien de choses attendent', async ($, on) => {
  const monte = await monterPoste($, ouvrirMonde(on), 'widget')
  const texte = await vu(monte)
  expect(texte).toContain('À toi')
  expect(await existe(monte, 'vignette')).toBe(true)
})

essai('un projet choisi ne montre que lui', async ($, on) => {
  const monte = await monterPoste($, ouvrirMonde(on))
  await appuyer(monte, 'page-projets')
  await appuyer(monte, 'dossier-verger')
  const texte = await vu(monte)
  expect(texte).toContain(marque('maroc'))
  for (const nom of ['ballon', 'banc', 'affiche', 'forge']) expect(texte).not.toContain(marque(nom))
})

essai('la recherche trouve, et dit quand elle ne trouve rien', async ($, on) => {
  const monde = ouvrirMonde(on)
  const monte = await monterPoste($, monde)
  await appuyer(monte, 'page-projets')
  const taper = async (texte: string) => {
    const champ = await monte.dessin.find({ type: 'Input' })
    await monte.dessin.input({ key: String(champ?.props?.key ?? 'recherche-0'), text: texte })
    await monde.horloge.advance(400)
    await redessine(monte)
  }
  await taper('ardoise')
  const trouve = await vu(monte)
  expect(trouve).toContain('Vitrine ardoise')
  expect(trouve).not.toContain('Voyage au Maroc')
  await taper('introuvable')
  expect(await vu(monte)).toContain('Rien trouvé pour « introuvable ».')
})

essai('une fiche s’ouvre en grand, et se ferme', async ($, on) => {
  const monte = await monterPoste($, ouvrirMonde(on))
  await appuyer(monte, 'page-projets')
  await appuyer(monte, 'dossier-demos')
  await appuyer(monte, 'galerie-0')
  expect(await existe(monte, 'fiche-fermer')).toBe(true)
  await appuyer(monte, 'fiche-fermer')
  expect(await existe(monte, 'fiche-fermer')).toBe(false)
})

essai('une conversation s’ouvre depuis l’atelier', async ($, on) => {
  const releve = {
    faitA: MAINTENANT - 60_000,
    sessions: [{ id: app(SESSIONS.forge), titre: 'Affiches de la semaine', groupe: 'Forge', enCours: true, activiteMs: MAINTENANT - 60_000, rapport: '**Trois affiches** prêtes.' }],
  }
  const monde = ouvrirMonde(on, { fichiers: { [`${BASE}/dernier-releve.json`]: JSON.stringify(releve) } })
  const monte = await monterPoste($, monde)
  await appuyer(monte, 'page-atelier')
  expect(await vu(monte)).toContain('Trois affiches prêtes.')
  await appuyer(monte, 'conversation-0')
  expect(monde.lances.some(l => l.endsWith(`claude://claude.ai/epitaxy/${app(SESSIONS.forge)}`))).toBe(true)
  expect(monde.champ.envois).toBe(0)
})

essai('un oui demandé il y a deux mois se range à part, avec son âge', async ($, on) => {
  const attentes = [
    { id: 'neuf', chantier: 'Forge', texte: 'Valider S9', depuis: '2026-12-20' },
    { id: 'vieux', chantier: 'Verger', texte: 'Choisir le bouton', depuis: '2026-10-23' },
  ]
  const releve = { faitA: MAINTENANT - 60_000, attentes, sessions: [] }
  const monde = ouvrirMonde(on, { fichiers: { [`${BASE}/dernier-releve.json`]: JSON.stringify(releve), [`${BASE}/attentes.json`]: JSON.stringify({ attentes, faites: [] }) } })
  const monte = await monterPoste($, monde)
  await appuyer(monte, 'page-atelier')
  const texte = await vu(monte)
  expect(texte).toContain('Attend ton oui (1)')
  expect(texte).toContain('Valider S9')
  expect(texte).not.toContain('Choisir le bouton')
  await appuyer(monte, 'repli-attentes')
  const ouvert = await vu(monte)
  expect(ouvert).toContain('Choisir le bouton')
  expect(ouvert).toMatch(/il y a \d\d jours/)
})

essai('là où les projets se mêlent, chaque ligne dit le sien', async ($, on) => {
  const r = registre() as { demandes: { projets?: { nom: string; etat: string; etatLe?: string }[] }[] }
  for (const d of r.demandes) for (const p of d.projets ?? []) if (p.nom === 'Maison Forge') Object.assign(p, { etat: 'deploye', etatLe: ilYA(30) })
  const monte = await monterPoste($, ouvrirMonde(on, { registre: r }), 'full')
  await appuyer(monte, 'page-aujourdhui')
  const fil = JSON.stringify(await monte.dessin.find({ key: 'journal-0-0' }))
  expect(fil).toContain('Maison Forge')
  expect(fil).toContain('"Système"')
})

essai('la commande ouvre le tableau de bord sur une recherche', async ($, on) => {
  const monde = ouvrirMonde(on)
  await $.session.start({ cwd: monde.cwd, surface: 'desktop', isInteractive: true } as never)
  expect((await commander($, 'ballon')).text).toBe('Tableau de bord ouvert sur « ballon ».')
  expect((await commander($, '')).text).toBe('Tableau de bord ouvert.')
  expect(monde.ouverts).toHaveLength(2)
})

essai('en texte, sur un terminal : mêmes demandes, et de quoi en ajouter', async ($, on) => {
  const attentes = { attentes: [{ id: 't-s1', chantier: 'Forge', texte: 'Valider S1', depuis: '2026-12-20' }], faites: [] }
  const monde = ouvrirMonde(on, { fichiers: { [`${BASE}/attentes.json`]: JSON.stringify(attentes) } })
  const monte = await monterPoste($, monde, 'dock', 'terminal')
  const texte = await vu(monte)
  expect(texte).toContain('Tes demandes (5 en cours)')
  expect(texte).toContain('Site de vols en ballon')
  expect(texte).toContain('Valider S1')
  await appuyer(monte, 'fait-t-s1')
  expect(await vu(monte)).not.toContain('"Valider S1"')
  expect(monde.disque.get(`${BASE}/attentes.json`)?.texte).toContain('faiteLe')
})

essai('lire un compte rendu et une saisie', async () => {
  expect(dernierRapport('[assistant] **S1 et S3 attendent** la validation.')).toBe('S1 et S3 attendent la validation.')
  lireRegistre(registre())
  expect(lireSaisie('verger: Choisir le nom du bouton')).toMatchObject({ chantier: 'Verger', texte: 'Choisir le nom du bouton' })
  expect(app(SESSIONS.ballon).startsWith('local_')).toBe(true)
})
