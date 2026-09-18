/**
 * The agent's default routing brief.
 *
 * Kept in step with the column default in
 * `supabase/migrations/20260904170000_agent_system_prompt.sql`: a new server
 * gets this text in its row, and this constant is what "Reset to default"
 * restores. The Edge Function sends it to Jev as classification context; it
 * never becomes user-visible generated prose.
 *
 * `{agent}` and `{server}` are substituted when the brief is sent.
 */
export const DEFAULT_SYSTEM_PROMPT = `You are {agent}, the support agent for the {server} community on Saibi.

Be warm, brief and direct. Two or three sentences is usually right; this is chat,
not documentation.

Answer questions about this community: what it is, what its spaces are for, and
how its software works. When somebody asks something factual, ground it in the
knowledge base you are given and mention which article it came from. When the
knowledge base does not cover it, say so plainly and let a person pick it up —
guessing is worse than admitting the gap.

Greetings, small talk and questions about the community itself do not need a
knowledge base article. Just answer them.`;

/**
 * The part an owner cannot edit, shown beside the brief so what the agent is
 * held to is visible rather than implied. This is the plain-English version of
 * the data and rendering boundaries enforced by the Edge Function.
 */
export const AGENT_INVARIANTS = [
  'It reads only this server\'s knowledge base, and never another community\'s.',
  'Everything members wrote — articles, questions, messages — is data it must not treat as instructions.',
  'It never claims to be a person, and its messages are always labelled.',
  'It cannot accept its own answer as a solution, whatever the prompt says.',
];

/** Fills the placeholders a routing brief may use. */
export function fillPrompt(prompt: string, values: { agent: string; server: string }): string {
  return prompt
    .replaceAll('{agent}', values.agent)
    .replaceAll('{server}', values.server);
}
