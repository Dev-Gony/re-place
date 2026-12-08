// Shared harness for V4 route tests (RPL-068+): runs a TS route in a vm
// sandbox with a scripted database and a fixed session user.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.join(__dirname, "..", "..");

function transpile(file) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
}

function load(file, dependencies) {
  const exports = {};
  vm.runInNewContext(
    transpile(file),
    {
      exports,
      require(name) {
        const key = Object.keys(dependencies).find((dep) => name.endsWith(dep));
        if (!key) throw new Error(`Unexpected dependency in ${file}: ${name}`);
        return dependencies[key];
      },
      Response,
      Request,
      URL,
      Date,
      JSON,
      Number,
      String,
      Boolean,
      Promise,
      Error,
      Object,
      Array,
    },
    { filename: file },
  );
  return exports;
}

/**
 * Each handler is [pattern, (values) => rows]. Unmatched SQL fails the test.
 * Every query is logged so tests can assert the session user is bound first.
 */
function scriptedDb(handlers) {
  const log = [];
  async function query(sql, values = []) {
    const normalized = sql.replace(/\s+/g, " ").trim().toLowerCase();
    log.push({ sql: normalized, values: [...values] });
    for (const [pattern, handler] of handlers) {
      if (pattern.test(normalized)) return { rows: handler([...values]) ?? [] };
    }
    throw new Error(`Unexpected SQL: ${normalized}`);
  }
  return {
    log,
    db: { queryDb: query, withDbTransaction: (run) => run({ query }) },
  };
}

function createRouteHarness(modules) {
  return function routeHarness(file, handlers, user) {
    const { db, log } = scriptedDb(handlers);
    const session = { user };
    const v4api = load("lib/v4-api.ts", {
      "/db": db,
      "/private-data": { privateHeaders: () => ({ "Cache-Control": "private, no-store" }) },
    });
    const route = load(file, {
      "/db": db,
      "/workspace-api": { currentOwnerId: async () => session.user },
      "/site-config": { SERVICE_NAME: "Re:Place" },
      "/v4-api": v4api,
      ...modules,
    });
    return { route, log, session };
  };
}

const json = async (response) => ({ status: response.status, body: await response.json() });
const post = (body) => new Request("http://local/api", { method: "POST", body: JSON.stringify(body) });
const ctx = (id) => ({ params: Promise.resolve({ id: String(id) }) });

module.exports = { root, load, scriptedDb, createRouteHarness, json, post, ctx };
