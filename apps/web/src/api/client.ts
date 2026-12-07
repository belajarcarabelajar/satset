// Cloudflare compatibility client that keeps the query-builder call shape
// Routes all database and auth operations to Cloudflare D1/KV via Pages Functions API.

// Rows and sessions come back as untyped JSON with no generated types: each caller reads
// the columns it selected.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

type AuthListener = (event: string, session: Json) => void;

interface DbError {
  message: string;
  code?: string;
}

interface DbResult {
  data: Json;
  error: DbError | null;
  count?: number;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
const authListeners: AuthListener[] = [];

function clearSession() {
  localStorage.removeItem('satset-session');
  authListeners.forEach(listener => listener('SIGNED_OUT', null));
}

// The server answered 401 to a request sent with `sentToken`. Only the session
// goes: Dexie notes and the sync queue stay, so the queue is pushed after the
// same user signs in again. A session stored after the request left (a fresh
// login) is kept.
function handleUnauthorized(sentToken: string | undefined) {
  if (!sentToken) return;
  if (storedAccessToken() === sentToken) clearSession();
}

function storedAccessToken(): string | undefined {
  try {
    const token: unknown = JSON.parse(localStorage.getItem('satset-session') ?? 'null')?.access_token;
    return typeof token === 'string' && token ? token : undefined;
  } catch {
    return undefined;
  }
}

// One filter predicate, in the same shape the db.ts handler expects.
// `op` is one of: eq, neq, is, lt, lte, gt, gte, like, ilike, in, or, not.
// For `op: 'or'`, `col` is the raw PostgREST-style OR string (e.g.
// `title.ilike.%foo%,excerpt.ilike.%foo%`) and `val` is unused.
type FilterOp =
  | 'eq' | 'neq' | 'is'
  | 'lt' | 'lte' | 'gt' | 'gte'
  | 'like' | 'ilike' | 'in'
  | 'or' | 'not';

interface FilterClause {
  col: string;
  op: FilterOp;
  val: unknown;
}

class QueryBuilder {
  private table: string;
  private action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'count' = 'select';
  private filters: FilterClause[] = [];
  private dataValue: unknown = null;
  private orderBy: { column: string; ascending: boolean }[] = [];
  private rangeVal: { from: number; to: number } | null = null;
  private limitVal: number | null = null;
  private fieldsVal: string = '*';
  private isSingle: boolean = false;
  private isMaybeSingle: boolean = false;
  private isHead: boolean = false;
  private wantCount: boolean = false;
  private returning: boolean = false;

  constructor(table: string) {
    this.table = table;
  }

  select(fields?: string, options?: { head?: boolean; count?: 'exact' | 'planned' | 'estimated' }) {
    if (options?.head) {
      this.action = 'count';
      this.isHead = true;
    } else if (this.action !== 'select' && this.action !== 'count') {
      // PostgREST `.insert(x).select()`: still the write, answered with the written rows.
      this.returning = true;
      this.fieldsVal = fields || '*';
    } else {
      this.action = 'select';
      if (fields) {
        this.fieldsVal = fields;
      }
    }
    // `count: 'exact'` is the PostgREST way to ask for the row count
    // alongside the data. db.ts returns the count as a number in the
    // `X-Total-Count` header; the response interceptor in then() picks
    // it up and attaches it to the result.
    if (options?.count === 'exact') {
      this.wantCount = true;
    }
    return this;
  }

  insert(data: unknown) {
    this.action = 'insert';
    this.dataValue = data;
    return this;
  }

  update(data: unknown) {
    this.action = 'update';
    this.dataValue = data;
    return this;
  }

  upsert(data: unknown) {
    this.action = 'upsert'; // INSERT OR REPLACE in D1 (SQLite upsert semantics)
    this.dataValue = data;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  private addFilter(col: string, op: FilterOp, val: unknown) {
    this.filters.push({ col, op, val });
    return this;
  }

  eq(col: string, val: unknown) {
    return this.addFilter(col, 'eq', val);
  }

  neq(col: string, val: unknown) {
    return this.addFilter(col, 'neq', val);
  }

  /**
   * IS NULL / IS NOT NULL / IS TRUE / IS FALSE — uses SQL `IS` rather
   * than `=`. Pass `null` for IS NULL.
   */
  is(col: string, val: unknown) {
    return this.addFilter(col, 'is', val);
  }

  lt(col: string, val: unknown) {
    return this.addFilter(col, 'lt', val);
  }
  lte(col: string, val: unknown) {
    return this.addFilter(col, 'lte', val);
  }
  gt(col: string, val: unknown) {
    return this.addFilter(col, 'gt', val);
  }
  gte(col: string, val: unknown) {
    return this.addFilter(col, 'gte', val);
  }

  like(col: string, pattern: string) {
    return this.addFilter(col, 'like', pattern);
  }
  ilike(col: string, pattern: string) {
    // SQLite has no ILIKE; db.ts implements it with `LIKE` + `COLLATE NOCASE`.
    return this.addFilter(col, 'ilike', pattern);
  }

  in(col: string, vals: unknown[]) {
    return this.addFilter(col, 'in', vals);
  }

  /**
   * PostgREST OR-filter: takes a comma-separated list of `<col>.<op>.<val>`
   * predicates that are combined with OR.
   * Example: `or('title.ilike.%foo%,excerpt.ilike.%foo%')`.
   */
  or(filterString: string) {
    return this.addFilter('__or__', 'or', filterString);
  }

  /**
   * PostgREST NOT-filter: `not('slug', 'like', '%test%')` becomes
   * `NOT (slug LIKE '%test%')`.
   */
  not(col: string, op: string, val: unknown) {
    return this.addFilter(col, 'not', { op, val });
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderBy.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  range(from: number, to: number) {
    this.rangeVal = { from, to };
    return this;
  }

  limit(count: number) {
    this.limitVal = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  maybeSingle() {
    this.isMaybeSingle = true;
    return this;
  }

  // To support thenable/promise
  async then<T = DbResult>(onfulfilled?: (value: DbResult) => T | PromiseLike<T>, onrejected?: (reason: unknown) => T | PromiseLike<T>) {
    try {
      const sessionStr = typeof localStorage !== 'undefined' ? localStorage.getItem('satset-session') : null;
      const session = sessionStr ? JSON.parse(sessionStr) : null;
      const token = session?.access_token;

      const res = await fetch('/api/db', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          table: this.table,
          action: this.action,
          filters: this.filters,
          data: this.dataValue,
          orderBy: this.orderBy.length > 0 ? this.orderBy : null,
          range: this.rangeVal,
          limit: this.limitVal,
          fields: this.fieldsVal,
          ...(this.returning ? { returning: true } : {}),
        })
      });

      if (res.status === 401) handleUnauthorized(token);
      if (!res.ok) {
        // Surface HTTP errors as a result object rather than throwing,
        // so the shim keeps the query-builder result contract
        // (`{ data: null, error }` instead of a rejected promise). This
        // lets callers do `if (error) throw error` themselves.
        let message = 'Database request failed';
        let code: string | undefined;
        try {
          const errJson = await res.json() as { error?: string; code?: unknown };
          if (errJson?.error) message = errJson.error;
          if (typeof errJson?.code === 'string') code = errJson.code;
        } catch {
          // body wasn't JSON — keep the default message
        }
        const result = { data: null, error: code === undefined ? { message } : { message, code } };
        if (onfulfilled) return onfulfilled(result);
        return result;
      }

      let data = await res.json();
      // Pull the total count out of the X-Total-Count header (set by
      // db.ts when the request was a select with `count: 'exact'`).
      // Only honor the header when the caller actually asked for a count
      // via `select(..., { count: 'exact' })` — otherwise the header may
      // be present from a previous response and would leak into unrelated
      // queries. Head/count requests get their count from the body.
      const totalCountHeader = this.wantCount ? res.headers.get('X-Total-Count') : null;
      const count = totalCountHeader !== null
        ? Number(totalCountHeader)
        : (data && typeof data === 'object' && 'count' in data && typeof data.count === 'number' ? data.count : undefined);

      // Count query: return { count, data: null }
      if (this.isHead) {
        const headCount = typeof data === 'number' ? data : (Array.isArray(data) ? data.length : 0);
        const result = { data: null, count: headCount, error: null };
        if (onfulfilled) return onfulfilled(result);
        return result;
      }

      if (this.isSingle) {
        data = Array.isArray(data) ? data[0] : data;
        if (!data) {
          const result = { data: null, error: { message: 'No rows found' } };
          if (onfulfilled) return onfulfilled(result);
          return result;
        }
      } else if (this.isMaybeSingle) {
        data = Array.isArray(data) ? (data[0] || null) : data;
      }

      const result = count !== undefined
        ? { data, count, error: null }
        : { data, error: null };
      if (onfulfilled) return onfulfilled(result);
      return result;
    } catch (err: unknown) {
      const result = { data: null, error: { message: errorMessage(err) } };
      if (onrejected) return onrejected(err);
      return result;
    }
  }
}

interface PasswordCredentials {
  email: string;
  password: string;
  options?: { captchaToken?: string };
}

interface SignUpCredentials extends PasswordCredentials {
  options?: {
    captchaToken?: string;
    emailRedirectTo?: string;
    data?: { display_name?: string; phone_number?: string; phone?: string; encryption_salt?: string };
  };
}

// The auth routes answer JSON with `error` and a machine-readable `code` on failure.
async function postAuth(
  url: string,
  body: Record<string, unknown>,
  token?: string,
): Promise<{ error: { message: string; code?: string } | null }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) return { error: { message: result.error || 'Request failed', code: result.code } };
    return { error: null };
  } catch (err: unknown) {
    return { error: { message: err instanceof Error ? err.message : 'Request failed' } };
  }
}

export const api = {
  from(table: string) {
    return new QueryBuilder(table);
  },

  channel(_name: string) {
    const mockChannel = {
      on(_event: string, _filter: unknown, _callback: unknown) {
        return mockChannel;
      },
      subscribe(callback?: (status: string) => void) {
        if (callback) {
          // Trigger subscription success callback asynchronously
          setTimeout(() => callback('SUBSCRIBED'), 0);
        }
        return mockChannel;
      },
      unsubscribe() {
        return Promise.resolve();
      }
    };
    return mockChannel;
  },

  removeChannel(_channel: unknown) {
    return Promise.resolve();
  },

  rpc(fn: string, args?: unknown) {
    return {
      async then<T = DbResult>(onfulfilled?: (value: DbResult) => T | PromiseLike<T>) {
        try {
          const sessionStr = localStorage.getItem('satset-session');
          const session = sessionStr ? JSON.parse(sessionStr) : null;
          const token = session?.access_token;

          const res = await fetch('/api/db', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({
              action: 'rpc',
              fn,
              args
            })
          });

          if (res.status === 401) handleUnauthorized(token);
          if (!res.ok) {
            const errJson = await res.json();
            throw new Error(errJson.error || 'RPC call failed');
          }

          const data = await res.json();
          const result = { data, error: null };
          if (onfulfilled) return onfulfilled(result);
          return result;
        } catch (err: unknown) {
          const result = { data: null, error: { message: errorMessage(err) } };
          if (onfulfilled) return onfulfilled(result);
          return result;
        }
      }
    };
  },

  storage: {
    from(bucket: string) {
      return {
        async upload(path: string, file: BlobPart, options?: { contentType?: string; [key: string]: unknown }) {
          try {
            // FormData.append turns any non-Blob value, such as the ArrayBuffer
            // callers pass, into the string "[object ArrayBuffer]".
            const blob = file instanceof Blob ? file : new Blob([file], { type: options?.contentType ?? '' });
            const formData = new FormData();
            formData.append('file', blob);
            formData.append('path', path);

            const sessionStr = localStorage.getItem('satset-session');
            const session = sessionStr ? JSON.parse(sessionStr) : null;
            const token = session?.access_token;

            const res = await fetch(`/api/storage/${bucket}`, {
              method: 'POST',
              headers: {
                ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: formData
            });

            if (res.status === 401) handleUnauthorized(token);
            if (!res.ok) {
              const errText = await res.text();
              throw new Error(errText || 'Upload failed');
            }
            const data = await res.json();
            return { data, error: null };
          } catch (err: unknown) {
            return { data: null, error: { message: errorMessage(err) } };
          }
        },

        getPublicUrl(path: string) {
          const publicUrl = `${window.location.origin}/api/storage/${bucket}/${path}`;
          return { data: { publicUrl } };
        },

        async remove(paths: string[]) {
          try {
            const sessionStr = localStorage.getItem('satset-session');
            const session = sessionStr ? JSON.parse(sessionStr) : null;
            const token = session?.access_token;

            const res = await fetch(`/api/storage/${bucket}`, {
              method: 'DELETE',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: JSON.stringify({ paths })
            });
            if (res.status === 401) handleUnauthorized(token);
            if (!res.ok) {
              const errText = await res.text();
              throw new Error(errText || 'Delete failed');
            }
            return { data: { success: true }, error: null };
          } catch (err: unknown) {
            return { data: null, error: { message: errorMessage(err) } };
          }
        }
      };
    }
  },

  functions: {
    async invoke(name: string, options?: { body?: unknown; headers?: Record<string, string>; method?: string }) {
      try {
        const sessionStr = localStorage.getItem('satset-session');
        const session = sessionStr ? JSON.parse(sessionStr) : null;
        const token = session?.access_token;

        const headers: Record<string, string> = {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          ...(options?.headers || {})
        };

        let body = options?.body as BodyInit | undefined;
        if (body && !(body instanceof Blob) && !(body instanceof ArrayBuffer) && !(body instanceof FormData)) {
          body = JSON.stringify(body);
          headers['Content-Type'] = 'application/json';
        }

        const res = await fetch(`/api/functions/${name}`, {
          method: options?.method || 'POST',
          headers,
          body
        });

        if (res.status === 401) handleUnauthorized(token);
        if (!res.ok) {
          const text = await res.text();
          throw new Error(text || 'Function invocation failed');
        }

        const contentType = res.headers.get("content-type") ?? "";
        let data: Json;
        if (contentType.includes("application/json")) {
          data = await res.json();
        } else {
          data = await res.text();
        }
        return { data, error: null };
      } catch (err: unknown) {
        return { data: null, error: { message: errorMessage(err) } };
      }
    }
  },

  auth: {
    async getSession() {
      const sessionStr = localStorage.getItem('satset-session');
      const session = sessionStr ? JSON.parse(sessionStr) : null;
      return { data: { session }, error: null };
    },

    async signUp(credentials: SignUpCredentials) {
      try {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
            display_name: credentials.options?.data?.display_name || '',
            phone_number: credentials.options?.data?.phone_number || '',
            encryption_salt: credentials.options?.data?.encryption_salt || '',
            captchaToken: credentials.options?.captchaToken
          })
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'Signup failed');

        // The server issues no session until the emailed link is confirmed.
        return {
          data: { user: null, session: null, verificationRequired: true, emailSent: result.email_sent !== false },
          error: null
        };
      } catch (err: unknown) {
        return { data: { user: null, session: null, verificationRequired: false, emailSent: false }, error: { message: errorMessage(err) } };
      }
    },

    async resendVerification(email: string, captchaToken?: string) {
      return await postAuth('/api/auth/resend-verification', { email, captchaToken });
    },

    async verifyEmail(token: string, password: string) {
      return await postAuth('/api/auth/verify-email', { token, password });
    },

    async confirmEmailChange(token: string, password: string) {
      return await postAuth('/api/auth/confirm-email-change', { token, password });
    },

    async resetPassword(token: string, password: string) {
      return await postAuth('/api/auth/reset-password', { token, password });
    },

    async updateUser(
      attributes: { password: string; currentPassword: string } | { email: string; currentPassword: string },
    ): Promise<{ data: { session?: Json; email_change_pending?: boolean; email_sent?: boolean } | null; error: DbError | null }> {
      const token = storedAccessToken();
      if (!token) return { data: null, error: { message: 'Not signed in' } };
      const body = 'password' in attributes
        ? { password: attributes.password, currentPassword: attributes.currentPassword }
        : { email: attributes.email, currentPassword: attributes.currentPassword };
      try {
        const res = await fetch('/api/auth/update-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
        const result = await res.json().catch(() => ({}));
        if (res.status === 401) handleUnauthorized(token);
        if (!res.ok) {
          return { data: null, error: { message: result.error || 'Request failed', code: result.code as string | undefined } };
        }
        if (result.session) {
          localStorage.setItem('satset-session', JSON.stringify(result.session));
          authListeners.forEach(listener => listener('SIGNED_IN', result.session));
          return { data: { session: result.session }, error: null };
        }
        return { data: { email_change_pending: result.email_change_pending === true, email_sent: result.email_sent === true }, error: null };
      } catch (err: unknown) {
        return { data: null, error: { message: errorMessage(err) } };
      }
    },

    async signInWithPassword(credentials: PasswordCredentials) {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
            captchaToken: credentials.options?.captchaToken
          })
        });

        const result = await res.json();
        if (!res.ok) {
          return { data: { user: null, session: null }, error: { message: result.error || 'Login failed', code: result.code as string | undefined } };
        }

        localStorage.setItem('satset-session', JSON.stringify(result.session));
        authListeners.forEach(listener => listener('SIGNED_IN', result.session));

        return { data: { user: result.session.user, session: result.session }, error: null };
      } catch (err: unknown) {
        return { data: { user: null, session: null }, error: { message: errorMessage(err) } };
      }
    },

    // The server call ends the session on every device; a failed call (offline) still signs
    // out here, and the token then lives until it expires.
    async signOut() {
      try {
        const token = JSON.parse(localStorage.getItem('satset-session') ?? 'null')?.access_token;
        if (token) {
          await fetch('/api/auth/logout', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` }
          });
        }
      } catch {
        // Local sign-out below must happen even when the request fails.
      }
      clearSession();
      return { error: null };
    },

    onAuthStateChange(callback: AuthListener) {
      authListeners.push(callback);
      const sessionStr = localStorage.getItem('satset-session');
      const session = sessionStr ? JSON.parse(sessionStr) : null;
      // Trigger initial callback
      setTimeout(() => callback(session ? 'SIGNED_IN' : 'SIGNED_OUT', session), 0);

      return {
        data: {
          subscription: {
            unsubscribe() {
              const idx = authListeners.indexOf(callback);
              if (idx !== -1) authListeners.splice(idx, 1);
            }
          }
        }
      };
    },

    startAutoRefresh() {},
    stopAutoRefresh() {},
    // OAuth and other login methods
    async signInWithOAuth(options: { provider: string; options?: { redirectTo?: string } }) {
      if (options.provider === 'google') {
        const redirectTo = options.options?.redirectTo || window.location.origin;
        sessionStorage.setItem('oauth_redirect_to', redirectTo);
        window.location.href = `/api/auth/oauth/google`;
        return { data: {}, error: null };
      }
      return { data: null, error: { message: "Unsupported provider" } };
    },
    async resetPasswordForEmail(email: string, options?: { captchaToken?: string }) {
      return await postAuth(
        '/api/auth/request-password-reset',
        { email, captchaToken: options?.captchaToken },
        storedAccessToken(),
      );
    }
  }
};
