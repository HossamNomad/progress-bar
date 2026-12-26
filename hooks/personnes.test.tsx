// Three people who never set anything: a novelist, an app developer, a couple planning a wedding. Each has a new and an old conversation.
import { expect, test } from 'claude-code/testing'
import { aLEcran, app, BASE, appuyer, demander, etapes, existe, ilYA, finir, monterBarre, ouvrirMonde, redessine, SESSIONS } from './fr/monde'
import type { Cas, Moteur, Sur } from './fr/monde'

const VIDE: Cas = { registre: { demandes: [] }, commun: {}, contexte: null }
const GENS = {
  novel: {
    cwd: 'C:/Users/test/Documents/The Lighthouse', projet: 'The Lighthouse', demande: 'Rewrite chapter 3 from the point of view of Mara',
    reponse: 'Chapter 3 now follows Mara from the first line.\n\n- The storm scene is shorter.\n- The letter moves to chapter 4.\n\nShould I rewrite chapter 4 in the same voice?', question: 'chapter 4 in the same voice',
    plan: ['Read chapter 3', 'Rewrite the storm', 'Check the dates'],
  },
  app: {
    cwd: 'C:/Users/test/code/plant-care', projet: 'Plant Care', demande: 'Add a reminder when a plant needs water',
    reponse: 'The reminder works: it rings at 9 am on the right day.\n\n- 14 tests pass.\n- The setting is on the plant page.\n\nDo you want the reminder on by default?', question: 'reminder on by default',
    plan: ['Add the date', 'Send the reminder', 'Write the tests'],
  },
  wedding: {
    cwd: 'C:/Users/test/Documents/Wedding June', projet: 'Wedding June', demande: 'Compare the three caterers for 80 guests',
    reponse: 'Green Table is the best fit for 80 guests.\n\n- $52 per guest, drinks included.\n- Free tasting in March.\n\nShall I write the email to book the tasting?', question: 'book the tasting',
    plan: ['List the caterers', 'Compare the prices', 'Write the email'],
  },
}
const FRENCH = /\b(discussion|projet|réglages?|étapes?|demande|aujourd|crédit|reste|attend|Retour|Régler|fait|terminée?|ouvrir|dernier)\b/i
const ABSENT = /Skydive|Codex|Higgsfield|subscription|undefined|NaN|null/i
// Every word drawn, header and hover cards included, without the keys.
const mots = (n: unknown): string[] => {
  if (typeof n === 'string') return [n.replaceAll('\u00a0', ' ')]
  if (Array.isArray(n)) return n.flatMap(mots)
  if (!n || typeof n !== 'object') return []
  const { type, props = {}, children } = n as { type?: string; props?: Record<string, unknown>; children?: unknown }
  const dits = ['label', 'hint', 'title', 'placeholder', 'tooltip'].flatMap(k => (typeof props[k] === 'string' ? [String(props[k])] : []))
  return [...dits, ...(type === 'Text' ? [mots(children).join('')] : mots(children))]
}
const essai = (nom: string, corps: ($: Moteur, on: Sur) => Promise<void>) =>
  test(nom, { timeoutMs: 30_000 }, async ($, on) => {
    ;(on as unknown as (e: string, f: () => unknown) => void)('tool.call', () => ({ result: 'ok' }))
    await corps($, on)
  })

for (const [nom, p] of Object.entries(GENS)) {
  essai(`${nom}, new conversation: a calm bar, then the first task fills it`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, { ...VIDE, id: SESSIONS.neuve, cwd: p.cwd, neuve: true }))
    const avant = mots(await monte.dessin.drawn()).join(' | ')
    expect(avant).not.toMatch(ABSENT)
    expect(avant).not.toMatch(FRENCH)
    expect(avant).toContain('Describe what you want to do')
    await demander($, p.demande)
    await $.tool.call({ tool: 'TodoWrite', todos: p.plan.map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) } as never)
    await redessine(monte)
    const pendant = mots(await monte.dessin.drawn()).join(' | ')
    expect(pendant).toContain(p.plan[1]!)
    expect(pendant).toContain('Step 2 of 3')
    expect(pendant).not.toMatch(FRENCH)
    await finir($, p.reponse)
    await redessine(monte)
    const apres = (await aLEcran(monte)).join(' | ')
    expect(apres).toContain(p.question)
  })

  essai(`${nom}, old conversation: its last answer and its project are read, nothing set`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, { ...VIDE, id: SESSIONS.neuve, cwd: p.cwd, messages: [{ role: 'user', text: p.demande }, { role: 'assistant', text: p.reponse }] }))
    const ecran = (await aLEcran(monte)).join(' | ')
    expect(ecran).toContain(p.question)
    expect(ecran).not.toMatch(FRENCH)
    const tout = mots(await monte.dessin.drawn()).join(' | ')
    expect(tout).toContain(p.projet)
    expect(tout).toContain(`This chat: ${p.demande}`)
    expect(tout).not.toMatch(ABSENT)
    expect(tout).not.toMatch(FRENCH)
  })
}

// The whole bar, view by view, with a full task: every state, every menu, and not one French word.
const TACHE = {
  id: 'caterer', titre: 'Choose the caterer', front: 'Wedding June', session: SESSIONS.neuve, app: app(SESSIONS.neuve), statut: 'en cours', maj: ilYA(30),
  etapes: etapes('List the caterers*', 'Compare the prices*', 'Taste the menus', 'Sign'),
  impact: 'The date is safe once it is signed.',
  idees: [{ titre: 'A menu card for each table', effort: 'petit', pourquoi: 'Guests see what they eat.' }],
  projets: [
    { nom: 'Price table', etat: 'fait', lien: 'C:/w/prices.html', etatLe: ilYA(60), maj: ilYA(60) },
    { nom: 'Guest page', etat: 'deploye', lien: 'https://example.com', etatLe: ilYA(3000), maj: ilYA(3000) },
    { nom: 'Email to Green Table', etat: 'developpe', attend: 'toi', note: 'Waiting for your OK on the date.', etatLe: ilYA(20), maj: ilYA(20) },
    { nom: 'Seating plan', etat: 'en-cours', pct: 40, etatLe: ilYA(20), maj: ilYA(20) },
    { nom: 'Band', etat: 'bloque', note: 'No answer yet.', etatLe: ilYA(9000), maj: ilYA(9000) },
    { nom: 'Old menu', etat: 'refuse', etatLe: ilYA(9000), maj: ilYA(9000) },
  ],
}
const PROPOS = [{ role: 'user', text: GENS.wedding.demande }, { role: 'assistant', text: GENS.wedding.reponse }]
for (const colonnes of [60, 85, 140]) {
  essai(`every view and menu in plain English, at ${colonnes} columns`, async ($, on) => {
    const monte = await monterBarre($, ouvrirMonde(on, { registre: { demandes: [TACHE] }, commun: { credit: { pct: 41, remise: '2026-12-27T00:00:00.000Z' } }, contexte: null, id: SESSIONS.neuve, cwd: GENS.wedding.cwd, messages: PROPOS }), colonnes)
    for (const cle of ['', 'vue-carte', 'vue-galerie', 'regler', 'menu-credit', 'menu-idees', 'menu-versions', 'vue-retour']) {
      if (cle && (await existe(monte, cle))) await appuyer(monte, cle)
      const dit = mots(await monte.dessin.drawn()).join(' | ')
      expect(dit).not.toMatch(FRENCH)
      expect(dit).not.toMatch(ABSENT)
      expect(dit).not.toMatch(/[«»éèêàçù]/)
    }
  })
}

essai('Claude fills the bar with its own tool: no shell, no question, the project already known', async ($, on) => {
  const monde = ouvrirMonde(on, { ...VIDE, id: SESSIONS.neuve, cwd: GENS.app.cwd, messages: PROPOS })
  await monterBarre($, monde)
  const outil = (args: unknown) => $.tool.run({ tool: 'mcp__progress-bar__progress', args } as never) as Promise<{ deny?: string }>
  await outil(['ajouter', 'water', 'Water reminder', '--etapes', 'Date|Alert']).catch(() => undefined)
  const lance = monde.lances.find(l => l.includes('demande.mjs')) ?? ''
  expect(lance).toContain('ajouter water Water reminder --etapes Date|Alert --front')
  expect((await outil('ajouter')).deny).toContain('list of words')
})

// Each view and each height a person can ask for, from the simplest to the richest.
for (const disposition of ['retour', 'parcours', 'liste', 'carte', 'galerie', 'kanban']) for (const niveau of ['ligne', 'essentiel', 'tout', 'detail']) {
  essai(`the ${disposition} view, ${niveau}: drawn whole, in plain English`, async ($, on) => {
    const fichiers = { [`${BASE}/affichages/defaut.json`]: JSON.stringify({ disposition, niveau }) }
    const monte = await monterBarre($, ouvrirMonde(on, { registre: { demandes: [TACHE] }, commun: {}, contexte: null, id: SESSIONS.neuve, cwd: GENS.wedding.cwd, messages: PROPOS, fichiers }))
    const dit = mots(await monte.dessin.drawn()).join(' | ')
    expect(dit.length).toBeGreaterThan(40)
    expect(dit).not.toMatch(FRENCH)
    expect(dit).not.toMatch(ABSENT)
    expect(dit).not.toMatch(/[«»éèêàçù]/)
  })
}
