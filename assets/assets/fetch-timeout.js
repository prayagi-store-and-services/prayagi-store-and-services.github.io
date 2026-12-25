/* Site guard: default timeout for every fetch().
   Production-readiness item "set API timeouts": without this, a slow or dead
   API leaves loading spinners running forever. A caller that passes its own
   AbortSignal keeps full control; everything else is aborted after 15s and
   lands in the normal .catch() path. */
(function () {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;
  if (window.fetch.__siteGuardTimeout) return;
  var original = window.fetch;
  var DEFAULT_MS = 15000;
  function guardedFetch(input, init) {
    init = init || {};
    if (init.signal || typeof AbortController === "undefined") {
      return original.call(window, input, init);
    }
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, init.timeoutMs || DEFAULT_MS);
    var options = {};
    for (var key in init) {
      if (Object.prototype.hasOwnProperty.call(init, key)) options[key] = init[key];
    }
    options.signal = controller.signal;
    var request = original.call(window, input, options);
    var done = function () { clearTimeout(timer); };
    if (request && typeof request.then === "function") request.then(done, done);
    return request;
  }
  guardedFetch.__siteGuardTimeout = true;
  window.fetch = guardedFetch;
})();
