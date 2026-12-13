// Sandbox worker source, served as /sandbox-worker.js (emitted by the
// sandboxWorkerFile plugin in vite.config.ts) and run off the main thread.
// Kept verbatim from the prototype; see sandbox/runner.ts for the host side.
/* eslint-disable */
export const WORKER_SRC = String.raw`'use strict';
// Defense in depth alongside the deploy-layer CSP: challenge code should not
// be able to reach the network or persist anything, even if a header is
// missing or a browser ignores worker-src. Assignments are guarded because
// this same source runs against a plain object in selftest under node.
// These live on WorkerGlobalScope's prototype chain, not on self, and some
// (indexedDB, caches) are getter-only, so a plain assignment throws under
// 'use strict' and leaves them reachable. defineProperty overwrites them on
// every prototype that owns one and plants a non-configurable own property
// on self, so neither delete nor a read off the prototype gets the real one
// back; assignment is the fallback for hosts that reject that. Writable, so a
// learner's own stand-in still assigns.
(function () {
  var blocked = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches'];
  var shadow = { value: undefined, writable: true, configurable: false };
  for (var bi = 0; bi < blocked.length; bi++) {
    var name = blocked[bi];
    for (var p = Object.getPrototypeOf(self); p; p = Object.getPrototypeOf(p)) {
      if (!Object.prototype.hasOwnProperty.call(p, name)) continue;
      try { Object.defineProperty(p, name, shadow); } catch (e0) { /* pinned down: CSP still covers it */ }
    }
    try {
      Object.defineProperty(self, name, shadow);
    } catch (e) {
      try { self[name] = undefined; } catch (e2) { /* pinned down: CSP still covers it */ }
    }
  }
})();
var AF = Object.getPrototypeOf(async function () {}).constructor;
// Console caps: a runaway loop that logs can allocate faster than the 2s
// terminate fires, and shipping a million rows to the main thread freezes the
// UI. Truncate at both axes and say so in the output.
var MAX_LOGS = 500;
var MAX_LOG_CHARS = 2000;
function inner(v, d) {
  if (d > 4) return '...';
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  var t = typeof v;
  if (t === 'number') return Object.is(v, -0) ? '-0' : String(v);
  if (t === 'string') return "'" + v + "'";
  if (t === 'boolean' || t === 'bigint' || t === 'symbol') return String(v);
  if (t === 'function') return '[Function: ' + (v.name || 'anonymous') + ']';
  if (Array.isArray(v)) return '[' + v.map(function (x) { return inner(x, d + 1); }).join(', ') + ']';
  if (v instanceof Error) return v.name + ': ' + v.message;
  if (t === 'object') {
    if (typeof v.then === 'function') return 'Promise { ... }';
    try {
      return '{ ' + Object.keys(v).map(function (k) { return k + ': ' + inner(v[k], d + 1); }).join(', ') + ' }';
    } catch (e) { return String(v); }
  }
  return String(v);
}
function fmt(v) { return typeof v === 'string' ? v : inner(v, 0); }
function show(v) { return inner(v, 0); }
// Built-ins compare by what they hold (a Date, a Set, a Map and {} all have
// no own keys); Sets and Maps match in any order; a pair met again further
// down is a cycle closing, assumed equal there. Mirrors fw/harness.ts.
function deepEq(a, b, path) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  var tag = Object.prototype.toString.call(a);
  if (tag !== Object.prototype.toString.call(b)) return false;
  if (a instanceof Date) return Object.is(a.getTime(), b.getTime());
  if (a instanceof RegExp) return String(a) === String(b);
  path = path || [];
  for (var pi = 0; pi < path.length; pi++) { if (path[pi][0] === a && path[pi][1] === b) return true; }
  path.push([a, b]);
  var eq = sameContents(a, b, tag, path);
  path.pop();
  return eq;
}
function sameContents(a, b, tag, path) {
  if (tag === '[object Set]' || tag === '[object Map]') {
    var x = Array.from(a), y = Array.from(b), used = [];
    if (x.length !== y.length) return false;
    for (var si = 0; si < x.length; si++) {
      var hit = -1;
      for (var sj = 0; sj < y.length; sj++) { if (!used[sj] && deepEq(x[si], y[sj], path)) { hit = sj; break; } }
      if (hit < 0) return false;
      used[hit] = true;
    }
    return true;
  }
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) { if (!deepEq(a[i], b[i], path)) return false; }
    return true;
  }
  var ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (var j = 0; j < ka.length; j++) {
    if (!Object.prototype.hasOwnProperty.call(b, ka[j])) return false;
    if (!deepEq(a[ka[j]], b[ka[j]], path)) return false;
  }
  return true;
}
function mkConsole(logs) {
  var capped = false;
  var push = function () {
    if (logs.length >= MAX_LOGS) {
      if (!capped) { capped = true; logs.push('... output truncated at ' + MAX_LOGS + ' lines'); }
      return;
    }
    var line = Array.prototype.slice.call(arguments).map(fmt).join(' ');
    if (line.length > MAX_LOG_CHARS) line = line.slice(0, MAX_LOG_CHARS) + '... (truncated)';
    logs.push(line);
  };
  return { log: push, info: push, warn: push, error: push, debug: push };
}
function errStr(e) {
  if (e instanceof Error) return e.name + ': ' + e.message;
  return 'threw: ' + show(e);
}
function flush() {
  return new Promise(function (r) { setTimeout(r, 30); }).then(function () {
    return new Promise(function (r) { setTimeout(r, 0); });
  });
}
function asserts() {
  return {
    assertEqual: function (actual, expected, label) {
      if (!Object.is(actual, expected)) { throw { __a: 1, actual: show(actual), expected: show(expected), label: label || null }; }
    },
    assertDeepEqual: function (actual, expected, label) {
      if (!deepEq(actual, expected)) { throw { __a: 1, actual: show(actual), expected: show(expected), label: label || null }; }
    }
  };
}
self.onmessage = function (e) {
  var m = e.data;
  (async function () {
    if (m.mode === 'exec') {
      var logs = [];
      try {
        var fn = new AF('console', '"use strict";' + '\n' + m.code);
        await fn(mkConsole(logs));
        await flush();
        self.postMessage({ ok: true, logs: logs });
      } catch (err) {
        self.postMessage({ ok: false, logs: logs, error: errStr(err) });
      }
      return;
    }
    var results = [];
    for (var i = 0; i < m.tests.length; i++) {
      var t = m.tests[i];
      var tlogs = [];
      var a = asserts();
      try {
        var body = '"use strict";' + '\n' + m.code + '\n;\n' + t.code;
        var tfn = new AF('console', 'assertEqual', 'assertDeepEqual', body);
        await tfn(mkConsole(tlogs), a.assertEqual, a.assertDeepEqual);
        await flush();
        results.push({ name: t.name, pass: true, logs: tlogs });
      } catch (err) {
        if (err && err.__a) {
          results.push({ name: t.name, pass: false, expected: err.expected, actual: err.actual, label: err.label, logs: tlogs });
        } else {
          results.push({ name: t.name, pass: false, error: errStr(err), logs: tlogs });
        }
      }
    }
    self.postMessage({ results: results });
  })();
};`;
