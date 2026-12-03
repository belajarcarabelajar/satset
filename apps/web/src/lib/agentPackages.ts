/**
 * @file Where the agent inbox clients come from, kept in one place so a version bump is one edit.
 * satset-cli and satset-mcp are not on npm: each version is a tarball on the GitHub Release agent-v<version>,
 * run through Bun. packages/cli/test/release.test.ts checks these URLs against the package versions.
 * The bare npm name "satset" belongs to an unrelated package, so it is never run.
 */
export const AGENT_CLI_PACKAGE = "satset-cli";
export const AGENT_MCP_PACKAGE = "satset-mcp";
export const AGENT_CLI_TARBALL = "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-cli-0.1.0.tgz";
export const AGENT_MCP_TARBALL = "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-mcp-0.1.0.tgz";

/** Runs the CLI (bin `satset`) without installing it. */
export const AGENT_CLI_COMMAND = `bunx --bun --package ${AGENT_CLI_TARBALL} satset`;

/** The stdio MCP server entry for a harness config. */
export const AGENT_MCP_SERVER = { command: "bunx", args: ["--bun", "--package", AGENT_MCP_TARBALL, "satset-mcp"] };
