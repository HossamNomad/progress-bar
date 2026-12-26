// Built by codex/build.mjs from hooks/fr/outil.ts: change it there.
export const description = `Keeps the progress bar beside the user's conversation true: what they asked for, its steps, and what gets built. Call it without being asked: when the user gives you work with two steps or more, declare the task; when a step is finished, a deliverable appears or something waits for the user, record it; when all is done, finish it. Skip it for a simple question. Write titles and step names in the user's language, in plain words, short.
"args" is one command, already split into words:
- ["ajouter","<short-id>","<title>","--etapes","<step>|<step>|<step>"]: a new task and its steps, first thing
- ["etape","<id>","<step>","--fait"]: a step is done ("--pct","40" for partly done)
- ["projet","<id>","<deliverable>","--etat","en-cours|developpe|deploye|fait|bloque","--lien","<URL or file>","--apercu","<image, video, .html page or URL>"]: a page, document, app or file being made; developpe = built, deploye = really online
- ["note","<id>","<where things stand>","--attend","toi","--suite","<message ready to send>"]: something waits for the user ("--attend","rien" once answered)
- ["finir","<id>"]: all done. ["arreter","<id>","<reason>"]: given up
- ["liste"]: what is already there; look before adding a task that may exist
- ["affichage","--niveau","moins|plus"]: when the user wants the bar to show less or more
The fill-the-bar skill has the other commands. Replies that say "demande.mjs" mean this tool.`
