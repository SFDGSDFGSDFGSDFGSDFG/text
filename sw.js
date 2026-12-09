/* Service worker for index.html — it routes for whichever proxy engine the
 * page booted, so both engines share one worker and one registration.
 *
 * Required next to the page: browsers only register a service worker from a
 * same-origin script file, so it cannot be inlined.
 *
 *   /~/sj/…       Scramjet  (prefix comes from the controller)
 *   /uv/service/  Ultraviolet
 *   /uv.config.js generated here, so a proxied page's prefix and codec match
 *                 this worker's instead of the CDN config's defaults
 *
 * Must be served from the site root so its scope covers both prefixes.
 */

var UV_CDN = "https://cdn.jsdelivr.net/npm/@titaniumnetwork-dev/ultraviolet@3.2.10/dist";

importScripts(UV_CDN + "/uv.bundle.js");

/* The directory this worker controls: "/" at a domain root, "/repo/" on a
   project site. The page builds the same value from its own path, so both
   sides agree on the prefix no matter where the folder is deployed. */
var BASE = new URL(self.registration.scope).pathname;

var UV_CONFIG = {
  prefix: BASE + "uv/service/",
  handler: UV_CDN + "/uv.handler.js",
  client: UV_CDN + "/uv.client.js",
  bundle: UV_CDN + "/uv.bundle.js",
  config: BASE + "uv.config.js",
  sw: UV_CDN + "/uv.sw.js"
};

self.__uv$config = {
  prefix: UV_CONFIG.prefix,
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: UV_CONFIG.handler,
  client: UV_CONFIG.client,
  bundle: UV_CONFIG.bundle,
  config: UV_CONFIG.config,
  sw: UV_CONFIG.sw
};

importScripts(UV_CONFIG.sw);
importScripts(
  "https://cdn.jsdelivr.net/npm/@mercuryworkshop/scramjet-controller@0.0.14/dist/controller.sw.js"
);

var uv = new UVServiceWorker();

/* The config handed to proxied pages. It is built from the same object above,
   so a page's own navigation prefix cannot drift from this worker's routing. */
function uvConfigSource() {
  return "self.__uv$config={" +
    "prefix:" + JSON.stringify(UV_CONFIG.prefix) + "," +
    "encodeUrl:Ultraviolet.codec.xor.encode," +
    "decodeUrl:Ultraviolet.codec.xor.decode," +
    "handler:" + JSON.stringify(UV_CONFIG.handler) + "," +
    "client:" + JSON.stringify(UV_CONFIG.client) + "," +
    "bundle:" + JSON.stringify(UV_CONFIG.bundle) + "," +
    "config:" + JSON.stringify(UV_CONFIG.config) + "," +
    "sw:" + JSON.stringify(UV_CONFIG.sw) + "};";
}

self.addEventListener("fetch", function (event) {
  var url;
  try { url = new URL(event.request.url); } catch (e) { return; }

  // Ultraviolet asks proxied pages for this file; serve it rather than 404.
  if (url.origin === self.location.origin && url.pathname === UV_CONFIG.config) {
    event.respondWith(new Response(uvConfigSource(), {
      headers: { "content-type": "application/javascript; charset=utf-8" }
    }));
    return;
  }

  // Each engine only claims its own prefix, so the page's own assets and the
  // runtime bundles are left to the network.
  if (uv.route(event)) {
    event.respondWith(uv.fetch(event));
    return;
  }
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event));
  }
});

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});
