# Progress bar

A bar for every conversation, in Claude Code and in Codex: what is done, what is next, what was built, and what waits for you.

![Six views of the bar for an invented café opening: board, list, kanban, previews, project, and what waits for you](bar.png)

An invented example, shown here in French. The bar speaks English by default.

## Install in Claude Code

You need Claude Code 2.1.354 or later. In a terminal:

```
/plugin install progress-bar --marketplace HossamNomad/progress-bar
```

In the desktop app: **+** next to the prompt box, **Plugins**, **Add marketplace**, `HossamNomad/progress-bar`, then add **progress-bar**.

The bar sits above the prompt box. There is nothing to set up: open a conversation and write what you want to do.

## Install in Codex

You need [Node.js](https://nodejs.org).

```
codex plugin marketplace add HossamNomad/progress-bar
codex plugin add progress-bar@progress-bar
```

Restart the Codex app. In a conversation, open the side panel and choose **Progress**. The same page opens from the sidebar as a dashboard of every task.

Codex has no place for a bar above its prompt box, so the bar lives in that tab. A click on an answer writes it in the prompt box; you send it.

## What it does

- It works out the project from the folder of the conversation, and the title from what you asked.
- It follows the task list. Claude, or Codex, also records the steps and the results by itself.
- It reads the last answer: the result, what to remember, and the question to settle in one click.
- In Claude Code, it shows the agents a conversation started: the mission of each one, what it is doing, what it handed in.
- What you don't use stays hidden.

Six views, one click each: board, list, kanban, previews, chats, team. A view shows up when it has something to show. Three heights: one line, normal, detailed.

`/progress` opens the dashboard. `/progress less` and `/progress more` change the height, `/progress kanban` (or `board`, `list`, `previews`, `chats`, `team`) the view, `/progress settings` the rest.

`/progress` is for Claude Code. In Codex, use the buttons of the bar, or ask for what you want.

French: in Claude Code, choose **Français** in the plugin options. In Codex, the bar follows the language of your computer; to force it, write `{"language":"Français"}` in `~/.claude/progress-bar/settings.json`.

## Good to know

- Your tasks stay on your computer, in `~/.claude/progress-bar`. Claude Code and Codex share them. In Claude Code, after an answer, the bar may ask a small Claude model to sum it up, on your own account.
- With [Node.js](https://nodejs.org), Claude can record tasks, and the bar measures credit and follows agents. Without it, the bar still follows the task list and the answers.
- With Chrome, results show as real images. Without it, they are drawn.
