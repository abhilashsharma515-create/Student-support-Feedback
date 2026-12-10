import test, { after, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { registerHooks } from 'node:module';
import { PgDialect } from 'drizzle-orm/pg-core';
import { getTableColumns, type SQL } from 'drizzle-orm';
import {
  adminActions,
  aiAnalysis,
  aiReports,
  anonymousOwnership,
  feedback,
  issueGroups,
  notifications,
  profiles,
} from '../db/schema.ts';
import { db } from '../db/index.ts';
import { createSessionToken, hashPassword, INITIAL_ADMIN_EMAIL } from './auth.ts';

// ---------------------------------------------------------------------------
// 1. External Service Mocks (Firebase Admin & Gemini SDK) via Module Hooks
// ---------------------------------------------------------------------------

type MockFirebaseDecoded = {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
};

let verifyFirebaseHandler: (token: string) => Promise<MockFirebaseDecoded> = async () => {
  throw new Error('Invalid Firebase token');
};

let geminiGenerateHandler: (args: unknown) => Promise<{ text: string }> = async () => ({
  text: JSON.stringify({
    sentiment: 'Negative',
    sentimentConfidence: 0.91,
    detectedCategory: 'Internet / Wi-Fi',
    summary: 'Students report recurring classroom Wi-Fi outages.',
    urgencyLevel: 'Elevated',
    requiresHumanReview: false,
    aiRecommendation: 'Inspect Block C access points and rebalance bandwidth.',
  }),
});

const mockFirebaseApps: Array<{ name: string; options: Record<string, unknown> }> = [];

registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('/firebase-admin/lib/esm/app/') || url.endsWith('firebase-admin/app')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function getApps() { return globalThis.__sfMockFirebaseApps; }
          export function getApp() { return globalThis.__sfMockFirebaseApps[0]; }
          export function initializeApp(opts) {
            const app = { name: '[DEFAULT]', options: opts || {} };
            globalThis.__sfMockFirebaseApps.push(app);
            return app;
          }
        `,
      };
    }
    if (url.includes('/firebase-admin/lib/esm/auth/') || url.endsWith('firebase-admin/auth')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function getAuth() {
            return {
              verifyIdToken(token) {
                return globalThis.__sfMockVerifyFirebase(token);
              }
            };
          }
        `,
      };
    }
    if (url.includes('/@google/genai/')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const Type = {
            OBJECT: 'OBJECT',
            STRING: 'STRING',
            NUMBER: 'NUMBER',
            INTEGER: 'INTEGER',
            BOOLEAN: 'BOOLEAN',
            ARRAY: 'ARRAY',
          };
          export class GoogleGenAI {
            constructor() {
              this.models = {
                generateContent(args) {
                  return globalThis.__sfMockGeminiGenerate(args);
                }
              };
            }
          }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

(globalThis as Record<string, unknown>).__sfMockFirebaseApps = mockFirebaseApps;
(globalThis as Record<string, unknown>).__sfMockVerifyFirebase = (token: string) =>
  verifyFirebaseHandler(token);
(globalThis as Record<string, unknown>).__sfMockGeminiGenerate = (args: unknown) =>
  geminiGenerateHandler(args);

// ---------------------------------------------------------------------------
// 2. In-Memory PostgreSQL / Drizzle Mock
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;
type TableObj =
  | typeof profiles
  | typeof feedback
  | typeof anonymousOwnership
  | typeof aiAnalysis
  | typeof issueGroups
  | typeof aiReports
  | typeof adminActions
  | typeof notifications;

const dialect = new PgDialect();

const TABLES: Array<{ key: TableName; table: TableObj; sqlName: string; defaults: () => Row }> = [
  {
    key: 'profiles',
    table: profiles,
    sqlName: 'profiles',
    defaults: () => ({
      passwordHash: null,
      role: 'student',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      preferredLanguage: 'en',
      emailNotifications: true,
      createdAt: new Date(),
    }),
  },
  {
    key: 'feedback',
    table: feedback,
    sqlName: 'feedback',
    defaults: () => ({
      userId: null,
      assignedDepartment: null,
      priority: 'Medium',
      isAnonymous: false,
      status: 'Pending',
      language: 'en',
      attachmentName: null,
      attachmentSize: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  },
  {
    key: 'anonymous_ownership',
    table: anonymousOwnership,
    sqlName: 'anonymous_ownership',
    defaults: () => ({ createdAt: new Date() }),
  },
  {
    key: 'ai_analysis',
    table: aiAnalysis,
    sqlName: 'ai_analysis',
    defaults: () => ({
      sentimentConfidence: 0.85,
      urgencyLevel: 'Normal',
      requiresHumanReview: false,
      createdAt: new Date(),
    }),
  },
  {
    key: 'issue_groups',
    table: issueGroups,
    sqlName: 'issue_groups',
    defaults: () => ({
      reportCount: 1,
      priority: 'Medium',
      status: 'Open',
      aiRecommendation: '',
      language: 'en',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  },
  {
    key: 'ai_reports',
    table: aiReports,
    sqlName: 'ai_reports',
    defaults: () => ({
      language: 'en',
      departmentFilter: 'All',
      feedbackCount: 0,
      createdAt: new Date(),
    }),
  },
  {
    key: 'admin_actions',
    table: adminActions,
    sqlName: 'admin_actions',
    defaults: () => ({ remarks: '', createdAt: new Date() }),
  },
  {
    key: 'notifications',
    table: notifications,
    sqlName: 'notifications',
    defaults: () => ({
      recipientId: null,
      recipientRole: 'student',
      feedbackId: null,
      isRead: false,
      createdAt: new Date(),
    }),
  },
];

type TableName =
  | 'profiles'
  | 'feedback'
  | 'anonymous_ownership'
  | 'ai_analysis'
  | 'issue_groups'
  | 'ai_reports'
  | 'admin_actions'
  | 'notifications';

const tableMetaByObj = new Map<unknown, (typeof TABLES)[number]>();
const colMapByTable = new Map<string, Map<string, string>>();

for (const meta of TABLES) {
  tableMetaByObj.set(meta.table, meta);
  const cols = getTableColumns(meta.table);
  const colToProp = new Map<string, string>();
  for (const [propName, col] of Object.entries(cols)) {
    colToProp.set(col.name, propName);
  }
  colMapByTable.set(meta.sqlName, colToProp);
}

interface MemoryStore {
  rows: Record<TableName, Row[]>;
  seq: Record<TableName, number>;
}

const store: MemoryStore = {
  rows: {
    profiles: [],
    feedback: [],
    anonymous_ownership: [],
    ai_analysis: [],
    issue_groups: [],
    ai_reports: [],
    admin_actions: [],
    notifications: [],
  },
  seq: {
    profiles: 1,
    feedback: 1,
    anonymous_ownership: 1,
    ai_analysis: 1,
    issue_groups: 1,
    ai_reports: 1,
    admin_actions: 1,
    notifications: 1,
  },
};

function resetStore() {
  for (const key of Object.keys(store.rows) as TableName[]) {
    store.rows[key] = [];
    store.seq[key] = 1;
  }
}

function getColumnValue(rowByTable: Record<string, Row | null>, tableSql: string, colSql: string): unknown {
  const row = rowByTable[tableSql];
  if (!row) return undefined;
  const prop = colMapByTable.get(tableSql)?.get(colSql) ?? colSql;
  return row[prop];
}

function evaluateWhere(whereSql: SQL | undefined, rowByTable: Record<string, Row | null>): boolean {
  if (!whereSql) return true;
  const compiled = dialect.sqlToQuery(whereSql);
  const sql = compiled.sql;
  const params = compiled.params;

  // Tokenize compiled PostgreSQL predicate generated by Drizzle
  const tokens: Array<{ type: string; value: string }> = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(' || ch === ')' || ch === ',') {
      tokens.push({ type: ch, value: ch });
      i++;
      continue;
    }
    if (ch === '"') {
      const end = sql.indexOf('"', i + 1);
      tokens.push({ type: 'ident', value: sql.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (ch === '.' || ch === '=') {
      tokens.push({ type: ch, value: ch });
      i++;
      continue;
    }
    if (ch === '<' && sql[i + 1] === '>') {
      tokens.push({ type: '<>', value: '<>' });
      i += 2;
      continue;
    }
    if (ch === '$') {
      let j = i + 1;
      while (j < sql.length && /\d/.test(sql[j])) j++;
      tokens.push({ type: 'param', value: sql.slice(i + 1, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z0-9_]/.test(ch)) {
      let j = i;
      while (j < sql.length && /[a-zA-Z0-9_]/.test(sql[j])) j++;
      tokens.push({ type: 'word', value: sql.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    i++;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseOr(): boolean {
    let val = parseAnd();
    while (peek()?.type === 'word' && peek()?.value === 'or') {
      next();
      const rhs = parseAnd();
      val = val || rhs;
    }
    return val;
  }

  function parseAnd(): boolean {
    let val = parsePrimary();
    while (peek()?.type === 'word' && peek()?.value === 'and') {
      next();
      const rhs = parsePrimary();
      val = val && rhs;
    }
    return val;
  }

  function parsePrimary(): boolean {
    const tok = peek();
    if (!tok) return true;
    if (tok.type === '(') {
      next();
      const val = parseOr();
      if (peek()?.type === ')') next();
      return val;
    }
    if (tok.type === 'word' && tok.value === 'false') {
      next();
      return false;
    }
    if (tok.type === 'word' && tok.value === 'true') {
      next();
      return true;
    }

    // Column reference: "table"."col"
    const tableIdent = next();
    if (peek()?.type === '.') next();
    const colIdent = next();
    const lhs = getColumnValue(rowByTable, tableIdent.value, colIdent.value);

    const op = next();
    if (op?.type === '=') {
      const p = next();
      const rhs = params[Number(p.value) - 1];
      return lhs === rhs;
    }
    if (op?.type === '<>') {
      const p = next();
      const rhs = params[Number(p.value) - 1];
      return lhs !== rhs;
    }
    if (op?.type === 'word' && op.value === 'in') {
      next(); // '('
      const list: unknown[] = [];
      while (peek() && peek()!.type !== ')') {
        const t = next();
        if (t.type === 'param') {
          list.push(params[Number(t.value) - 1]);
        }
      }
      if (peek()?.type === ')') next();
      return list.includes(lhs);
    }
    if (op?.type === 'word' && op.value === 'is') {
      const maybeNot = next();
      if (maybeNot?.value === 'not') {
        next(); // null
        return lhs !== null && lhs !== undefined;
      }
      return lhs === null || lhs === undefined;
    }
    return false;
  }

  return parseOr();
}

function makeThenable<T>(fn: () => Promise<T>) {
  return {
    then<TResult1 = T, TResult2 = never>(
      onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return fn().then(onfulfilled, onrejected);
    },
  };
}

function projectRow(
  projection: Record<string, unknown> | undefined,
  rowByTable: Record<string, Row | null>,
  primaryTableSql: string,
): Row {
  if (!projection) {
    return { ...(rowByTable[primaryTableSql] ?? {}) };
  }
  const out: Row = {};
  for (const [key, expr] of Object.entries(projection)) {
    const colExpr = expr as { name?: string; table?: unknown };
    if (colExpr?.name && colExpr?.table) {
      const meta = tableMetaByObj.get(colExpr.table);
      if (meta) {
        out[key] = getColumnValue(rowByTable, meta.sqlName, colExpr.name) ?? null;
        continue;
      }
    }
    out[key] = null;
  }
  return out;
}

function applyOrderBy(rows: Array<Record<string, Row | null>>, orderArgs: SQL[]) {
  if (orderArgs.length === 0) return rows;
  const specs = orderArgs.map((arg) => {
    const compiled = dialect.sqlToQuery(arg);
    const match = compiled.sql.match(/"([^"]+)"\."([^"]+)"(?:\s+(asc|desc))?/i);
    return {
      tableSql: match?.[1] ?? '',
      colSql: match?.[2] ?? '',
      desc: (match?.[3] ?? 'asc').toLowerCase() === 'desc',
    };
  });

  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      const av = getColumnValue(a, spec.tableSql, spec.colSql);
      const bv = getColumnValue(b, spec.tableSql, spec.colSql);
      const an = av instanceof Date ? av.getTime() : typeof av === 'number' ? av : String(av ?? '');
      const bn = bv instanceof Date ? bv.getTime() : typeof bv === 'number' ? bv : String(bv ?? '');
      if (an < bn) return spec.desc ? 1 : -1;
      if (an > bn) return spec.desc ? -1 : 1;
    }
    return 0;
  });
}

function installDbMocks() {
  mock.method(db, 'select', (projection?: Record<string, unknown>) => {
    return {
      from(table: TableObj) {
        const meta = tableMetaByObj.get(table)!;
        let joinMeta: (typeof TABLES)[number] | null = null;
        let joinOn: SQL | undefined;
        let whereExpr: SQL | undefined;
        let orderExprs: SQL[] = [];
        let limitCount: number | undefined;

        const run = async (): Promise<Row[]> => {
          // Handle ensureSeedData count() probe cleanly so production seed never runs
          if (projection && Object.keys(projection).length === 1 && 'value' in projection) {
            return [{ value: Math.max(1, store.rows[meta.key].length) }];
          }

          let combined: Array<Record<string, Row | null>> = [];
          if (joinMeta && joinOn) {
            for (const mainRow of store.rows[meta.key]) {
              let matchedAny = false;
              for (const jRow of store.rows[joinMeta.key]) {
                const candidate = { [meta.sqlName]: mainRow, [joinMeta.sqlName]: jRow };
                if (evaluateWhere(joinOn, candidate)) {
                  combined.push(candidate);
                  matchedAny = true;
                }
              }
              if (!matchedAny) {
                combined.push({ [meta.sqlName]: mainRow, [joinMeta.sqlName]: null });
              }
            }
          } else {
            combined = store.rows[meta.key].map((r) => ({ [meta.sqlName]: r }));
          }

          const filtered = combined.filter((entry) => evaluateWhere(whereExpr, entry));
          const ordered = applyOrderBy(filtered, orderExprs);
          const sliced = limitCount !== undefined ? ordered.slice(0, limitCount) : ordered;
          return sliced.map((entry) => projectRow(projection, entry, meta.sqlName));
        };

        const builder = {
          leftJoin(jTable: TableObj, onSql: SQL) {
            joinMeta = tableMetaByObj.get(jTable)!;
            joinOn = onSql;
            return builder;
          },
          where(w: SQL | undefined) {
            whereExpr = w;
            return builder;
          },
          orderBy(...args: SQL[]) {
            orderExprs = args;
            return builder;
          },
          limit(n: number) {
            limitCount = n;
            return makeThenable(run);
          },
          ...makeThenable(run),
        };
        return builder;
      },
    };
  });

  mock.method(db, 'insert', (table: TableObj) => {
    const meta = tableMetaByObj.get(table)!;
    return {
      values(input: Row | Row[]) {
        const items = Array.isArray(input) ? input : [input];
        let conflictMode: 'none' | 'ignore' | 'update' = 'none';
        let conflictTargetProp: string | null = null;
        let conflictSet: Row | null = null;

        const run = async (): Promise<Row[]> => {
          const results: Row[] = [];
          for (const raw of items) {
            if (conflictMode !== 'none' && conflictTargetProp) {
              const existing = store.rows[meta.key].find(
                (r) => r[conflictTargetProp!] === raw[conflictTargetProp!],
              );
              if (existing) {
                if (conflictMode === 'update' && conflictSet) {
                  Object.assign(existing, conflictSet);
                }
                results.push({ ...existing });
                continue;
              }
            }
            const id = store.seq[meta.key]++;
            const created: Row = { id, ...meta.defaults(), ...raw };
            store.rows[meta.key].push(created);
            results.push({ ...created });
          }
          return results;
        };

        const builder = {
          onConflictDoNothing() {
            conflictMode = 'ignore';
            // Default unique key lookup for anonymous_ownership
            conflictTargetProp = 'feedbackId';
            return builder;
          },
          onConflictDoUpdate(cfg: { target: { name?: string }; set: Row }) {
            conflictMode = 'update';
            const targetSql = cfg.target?.name ?? 'id';
            conflictTargetProp = colMapByTable.get(meta.sqlName)?.get(targetSql) ?? targetSql;
            conflictSet = cfg.set;
            return builder;
          },
          returning() {
            return makeThenable(run);
          },
          ...makeThenable(run),
        };
        return builder;
      },
    };
  });

  mock.method(db, 'update', (table: TableObj) => {
    const meta = tableMetaByObj.get(table)!;
    return {
      set(patch: Row) {
        let whereExpr: SQL | undefined;
        const run = async (): Promise<Row[]> => {
          const updated: Row[] = [];
          for (const row of store.rows[meta.key]) {
            if (evaluateWhere(whereExpr, { [meta.sqlName]: row })) {
              for (const [k, v] of Object.entries(patch)) {
                if (v !== undefined) row[k] = v;
              }
              updated.push({ ...row });
            }
          }
          return updated;
        };
        const builder = {
          where(w: SQL) {
            whereExpr = w;
            return builder;
          },
          returning() {
            return makeThenable(run);
          },
          ...makeThenable(run),
        };
        return builder;
      },
    };
  });

  mock.method(db, 'delete', (table: TableObj) => {
    const meta = tableMetaByObj.get(table)!;
    return {
      where(w: SQL) {
        const run = async (): Promise<Row[]> => {
          const kept: Row[] = [];
          const removed: Row[] = [];
          for (const row of store.rows[meta.key]) {
            if (evaluateWhere(w, { [meta.sqlName]: row })) {
              removed.push(row);
            } else {
              kept.push(row);
            }
          }
          store.rows[meta.key] = kept;
          return removed;
        };
        return makeThenable(run);
      },
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Test Server Lifecycle & Helpers
// ---------------------------------------------------------------------------

let server: http.Server;
let baseUrl = '';
let ipCounter = 1;

function nextTestIp() {
  const n = ipCounter++;
  const a = 10 + Math.floor(n / 250);
  const b = (n % 250) + 1;
  return `198.51.${a}.${b}`;
}

async function seedProfile(overrides: Partial<{
  uid: string;
  fullName: string;
  email: string;
  password: string | null;
  role: 'student' | 'admin';
  department: string;
  academicYear: string;
}>) {
  const id = store.seq.profiles++;
  const passwordHash =
    overrides.password === null
      ? null
      : await hashPassword(overrides.password ?? 'Password123!');
  const row = {
    id,
    uid: overrides.uid ?? `local-user-${id}`,
    fullName: overrides.fullName ?? `Test User ${id}`,
    email: (overrides.email ?? `user${id}@university.edu`).toLowerCase(),
    passwordHash,
    role: overrides.role ?? 'student',
    department: overrides.department ?? 'CSE',
    academicYear: overrides.academicYear ?? 'Year 3 (Junior)',
    preferredLanguage: 'en',
    emailNotifications: true,
    createdAt: new Date(),
  };
  store.rows.profiles.push(row);
  return row;
}

async function apiFetch(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    ip?: string;
  } = {},
) {
  const headers: Record<string, string> = {
    'X-Forwarded-For': options.ip ?? nextTestIp(),
  };
  if (options.token !== undefined) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

before(async () => {
  process.env['NODE_ENV'] = 'test';
  delete process.env['GEMINI_API_KEY'];
  delete process.env['ADMIN_PASSCODE'];

  installDbMocks();

  const { app } = await import('./app.ts');
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  mock.restoreAll();
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

beforeEach(() => {
  resetStore();
  delete process.env['GEMINI_API_KEY'];
  delete process.env['ADMIN_PASSCODE'];
  verifyFirebaseHandler = async () => {
    throw new Error('Invalid Firebase token');
  };
  geminiGenerateHandler = async () => ({
    text: JSON.stringify({
      sentiment: 'Negative',
      sentimentConfidence: 0.91,
      detectedCategory: 'Internet / Wi-Fi',
      summary: 'Students report recurring classroom Wi-Fi outages.',
      urgencyLevel: 'Elevated',
      requiresHumanReview: false,
      aiRecommendation: 'Inspect Block C access points and rebalance bandwidth.',
    }),
  });
});

// ---------------------------------------------------------------------------
// 4. Health & Public Stats
// ---------------------------------------------------------------------------

test('GET /api/health returns boolean readiness flags without exposing secrets', async () => {
  const res = await apiFetch('/api/health');
  assert.equal(res.status, 200);
  const body = res.data as Record<string, unknown>;
  assert.equal(body.ok, true);
  assert.equal(typeof body.geminiConfigured, 'boolean');
  assert.equal(body.geminiConfigured, false);
  assert.equal('SESSION_SECRET' in body, false);
  assert.equal('GEMINI_API_KEY' in body, false);
});

test('GET /api/public/stats aggregates submitted feedback and excludes drafts', async () => {
  const student = await seedProfile({ role: 'student' });
  store.rows.feedback.push(
    {
      id: store.seq.feedback++,
      feedbackCode: 'SF-1001AB',
      userId: student.id,
      title: 'Great library hours',
      description: 'Extended hours during exams helped a lot.',
      category: 'Library',
      department: 'CSE',
      assignedDepartment: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Low',
      isAnonymous: false,
      status: 'Resolved',
      language: 'en',
      attachmentName: null,
      attachmentSize: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: store.seq.feedback++,
      feedbackCode: 'SF-1002CD',
      userId: student.id,
      title: 'Unfinished draft',
      description: '',
      category: 'Academics',
      department: 'ECE',
      assignedDepartment: 'ECE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Medium',
      isAnonymous: false,
      status: 'Draft',
      language: 'en',
      attachmentName: null,
      attachmentSize: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  );
  store.rows.ai_analysis.push({
    id: store.seq.ai_analysis++,
    feedbackId: 1,
    sentiment: 'Positive',
    sentimentConfidence: 0.96,
    detectedCategory: 'Library',
    summary: 'Library hours praised.',
    urgencyLevel: 'Normal',
    requiresHumanReview: false,
    aiRecommendation: 'Keep extended hours.',
    createdAt: new Date(),
  });

  const res = await apiFetch('/api/public/stats');
  assert.equal(res.status, 200);
  assert.equal(res.data.totalFeedback, 1);
  assert.equal(res.data.resolvedCount, 1);
  assert.equal(res.data.resolutionRate, 100);
  assert.equal(res.data.positiveRate, 100);
});

// ---------------------------------------------------------------------------
// 5. Unauthorized Requests (401)
// ---------------------------------------------------------------------------

test('Protected endpoints reject missing, empty, malformed, tampered, and expired Bearer tokens with 401', async () => {
  const protectedEndpoints: Array<{ method: string; path: string }> = [
    { method: 'GET', path: '/api/auth/me' },
    { method: 'PATCH', path: '/api/auth/profile' },
    { method: 'PATCH', path: '/api/auth/password' },
    { method: 'GET', path: '/api/student/campus-summary' },
    { method: 'GET', path: '/api/student/feedback' },
    { method: 'POST', path: '/api/student/feedback' },
    { method: 'GET', path: '/api/admin/feedback' },
    { method: 'GET', path: '/api/admin/admins' },
    { method: 'GET', path: '/api/notifications' },
  ];

  // Missing Authorization header
  for (const ep of protectedEndpoints) {
    const res = await apiFetch(ep.path, { method: ep.method });
    assert.equal(res.status, 401, `Expected 401 for ${ep.method} ${ep.path} without header`);
  }

  // Empty Bearer token
  const emptyRes = await apiFetch('/api/auth/me', { token: '   ' });
  assert.equal(emptyRes.status, 401);

  // Tampered sf.* token
  const validToken = createSessionToken({ id: 99, uid: 'local-99', role: 'admin' });
  const parts = validToken.split('.');
  const tamperedRes = await apiFetch('/api/auth/me', {
    token: `${parts[0]}.${parts[1]}.tampered_sig`,
  });
  assert.equal(tamperedRes.status, 401);

  // Expired sf.* token
  const expiredPayload = Buffer.from(
    JSON.stringify({ pid: 1, uid: 'local-1', role: 'student', exp: Date.now() - 5000 }),
    'utf8',
  ).toString('base64url');
  const expiredRes = await apiFetch('/api/auth/me', {
    token: `sf.${expiredPayload}.bad`,
  });
  assert.equal(expiredRes.status, 401);

  // Valid signature, non-existent profile in DB
  const missingUserRes = await apiFetch('/api/auth/me', { token: validToken });
  assert.equal(missingUserRes.status, 401);

  // Invalid Firebase ID token
  const badFirebaseRes = await apiFetch('/api/auth/me', { token: 'eyJhbGciOiJSUzI1NiJ9.invalid.jwt' });
  assert.equal(badFirebaseRes.status, 401);
});

// ---------------------------------------------------------------------------
// 6. Authentication: Registration, Login, Admin Claim, Firebase, Rate Limiting
// ---------------------------------------------------------------------------

test('POST /api/auth/register creates student, ignores client role escalation, and validates fields', async () => {
  // Validation failures
  const badRes = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'A',
      email: 'not-an-email',
      password: 'short',
      department: 'InvalidDept',
      academicYear: 'Year 99',
    },
  });
  assert.equal(badRes.status, 400);

  // Successful registration (even if client sends role: 'admin')
  const okRes = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Bhavesh Kumar',
      email: 'BHAVESH@University.edu',
      password: 'StrongPassword123',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      role: 'admin',
    },
  });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.data.token.startsWith('sf.'), true);
  assert.equal(okRes.data.profile.role, 'student');
  assert.equal(okRes.data.profile.email, 'bhavesh@university.edu');
  assert.equal(okRes.data.profile.hasPassword, true);
  // Password hash must never be leaked
  assert.equal('passwordHash' in okRes.data.profile, false);
  // Stored password must be scrypt hashed (<salt>:<hex>)
  assert.match(String(store.rows.profiles[0].passwordHash), /^[0-9a-f]{32}:[0-9a-f]{128}$/);

  // Duplicate email rejected with 409
  const dupRes = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Duplicate Student',
      email: 'bhavesh@university.edu',
      password: 'StrongPassword123',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
    },
  });
  assert.equal(dupRes.status, 409);
});

test('POST /api/auth/login authenticates valid credentials, blocks student on admin portal, and supports ADMIN_PASSCODE', async () => {
  await seedProfile({
    email: 'student1@university.edu',
    password: 'StudentPass123!',
    role: 'student',
  });
  await seedProfile({
    email: INITIAL_ADMIN_EMAIL,
    password: null,
    role: 'admin',
  });

  // Missing fields -> 400
  const missingRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'student1@university.edu', password: '' },
  });
  assert.equal(missingRes.status, 400);

  // Wrong password -> 401
  const wrongPwRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'student1@university.edu', password: 'WrongPassword!' },
  });
  assert.equal(wrongPwRes.status, 401);

  // Student attempting admin portal -> 403
  const studentAdminPortalRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'student1@university.edu', password: 'StudentPass123!', portal: 'admin' },
  });
  assert.equal(studentAdminPortalRes.status, 403);

  // Valid student login -> 200
  const okStudentRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'student1@university.edu', password: 'StudentPass123!', portal: 'student' },
  });
  assert.equal(okStudentRes.status, 200);
  assert.equal(okStudentRes.data.profile.role, 'student');
  assert.equal(okStudentRes.data.token.startsWith('sf.'), true);

  // ADMIN_PASSCODE login for INITIAL_ADMIN_EMAIL -> 200, non-admin email -> 403
  process.env['ADMIN_PASSCODE'] = 'MasterPasscode2026!';
  const nonAdminPasscodeRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'student1@university.edu', password: 'MasterPasscode2026!', portal: 'admin' },
  });
  assert.equal(nonAdminPasscodeRes.status, 403);

  const okAdminPasscodeRes = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: INITIAL_ADMIN_EMAIL, password: 'MasterPasscode2026!', portal: 'admin' },
  });
  assert.equal(okAdminPasscodeRes.status, 200);
  assert.equal(okAdminPasscodeRes.data.profile.role, 'admin');
});

test('POST /api/auth/claim-admin enforces one-time admin bootstrap and rejects when already claimed or ADMIN_PASSCODE is set', async () => {
  await seedProfile({
    uid: 'seed-admin-coordinator',
    email: 'dean.support@scholarflow.edu',
    password: null,
    role: 'admin',
  });
  await seedProfile({
    email: 'existing.student@university.edu',
    password: 'Password123!',
    role: 'student',
  });

  // Cannot claim over an existing student account -> 409
  const conflictRes = await apiFetch('/api/auth/claim-admin', {
    method: 'POST',
    body: {
      fullName: 'Student Trying Claim',
      email: 'existing.student@university.edu',
      password: 'AdminPassword123!',
    },
  });
  assert.equal(conflictRes.status, 409);

  // Valid one-time claim -> 201
  const claimRes = await apiFetch('/api/auth/claim-admin', {
    method: 'POST',
    body: {
      fullName: 'Primary Admin',
      email: 'admin.new@university.edu',
      password: 'AdminPassword123!',
    },
  });
  assert.equal(claimRes.status, 201);
  assert.equal(claimRes.data.profile.role, 'admin');

  // Second claim attempt blocked -> 403
  const secondClaimRes = await apiFetch('/api/auth/claim-admin', {
    method: 'POST',
    body: {
      fullName: 'Second Admin',
      email: 'admin.second@university.edu',
      password: 'AdminPassword123!',
    },
  });
  assert.equal(secondClaimRes.status, 403);
});

test('Firebase ID token verification syncs student/admin users and enforces email verification', async () => {
  // Pre-existing profile without uid match requires email_verified === true
  await seedProfile({
    uid: 'seed-student-1',
    email: 'linked.student@university.edu',
    password: null,
    role: 'student',
  });

  verifyFirebaseHandler = async () => ({
    uid: 'fb-uid-1',
    email: 'linked.student@university.edu',
    email_verified: false,
    name: 'Unverified User',
  });
  const unverifiedRes = await apiFetch('/api/auth/me', { token: 'mock-firebase-unverified' });
  assert.equal(unverifiedRes.status, 403);

  // Verified Firebase token for INITIAL_ADMIN_EMAIL auto-provisions as admin
  verifyFirebaseHandler = async () => ({
    uid: 'fb-admin-uid',
    email: INITIAL_ADMIN_EMAIL,
    email_verified: true,
    name: 'Verified Owner',
  });
  const adminRes = await apiFetch('/api/auth/me', { token: 'mock-firebase-admin' });
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.data.profile.role, 'admin');
  assert.equal(adminRes.data.profile.uid, 'fb-admin-uid');
});

test('Authentication endpoints enforce IP rate limiting with 429 and Retry-After', async () => {
  const blockedIp = nextTestIp();
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      ip: blockedIp,
      body: { fullName: 'X', email: 'bad', password: '123' },
    });
    assert.equal(res.status, 400);
  }
  const limitedRes = await apiFetch('/api/auth/register', {
    method: 'POST',
    ip: blockedIp,
    body: { fullName: 'X', email: 'bad', password: '123' },
  });
  assert.equal(limitedRes.status, 429);
  assert.ok(Number(limitedRes.headers.get('retry-after')) >= 1);
});

test('PATCH /api/auth/profile and PATCH /api/auth/password validate payloads and verify current password', async () => {
  const student = await seedProfile({
    email: 'profile.user@university.edu',
    password: 'OldPassword123!',
    role: 'student',
  });
  const token = createSessionToken(student);

  const badProfile = await apiFetch('/api/auth/profile', {
    method: 'PATCH',
    token,
    body: { fullName: 'A', department: 'Invalid' },
  });
  assert.equal(badProfile.status, 400);

  const okProfile = await apiFetch('/api/auth/profile', {
    method: 'PATCH',
    token,
    body: { fullName: 'Updated Name', department: 'ECE', preferredLanguage: 'kn', emailNotifications: false },
  });
  assert.equal(okProfile.status, 200);
  assert.equal(okProfile.data.profile.fullName, 'Updated Name');
  assert.equal(okProfile.data.profile.preferredLanguage, 'kn');

  const wrongCurPw = await apiFetch('/api/auth/password', {
    method: 'PATCH',
    token,
    body: { currentPassword: 'WrongPassword!', newPassword: 'NewPassword123!' },
  });
  assert.equal(wrongCurPw.status, 401);

  const okPw = await apiFetch('/api/auth/password', {
    method: 'PATCH',
    token,
    body: { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' },
  });
  assert.equal(okPw.status, 200);
});

// ---------------------------------------------------------------------------
// 7. RBAC & Admin Governance
// ---------------------------------------------------------------------------

test('RBAC blocks student accounts from all administrator endpoints with 403', async () => {
  const student = await seedProfile({ role: 'student' });
  const studentToken = createSessionToken(student);

  const adminRoutes: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/admin/feedback' },
    { method: 'PATCH', path: '/api/admin/feedback/1', body: { status: 'Resolved' } },
    { method: 'GET', path: '/api/admin/feedback/export.csv' },
    { method: 'POST', path: '/api/admin/ai/analyze/1' },
    { method: 'GET', path: '/api/admin/ai/reports' },
    { method: 'POST', path: '/api/admin/ai/summarize', body: { reportType: 'executive' } },
    { method: 'GET', path: '/api/admin/admins' },
    {
      method: 'POST',
      path: '/api/admin/admins',
      body: { fullName: 'Hacker', email: 'h@u.edu', password: 'Password123!' },
    },
    { method: 'PATCH', path: '/api/admin/admins/1/credentials', body: { fullName: 'X' } },
    { method: 'DELETE', path: '/api/admin/admins/1' },
  ];

  for (const route of adminRoutes) {
    const res = await apiFetch(route.path, {
      method: route.method,
      token: studentToken,
      body: route.body,
    });
    assert.equal(res.status, 403, `Expected 403 for student calling ${route.method} ${route.path}`);
  }
});

test('Admin account governance prevents self-revocation, primary owner revocation/rename, and removing last admin', async () => {
  const owner = await seedProfile({
    email: INITIAL_ADMIN_EMAIL,
    role: 'admin',
    department: 'General Administration',
  });
  const secondAdmin = await seedProfile({
    email: 'admin2@university.edu',
    role: 'admin',
    department: 'CSE',
  });

  const ownerToken = createSessionToken(owner);
  const secondToken = createSessionToken(secondAdmin);

  // Self-revocation blocked -> 400
  const selfRevoke = await apiFetch(`/api/admin/admins/${owner.id}`, {
    method: 'DELETE',
    token: ownerToken,
  });
  assert.equal(selfRevoke.status, 400);

  // Primary owner revocation blocked -> 403
  const ownerRevoke = await apiFetch(`/api/admin/admins/${owner.id}`, {
    method: 'DELETE',
    token: secondToken,
  });
  assert.equal(ownerRevoke.status, 403);

  // Primary owner email rename blocked -> 400
  const ownerRename = await apiFetch(`/api/admin/admins/${owner.id}/credentials`, {
    method: 'PATCH',
    token: ownerToken,
    body: { email: 'other@university.edu' },
  });
  assert.equal(ownerRename.status, 400);

  // Owner can revoke second admin -> 200
  const revokeSecond = await apiFetch(`/api/admin/admins/${secondAdmin.id}`, {
    method: 'DELETE',
    token: ownerToken,
  });
  assert.equal(revokeSecond.status, 200);
  assert.equal(store.rows.profiles.find((p) => p.id === secondAdmin.id)?.role, 'student');
});

// ---------------------------------------------------------------------------
// 8. Anonymous Feedback Privacy & Student Ownership Guards
// ---------------------------------------------------------------------------

test('Anonymous feedback masks student identity across storage, student history, admin views, CSV export, and notifications', async () => {
  const studentA = await seedProfile({
    fullName: 'Alice Student',
    email: 'alice@university.edu',
    role: 'student',
  });
  const studentB = await seedProfile({
    fullName: 'Bob Student',
    email: 'bob@university.edu',
    role: 'student',
  });
  const admin = await seedProfile({
    fullName: 'Campus Admin',
    email: 'admin@university.edu',
    role: 'admin',
    department: 'General Administration',
  });

  const tokenA = createSessionToken(studentA);
  const tokenB = createSessionToken(studentB);
  const adminToken = createSessionToken(admin);

  // 1. Create anonymous submission
  const anonCreate = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: tokenA,
    body: {
      title: '=CMD("evil") Hostel lighting issue',
      description: 'Streetlights near Block B hostel have been broken for three nights.',
      category: 'Hostel',
      department: 'General Administration',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Urgent',
      isAnonymous: true,
      isDraft: false,
    },
  });
  assert.equal(anonCreate.status, 201);
  assert.equal(anonCreate.data.aiStatus, 'unconfigured');
  assert.equal(anonCreate.data.feedback.isAnonymous, true);
  assert.equal(anonCreate.data.feedback.authorName, 'Anonymous Student');
  assert.equal(anonCreate.data.feedback.authorEmail, null);

  // Verify DB storage decouples userId and stores anonymous_ownership
  const storedRow = store.rows.feedback.find((f) => f.id === anonCreate.data.feedback.id)!;
  assert.equal(storedRow.userId, null);
  assert.equal(store.rows.anonymous_ownership.length, 1);
  assert.equal(store.rows.anonymous_ownership[0].profileId, studentA.id);

  // 2. Create identified submission for comparison
  const namedCreate = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Lab 2 projector focus',
      description: 'Projector in CSE Lab 2 needs focus alignment for rear benches.',
      category: 'Infrastructure',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Medium',
      isAnonymous: false,
      isDraft: false,
    },
  });
  assert.equal(namedCreate.status, 201);

  // 3. Student A sees both items in own history; Student B sees neither
  const listA = await apiFetch('/api/student/feedback', { token: tokenA });
  assert.equal(listA.status, 200);
  assert.equal(listA.data.feedback.length, 2);

  const listB = await apiFetch('/api/student/feedback', { token: tokenB });
  assert.equal(listB.status, 200);
  assert.equal(listB.data.feedback.length, 0);

  // 4. Admin view strictly masks anonymous item while showing identified author
  const adminList = await apiFetch('/api/admin/feedback', { token: adminToken });
  assert.equal(adminList.status, 200);
  const adminAnon = adminList.data.feedback.find((f: { id: number }) => f.id === storedRow.id);
  const adminNamed = adminList.data.feedback.find(
    (f: { id: number }) => f.id === namedCreate.data.feedback.id,
  );
  assert.equal(adminAnon.authorName, 'Anonymous Student');
  assert.equal(adminAnon.authorEmail, null);
  assert.equal(adminNamed.authorName, 'Alice Student');
  assert.equal(adminNamed.authorEmail, 'alice@university.edu');

  // 5. Admin updates anonymous feedback -> response stays masked, student A gets private notification
  const adminUpdate = await apiFetch(`/api/admin/feedback/${storedRow.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      status: 'In Progress',
      assignedDepartment: 'General Administration',
      remarks: 'Electrical team dispatched.',
    },
  });
  assert.equal(adminUpdate.status, 200);
  assert.equal(adminUpdate.data.feedback.authorName, 'Anonymous Student');
  assert.equal(adminUpdate.data.feedback.authorEmail, null);

  const notifA = await apiFetch('/api/notifications', { token: tokenA });
  assert.equal(notifA.status, 200);
  assert.equal(
    notifA.data.notifications.some(
      (n: { feedbackId: number; type: string }) =>
        n.feedbackId === storedRow.id && n.type === 'admin_response',
    ),
    true,
  );

  // 6. Admin CSV export masks identity and neutralizes formula injection
  const csvRes = await apiFetch('/api/admin/feedback/export.csv', { token: adminToken });
  assert.equal(csvRes.status, 200);
  const csvText = String(csvRes.data);
  assert.equal(csvText.includes('Alice Student'), false);
  assert.equal(csvText.includes('alice@university.edu'), false);
  assert.equal(csvText.includes("'=CMD("), true);
});

test('Student ownership and draft-only edit/delete restrictions prevent unauthorized modifications', async () => {
  const studentA = await seedProfile({ email: 'owner@university.edu', role: 'student' });
  const studentB = await seedProfile({ email: 'other@university.edu', role: 'student' });
  const tokenA = createSessionToken(studentA);
  const tokenB = createSessionToken(studentB);

  // Create anonymous draft as Student A
  const draftRes = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Anonymous draft title',
      description: '',
      category: 'Hostel',
      department: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Low',
      isAnonymous: true,
      isDraft: true,
    },
  });
  assert.equal(draftRes.status, 201);
  const draftId = draftRes.data.feedback.id as number;

  // Student B cannot edit or delete Student A's draft -> 404
  const otherEdit = await apiFetch(`/api/student/feedback/${draftId}`, {
    method: 'PATCH',
    token: tokenB,
    body: {
      title: 'Hijacked',
      description: 'Attempt to modify another user draft',
      category: 'Hostel',
      department: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Low',
    },
  });
  assert.equal(otherEdit.status, 404);

  const otherDel = await apiFetch(`/api/student/feedback/${draftId}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(otherDel.status, 404);

  // Student A switches draft from anonymous -> identified and publishes it
  const publishRes = await apiFetch(`/api/student/feedback/${draftId}`, {
    method: 'PATCH',
    token: tokenA,
    body: {
      title: 'Published non-anonymous report',
      description: 'Detailed description with at least twelve characters.',
      category: 'Hostel',
      department: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Medium',
      isAnonymous: false,
      publish: true,
    },
  });
  assert.equal(publishRes.status, 200);
  assert.equal(publishRes.data.feedback.status, 'Pending');
  assert.equal(store.rows.anonymous_ownership.length, 0);
  assert.equal(store.rows.feedback[0].userId, studentA.id);

  // Once published, Student A can no longer edit or delete -> 403
  const editPublished = await apiFetch(`/api/student/feedback/${draftId}`, {
    method: 'PATCH',
    token: tokenA,
    body: {
      title: 'Edited after submit',
      description: 'Should be blocked by server.',
      category: 'Hostel',
      department: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Medium',
    },
  });
  assert.equal(editPublished.status, 403);

  const deletePublished = await apiFetch(`/api/student/feedback/${draftId}`, {
    method: 'DELETE',
    token: tokenA,
  });
  assert.equal(deletePublished.status, 403);
});

// ---------------------------------------------------------------------------
// 9. Payload Validation & Mocked Gemini Integration
// ---------------------------------------------------------------------------

test('Feedback and admin endpoints reject invalid payloads and malformed IDs with 400/404', async () => {
  const student = await seedProfile({ role: 'student' });
  const admin = await seedProfile({ role: 'admin', email: 'val.admin@university.edu' });
  const studentToken = createSessionToken(student);
  const adminToken = createSessionToken(admin);

  const invalidCreate = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Hi',
      description: 'Too short',
      category: 'InvalidCat',
      department: 'UnknownDept',
      academicYear: '',
      priority: 'Extreme',
    },
  });
  assert.equal(invalidCreate.status, 400);
  assert.ok(invalidCreate.data.errors.title);
  assert.ok(invalidCreate.data.errors.description);
  assert.ok(invalidCreate.data.errors.category);
  assert.ok(invalidCreate.data.errors.department);
  assert.ok(invalidCreate.data.errors.priority);

  const badIdPatch = await apiFetch('/api/student/feedback/abc', {
    method: 'PATCH',
    token: studentToken,
    body: {},
  });
  assert.equal(badIdPatch.status, 400);

  const badAdminStatus = await apiFetch('/api/admin/feedback/999', {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Closed' },
  });
  assert.equal(badAdminStatus.status, 404);

  // Admin cannot update a Draft feedback item
  const draft = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Draft only item',
      description: '',
      category: 'Academics',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Low',
      isDraft: true,
    },
  });
  const adminEditDraft = await apiFetch(`/api/admin/feedback/${draft.data.feedback.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Resolved' },
  });
  assert.equal(adminEditDraft.status, 404);

  // Invalid status on an existing non-draft feedback -> 400
  const published = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Valid feedback item',
      description: 'Detailed description exceeding twelve characters.',
      category: 'Academics',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Medium',
    },
  });
  const invalidStatus = await apiFetch(`/api/admin/feedback/${published.data.feedback.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'InvalidStatus' },
  });
  assert.equal(invalidStatus.status, 400);
});

test('Gemini AI endpoints use mocked external SDK, redact PII, and return 503 when unconfigured', async () => {
  const student = await seedProfile({ role: 'student' });
  const admin = await seedProfile({ role: 'admin', email: 'ai.admin@university.edu' });
  const studentToken = createSessionToken(student);
  const adminToken = createSessionToken(admin);

  // Unconfigured Gemini -> 503 on admin summarize
  const unconfiguredRes = await apiFetch('/api/admin/ai/summarize', {
    method: 'POST',
    token: adminToken,
    body: { reportType: 'executive', language: 'en' },
  });
  assert.equal(unconfiguredRes.status, 503);
  assert.equal(unconfiguredRes.data.code, 'unconfigured');

  // Enable mocked Gemini
  process.env['GEMINI_API_KEY'] = 'mock-gemini-key-for-tests';
  let capturedPrompt = '';
  geminiGenerateHandler = async (args: unknown) => {
    const reqArgs = args as { contents?: string };
    capturedPrompt = String(reqArgs?.contents ?? '');
    if (capturedPrompt.includes('campus feedback intelligence report')) {
      return {
        text: JSON.stringify({
          executiveSummary: 'Mocked executive summary.',
          improvementTrends: 'Positive trend in library services.',
          recommendations: ['Upgrade Block C Wi-Fi'],
          unresolvedProblems: ['Hostel safety lights'],
          issueClusters: [
            {
              issueTitle: 'Electrical Hazard',
              issueDescription: 'Sparking switchboard in lab.',
              category: 'Infrastructure',
              department: 'CSE',
              reportCount: 1,
              priority: 'Urgent',
              aiRecommendation: 'Cut power and repair immediately.',
            },
          ],
          departmentSummaries: [
            {
              department: 'CSE',
              summary: 'Urgent electrical issue reported.',
              topIssues: ['Sparking switchboard'],
              recommendedAction: 'Dispatch electrician.',
              feedbackCount: 1,
            },
          ],
        }),
      };
    }
    return {
      text: JSON.stringify({
        sentiment: 'Negative',
        sentimentConfidence: 0.98,
        detectedCategory: 'Infrastructure',
        summary: 'Sparking switchboard poses a safety hazard.',
        urgencyLevel: 'Critical',
        requiresHumanReview: true,
        aiRecommendation: 'Isolate circuit breaker and dispatch campus maintenance immediately.',
      }),
    };
  };

  // Submit feedback containing PII -> verify PII is redacted before reaching Gemini
  const submitRes = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Sparking switchboard in CSE Lab 1',
      description: 'Contact me at alice@college.edu or 9876543210, USN: 1RV22CS001 immediately.',
      category: 'Infrastructure',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Urgent',
    },
  });
  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.data.aiStatus, 'analyzed');
  assert.equal(submitRes.data.feedback.analysis.urgencyLevel, 'Critical');
  assert.equal(submitRes.data.feedback.analysis.requiresHumanReview, true);
  assert.equal(capturedPrompt.includes('alice@college.edu'), false);
  assert.equal(capturedPrompt.includes('9876543210'), false);
  assert.equal(capturedPrompt.includes('1RV22CS001'), false);
  assert.equal(capturedPrompt.includes('[REDACTED_EMAIL]'), true);

  // Batch summarize saves ai_reports and issue_groups
  const sumRes = await apiFetch('/api/admin/ai/summarize', {
    method: 'POST',
    token: adminToken,
    body: { reportType: 'executive', language: 'en', department: 'All' },
  });
  assert.equal(sumRes.status, 201);
  assert.equal(sumRes.data.report.executiveSummary, 'Mocked executive summary.');
  assert.equal(sumRes.data.clusters.length, 1);
  assert.equal(store.rows.ai_reports.length, 1);
  assert.equal(store.rows.issue_groups.length, 1);
});
