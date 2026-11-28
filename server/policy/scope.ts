// SQL for the `teamMember` and `role` atoms. Identifiers come from the atom
// (policy data); the caller id and role values are bound parameters.
import { quoteIdent, type Fragment } from "./sql";
import type { Atom } from "./types";

export type TeamAtom = Extract<Atom, { kind: "teamMember" }>;
export type RoleAtom = Extract<Atom, { kind: "role" }>;

function placeholders(values: readonly unknown[]): string {
  return values.map(() => "?").join(", ");
}

/** A query that returns one row when the caller's own profile holds one of the atom's values. */
export function roleQuery(atom: RoleAtom, actorId: string): Fragment {
  if (atom.anyOf.length === 0) return { sql: "SELECT 1 WHERE 0", params: [] };
  return {
    sql: `SELECT 1 FROM "profiles" WHERE "id" = ? AND ${quoteIdent(atom.col)} IN (${placeholders(atom.anyOf)})`,
    params: [actorId, ...atom.anyOf],
  };
}

/**
 * Row condition: the row's team column names a team the caller belongs to,
 * with one of `roles` when given. `teams.owner_id` counts as role `owner`, so
 * an owner without a team_members row (older teams) keeps owner rights.
 */
export function teamMemberCondition(atom: TeamAtom, actorId: string, qualifier = ""): Fragment {
  const col = `${qualifier}${quoteIdent(atom.teamCol)}`;
  const params: unknown[] = [actorId];
  let members = `SELECT "team_id" FROM "team_members" WHERE "user_id" = ?`;
  if (atom.roles) {
    members += ` AND "role" IN (${placeholders(atom.roles)})`;
    params.push(...atom.roles);
  }
  const parts = [`${col} IN (${members})`];
  if (!atom.roles || atom.roles.includes("owner")) {
    parts.push(`${col} IN (SELECT "id" FROM "teams" WHERE "owner_id" = ?)`);
    params.push(actorId);
  }
  return { sql: `(${parts.join(" OR ")})`, params };
}
