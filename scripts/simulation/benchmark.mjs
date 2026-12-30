// Preserve the old JSON-lines command. All benchmark definitions live in the project skill.
process.argv.splice(2,0,'--legacy');
await import('../../.agents/skills/pixel-benchmark/scripts/run.mjs');
