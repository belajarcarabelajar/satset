// Contains code from @cloudflare/workers-types, Copyright (c) Cloudflare, Inc.,
// published under MIT OR Apache-2.0 and used here under MIT; see NOTICE.
// Ambient Cloudflare types for functions/, copied from
// @cloudflare/workers-types 5.20261109.1 (index.d.ts) and trimmed to what the
// handlers use, so the repo needs no extra dependency. Kept free of `any`
// because eslint runs over this folder.

interface D1Meta {
  duration: number;
  size_after: number;
  rows_read: number;
  rows_written: number;
  last_row_id: number;
  changed_db: boolean;
  changes: number;
}

interface D1Response {
  success: true;
  meta: D1Meta & Record<string, unknown>;
  error?: never;
}

type D1Result<T = unknown> = D1Response & {
  results: T[];
};

declare abstract class D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

declare abstract class D1Database {
  prepare(query: string): D1PreparedStatement;
}

// Workers AI binding, reduced to the one method the handlers call.
interface Ai {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

type EventContext<Env, P extends string, Data> = {
  request: Request;
  functionPath: string;
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: Env & {
    ASSETS: {
      fetch: typeof fetch;
    };
  };
  params: Record<P, string | string[]>;
  data: Data;
};

type PagesFunction<
  Env = unknown,
  Params extends string = string,
  Data extends Record<string, unknown> = Record<string, unknown>,
> = (context: EventContext<Env, Params, Data>) => Response | Promise<Response>;
