// Where the agent clients come from: the bun pm pack tarballs on the GitHub Release agent-v<version>.
// packages/cli/test/release.test.ts keeps this URL in step with packages/cli/package.json.
export const CLI_TARBALL = "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz";

/**
 * The pairing command, runnable without installing the CLI. Messages print it in full, because
 * someone who ran the CLI or the MCP server through bunx has no satset command on PATH.
 */
export const PAIR_COMMAND = `bunx --bun --package ${CLI_TARBALL} satset pair -`;
