(function (global) {
  "use strict";

  const SPLASH_SESSION_KEY = "escala_briefing_splash_seen_v1";
  const ICON_PTS = [[949.2, 45.1], [1375.2, 49.3], [1275.6, 447.1], [1116.0, 574.9], [688.8, 574.9], [788.4, 173.5]];
  const BADGE_PTS = [[303, 5], [2059, 9], [1945, 466], [1762, 612], [5, 612], [120, 152]];
  const EPOL_PTS = [[928.8, 178.9], [1205.4, 178.9], [1186.2, 249.1], [993.0, 249.1], [985.8, 277.3], [1179.0, 277.3], [1161.6, 343.3], [968.4, 343.3], [960.6, 370.9], [1153.8, 370.9], [1135.2, 441.1], [858.6, 441.1]];
  const ETARGET_PTS = [[342.4, 131.4], [551.4, 131.4], [537.0, 186], [391.4, 186], [385.9, 206.7], [531.3, 206.7], [518.1, 256.65], [372.7, 256.65], [367.3, 277.35], [512.3, 277.35], [498.2, 330.65], [289.6, 330.65]];

  function easeSplash(x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let u = x;
    for (let i = 0; i < 12; i++) {
      const m = 1 - u;
      const xu = 3 * m * m * u * 0.7 + 3 * m * u * u * 0.2 + u * u * u;
      if (xu < x) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
    const m = 1 - u;
    return 3 * m * u * u + u * u * u;
  }

  function lerpPointsStr(fromPts, toPts, k) {
    return fromPts
      .map(function (p, i) {
        const q = toPts[i];
        const x = p[0] + (q[0] - p[0]) * k;
        const y = p[1] + (q[1] - p[1]) * k;
        return x.toFixed(1) + "," + y.toFixed(1);
      })
      .join(" ");
  }

  let splashTimer = null;
  let dockEndTimer = null;
  let splashRaf = 0;
  let wired = false;

  function getEls() {
    return {
      introSplash: document.getElementById("introSplash"),
      splashStage: document.getElementById("splashStage"),
      splashTpl: document.getElementById("splashTpl"),
      btnSkipSplash: document.getElementById("btnSkipSplash"),
      brandLogo: document.querySelector(".brand-logo")
    };
  }

  function resetState() {
    const els = getEls();
    document.body.classList.remove("splash-active");
    if (els.brandLogo) els.brandLogo.classList.remove("splash-hidden");
    if (els.splashStage) {
      els.splashStage.style.transform = "";
      els.splashStage.style.transition = "";
    }
    if (els.introSplash) {
      els.introSplash.classList.remove("docking", "leaving");
    }
  }

  function close() {
    const els = getEls();
    if (!els.introSplash || els.introSplash.hidden) return;
    clearTimeout(splashTimer);
    clearTimeout(dockEndTimer);
    if (splashRaf) {
      cancelAnimationFrame(splashRaf);
      splashRaf = 0;
    }
    document.body.classList.remove("splash-active");
    if (els.brandLogo) els.brandLogo.classList.remove("splash-hidden");
    els.introSplash.classList.add("leaving");
    setTimeout(function () {
      els.introSplash.hidden = true;
      resetState();
    }, 440);
  }

  function dockToHeader() {
    const els = getEls();
    if (!els.introSplash || els.introSplash.hidden) return;
    if (!els.brandLogo || !els.splashStage) {
      close();
      return;
    }
    const from = els.splashStage.getBoundingClientRect();
    const to = els.brandLogo.getBoundingClientRect();
    if (!from.width || !to.width) {
      close();
      return;
    }
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = to.width / from.width;

    document.body.classList.remove("splash-active");
    els.introSplash.classList.add("docking");
    void els.splashStage.offsetWidth;
    els.splashStage.style.transform =
      "translate(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px) scale(" + scale.toFixed(4) + ")";

    clearTimeout(dockEndTimer);
    dockEndTimer = setTimeout(function () {
      if (els.brandLogo) els.brandLogo.classList.remove("splash-hidden");
      els.introSplash.hidden = true;
      resetState();
    }, 700);
  }

  function play(force) {
    const els = getEls();
    if (!els.introSplash || !els.splashStage || !els.splashTpl) return;
    if (!wired && els.btnSkipSplash) {
      els.btnSkipSplash.addEventListener("click", close);
      wired = true;
    }
    let seen = false;
    try {
      seen = sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    } catch (_) {
      seen = false;
    }
    if (seen && !force) return;
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch (_) {
      /* ignore */
    }
    clearTimeout(splashTimer);
    clearTimeout(dockEndTimer);
    if (splashRaf) {
      cancelAnimationFrame(splashRaf);
      splashRaf = 0;
    }
    resetState();
    document.body.classList.add("splash-active");
    if (els.brandLogo) els.brandLogo.classList.add("splash-hidden");
    els.splashStage.innerHTML = "";
    els.splashStage.appendChild(els.splashTpl.content.cloneNode(true));
    els.introSplash.hidden = false;

    const badgeEls = els.splashStage.querySelectorAll('[data-morph="badge"]');
    const eEls = els.splashStage.querySelectorAll('[data-morph="e"]');
    const t0 = performance.now();
    const MORPH_START = 720;
    const BADGE_DUR = 620;
    const E_DUR = 660;
    function tick(now) {
      const elapsed = now - t0;
      if (elapsed >= MORPH_START) {
        const kb = easeSplash(Math.min(1, (elapsed - MORPH_START) / BADGE_DUR));
        const ke = easeSplash(Math.min(1, (elapsed - MORPH_START) / E_DUR));
        const bStr = lerpPointsStr(ICON_PTS, BADGE_PTS, kb);
        const eStr = lerpPointsStr(EPOL_PTS, ETARGET_PTS, ke);
        badgeEls.forEach(function (el) { el.setAttribute("points", bStr); });
        eEls.forEach(function (el) { el.setAttribute("points", eStr); });
        if (elapsed >= MORPH_START + E_DUR) {
          splashRaf = 0;
          return;
        }
      }
      splashRaf = requestAnimationFrame(tick);
    }
    splashRaf = requestAnimationFrame(tick);

    splashTimer = setTimeout(dockToHeader, 2950);
  }

  global.EscalaSplash = { play: play, close: close };
})(window);
