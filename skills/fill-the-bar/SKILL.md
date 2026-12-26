---
name: fill-the-bar
description: Keep the user's progress bar true. Use when the user gives work with two steps or more, when a step or a deliverable moves, when something waits for their answer, or when they ask the bar to show less, more, another project or another task.
---

# The progress bar

The bar shows what the user asked for, how far it is, what was built and what waits for them. It reads what you record with the `progress` tool of the progress-bar plugin (`mcp__progress-bar__progress` in Claude Code). In Claude Code the bar sits above the prompt box; in Codex it opens as a tab beside the conversation. Everything stays on this computer.

Nothing has to be set up. The project is the folder the conversation works in.

## The rhythm

1. The user gives work with two steps or more: `["ajouter","<short-id>","<title>","--etapes","<step>|<step>|<step>"]`, before starting. If the task may already exist, look first with `["liste"]`.
2. A step is finished: `["etape","<id>","<step>","--fait"]`, right away, not all at the end.
3. Something gets made (a page, a chapter, an app, a list of guests, a file): `["projet","<id>","<name>","--etat","en-cours"]`, then `developpe` when it is built, `deploye` when it is really online, `fait` when the user is happy with it. Give `--lien` as soon as there is an address or a file.
4. You need the user: `["note","<id>","<what you need>","--attend","toi","--suite","<answer they can send as is>"]`. Once answered: `"--attend","rien"`.
5. All done: `["finir","<id>"]`. Given up: `["arreter","<id>","<reason>"]`.

Write titles and steps in the user's language: plain words, five or fewer. Never write a percentage the steps do not support.

## Other commands

| Need | args |
| --- | --- |
| A picture for a deliverable | `["apercu","<id>","<image, video, .html file or URL>","--projet","<name>"]` |
| A deliverable the user turns down, then takes back | `["refuser","<id>","<name>","<why>"]`, `["reprendre","<id>","<name>"]` |
| What finishing changes for the project | `["note","<id>","<where things stand>","--impact","<what it changes>"]` |
| A date | `"--echeance","2027-01-15"` on `ajouter`, `projet` or `note` |
| Another project than the folder's | `"--front","<project>"` on `ajouter` or `note` |
| Two tasks that help each other | `["relier","<id>","<other id>"]` |
| An idea to offer | `["idee","<id>","<idea>","--pourquoi","<what it brings>","--effort","petit"]` (`petit`, `moyen` or `grand`) |

## When the user talks about the bar itself

| They say | args |
| --- | --- |
| Show less, show more | `["affichage","--niveau","moins"]`, `["affichage","--niveau","plus"]` |
| Only this conversation, the project, everything | `["affichage","--portee","conversation"]` (`projet`, `tous`) |
| As a list, in columns, pictures first, back to the board | `["affichage","--vue","liste"]` (`kanban`, `galerie`, `retour`) |
| The see-through top is hard to read | `["affichage","--fond","plein"]` |
| Follow that task | `["affichage","--suivre","<id>"]` |
| Everywhere, not only here | add `"--partout"` |
| Back to how it was | `["affichage","--depart"]` |

In Claude Code they can also type `/progress` to open the dashboard. In Codex, call `open_progress` when they ask to see the bar.
