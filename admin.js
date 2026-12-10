(function (global) {
  "use strict";

  const S = global.EscalaStore;
  const Clients = global.EscalaClients;
  const MODULES = global.EscalaModules || [];

  const adminMount = document.getElementById("adminMount");
  const newProjectModal = document.getElementById("newProjectModal");
  const btnCloseNewProj = document.getElementById("btnCloseNewProj");
  const btnSaveNewProj = document.getElementById("btnSaveNewProj");
  const npChave = document.getElementById("npChave");
  const npResp = document.getElementById("npResp");
  const npClient = document.getElementById("npClient");
  const npProp = document.getElementById("npProp");
  const npEmp = document.getElementById("npEmp");
  const npCid = document.getElementById("npCid");
  const npObs = document.getElementById("npObs");
  const npError = document.getElementById("npError");
  const detailModal = document.getElementById("detailModal");
  const btnCloseDetail = document.getElementById("btnCloseDetail");
  const toastPill = document.getElementById("toastPill");

  const params = new URLSearchParams(global.location.search);
  if (params.get("privado") === "1") {
    S.setFlag("privateMode", true);
  }

  let privateLoaded = false;
  let privateLoading = false;
  function loadPrivateModules() {
    if (privateLoaded || !S.getFlags().privateMode) return;
    privateLoaded = true;
    privateLoading = true;
    const tag = document.createElement("script");
    tag.type = "module";
    tag.src = "modules/privado/index.js?v=20261210-2";
    tag.onload = tag.onerror = function () {
      privateLoading = false;
      render();
    };
    document.body.appendChild(tag);
  }

  let toastTimer = null;

  function toast(msg) {
    if (!toastPill) return;
    toastPill.textContent = msg;
    toastPill.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastPill.hidden = true;
    }, 2600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { toast(okMsg); },
        function () { global.EscalaDialogs.copyLink(text); }
      );
    } else {
      global.EscalaDialogs.copyLink(text);
    }
  }

  function downloadJson(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openNewProjectModal() {
    npChave.value = S.nextProjectKey();
    npResp.value = "";
    npClient.innerHTML = '<option value="">Selecionar cliente</option>' + Clients.clientOptions(S.getClients());
    npProp.value = "";
    npEmp.value = "";
    npCid.value = "";
    npObs.value = "";
    npError.textContent = "";
    newProjectModal.hidden = false;
    setTimeout(function () { npProp.focus(); }, 30);
  }

  function closeModals() {
    if (newProjectModal) newProjectModal.hidden = true;
    if (detailModal) detailModal.hidden = true;
  }

  function getVisibleModules() {
    const flags = S.getFlags();
    return MODULES.filter(function (mod) {
      if (mod.system) return false;
      if (!mod.hiddenByDefault) return true;
      return flags.privateMode;
    }).sort(function (a, b) { return (a.order || 50) - (b.order || 50); });
  }

  function findModule(id) {
    return MODULES.find(function (m) {
      if (m.id !== id) return false;
      if (m.hiddenByDefault && !S.getFlags().privateMode) return false;
      return true;
    });
  }

  function parseRoute() {
    const raw = (global.location.hash || "").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    return { module: parts[0] || "", section: parts[1] || "" };
  }

  function go(path) {
    const target = "#/" + (path || "");
    if (global.location.hash === target) render();
    else global.location.hash = target;
  }

  const ctx = {
    render: render,
    go: go,
    toast: toast,
    copyText: copyText,
    downloadJson: downloadJson,
    openNewProjectModal: openNewProjectModal
  };

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Bom dia";
    if (h < 18) return "Boa tarde";
    return "Boa noite";
  }

  function todayLabel() {
    const txt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  }

  function renderHome() {
    const mods = getVisibleModules();
    const cards = mods
      .map(function (m) {
        const st = typeof m.stat === "function" ? m.stat() : null;
        return (
          '<a class="module-card' + (m.hiddenByDefault ? " is-private" : "") + '" href="#/' + S.esc(m.id) + '">' +
          '<span class="module-kicker">' + S.esc(m.kicker || "Módulo") + "</span>" +
          '<span class="module-title">' + S.esc(m.title) + "</span>" +
          '<span class="module-desc">' + S.esc(m.description || "") + "</span>" +
          (st
            ? '<span class="module-stat"><strong>' + S.esc(st.value) + "</strong> " + S.esc(st.label) + "</span>" +
              (st.detail ? '<span class="module-detail">' + S.esc(st.detail) + "</span>" : "")
            : "") +
          '<span class="module-go" aria-hidden="true">Abrir →</span>' +
          "</a>"
        );
      })
      .join("");

    const placeholder =
      '<div class="module-card is-placeholder">' +
      '<span class="module-kicker">Em breve</span>' +
      '<span class="module-title">Novos módulos</span>' +
      '<span class="module-desc">Espaço reservado para as próximas ferramentas da equipe.</span>' +
      "</div>";

    let events = [];
    mods.forEach(function (m) {
      if (typeof m.activity === "function") events = events.concat(m.activity());
    });
    events = events
      .filter(function (e) { return e.at; })
      .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); })
      .slice(0, 5);

    const activityHtml = events.length
      ? events
          .map(function (e) {
            return (
              '<a class="activity-row" href="#/' + S.esc(e.route) + '">' +
              '<span class="activity-text">' + S.esc(e.text) + "</span>" +
              '<span class="activity-date">' + S.esc(S.formatDate(e.at)) + "</span>" +
              "</a>"
            );
          })
          .join("")
      : '<div class="admin-empty">Nada por aqui ainda.</div>';

    return (
      '<section class="home-head">' +
      '<span class="eyebrow">' + S.esc(todayLabel()) + "</span>" +
      '<h1 class="admin-title">' + greeting() + ".</h1>" +
      '<p class="admin-sub">Escolha um módulo para começar.</p>' +
      "</section>" +
      '<section class="module-grid">' + cards + placeholder + "</section>" +
      '<section class="home-activity">' +
      '<h2 class="section-label">Atividade recente</h2>' +
      '<div class="admin-list">' + activityHtml + "</div>" +
      "</section>"
    );
  }

  function renderModule(mod, sectionId) {
    const sections = mod.sections || [];
    const section = sections.find(function (s) { return s.id === sectionId; }) || sections[0];
    const tabs =
      sections.length > 1
        ? '<nav class="segmented module-tabs" aria-label="Seções de ' + S.esc(mod.title) + '">' +
          sections
            .map(function (s) {
              return (
                '<a href="#/' + S.esc(mod.id) + "/" + S.esc(s.id) + '" class="' + (s === section ? "active" : "") + '">' +
                S.esc(s.label) +
                "</a>"
              );
            })
            .join("") +
          "</nav>"
        : "";

    return {
      section: section,
      html:
        '<nav class="crumbs" aria-label="Caminho"><a href="#/">Painel</a><span aria-hidden="true">›</span><span>' + S.esc(mod.title) + "</span></nav>" +
        '<div class="module-head">' +
        "<div>" +
        '<h1 class="admin-title">' + S.esc(mod.title) + "</h1>" +
        '<p class="admin-sub">' + S.esc(mod.description || "") + "</p>" +
        "</div>" +
        tabs +
        "</div>" +
        '<div class="module-body">' + (section ? section.render(ctx) : "") + "</div>"
    };
  }

  function renderPrivateUnavailable(title) {
    document.title = title + " · Painel Escala";
    adminMount.innerHTML = '<header class="module-head"><h1 class="admin-title">' + S.esc(title) + '</h1></header>' +
      '<div class="project-panel"><p class="admin-sub" role="status">Não foi possível carregar este módulo.</p>' +
      '<div class="project-link-client"><button type="button" class="btn-secondary-sm" id="retryPrivateModule">' +
      'Tentar novamente</button></div></div>';
    adminMount.querySelector("#retryPrivateModule").onclick = function () { global.location.reload(); };
  }

  function render() {
    const route = parseRoute();
    const navClients = document.getElementById("navClients");
    if (navClients) navClients.classList.toggle("active", route.module === "clientes");
    const navConfig = document.getElementById("navConfig");
    if (navConfig) navConfig.classList.toggle("active", route.module === "config");

    if (!route.module) {
      adminMount.innerHTML = renderHome();
      document.title = "Painel · Escala Engenharia";
      return;
    }

    const mod = findModule(route.module);
    if (!mod) {
      if (S.getFlags().privateMode && (route.module === "equipe" || route.module === "gantt")) {
        if (privateLoading) adminMount.innerHTML = '<p class="admin-sub" role="status">Carregando módulo…</p>';
        else renderPrivateUnavailable(route.module === "equipe" ? "Equipe" : "Cronograma");
        return;
      }
      go("");
      return;
    }
    let out;
    try {
      out = mod.renderPage ? mod.renderPage(route.section) : renderModule(mod, route.section);
    } catch (error) {
      if (!mod.hiddenByDefault) throw error;
      console.error(error);
      renderPrivateUnavailable(mod.title);
      return;
    }
    adminMount.innerHTML = out.html;
    document.title = (out.title || mod.title) + " · Painel Escala";
    if (out.section && typeof out.section.bind === "function") out.section.bind(adminMount, ctx);
  }

  global.addEventListener("hashchange", function () {
    render();
    global.scrollTo(0, 0);
  });

  global.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
      if (e.defaultPrevented || (CSS.supports("selector(select:open)") && e.target instanceof HTMLSelectElement && e.target.matches(":open"))) return;
      closeModals();
      return;
    }
    if (e.key === "Enter" && newProjectModal && !newProjectModal.hidden && e.target.tagName === "INPUT") {
      e.preventDefault();
      btnSaveNewProj.click();
      return;
    }
    if (e.altKey && (e.key === "g" || e.key === "G")) {
      e.preventDefault();
      const next = !S.getFlags().privateMode;
      S.setFlag("privateMode", next);
      if (next) loadPrivateModules();
      const current = findModule(parseRoute().module);
      if (!next && parseRoute().module && !current) go("");
      else render();
    }
  });

  if (btnCloseNewProj) {
    btnCloseNewProj.addEventListener("click", function () { newProjectModal.hidden = true; });
  }
  if (newProjectModal) {
    newProjectModal.addEventListener("click", function (e) {
      if (e.target === newProjectModal) newProjectModal.hidden = true;
    });
  }
  if (btnSaveNewProj) {
    btnSaveNewProj.addEventListener("click", function () {
      const chave = (npChave.value || "").trim().toUpperCase();
      const empreendimento = (npEmp.value || "").trim();
      if (!chave || !empreendimento) {
        npError.textContent = "Informe a chave e o nome do empreendimento.";
        return;
      }
      if (S.getProjects().some(function (p) { return String(p.chave).toUpperCase() === chave; })) {
        npError.textContent = "Já existe um empreendimento com a chave " + chave + ".";
        return;
      }
      const client = S.findClient(npClient.value);
      if (npClient.value && !client) {
        npError.textContent = "Este cliente não está mais disponível. Selecione outro.";
        return;
      }
      const proj = {
        id: "proj_" + Date.now(),
        chave: chave,
        clientId: client ? client.id : "",
        proprietario: (npProp.value || "").trim() || (client ? client.nome : ""),
        empreendimento: empreendimento,
        cidadeUf: (npCid.value || "").trim(),
        responsavel: (npResp.value || "").trim(),
        status: "Aguardando",
        obs: (npObs.value || "").trim(),
        updatedAt: new Date().toISOString()
      };
      const list = S.getProjects();
      list.unshift(proj);
      S.saveProjects(list);
      newProjectModal.hidden = true;
      copyText(S.buildClientUrl(proj), "Empreendimento criado e link copiado!");
      render();
    });
  }

  if (btnCloseDetail) {
    btnCloseDetail.addEventListener("click", function () { detailModal.hidden = true; });
  }
  if (detailModal) {
    detailModal.addEventListener("click", function (e) {
      if (e.target === detailModal) detailModal.hidden = true;
    });
  }

  global.EscalaPanel = { render: render };
  loadPrivateModules();
  render();
})(window);
