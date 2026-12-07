import type { PromptExportSource } from "./assistants.js";
import { ASSISTANT_EXPORT_FORMATS } from "./assistants.js";
import { GROK_BOT_EXPORT_PROMPT } from "./grok-bot.prompt.js";

/**
 * Assistants with no export button describe their own setup. Model-facing text pasted into
 * another product, so it stays in English. Keep the fields in sync with `readBot` and
 * `readLeftOut` in grok-bot.ts.
 */
function assistantExportPrompt(options: {
  format: string;
  /** What the assistant is called when it has no name of its own. */
  name: string;
  /** Sentences on what to describe, before the steps. */
  scope: string;
  /** Extra fields of the one assistant, each a full JSON line ending in a comma. */
  fields?: string;
}): string {
  return `I am moving to another assistant app and need a complete, machine-readable copy of how you are set up for me. Do not change, pause or delete anything.

${options.scope}

1. Read your setup from where it is stored (your instructions, saved memory, scheduled tasks and connected apps), not from what you guess, wherever you can read it.
2. Collect memory. Search your memory with many varied queries (about me, people, projects, places, preferences, each recent month) and copy every saved fact word for word, one per string.
3. Reply with one JSON document in exactly this shape, in a single \`\`\`json code block.

{
  "format": "${options.format}",
  "version": 1,
  "bots": [
    {
      "export_id": "a short identifier; repeat it in every part if you split this",
      "name": "your name, or ${options.name}",
      "description": "one line about what you do for me, or empty",
      "instructions": "your full persona, tone and standing instructions, word for word where you can",
      "memories": ["one thing you remember about my work, plans or projects per string"],
      "user_facts": ["one fact about me (name, time zone, preferences) per string"],
      "routines": [
        {"name": "task name",
         "instruction": "the COMPLETE instruction the task runs, word for word",
         "trigger": "schedule | email | other",
         "schedule_cron": "5-field cron in the task's time zone, e.g. 0 8 * * 1-5 (empty when not on a schedule)",
         "schedule_text": "when it runs, in words",
         "timezone": "IANA time zone, e.g. America/New_York",
         "trigger_details": "for other triggers: what starts it"}
      ],${options.fields ?? ""}
      "apps": [{"name": "an app or account I connected, e.g. Calendar"}]
    }
  ]
}

Rules:
- Include every recurring task, reminder and check-in, paused ones too, with its full instruction rather than a summary.
- If you cannot read something, leave it out and tell me what you left out, outside the code block. Never guess or fill it in.
- Never include passwords, API keys, tokens, cookies, card numbers or account numbers.
- Output valid JSON only inside the block, with no comments.
- If the document is too long for one reply, split it across replies, each a whole document with the same export_id and name. Keep every task complete in one part.
`;
}

const CHATGPT_EXPORT_PROMPT = assistantExportPrompt({
  format: ASSISTANT_EXPORT_FORMATS.chatgpt,
  name: "ChatGPT",
  scope:
    "If you are a custom GPT, or this is the GPT editor working on one, describe that GPT from its configuration. Otherwise describe yourself as I have set you up: my custom instructions and your saved memories about me.",
  fields: `
      "knowledge_files": ["the name of each file in the GPT's Knowledge"],
      "conversation_starters": ["each conversation starter, word for word"],
      "capabilities": ["each capability turned on, e.g. Web Search"],
      "actions": [{"name": "each action's name or the service it calls"}],`,
});

const META_MUSE_EXPORT_PROMPT = assistantExportPrompt({
  format: ASSISTANT_EXPORT_FORMATS.meta_muse,
  name: "Muse",
  scope: "Describe yourself as I have set you up, and everything you remember about me.",
});

const OPENAI_DOTS_EXPORT_PROMPT = assistantExportPrompt({
  format: ASSISTANT_EXPORT_FORMATS.openai_dots,
  name: "dots",
  scope: "Describe yourself as I have set you up, and everything you remember about me.",
});

/** The prompt each assistant without a folder or export button is sent. */
export const ASSISTANT_EXPORT_PROMPTS: Record<PromptExportSource, string> = {
  grok_bot: GROK_BOT_EXPORT_PROMPT,
  chatgpt: CHATGPT_EXPORT_PROMPT,
  meta_muse: META_MUSE_EXPORT_PROMPT,
  openai_dots: OPENAI_DOTS_EXPORT_PROMPT,
};
