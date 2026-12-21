// Offline guard for the browser checks: no request may leave this machine.
// `launchOffline(chromium)` replaces `chromium.launch()`. Every context that the browser makes
// answers an external host with a stub (STUBS), aborts any other external request and records it.
// At exit the check fails when it recorded an unstubbed external request, so a new external
// dependency shows up at once. Local hosts (127.0.0.1, localhost) are not touched.
// OFFLINE_LOG=1 prints every external request (scratch use: the list of hosts the checks need).

const LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);

// The Firebase Auth SDK (in the app) and the Auth emulator's helper iframe both load
// https://apis.google.com/js/api.js and talk through `gapi.iframes`. This stub keeps that
// protocol: the loader, `getContext().open()`, and `register`, `send` and `ping` over postMessage.
const GAPI = `(function () {
  var inFrame = window.parent !== window;
  var seq = 0, pending = {}, handlers = {}, queued = {};
  function reply(src, origin, id, result) { src.postMessage({ gapiStub: 1, kind: "res", id: id, result: result }, "*"); }
  function onMessage(e) {
    var m = e.data;
    if (!m || m.gapiStub !== 1) return;
    if (m.kind === "res") { var cb = pending[m.id]; delete pending[m.id]; if (cb) cb([m.result]); return; }
    if (m.type === "ping") return reply(e.source, e.origin, m.id, {});
    var h = handlers[m.type];
    if (!h) { (queued[m.type] = queued[m.type] || []).push(e); return; }
    reply(e.source, e.origin, m.id, h(m.data));
  }
  window.addEventListener("message", onMessage);
  function port(getTarget) {
    return {
      register: function (type, fn) {
        handlers[type] = fn;
        (queued[type] || []).splice(0).forEach(function (e) { reply(e.source, e.origin, e.data.id, fn(e.data.data)); });
      },
      send: function (type, data, cb) {
        var id = "m" + ++seq;
        if (cb) pending[id] = cb;
        getTarget().postMessage({ gapiStub: 1, kind: "req", id: id, type: type, data: data }, "*");
      },
      ping: function (cb) { this.send("ping", {}, cb); return Promise.resolve(); },
      restyle: function () { return Promise.resolve(); },
    };
  }
  var ctx = {
    open: function (params, cb) {
      return new Promise(function (resolve) {
        var el = document.createElement("iframe");
        var attrs = params.attributes || {};
        Object.keys(attrs).forEach(function (k) { if (k === "style") Object.assign(el.style, attrs[k]); else el.setAttribute(k, attrs[k]); });
        el.onload = function () { resolve(cb(port(function () { return el.contentWindow; }))); };
        el.src = params.url;
        (params.where || document.body).appendChild(el);
      });
    },
    getParentIframe: function () { return port(function () { return window.parent; }); },
  };
  window.gapi = {
    load: function (name, opts) { setTimeout(typeof opts === "function" ? opts : opts.callback, 0); },
    iframes: { CROSS_ORIGIN_IFRAMES_FILTER: function () { return true; }, Iframe: function () {}, getContext: function () { return ctx; } },
  };
  var m = /[?&]onload=([^&]+)/.exec(document.currentScript && document.currentScript.src || "");
  setTimeout(function () {
    if (m && window[m[1]]) window[m[1]]();
    if (window.gapi_onload) window.gapi_onload();
  }, 0);
})();`;

const CLEARDOT = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const css = { status: 200, contentType: "text/css", body: "/* offline stub */" };
const js = { status: 200, contentType: "application/javascript", body: "/* offline stub */" };

// Host -> stub. A stub returns the Playwright `fulfill` options for a URL.
//   fonts.googleapis.com, fonts.gstatic.com: the web fonts; the app falls back to its local font stack.
//   unpkg.com: Material styles and script of the Auth emulator sign-in page (the page works without them).
//   apis.google.com: gapi, the Firebase Auth SDK and the Auth emulator iframe (see GAPI).
export const STUBS = {
  "fonts.googleapis.com": () => css,
  "fonts.gstatic.com": () => ({ status: 200, contentType: "font/woff2", body: "" }),
  "unpkg.com": (url) => (url.pathname.endsWith(".css") ? css : js),
  // Firestore's WebChannel probes this image when a request fails, to tell "no internet" from "host down".
  "www.google.com": (url) => (url.pathname === "/images/cleardot.gif" ? { status: 200, contentType: "image/gif", body: CLEARDOT } : undefined),
  "apis.google.com": () => ({ status: 200, contentType: "application/javascript", body: GAPI }),
};

export const unstubbed = [];
const seen = new Set();

const handle = async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const stub = STUBS[url.hostname]?.(url); // a stub returns nothing for a path it does not know
  const line = `${stub ? "stub" : "ABORT"} ${request.method()} ${url.origin}${url.pathname}`;
  if (process.env.OFFLINE_LOG && !seen.has(line)) { seen.add(line); console.log(`[offline] ${line}`); }
  if (stub) return route.fulfill(stub);
  unstubbed.push(`${request.method()} ${url.origin}${url.pathname}`);
  return route.abort("internetdisconnected");
};

const external = (url) => /^https?:$/.test(url.protocol) && !LOCAL.has(url.hostname);

export const launchOffline = async (chromium, options) => {
  const browser = await chromium.launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    const context = await newContext(opts);
    await context.route(external, handle);
    return context;
  };
  process.on("exit", (code) => {
    if (!unstubbed.length) return;
    console.log(`FAIL offline: ${unstubbed.length} external request(s) had no stub:`);
    for (const line of [...new Set(unstubbed)]) console.log(`  ${line}`);
    if (!code) process.exitCode = 1;
  });
  return browser;
};
