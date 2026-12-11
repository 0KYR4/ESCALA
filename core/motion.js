(function (global) {
  "use strict";

  // Preferencia de animacoes do site, por navegador: "on" (ativadas), "off" (desativadas) ou
  // vazio (segue o sistema). Fica em <html data-motion="reduce|full">; o CSS usa esse atributo
  // em vez de @media (prefers-reduced-motion), para a pessoa poder ativar so no site.
  const PREF_KEY = "escala_animacoes";
  const NOTICE_KEY = "escala_animacoes_aviso";
  const systemReduce = global.matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new Set();

  function pref() {
    try { return global.localStorage.getItem(PREF_KEY) || ""; } catch { return ""; }
  }
  function reduced() {
    const p = pref();
    return p === "off" || (p !== "on" && systemReduce.matches);
  }
  function applyTo(el) {
    if (el) el.setAttribute("data-motion", reduced() ? "reduce" : "full");
  }
  function apply() {
    applyTo(document.documentElement);
    document.querySelectorAll(".gantt-pinned-head").forEach(applyTo);
    listeners.forEach(fn => { try { fn(reduced()); } catch { /* Segue. */ } });
  }
  function setPref(value) {
    try {
      if (value) global.localStorage.setItem(PREF_KEY, value);
      else global.localStorage.removeItem(PREF_KEY);
    } catch { /* So nesta sessao. */ }
    apply();
  }
  apply();
  systemReduce.addEventListener("change", apply);
  global.addEventListener("storage", e => { if (e.key === PREF_KEY) apply(); });

  // Compatibilidade com quem usava matchMedia: .matches responde pela preferencia do site.
  const reducedMotion = { get matches() { return reduced(); } };
  const running = new WeakMap();
  const easing = "cubic-bezier(0.3, 0, 0.25, 1)";

  function enter(element, { distance = 0, duration = 420, opacity = 0.12 } = {}) {
    if (!element || typeof element.animate !== "function") return;
    running.get(element)?.cancel();
    const reduce = reducedMotion.matches;
    const from = { opacity };
    const to = { opacity: 1 };
    if (distance && !reduce) {
      from.transform = "translateY(" + distance + "px)";
      to.transform = "none";
    }
    const animation = element.animate([from, to], {
      duration: reduce ? Math.min(duration, 360) : duration,
      easing
    });
    running.set(element, animation);
    return animation;
  }

  function segmentPosition(group) {
    const indicator = group?.querySelector(":scope > .segment-slide") ||
      group?.querySelector(":scope > .active");
    if (!indicator) return;
    const bounds = indicator.getBoundingClientRect();
    const track = group.getBoundingClientRect();
    return {
      x: bounds.left - track.left,
      y: bounds.top - track.top,
      width: bounds.width,
      height: bounds.height
    };
  }

  function slideSegment(group, from) {
    if (!group) return;
    const previous = group.querySelector(":scope > .segment-slide");
    if (previous) {
      previous.getAnimations().forEach(animation => animation.cancel());
      previous.remove();
    }
    group.classList.remove("is-sliding");
    if (reduced() || typeof group.animate !== "function") return;
    const to = segmentPosition(group);
    if (!to?.width || !to.height) return;
    if (from && from.x === to.x && from.y === to.y && from.width === to.width && from.height === to.height) return;

    const indicator = document.createElement("span");
    indicator.className = "segment-slide";
    indicator.setAttribute("aria-hidden", "true");
    Object.assign(indicator.style, {
      left: to.x + "px",
      top: to.y + "px",
      width: to.width + "px",
      height: to.height + "px"
    });
    group.prepend(indicator);
    group.classList.add("is-sliding");
    const keyframes = from?.width && from.height
      ? [
          { transform: "translate(" + (from.x - to.x) + "px, " + (from.y - to.y) + "px) " +
            "scale(" + (from.width / to.width) + ", " + (from.height / to.height) + ")" },
          { transform: "none" }
        ]
      : [{ opacity: 0 }, { opacity: 1 }];
    const animation = indicator.animate(keyframes, {
      duration: 280, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "backwards"
    });
    function clear() {
      if (indicator.parentElement !== group) return;
      indicator.remove();
      group.classList.remove("is-sliding");
    }
    animation.finished.then(clear, clear);
  }

  // Aviso para quem tem as animacoes desligadas no sistema e ainda nao escolheu no site.
  function offerNotice() {
    if (!document.body || document.querySelector(".motion-notice")) return;
    let answered = "";
    try { answered = global.localStorage.getItem(NOTICE_KEY) || ""; } catch { /* Segue. */ }
    if (!systemReduce.matches || pref() || answered) return;
    const bar = document.createElement("div");
    bar.className = "motion-notice";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Animações");
    bar.innerHTML =
      '<p><strong>As animações estão desativadas neste computador.</strong> ' +
      'O site funciona melhor com elas. Deseja ativar só aqui no site?</p>' +
      '<div class="motion-notice-actions"><button type="button" class="btn-ghost" data-motion-answer="later">Agora não</button>' +
      '<button type="button" class="btn-primary" data-motion-answer="on">Ativar animações</button></div>';
    bar.addEventListener("click", function (event) {
      const button = event.target.closest("[data-motion-answer]");
      if (!button) return;
      try { global.localStorage.setItem(NOTICE_KEY, "1"); } catch { /* Segue. */ }
      if (button.dataset.motionAnswer === "on") setPref("on");
      bar.classList.add("is-leaving");
      setTimeout(function () { bar.remove(); }, reduced() ? 0 : 220);
    });
    document.body.appendChild(bar);
  }

  global.EscalaMotion = {
    enter, reduced, pref, setPref, applyTo, offerNotice, segmentPosition, slideSegment,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
  if (global.top !== global) return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", offerNotice, { once: true });
  else offerNotice();

  function revealPage() {
    const panel = document.getElementById("adminMount");
    enter(panel || document.querySelector("main"), { distance: panel ? 0 : 12 });
  }

  if ("onpagereveal" in global) {
    global.addEventListener("pagereveal", function (event) {
      if (!event.viewTransition) revealPage();
    });
  } else {
    document.addEventListener("DOMContentLoaded", revealPage, { once: true });
    global.addEventListener("pageshow", function (event) {
      if (event.persisted) revealPage();
    });
  }
})(window);
