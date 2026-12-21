# Changelog

## 0.1.0 - 2026-12-20

First release on npm: `pi install npm:@nace-ai/do-not-ask-me`.

- Every time a turn ends, Drex looks first: is the agent waiting on you, or done? A turn that waits, or a question
  tool such as `ask_user_question`, gets Drex's call: does it need something only you have, can it not be undone,
  or did you ask to be asked? If none, the agent gets a sting and goes back to work.
- Levels `calm`, `annoyed` (the default) and `angry`; `/do-not-ask-me on`, `off` and your stats.
- Requests to be asked, in the chat or in AGENTS.md, stand. Plan mode is left alone.
- Without a key, or when Drex can't be reached or sends an unreadable answer, every question reaches you.
