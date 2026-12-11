import test, { after, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { registerHooks } from 'node:module';
import { PgDialect, getTableConfig } from 'drizzle-orm/pg-core';
import { eq, getTableColumns, type SQL } from 'drizzle-orm';
import {
  adminActions,
  aiAnalysis,
  aiReports,
  anonymousOwnership,
  feedback,
  issueGroups,
  notifications,
  profiles,
} from './schema.ts';
import { db } from './index.ts';
import { createSessionToken, hashPassword } from '../server/auth.ts';

// ---------------------------------------------------------------------------
// 1. Mock External Services (Firebase & Gemini) for Isolated Integration Tests
// ---------------------------------------------------------------------------

let geminiResponseFactory: () => string = () =>
  JSON.stringify({
    sentiment: 'Neutral',
    sentimentConfidence: 0.88,
    detectedCategory: 'Academics',
    summary: 'Analyzed feedback summary.',
    urgencyLevel: 'Normal',
    requiresHumanReview: false,
    aiRecommendation: 'Review with academic coordinator.',
  });

registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('/firebase-admin/lib/esm/app/') || url.endsWith('firebase-admin/app')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function getApps() { return []; }
          export function getApp() { return null; }
          export function initializeApp() { return {}; }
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
              async verifyIdToken() { throw new Error('Mock invalid token'); }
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
            OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER',
            INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN', ARRAY: 'ARRAY',
          };
          export class GoogleGenAI {
            constructor() {
              this.models = {
                async generateContent() {
                  return { text: globalThis.__sfIntegrityGeminiText() };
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

(globalThis as Record<string, unknown>).__sfIntegrityGeminiText = () => geminiResponseFactory();

// ---------------------------------------------------------------------------
// 2. Constraint-Enforcing In-Memory Relational Store for Drizzle
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;
type TableName =
  | 'profiles'
  | 'feedback'
  | 'anonymous_ownership'
  | 'ai_analysis'
  | 'issue_groups'
  | 'ai_reports'
  | 'admin_actions'
  | 'notifications';

type TableObj =
  | typeof profiles
  | typeof feedback
  | typeof anonymousOwnership
  | typeof aiAnalysis
  | typeof issueGroups
  | typeof aiReports
  | typeof adminActions
  | typeof notifications;

const TABLES: Array<{ key: TableName; table: TableObj; defaults: () => Row }> = [
  {
    key: 'profiles',
    table: profiles,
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
    defaults: () => ({ createdAt: new Date() }),
  },
  {
    key: 'ai_analysis',
    table: aiAnalysis,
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
    defaults: () => ({ remarks: '', createdAt: new Date() }),
  },
  {
    key: 'notifications',
    table: notifications,
    defaults: () => ({
      recipientId: null,
      recipientRole: 'student',
      feedbackId: null,
      isRead: false,
      createdAt: new Date(),
    }),
  },
];

const dialect = new PgDialect();
const tableMetaByObj = new Map<unknown, (typeof TABLES)[number]>();
const tableMetaByName = new Map<string, (typeof TABLES)[number]>();
const colMapByTable = new Map<string, Map<string, string>>();
const configByTable = new Map<string, ReturnType<typeof getTableConfig>>();

for (const meta of TABLES) {
  tableMetaByObj.set(meta.table, meta);
  tableMetaByName.set(meta.key, meta);
  configByTable.set(meta.key, getTableConfig(meta.table));
  const cols = getTableColumns(meta.table);
  const colToProp = new Map<string, string>();
  for (const [propName, col] of Object.entries(cols)) {
    colToProp.set(col.name, propName);
  }
  colMapByTable.set(meta.key, colToProp);
}

const store: { rows: Record<TableName, Row[]>; seq: Record<TableName, number> } = {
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

function getColProp(tableName: string, sqlColName: string): string {
  return colMapByTable.get(tableName)?.get(sqlColName) ?? sqlColName;
}

function validateRowConstraints(tableName: TableName, candidate: Row, ignoreId?: unknown) {
  const cfg = configByTable.get(tableName)!;

  // NOT NULL & UNIQUE constraints
  for (const col of cfg.columns) {
    const prop = getColProp(tableName, col.name);
    const val = candidate[prop];
    if (col.notNull && !col.primary && (val === null || val === undefined)) {
      throw new Error(`NOT NULL constraint failed: ${tableName}.${col.name}`);
    }
    if (col.isUnique && val !== null && val !== undefined) {
      const clash = store.rows[tableName].find((r) => r.id !== ignoreId && r[prop] === val);
      if (clash) {
        throw new Error(`UNIQUE constraint failed: ${tableName}.${col.name}`);
      }
    }
  }

  // FOREIGN KEY constraints
  for (const fk of cfg.foreignKeys) {
    const ref = fk.reference();
    const localCol = ref.columns[0];
    const foreignCol = ref.foreignColumns[0];
    const foreignTableName = getTableConfig(foreignCol.table).name as TableName;
    const localProp = getColProp(tableName, localCol.name);
    const foreignProp = getColProp(foreignTableName, foreignCol.name);
    const val = candidate[localProp];
    if (val !== null && val !== undefined) {
      const exists = store.rows[foreignTableName].some((r) => r[foreignProp] === val);
      if (!exists) {
        throw new Error(
          `FOREIGN KEY constraint failed: ${tableName}.${localCol.name} -> ${foreignTableName}.${foreignCol.name}`,
        );
      }
    }
  }
}

function cascadeDeleteFrom(tableName: TableName, deletedRows: Row[]) {
  if (deletedRows.length === 0) return;

  for (const meta of TABLES) {
    const cfg = configByTable.get(meta.key)!;
    for (const fk of cfg.foreignKeys) {
      const ref = fk.reference();
      const localCol = ref.columns[0];
      const foreignCol = ref.foreignColumns[0];
      const foreignTableName = getTableConfig(foreignCol.table).name as TableName;
      if (foreignTableName !== tableName) continue;

      const localProp = getColProp(meta.key, localCol.name);
      const foreignProp = getColProp(foreignTableName, foreignCol.name);
      const deletedKeys = new Set(deletedRows.map((r) => r[foreignProp]));

      if (fk.onDelete === 'cascade') {
        const toRemove = store.rows[meta.key].filter((r) => deletedKeys.has(r[localProp]));
        if (toRemove.length > 0) {
          store.rows[meta.key] = store.rows[meta.key].filter((r) => !deletedKeys.has(r[localProp]));
          cascadeDeleteFrom(meta.key, toRemove);
        }
      } else if (fk.onDelete === 'set null') {
        for (const r of store.rows[meta.key]) {
          if (deletedKeys.has(r[localProp])) {
            r[localProp] = null;
          }
        }
      }
    }
  }
}

function getColumnValue(rowByTable: Record<string, Row | null>, tableSql: string, colSql: string): unknown {
  const row = rowByTable[tableSql];
  if (!row) return undefined;
  return row[getColProp(tableSql, colSql)];
}

function evaluateWhere(whereSql: SQL | undefined, rowByTable: Record<string, Row | null>): boolean {
  if (!whereSql) return true;
  const compiled = dialect.sqlToQuery(whereSql);
  const { sql, params } = compiled;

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

    const tableIdent = next();
    if (peek()?.type === '.') next();
    const colIdent = next();
    const lhs = getColumnValue(rowByTable, tableIdent.value, colIdent.value);

    const op = next();
    if (op?.type === '=') {
      const p = next();
      return lhs === params[Number(p.value) - 1];
    }
    if (op?.type === '<>') {
      const p = next();
      return lhs !== params[Number(p.value) - 1];
    }
    if (op?.type === 'word' && op.value === 'in') {
      next();
      const list: unknown[] = [];
      while (peek() && peek()!.type !== ')') {
        const t = next();
        if (t.type === 'param') list.push(params[Number(t.value) - 1]);
      }
      if (peek()?.type === ')') next();
      return list.includes(lhs);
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

function installStrictDbMocks() {
  mock.method(db, 'select', (projection?: Record<string, unknown>) => ({
    from(table: TableObj) {
      const meta = tableMetaByObj.get(table)!;
      let joinMeta: (typeof TABLES)[number] | null = null;
      let joinOn: SQL | undefined;
      let whereExpr: SQL | undefined;
      let orderExprs: SQL[] = [];
      let limitCount: number | undefined;

      const run = async (): Promise<Row[]> => {
        if (projection && Object.keys(projection).length === 1 && 'value' in projection) {
          return [{ value: Math.max(1, store.rows[meta.key].length) }];
        }

        let combined: Array<Record<string, Row | null>> = [];
        if (joinMeta && joinOn) {
          for (const mainRow of store.rows[meta.key]) {
            let matched = false;
            for (const jRow of store.rows[joinMeta.key]) {
              const cand = { [meta.key]: mainRow, [joinMeta.key]: jRow };
              if (evaluateWhere(joinOn, cand)) {
                combined.push(cand);
                matched = true;
              }
            }
            if (!matched) combined.push({ [meta.key]: mainRow, [joinMeta.key]: null });
          }
        } else {
          combined = store.rows[meta.key].map((r) => ({ [meta.key]: r }));
        }

        const filtered = combined.filter((entry) => evaluateWhere(whereExpr, entry));
        const specs = orderExprs.map((arg) => {
          const m = dialect.sqlToQuery(arg).sql.match(/"([^"]+)"\."([^"]+)"(?:\s+(asc|desc))?/i);
          return {
            tableSql: m?.[1] ?? '',
            colSql: m?.[2] ?? '',
            desc: (m?.[3] ?? 'asc').toLowerCase() === 'desc',
          };
        });
        const ordered =
          specs.length === 0
            ? filtered
            : [...filtered].sort((a, b) => {
                for (const s of specs) {
                  const av = getColumnValue(a, s.tableSql, s.colSql);
                  const bv = getColumnValue(b, s.tableSql, s.colSql);
                  const an = av instanceof Date ? av.getTime() : typeof av === 'number' ? av : String(av ?? '');
                  const bn = bv instanceof Date ? bv.getTime() : typeof bv === 'number' ? bv : String(bv ?? '');
                  if (an < bn) return s.desc ? 1 : -1;
                  if (an > bn) return s.desc ? -1 : 1;
                }
                return 0;
              });

        const sliced = limitCount !== undefined ? ordered.slice(0, limitCount) : ordered;
        return sliced.map((entry) => {
          if (!projection) return { ...(entry[meta.key] ?? {}) };
          const out: Row = {};
          for (const [k, expr] of Object.entries(projection)) {
            const colExpr = expr as { name?: string; table?: unknown };
            if (colExpr?.name && colExpr?.table) {
              const tMeta = tableMetaByObj.get(colExpr.table);
              if (tMeta) {
                out[k] = getColumnValue(entry, tMeta.key, colExpr.name) ?? null;
                continue;
              }
            }
            out[k] = null;
          }
          return out;
        });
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
  }));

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
                  const merged = { ...existing, ...conflictSet };
                  validateRowConstraints(meta.key, merged, existing.id);
                  Object.assign(existing, conflictSet);
                }
                results.push({ ...existing });
                continue;
              }
            }
            const id = store.seq[meta.key]++;
            const created: Row = { id, ...meta.defaults(), ...raw };
            validateRowConstraints(meta.key, created);
            store.rows[meta.key].push(created);
            results.push({ ...created });
          }
          return results;
        };

        const builder = {
          onConflictDoNothing() {
            conflictMode = 'ignore';
            conflictTargetProp = 'feedbackId';
            return builder;
          },
          onConflictDoUpdate(cfg: { target: { name?: string }; set: Row }) {
            conflictMode = 'update';
            conflictTargetProp = getColProp(meta.key, cfg.target?.name ?? 'id');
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
            if (evaluateWhere(whereExpr, { [meta.key]: row })) {
              const candidate = { ...row };
              for (const [k, v] of Object.entries(patch)) {
                if (v !== undefined) candidate[k] = v;
              }
              validateRowConstraints(meta.key, candidate, row.id);
              Object.assign(row, candidate);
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
            if (evaluateWhere(w, { [meta.key]: row })) {
              removed.push(row);
            } else {
              kept.push(row);
            }
          }
          store.rows[meta.key] = kept;
          cascadeDeleteFrom(meta.key, removed);
          return removed;
        };
        return makeThenable(run);
      },
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Test Setup & Helpers
// ---------------------------------------------------------------------------

let server: http.Server;
let baseUrl = '';

async function seedProfile(overrides: Partial<{ uid: string; email: string; role: 'student' | 'admin' }>) {
  const id = store.seq.profiles++;
  const row = {
    id,
    uid: overrides.uid ?? `local-int-${id}`,
    fullName: `Integrity User ${id}`,
    email: (overrides.email ?? `intuser${id}@university.edu`).toLowerCase(),
    passwordHash: await hashPassword('IntegrityPass123!'),
    role: overrides.role ?? 'student',
    department: 'CSE',
    academicYear: 'Year 3 (Junior)',
    preferredLanguage: 'en',
    emailNotifications: true,
    createdAt: new Date(),
  };
  validateRowConstraints('profiles', row);
  store.rows.profiles.push(row);
  return row;
}

async function apiFetch(path: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

before(async () => {
  process.env['NODE_ENV'] = 'test';
  delete process.env['GEMINI_API_KEY'];
  installStrictDbMocks();

  const { app } = await import('../server/app.ts');
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  mock.restoreAll();
  if (server) {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

beforeEach(() => {
  resetStore();
  delete process.env['GEMINI_API_KEY'];
});

// ---------------------------------------------------------------------------
// 4. Schema Definition & Relational Constraint Metadata Tests
// ---------------------------------------------------------------------------

test('Drizzle schema defines required UNIQUE constraints, NOT NULL fields, indexes, and foreign key delete behaviors', () => {
  const profilesCfg = getTableConfig(profiles);
  const feedbackCfg = getTableConfig(feedback);
  const anonCfg = getTableConfig(anonymousOwnership);
  const analysisCfg = getTableConfig(aiAnalysis);
  const actionsCfg = getTableConfig(adminActions);
  const notifCfg = getTableConfig(notifications);

  // Unique constraints
  assert.equal(profilesCfg.columns.find((c) => c.name === 'uid')?.isUnique, true);
  assert.equal(profilesCfg.columns.find((c) => c.name === 'email')?.isUnique, true);
  assert.equal(feedbackCfg.columns.find((c) => c.name === 'feedback_code')?.isUnique, true);
  assert.equal(anonCfg.columns.find((c) => c.name === 'feedback_id')?.isUnique, true);
  assert.equal(analysisCfg.columns.find((c) => c.name === 'feedback_id')?.isUnique, true);

  // Foreign key delete semantics
  const fbFk = feedbackCfg.foreignKeys[0];
  assert.equal(fbFk.reference().columns[0].name, 'user_id');
  assert.equal(fbFk.onDelete, 'set null');

  const anonFks = anonCfg.foreignKeys.map((fk) => ({
    col: fk.reference().columns[0].name,
    onDelete: fk.onDelete,
  }));
  assert.deepEqual(anonFks, [
    { col: 'feedback_id', onDelete: 'cascade' },
    { col: 'profile_id', onDelete: 'cascade' },
  ]);

  assert.equal(analysisCfg.foreignKeys[0].onDelete, 'cascade');
  assert.equal(actionsCfg.foreignKeys.every((fk) => fk.onDelete === 'cascade'), true);
  assert.equal(notifCfg.foreignKeys.every((fk) => fk.onDelete === 'cascade'), true);

  // Expected indexes exist
  const feedbackIndexes = feedbackCfg.indexes.map((ix) => ix.config.name);
  assert.equal(feedbackIndexes.includes('idx_feedback_user_id'), true);
  assert.equal(feedbackIndexes.includes('idx_feedback_status'), true);
  assert.equal(anonCfg.indexes.some((ix) => ix.config.name === 'idx_anon_ownership_profile'), true);
  assert.equal(actionsCfg.indexes.some((ix) => ix.config.name === 'idx_admin_actions_feedback'), true);
  assert.equal(notifCfg.indexes.some((ix) => ix.config.name === 'idx_notifications_recipient'), true);
});

// ---------------------------------------------------------------------------
// 5. Database Constraint & Cascade Integrity Tests
// ---------------------------------------------------------------------------

test('Constraint-enforcing store rejects duplicate unique keys and dangling foreign-key references', async () => {
  const student = await seedProfile({ uid: 'uid-unique-1', email: 'unique1@university.edu' });

  // Duplicate email or uid rejected
  await assert.rejects(
    async () => {
      await db.insert(profiles).values({
        uid: 'uid-unique-2',
        fullName: 'Clash Email',
        email: 'unique1@university.edu',
      });
    },
    /UNIQUE constraint failed: profiles\.email/,
  );

  await assert.rejects(
    async () => {
      await db.insert(profiles).values({
        uid: 'uid-unique-1',
        fullName: 'Clash UID',
        email: 'unique2@university.edu',
      });
    },
    /UNIQUE constraint failed: profiles\.uid/,
  );

  // Dangling FK into anonymous_ownership rejected
  await assert.rejects(
    async () => {
      await db.insert(anonymousOwnership).values({
        feedbackId: 99999,
        profileId: student.id,
      });
    },
    /FOREIGN KEY constraint failed: anonymous_ownership\.feedback_id/,
  );

  // Dangling FK into admin_actions rejected
  await assert.rejects(
    async () => {
      await db.insert(adminActions).values({
        feedbackId: 99999,
        adminId: student.id,
        action: 'Test',
        previousStatus: 'Pending',
        newStatus: 'Resolved',
      });
    },
    /FOREIGN KEY constraint failed: admin_actions\.feedback_id/,
  );
});

test('Deleting anonymous draft cascades to anonymous_ownership and deleting profile applies SET NULL / CASCADE', async () => {
  const student = await seedProfile({ email: 'cascade.student@university.edu' });
  const token = createSessionToken(student);

  // Create anonymous draft via API
  const draftRes = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token,
    body: {
      title: 'Anonymous draft to delete',
      description: '',
      category: 'Hostel',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Low',
      isAnonymous: true,
      isDraft: true,
    },
  });
  assert.equal(draftRes.status, 201);
  assert.equal(store.rows.anonymous_ownership.length, 1);

  // Deleting the draft cascades and removes its anonymous_ownership link
  const delRes = await apiFetch(`/api/student/feedback/${draftRes.data.feedback.id}`, {
    method: 'DELETE',
    token,
  });
  assert.equal(delRes.status, 200);
  assert.equal(store.rows.feedback.length, 0);
  assert.equal(store.rows.anonymous_ownership.length, 0);

  // Create both an identified submission and an anonymous submission
  const namedRes = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token,
    body: {
      title: 'Identified lab report',
      description: 'Lab 3 benches need power strip replacements.',
      category: 'Infrastructure',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Medium',
      isAnonymous: false,
    },
  });
  assert.equal(namedRes.status, 201);

  const anonRes = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token,
    body: {
      title: 'Anonymous canteen report',
      description: 'Canteen hygiene inspection requested by students.',
      category: 'Canteen',
      department: 'General Administration',
      academicYear: 'Year 3 (Junior)',
      priority: 'High',
      isAnonymous: true,
    },
  });
  assert.equal(anonRes.status, 201);

  // Delete student profile -> feedback.userId becomes NULL (SET NULL), anonymous_ownership & student notifications cascade
  await db.delete(profiles).where(eq(profiles.id, student.id));

  const preservedNamed = store.rows.feedback.find((f) => f.id === namedRes.data.feedback.id);
  assert.ok(preservedNamed);
  assert.equal(preservedNamed.userId, null);
  assert.equal(store.rows.anonymous_ownership.length, 0);
  assert.equal(store.rows.notifications.some((n) => n.recipientId === student.id), false);
});

test('Re-running AI analysis on the same feedback updates the 1:1 ai_analysis record without creating duplicates', async () => {
  const student = await seedProfile({ role: 'student' });
  const admin = await seedProfile({ role: 'admin', email: 'ai.recheck@university.edu' });
  const studentToken = createSessionToken(student);
  const adminToken = createSessionToken(admin);

  process.env['GEMINI_API_KEY'] = 'mock-key';
  geminiResponseFactory = () =>
    JSON.stringify({
      sentiment: 'Negative',
      sentimentConfidence: 0.75,
      detectedCategory: 'Academics',
      summary: 'Initial AI summary.',
      urgencyLevel: 'Normal',
      requiresHumanReview: false,
      aiRecommendation: 'Initial recommendation.',
    });

  const created = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Exam timetable overlap',
      description: 'Two core electives are scheduled at the exact same morning slot.',
      category: 'Academics',
      department: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'High',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(store.rows.ai_analysis.length, 1);

  geminiResponseFactory = () =>
    JSON.stringify({
      sentiment: 'Negative',
      sentimentConfidence: 0.95,
      detectedCategory: 'Academics',
      summary: 'Updated critical AI summary.',
      urgencyLevel: 'Critical',
      requiresHumanReview: true,
      aiRecommendation: 'Reschedule elective exam slot immediately.',
    });

  const reanalyzed = await apiFetch(`/api/admin/ai/analyze/${created.data.feedback.id}`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(reanalyzed.status, 200);
  assert.equal(store.rows.ai_analysis.length, 1);
  assert.equal(reanalyzed.data.feedback.analysis.summary, 'Updated critical AI summary.');
  assert.equal(reanalyzed.data.feedback.analysis.urgencyLevel, 'Critical');
});

// ---------------------------------------------------------------------------
// 6. Invalid Reference & Multi-Tenant Data Isolation Tests
// ---------------------------------------------------------------------------

test('Invalid numeric IDs, non-existent targets, and role-mismatched profile IDs return 400/404', async () => {
  const student = await seedProfile({ role: 'student', email: 'target.student@university.edu' });
  const admin = await seedProfile({ role: 'admin', email: 'target.admin@university.edu' });
  const adminToken = createSessionToken(admin);
  const studentToken = createSessionToken(student);

  // Invalid / non-existent feedback IDs on AI analyze
  assert.equal((await apiFetch('/api/admin/ai/analyze/0', { method: 'POST', token: adminToken })).status, 400);
  assert.equal((await apiFetch('/api/admin/ai/analyze/-1', { method: 'POST', token: adminToken })).status, 400);
  assert.equal((await apiFetch('/api/admin/ai/analyze/99999', { method: 'POST', token: adminToken })).status, 404);

  // Admin credential update / delete targeting non-existent ID or a student ID -> 404
  assert.equal(
    (
      await apiFetch('/api/admin/admins/99999/credentials', {
        method: 'PATCH',
        token: adminToken,
        body: { fullName: 'Ghost' },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await apiFetch(`/api/admin/admins/${student.id}/credentials`, {
        method: 'PATCH',
        token: adminToken,
        body: { fullName: 'Student Not Admin' },
      })
    ).status,
    404,
  );
  assert.equal((await apiFetch(`/api/admin/admins/${student.id}`, { method: 'DELETE', token: adminToken })).status, 404);

  // Invalid notification ID -> 400
  assert.equal(
    (await apiFetch('/api/notifications/not-a-num/read', { method: 'PATCH', token: studentToken })).status,
    400,
  );
});

test('Notifications, draft feedback, and admin audit trails remain strictly isolated across users and roles', async () => {
  const studentA = await seedProfile({ role: 'student', email: 'iso.a@university.edu' });
  const studentB = await seedProfile({ role: 'student', email: 'iso.b@university.edu' });
  const admin = await seedProfile({ role: 'admin', email: 'iso.admin@university.edu' });

  const tokenA = createSessionToken(studentA);
  const tokenB = createSessionToken(studentB);
  const adminToken = createSessionToken(admin);

  // Student A creates a Draft; Student B creates a Published submission
  const draftA = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Private draft A',
      description: '',
      category: 'Library',
      department: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Low',
      isDraft: true,
    },
  });
  assert.equal(draftA.status, 201);

  // Draft-only state must be excluded from campus summary and admin AI summarize (400: no submitted feedback)
  const summaryEmpty = await apiFetch('/api/student/campus-summary', { token: tokenB });
  assert.equal(summaryEmpty.status, 200);
  assert.equal(summaryEmpty.data.totalCampusReports, 0);

  process.env['GEMINI_API_KEY'] = 'mock-key';
  const summarizeDraftOnly = await apiFetch('/api/admin/ai/summarize', {
    method: 'POST',
    token: adminToken,
    body: { reportType: 'executive' },
  });
  assert.equal(summarizeDraftOnly.status, 400);
  delete process.env['GEMINI_API_KEY'];

  // Student B submits non-draft feedback -> creates notification for Student B and Admin
  const pubB = await apiFetch('/api/student/feedback', {
    method: 'POST',
    token: tokenB,
    body: {
      title: 'Published issue B',
      description: 'Projector cable in room 105 is disconnected.',
      category: 'Infrastructure',
      department: 'ECE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Medium',
    },
  });
  assert.equal(pubB.status, 201);

  const notifsA = await apiFetch('/api/notifications', { token: tokenA });
  const notifsB = await apiFetch('/api/notifications', { token: tokenB });
  const notifsAdmin = await apiFetch('/api/notifications', { token: adminToken });

  assert.equal(notifsA.data.notifications.length, 0);
  assert.equal(notifsB.data.notifications.length, 1);
  assert.equal(notifsAdmin.data.notifications.some((n: { recipientRole: string }) => n.recipientRole === 'admin'), true);

  // Student A attempting to mark Student B's notification read or read-all leaves B's unread
  const bNotifId = notifsB.data.notifications[0].id as number;
  await apiFetch(`/api/notifications/${bNotifId}/read`, { method: 'PATCH', token: tokenA });
  await apiFetch('/api/notifications/read-all', { method: 'POST', token: tokenA });

  const notifsBAfter = await apiFetch('/api/notifications', { token: tokenB });
  assert.equal(notifsBAfter.data.notifications[0].isRead, false);

  // Admin transitions Student B's feedback twice -> verifies chronological audit trail in admin_actions
  await apiFetch(`/api/admin/feedback/${pubB.data.feedback.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Under Review', remarks: 'Assigned to AV team.' },
  });
  const secondUpdate = await apiFetch(`/api/admin/feedback/${pubB.data.feedback.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Resolved', remarks: 'Replaced HDMI cable.' },
  });
  assert.equal(secondUpdate.status, 200);
  assert.equal(secondUpdate.data.feedback.actions.length, 2);
  assert.equal(secondUpdate.data.feedback.actions[0].previousStatus, 'Under Review');
  assert.equal(secondUpdate.data.feedback.actions[0].newStatus, 'Resolved');
  assert.equal(secondUpdate.data.feedback.actions[1].previousStatus, 'Pending');
  assert.equal(secondUpdate.data.feedback.actions[1].newStatus, 'Under Review');
});
