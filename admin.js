(async function (global) {
  "use strict";

  const workspace = global.EscalaWorkspace;
  document.getElementById("btnLogout").onclick = async () => {
    try {
      await workspace.flush();
      await escalaRequest("logout", "POST");
      location.replace("/login.html");
    } catch (error) {
      workspace.showError(error);
    }
  };
  await workspace.load();
  const S = global.EscalaStore;
  const Clients = global.EscalaClients;
  const MODULES = global.EscalaModules || [];

  const settings = MODULES.find(mod => mod.id === "config");
  if (workspace.isAdmin) {
    const { accessSection } = await import("./modules/accounts/accounts.js");
    settings.sections.splice(1, 0, accessSection);
  } else {
    settings.sections = settings.sections.filter(section => section.id !== "dados");
    settings.description = "Suas preferências e senha de acesso.";
  }
  document.getElementById("navAccess").hidden = !workspace.isAdmin;
  document.getElementById("navClients").hidden = !workspace.can("clientes");
  document.getElementById("npClient").closest(".field").hidden = !workspace.can("clientes");

  function allowed(id) {
    if (id === "config") return true;
    if (id === "empreendimento") return workspace.can("briefing");
    if (id === "gantt") return workspace.can("gantt") || workspace.can("pessoal");
    return workspace.can(id);
  }

  const adminMount = document.getElementById("adminMount");
  const siteHeader = document.querySelector(".site-header");
  const brandLabel = document.getElementById("adminBrandLabel");
  const brandPage = document.getElementById("adminBrandPage");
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

  let scheduleLoading = allowed("gantt") || allowed("equipe");
  const scheduleModules = { equipe: "Equipe", gantt: "Cronograma" };
  const ganttDescription = "Planejamento de prazos e carga da equipe.";

  async function loadScheduleModules() {
    if (!scheduleLoading) return;
    try {
      await import("./modules/privado/index.js");
    } catch (error) {
      console.error(error);
    }
    scheduleLoading = false;
    const route = parseRoute().module;
    if (!route || Object.hasOwn(scheduleModules, route) || route === "empreendimento") render();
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
    return MODULES.filter(function (mod) { return !mod.system && allowed(mod.id); })
      .sort(function (a, b) { return (a.order || 50) - (b.order || 50); });
  }

  function findModule(id) {
    return MODULES.find(function (mod) { return mod.id === id && allowed(id); });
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

  function renderHome() {
    const B = workspace.can("equipe") && global.EscalaAniversario;
    const myName = B ? B.firstName(B.mePerson()?.name) : "";
    const birthdayNote = B ? B.homeNote() : "";
    const mods = getVisibleModules();
    const cards = mods
      .map(function (m) {
        const st = typeof m.stat === "function" ? m.stat() : null;
        return (
          '<a class="module-card" href="#/' + S.esc(m.id) + '">' +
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

    const identity = '<p class="account-identity">' + S.esc(workspace.username) + ' · ' +
      (workspace.isAdmin ? 'Administrador' : 'Colaborador') + '</p>';
    if (!mods.length && !scheduleLoading) {
      return '<section class="home-head">' + identity + '<h1 class="admin-title">Nenhum módulo liberado</h1>' +
        '<p class="admin-sub">Peça ao administrador para liberar as áreas que você precisa usar.</p>' +
        '<a class="btn-secondary-sm" href="#/config/conta">Minha conta</a></section>';
    }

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
      '<section class="home-head">' + identity +
      '<h1 class="admin-title">' + greeting() + (myName ? ", " + S.esc(myName) : "") + ".</h1>" +
      (birthdayNote
        ? '<p class="admin-sub home-bday-note"><span aria-hidden="true">🎂</span> ' + S.esc(birthdayNote) + "</p>"
        : '<p class="admin-sub">Escolha um módulo para começar.</p>') +
      "</section>" +
      '<section class="module-grid">' + cards + "</section>" +
      '<section class="home-activity">' +
      '<h2 class="section-label">Atividade recente</h2>' +
      '<div class="admin-list">' + activityHtml + "</div>" +
      "</section>"
    );
  }

  // Esqueleto do Gantt: aparece enquanto o modulo e o Gantt carregam e se dissolve
  // no Gantt de verdade quando ele avisa que esta pronto (classe is-ready no iframe).
  function ganttSkeleton() {
    const tabs = [70, 84, 80].map(function (w) { return '<i style="width:' + w + 'px"></i>'; }).join("");
    const views = [118, 132].map(function (w) { return '<i style="width:' + w + 'px"></i>'; }).join("");
    const tools = [64, 76, 96, 120].map(function (w) { return '<i style="width:' + w + 'px"></i>'; }).join("");
    const names = [62, 48, 70, 55, 44, 66, 58, 40, 72, 50, 63, 46, 68, 52, 57, 45];
    const rows = names.map(function (n, i) {
      const start = (i * 37) % 55;
      const width = 12 + ((i * 23) % 30);
      return '<div class="gs-row' + (i % 6 === 0 ? ' gs-group' : '') + '"><i class="gs-name" style="width:' + n + '%"></i>' +
        '<span class="gs-track"><i class="gs-task" style="margin-left:' + start + '%;width:' + width + '%"></i></span></div>';
    }).join("");
    return '<div class="gantt-skeleton" aria-hidden="true">' +
      '<div class="gs-bar">' + tabs + '<span class="gs-spacer"></span>' + views + '</div>' +
      '<div class="gs-bar"><i class="gs-search"></i>' + tools + '</div>' +
      '<div class="gs-head"></div>' + rows + '</div>';
  }

  function renderModule(mod, sectionId) {
    const sections = mod.sections || [];
    const section = sections.find(function (s) { return s.id === sectionId; }) || sections[0];
    const links = sections.length > 1 || mod.id === "gantt" ? sections.map(function (s) {
      const active = s === section ? ' class="active" aria-current="page"' : "";
      return '<a href="#/' + S.esc(mod.id) + "/" + S.esc(s.id) + '"' + active + '>' + (s.icon || "") + S.esc(s.label) + "</a>";
    }).join("") : "";
    const scheduleNav = mod.id === "gantt" ?
      '<div class="w-view-bar" data-schedule-nav><nav class="w-views w-schedule-views" aria-label="Seções de Cronograma">' +
      links + "</nav></div>" : "";
    const skeleton = mod.id === "gantt" && section && section.id === "gantt" ? ganttSkeleton() : "";
    const content = '<div class="module-body">' + scheduleNav + skeleton + (section ? section.render(ctx) : "") + "</div>";
    const title = '<h1 class="admin-title">' + S.esc(mod.title) + "</h1>";
    if (mod.id === "gantt") return {
      section: section,
      html: '<header class="module-head schedule-page-head">' + title +
        '<p class="admin-sub">' + S.esc(mod.description || ganttDescription) + "</p></header>" + content
    };
    const tabs = links ? '<nav class="segmented module-tabs" aria-label="Seções de ' + S.esc(mod.title) + '">' +
      links + "</nav>" : "";

    return {
      section: section,
      html:
        '<div class="module-head">' +
        "<div>" +
        title +
        '<p class="admin-sub">' + S.esc(mod.description || "") + "</p>" +
        "</div>" +
        tabs +
        "</div>" +
        content
    };
  }

  let pageHeading = null;
  let headingObserver;
  let headerHeight = 0;

  function updateCompactTitle(bottom) {
    brandLabel.classList.toggle("is-page-title", bottom <= headerHeight);
  }

  function measureHeader() {
    const height = siteHeader.offsetHeight;
    if (headingObserver && height === headerHeight) return;
    headerHeight = height;
    headingObserver?.disconnect();
    headingObserver = new IntersectionObserver(function (entries, observer) {
      if (observer !== headingObserver) return;
      const entry = entries.findLast(item => item.target === pageHeading);
      if (entry) updateCompactTitle(entry.boundingClientRect.bottom);
    }, { rootMargin: "-" + height + "px 0px 0px" });
    if (pageHeading) {
      updateCompactTitle(pageHeading.getBoundingClientRect().bottom);
      headingObserver.observe(pageHeading);
    }
  }

  function observePageHeading() {
    const next = parseRoute().module ? adminMount.querySelector("h1.admin-title") : null;
    if (next === pageHeading) return;
    if (pageHeading) headingObserver.unobserve(pageHeading);
    pageHeading = next;
    brandPage.textContent = next?.textContent.trim() || "";
    updateCompactTitle(next ? next.getBoundingClientRect().bottom : Infinity);
    if (next) headingObserver.observe(next);
  }

  function renderModuleUnavailable(title) {
    document.title = title + " · Painel Escala";
    adminMount.innerHTML = '<header class="module-head"><h1 class="admin-title">' + S.esc(title) + '</h1></header>' +
      '<div class="project-panel"><p class="admin-sub" role="status">Não foi possível carregar este módulo.</p>' +
      '<div class="project-link-client"><button type="button" class="btn-secondary-sm" id="retryModule">' +
      'Tentar novamente</button></div></div>';
    adminMount.querySelector("#retryModule").onclick = function () { global.location.reload(); };
  }

  function renderRoute() {
    const route = parseRoute();
    const scheduleActive = route.module === "gantt";
    const mod = findModule(route.module);
    const focused = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    const restoreScheduleFocus = scheduleActive && focused?.closest(".w-schedule-views");
    const navClients = document.getElementById("navClients");
    if (navClients) navClients.classList.toggle("active", route.module === "clientes");
    const navConfig = document.getElementById("navConfig");
    const accessPage = route.module === "config" && route.section === "acessos";
    document.getElementById("navAccess").classList.toggle("active", accessPage);
    if (navConfig) navConfig.classList.toggle("active", route.module === "config" && !accessPage);
    const lockedSetting = route.module === "config" && ["dados", "acessos"].includes(route.section) && !workspace.isAdmin;
    const lockedTab = scheduleActive && ["pessoal", "gantt"].includes(route.section) && !workspace.can(route.section);
    if (route.module && (!allowed(route.module) || lockedTab || lockedSetting)) {
      document.title = "Acesso restrito · Escala";
      adminMount.innerHTML = '<h1 class="admin-title">Acesso restrito</h1>' +
        '<p class="admin-sub">Esta área não foi liberada para a sua conta.</p>' +
        '<a class="btn-secondary-sm" href="#/">Voltar ao painel</a>';
      return;
    }

    if (!route.module) {
      adminMount.innerHTML = renderHome();
      document.title = "Painel · Escala Engenharia";
      return;
    }

    if (!mod) {
      if (Object.hasOwn(scheduleModules, route.module)) {
        if (scheduleLoading && route.module === "gantt" && route.section !== "pessoal") {
          // Mesmo cabecalho e esqueleto que a pagina pronta: a troca para o Gantt real fica imperceptivel.
          adminMount.innerHTML = '<header class="module-head schedule-page-head"><h1 class="admin-title">' +
            S.esc(scheduleModules.gantt) + '</h1><p class="admin-sub">' + S.esc(ganttDescription) + '</p></header>' +
            '<div class="module-body" role="status" aria-label="Carregando cronograma">' +
            ganttSkeleton() + '</div>';
          document.title = scheduleModules.gantt + " · Painel Escala";
        } else if (scheduleLoading) adminMount.innerHTML = '<p class="admin-sub" role="status">Carregando módulo…</p>';
        else renderModuleUnavailable(scheduleModules[route.module]);
        return;
      }
      go("");
      return;
    }
    let out;
    try {
      out = mod.renderPage ? mod.renderPage(route.section) : renderModule(mod, route.section);
    } catch (error) {
      if (!Object.hasOwn(scheduleModules, mod.id)) throw error;
      console.error(error);
      renderModuleUnavailable(mod.title);
      return;
    }
    adminMount.innerHTML = out.html;
    const area = scheduleActive ? out.section?.id : route.module === "empreendimento" ? "briefing" : route.module;
    if (workspace.can(area) && !workspace.canEdit(area)) {
      adminMount.querySelector("h1")?.insertAdjacentHTML("afterend", '<span class="access-readonly">Somente leitura</span>');
    }
    if (restoreScheduleFocus) adminMount.querySelector('.w-schedule-views [aria-current="page"]')?.focus({ preventScroll: true });
    document.title = (out.title || mod.title) + " · Painel Escala";
    if (out.section && typeof out.section.bind === "function") out.section.bind(adminMount, ctx);
  }

  function render() {
    renderRoute();
    observePageHeading();
  }

  // Troca de pagina: o titulo da pagina nova aparece letra por letra.
  const reducedMotion = { get matches() { return global.EscalaMotion ? global.EscalaMotion.reduced() : false; } };
  let currentModule = parseRoute().module;

  // Uma mascara corre da esquerda para a direita revelando as letras: o titulo continua
  // sendo texto normal (sem quebrar em letras), entao a animacao fica leve e sem saltos.
  function revealText(el, delay) {
    el.animate([
      { maskPosition: "100% 0", webkitMaskPosition: "100% 0" },
      { maskPosition: "0% 0", webkitMaskPosition: "0% 0" }
    ], { duration: 420, delay: delay, easing: "cubic-bezier(0.3, 0, 0.25, 1)", fill: "backwards" });
    el.classList.add("title-reveal");
    global.setTimeout(function () { el.classList.remove("title-reveal"); }, delay + 460);
  }

  // Revela o titulo e, logo em seguida, o texto de apoio abaixo dele (quando houver).
  function revealTitle(h1) {
    if (!h1 || reducedMotion.matches || typeof h1.animate !== "function") return;
    revealText(h1, 0);
    const sub = h1.parentElement.querySelector(":scope > h1.admin-title ~ .admin-sub");
    if (sub) revealText(sub, 90);
  }

  global.addEventListener("hashchange", function () {
    const route = parseRoute();
    const previous = currentModule;
    currentModule = route.module;
    const tabsBefore = previous === route.module ? adminMount.querySelector(".module-tabs") : null;
    const selection = global.EscalaMotion.segmentPosition(tabsBefore);
    const restoreTabFocus = tabsBefore?.contains(document.activeElement);
    global.scrollTo({ top: 0, behavior: "instant" });
    render();
    if (tabsBefore) {
      const tabs = adminMount.querySelector(".module-tabs");
      global.EscalaMotion.slideSegment(tabs, selection);
      if (restoreTabFocus) tabs?.querySelector(".active")?.focus({ preventScroll: true });
    }
    global.EscalaMotion.enter(adminMount, { distance: 0 });
    if (previous !== route.module) revealTitle(adminMount.querySelector("h1.admin-title"));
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
    btnSaveNewProj.addEventListener("click", async function () {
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
      btnSaveNewProj.disabled = true;
      try {
        await S.saveProjects(list);
      } catch (error) {
        npError.textContent = error.message;
        return;
      } finally {
        btnSaveNewProj.disabled = false;
      }
      newProjectModal.hidden = true;
      copyText(S.buildClientUrl(S.findProjectByKey(chave)), "Empreendimento criado e link copiado!");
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

  measureHeader();
  new ResizeObserver(measureHeader).observe(siteHeader);
  global.EscalaPanel = { render: render };
  loadScheduleModules();
  render();
  // Dia de aniversario: abertura especial uma vez por dia neste navegador.
  if (workspace.can("equipe")) setTimeout(function () { global.EscalaAniversario?.celebrate(); }, 500);
})(window).catch(window.EscalaWorkspace.showError);
