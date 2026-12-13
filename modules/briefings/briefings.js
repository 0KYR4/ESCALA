(function (global) {
  "use strict";

  const S = global.EscalaStore;
  const workspace = global.EscalaWorkspace;
  const canEdit = () => workspace.canEdit("briefing");
  const Clients = global.EscalaClients;
  const esc = S.esc;
  const { countCriticalLoads, areaUnidadeTexto, summarizeEquipments, summaryChips } = global.EscalaEquipment;
  let searchQuery = "";
  let statusFilter = "Todos";

  function subBadges(s) {
    const v = s.voltagem || {};
    const crit = countCriticalLoads(s);
    const configurationBadge = {
      "Manter 220 V": "Tomadas e iluminação em 220 V",
      "Sim": "Tomadas 220 V · Iluminação 127 V",
      "Não": "Outra configuração"
    }[v.confirmacaoEconomica];
    return (
      (v.preferenciaCliente === "220 V" && configurationBadge
        ? '<span class="badge-soft">' + esc(configurationBadge) + '</span>'
        : "") +
      (crit ? '<span class="impact-pill">' + crit + (crit === 1 ? " carga crítica" : " cargas críticas") + "</span>" : "")
    );
  }

  function statusSelect(p) {
    if (!canEdit()) return '<span class="badge-soft">' + esc(p.status) + '</span>';
    return (
      '<select class="status-select status-' + esc(p.status) + '" data-proj-status="' + esc(p.id) + '" aria-label="Status de ' + esc(p.empreendimento) + '">' +
      ["Aguardando", "Recebido", "Aprovado"]
        .map(function (st) {
          return '<option value="' + st + '"' + (p.status === st ? " selected" : "") + ">" + st + "</option>";
        })
        .join("") +
      "</select>"
    );
  }

  function projectBriefingControls(project) {
    return statusSelect(project) +
      '<button type="button" class="btn-secondary-sm" data-copy-link="' + esc(project.id) + '">Copiar link do briefing</button>';
  }

  function deleteButton(attribute, id, label) {
    if (!canEdit()) return "";
    return '<button type="button" class="btn-link-danger briefing-delete" ' + attribute + '="' + esc(id) + '"' +
      ' aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg></button>';
  }

  function bindProjectControls(container, ctx) {
    if (!canEdit()) {
      container.querySelectorAll("[data-copy-link], .admin-open-link, [data-link-sub], #btnOpenNewProj, #importJsonInput, .orphan-hint").forEach(
        el => (el.closest(".file-btn-wrap") || el).remove());
    }
    if (!canEdit() || !workspace.can("clientes")) {
      container.querySelectorAll("[data-create-from], [data-link-client]").forEach(el => el.remove());
    }
    container.querySelectorAll("[data-proj-status]").forEach(function (select) {
      select.addEventListener("change", async function () {
        const projects = S.getProjects();
        const project = projects.find(function (item) { return item.id === select.dataset.projStatus; });
        if (!project) return;
        project.status = select.value;
        project.updatedAt = new Date().toISOString();
        try { await S.saveProjects(projects); } catch { ctx.render(); return; }
        select.className = "status-select status-" + select.value;
        ctx.toast("Status atualizado para " + select.value);
        ctx.render();
      });
    });
    container.querySelectorAll("[data-copy-link]").forEach(function (button) {
      button.addEventListener("click", function () {
        const project = S.getProjects().find(function (item) { return item.id === button.dataset.copyLink; });
        if (project) ctx.copyText(S.buildClientUrl(project), "Link do cliente copiado!");
      });
    });
  }

  function renderObraRow(p, sub, client) {
    return (
      '<div class="admin-row">' +
      '<div class="admin-row-main">' +
      '<div class="admin-row-title">' +
      '<span class="key-pill">' + esc(p.chave) + "</span>" +
      '<a class="admin-row-name project-name-link" href="#/empreendimento/' + esc(encodeURIComponent(p.id)) + '">' + esc(p.empreendimento) + "</a>" +
      (sub ? subBadges(sub) : "") +
      "</div>" +
      '<div class="admin-row-meta">' +
      (p.proprietario && (!client || p.proprietario !== client.nome) ? "<span>" + esc(p.proprietario) + "</span>" : "") +
      (client ? "<span>Cliente: " + esc(client.nome) + "</span>" : "") +
      (p.cidadeUf ? "<span>" + esc(p.cidadeUf) + "</span>" : "") +
      (p.responsavel ? "<span>Resp.: " + esc(p.responsavel) + "</span>" : "") +
      (sub ? "<span>Briefing em " + esc(S.formatDate(sub.geradoEm)) + "</span>" : "") +
      (p.obs ? "<span>Obs.: " + esc(p.obs) + "</span>" : "") +
      "</div>" +
      "</div>" +
      '<div class="admin-row-actions">' +
      statusSelect(p) +
      (sub
        ? '<button type="button" class="btn-secondary-sm is-strong" data-view-sub="' + esc(sub.id) + '">Ver briefing</button>'
        : '<button type="button" class="btn-secondary-sm" data-copy-link="' + esc(p.id) + '">Copiar link</button>') +
      '<a class="btn-secondary-sm admin-open-link" href="' + esc(S.buildClientUrl(p)) + '" target="_blank" rel="noopener" aria-label="Abrir formulário do briefing em nova aba">Abrir <span aria-hidden="true">↗</span></a>' +
      deleteButton("data-del-proj", p.id, "Excluir obra") +
      "</div>" +
      "</div>"
    );
  }

  function renderOrphanRow(s, projects) {
    const o = s.obra || {};
    const options = projects
      .map(function (p) {
        return '<option value="' + esc(p.id) + '">' + esc(p.chave + " · " + p.empreendimento) + "</option>";
      })
      .join("");
    return (
      '<div class="admin-row">' +
      '<div class="admin-row-main">' +
      '<div class="admin-row-title">' +
      (S.briefingKey(s) || s.acesso?.chaveInformada ? '<span class="key-pill is-muted">' + esc(S.briefingKey(s) || s.acesso.chaveInformada) + "</span>" : "") +
      '<span class="admin-row-name">' + esc(o.empreendimento || "Empreendimento sem nome") + "</span>" +
      subBadges(s) +
      "</div>" +
      '<div class="admin-row-meta">' +
      "<span>" + esc(o.proprietario || "Construtora não informada") + "</span>" +
      (o.cidadeUf ? "<span>" + esc(o.cidadeUf) + "</span>" : "") +
      "<span>Recebido em " + esc(S.formatDate(s.geradoEm)) + "</span>" +
      "</div>" +
      "</div>" +
      '<div class="admin-row-actions">' +
      '<button type="button" class="btn-secondary-sm is-strong" data-view-sub="' + esc(s.id) + '">Ver briefing</button>' +
      '<button type="button" class="btn-secondary-sm" data-create-from="' + esc(s.id) + '">Cadastrar obra</button>' +
      (options
        ? '<select class="status-select link-select" data-link-sub="' + esc(s.id) + '" aria-label="Vincular a uma obra">' +
          '<option value="">Vincular a…</option>' + options + "</select>"
        : "") +
      deleteButton("data-del-sub", s.id, "Excluir briefing") +
      "</div>" +
      "</div>"
    );
  }

  function renderObras() {
    const projects = S.getProjects();
    const subs = S.getSubmissions();
    const clients = new Map(S.getClients().map(function (client) { return [client.id, client]; }));
    const byKey = S.latestBriefingsByKey(subs);
    const knownKeys = {};
    projects.forEach(function (p) { knownKeys[String(p.chave || "").toUpperCase()] = true; });
    const q = searchQuery.trim().toLowerCase();

    const filtered = projects.filter(function (p) {
      const matchStatus = statusFilter === "Todos" || p.status === statusFilter;
      const client = clients.get(p.clientId);
      const hay = [p.chave, p.proprietario, p.empreendimento, p.cidadeUf, p.responsavel, client && client.nome].join(" ").toLowerCase();
      return matchStatus && (!q || hay.indexOf(q) !== -1);
    });

    const orphans = subs.filter(function (s) {
      if (knownKeys[S.briefingKey(s)]) return false;
      if (statusFilter !== "Todos" && statusFilter !== "Recebido") return false;
      const o = s.obra || {};
      const hay = [S.briefingKey(s), o.proprietario, o.empreendimento, o.cidadeUf].join(" ").toLowerCase();
      return !q || hay.indexOf(q) !== -1;
    });

    const orphanHtml = orphans.length
      ? '<div class="orphan-block">' +
        '<h2 class="section-label">Sem obra vinculada <span class="filter-count">' + orphans.length + "</span></h2>" +
        '<p class="orphan-hint">Vincule a ficha a uma obra existente ou cadastre a obra escolhendo um cliente.</p>' +
        '<div class="admin-list">' + orphans.map(function (s) { return renderOrphanRow(s, projects); }).join("") + "</div>" +
        "</div>"
      : "";

    const rowsHtml = filtered.length
      ? filtered.map(function (p) { return renderObraRow(p, byKey.get(String(p.chave || "").trim().toUpperCase()), clients.get(p.clientId)); }).join("")
      : '<div class="admin-empty">Nenhuma obra encontrada com este filtro.</div>';

    return (
      '<div class="admin-toolbar">' +
      '<input type="search" class="input admin-search" id="projSearch" placeholder="Buscar obra, chave ou cliente..." value="' + esc(searchQuery) + '" />' +
      '<div class="segmented admin-filter" role="group" aria-label="Filtrar por status">' +
      ["Todos", "Aguardando", "Recebido", "Aprovado"]
        .map(function (st) {
          const n = st === "Todos" ? projects.length : projects.filter(function (p) { return p.status === st; }).length;
          const selected = statusFilter === st;
          return '<button type="button" class="' + (selected ? "active" : "") + '" aria-pressed="' + selected +
            '" data-status-filter="' + st + '">' + st + ' <span class="filter-count">' + n + "</span></button>";
        })
        .join("") +
      "</div>" +
      '<div class="toolbar-actions">' +
      '<label class="btn-secondary btn-compact file-btn-wrap">Importar .JSON<input type="file" id="importJsonInput" accept=".json,application/json" /></label>' +
      '<button type="button" class="btn-secondary btn-compact" id="refreshBriefings">Atualizar</button>' +
      '<button type="button" class="btn-primary btn-compact" id="btnOpenNewProj">+ Nova obra</button>' +
      "</div>" +
      "</div>" +
      orphanHtml +
      (orphanHtml ? '<h2 class="section-label">Obras</h2>' : "") +
      '<div class="admin-list">' + rowsHtml + "</div>"
    );
  }

  function openSubmissionDetail(sub, ctx) {
    const o = sub.obra || {};
    const v = sub.voltagem || {};
    const c = sub.areaComum || {};
    const detailModal = document.getElementById("detailModal");
    const detailKicker = document.getElementById("detailKicker");
    const detailTitle = document.getElementById("detailTitle");
    const detailBody = document.getElementById("detailBody");
    const detailActions = document.getElementById("detailActions");
    if (!detailModal || !detailBody) return;

    if (detailKicker) detailKicker.textContent = (sub.acesso && sub.acesso.chave ? sub.acesso.chave + " · " : "") + S.formatDate(sub.geradoEm);
    if (detailTitle) detailTitle.textContent = o.empreendimento || "Detalhes do Briefing";
    const project = S.findProjectByKey(S.briefingKey(sub));
    detailActions.hidden = !project;
    detailActions.innerHTML = project ? projectBriefingControls(project) : "";
    bindProjectControls(detailActions, ctx);

    function fileLink(file) {
      if (!file.fileId) return esc(file.name) + " (somente referência)";
      return '<a download href="/api/attachments/' + esc(encodeURIComponent(file.fileId)) + '">' + esc(file.name) + '</a>';
    }

    const unitBlocks = (sub.unidades || [])
      .map(function (u) {
        const chips = equipChips(u.equipments);
        return (
          '<div style="margin-bottom:14px">' +
          '<div class="summary-v" style="font-weight:600;margin-bottom:6px">' +
          esc((u.name || "Tipo") + " · " + (u.kind || "Apartamento") + " · " + (u.qty || "0") + " unid. · " + areaUnidadeTexto(u)) +
          "</div>" + chips +
          "</div>"
        );
      })
      .join("");

    function equipChips(map) {
      return summaryChips(summarizeEquipments(null, map));
    }
    const commonChips = equipChips(c.equipments);
    const anexos = Array.isArray(c.anexosLista) ? c.anexosLista : [];
    function areaBlock(title, chips) {
      return (
        '<div style="margin-top:12px"><div class="summary-v" style="font-weight:600;margin-bottom:6px">' + esc(title) + "</div>" +
        chips +
        "</div>"
      );
    }
    const areaBlocks = anexos.length
      ? areaBlock(String(c.nome || "").trim() || "Áreas comuns", commonChips) +
        anexos
          .map(function (a, i) {
            return areaBlock(String(a.nome || "").trim() || "Anexo " + (i + 1), equipChips(a.equipments));
          })
          .join("")
      : '<div style="margin-top:10px">' + commonChips + "</div>";

    detailBody.innerHTML =
      '<div class="summary-block" style="padding-top:0;border-top:0">' +
      '<h3 class="summary-title" style="margin-bottom:10px">01 · Obra e Localização</h3>' +
      '<div class="summary-grid">' +
      '<div class="summary-item"><span class="summary-k">Construtora</span><span class="summary-v">' + esc(o.proprietario || "—") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Tipo de construção</span><span class="summary-v">' + esc(S.normalizaTipo(o.tipoConstrucao) || "—") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Padrão / Resp.</span><span class="summary-v">' + esc([o.padrao, o.responsavel].filter(Boolean).join(" · ") || "—") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Contato / E-mail</span><span class="summary-v">' + esc([o.responsavelTelefone, o.responsavelEmail].filter(Boolean).join(" · ") || "—") + "</span></div>" +
      '<div class="summary-item"><span class="summary-k">Cidade / CEP</span><span class="summary-v">' + esc([o.cidadeUf, o.cep].filter(Boolean).join(" · ") || "—") + "</span></div>" +
      S.porteResumo(o)
        .map(function (r) {
          return '<div class="summary-item"><span class="summary-k">' + esc(r[0]) + '</span><span class="summary-v">' + esc(r[1]) + "</span></div>";
        })
        .join("") +
      '<div class="summary-item"><span class="summary-k">Faseado</span><span class="summary-v">' + esc(o.faseado || "Não") + "</span></div>" +
      '<div class="summary-item full"><span class="summary-k">Endereço / KMZ</span><span class="summary-v">' + esc(o.endereco || "—") + " · KMZ: " + (o.kmz ? fileLink(o.kmz) : "Não anexado") + "</span></div>" +
      '<div class="summary-item full"><span class="summary-k">Arquitetura</span><span class="summary-v">' +
      (Array.isArray(o.arquitetura) && o.arquitetura.length ? o.arquitetura.map(fileLink).join(", ") : "Nenhum arquivo anexado") +
      "</span></div>" +
      "</div>" +
      "</div>" +
      '<div class="summary-block">' +
      '<h3 class="summary-title" style="margin-bottom:10px">02 · Tensão e Diretriz</h3>' +
      '<div class="summary-grid">' +
      '<div class="summary-item"><span class="summary-k">Cidade / Preferência</span><span class="summary-v">' + esc((v.cidadeTensao || "—") + (v.concessionaria ? " (" + v.concessionaria + ")" : "") + " · " + (v.preferenciaCliente || "—")) + "</span></div>" +
      (v.preferenciaCliente === "220 V"
        ? '<div class="summary-item"><span class="summary-k">Configuração escolhida</span><span class="summary-v">' + esc(S.configuracaoTensaoResumo(v)) + "</span></div>"
        : "") +
      "</div>" +
      "</div>" +
      '<div class="summary-block">' +
      '<h3 class="summary-title" style="margin-bottom:10px">03 · Unidades</h3>' +
      unitBlocks +
      "</div>" +
      '<div class="summary-block">' +
      '<h3 class="summary-title" style="margin-bottom:10px">04 · Área Comum e Sistemas</h3>' +
      '<div class="summary-grid">' +
      S.areaComumResumo(o, c)
        .map(function (r) {
          return '<div class="summary-item"><span class="summary-k">' + esc(r[0]) + '</span><span class="summary-v">' + esc(r[1]) + "</span></div>";
        })
        .join("") +
      "</div>" +
      areaBlocks +
      (sub.observacoesFinais ? '<div class="disclosure" style="margin-top:14px"><strong>Observações finais:</strong> ' + esc(sub.observacoesFinais) + "</div>" : "") +
      '<div class="export-actions">' +
      '<button type="button" class="btn-primary" id="btnDetailPrint">Imprimir / PDF</button>' +
      '<button type="button" class="btn-secondary" id="btnDetailJson">Baixar JSON</button>' +
      "</div>" +
      "</div>";

    detailModal.hidden = false;
    detailBody.parentElement.scrollTop = 0;

    const btnDetailPrint = document.getElementById("btnDetailPrint");
    if (btnDetailPrint) btnDetailPrint.addEventListener("click", function () { global.print(); });

    const btnDetailJson = document.getElementById("btnDetailJson");
    if (btnDetailJson) {
      btnDetailJson.addEventListener("click", function () {
        location.href = "/api/briefings/" + encodeURIComponent(sub.id) + "/json";
      });
    }
  }

  function bindObras(mount, ctx) {
    mount.querySelector("#refreshBriefings")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await global.EscalaWorkspace.load();
        ctx.render();
      } catch (error) {
        button.disabled = false;
        ctx.toast(error.message);
      }
    });

    const btnOpenNewProj = document.getElementById("btnOpenNewProj");
    if (btnOpenNewProj) {
      btnOpenNewProj.addEventListener("click", function () {
        ctx.openNewProjectModal();
      });
    }

    const projSearch = document.getElementById("projSearch");
    if (projSearch) {
      projSearch.addEventListener("input", function () {
        searchQuery = projSearch.value;
        ctx.render();
        const el = document.getElementById("projSearch");
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }

    mount.querySelectorAll("[data-status-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (statusFilter === btn.dataset.statusFilter) return;
        const motion = global.EscalaMotion;
        const previous = motion.segmentPosition(btn.parentElement);
        const restoreFocus = document.activeElement === btn;
        statusFilter = btn.dataset.statusFilter;
        ctx.render();
        const current = mount.querySelector("[data-status-filter].active");
        motion.slideSegment(current?.parentElement, previous);
        if (restoreFocus) current?.focus({ preventScroll: true });
      });
    });

    bindProjectControls(mount, ctx);

    mount.querySelectorAll("[data-del-proj]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const accepted = await global.EscalaDialogs.confirm(
          "Excluir obra?",
          "A obra será removida do cadastro. Se houver briefing, ele ficará em Sem obra vinculada.",
          "Excluir obra"
        );
        if (!accepted) return;
        try { await S.saveProjects(S.getProjects().filter(function (p) { return p.id !== btn.dataset.delProj; })); } catch { return; }
        ctx.render();
      });
    });

    mount.querySelectorAll("[data-view-sub]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const sub = S.getSubmissions().find(function (s) { return s.id === btn.dataset.viewSub; });
        if (sub) openSubmissionDetail(sub, ctx);
      });
    });

    mount.querySelectorAll("[data-del-sub]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const accepted = await global.EscalaDialogs.confirm(
          "Excluir briefing?",
          "A ficha e seus arquivos serão removidos do servidor para toda a equipe.",
          "Excluir briefing"
        );
        if (!accepted) return;
        try { await S.saveSubmissions(S.getSubmissions().filter(function (s) { return s.id !== btn.dataset.delSub; })); } catch { return; }
        ctx.render();
      });
    });

    mount.querySelectorAll("[data-link-sub]").forEach(function (sel) {
      sel.addEventListener("change", async function () {
        if (!sel.value) return;
        const proj = S.getProjects().find(function (p) { return p.id === sel.value; });
        if (!proj) return;
        try { await S.linkBriefing(sel.dataset.linkSub, proj.id); } catch { ctx.render(); return; }
        ctx.toast("Briefing vinculado a " + proj.chave + ".");
        ctx.render();
      });
    });

    mount.querySelectorAll("[data-create-from]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const sub = S.getSubmissions().find(function (s) { return s.id === btn.dataset.createFrom; });
        if (sub) Clients.openDialog(ctx, { submission: sub });
      });
    });

    mount.querySelectorAll("[data-link-client]").forEach(function (button) {
      button.addEventListener("click", function () {
        const project = S.getProjects().find(function (p) { return p.id === button.dataset.linkClient; });
        if (!project) return;
        const briefings = S.latestBriefingsByKey(S.getSubmissions());
        Clients.openDialog(ctx, {
          project: project,
          sourceBriefing: briefings.get(String(project.chave || "").trim().toUpperCase())
        });
      });
    });

    const importJsonInput = document.getElementById("importJsonInput");
    if (importJsonInput) {
      importJsonInput.addEventListener("change", async function () {
        const file = importJsonInput.files[0];
        if (!file) return;
        importJsonInput.disabled = true;
        try {
          const parsed = JSON.parse(await file.text());
          await global.EscalaWorkspace.flush();
          const result = await escalaRequest("import", "POST", parsed);
          await global.EscalaWorkspace.load();
          ctx.render();
          ctx.toast(result.duplicate ? "Esta ficha já foi importada." : "Briefing importado com sucesso!");
        } catch (error) {
          ctx.toast(error instanceof SyntaxError ? "Arquivo JSON inválido." : error.message);
        } finally {
          importJsonInput.value = "";
          importJsonInput.disabled = false;
        }
      });
    }
  }

  function renderProjectPage(encodedId) {
    const project = S.getProjects().find(function (item) { return encodeURIComponent(item.id) === encodedId; });
    if (!project) {
      return {
        title: "Empreendimento",
        html: '<h1 class="admin-title">Empreendimento não encontrado</h1><p class="admin-sub"><a href="#/briefing">Voltar para Obras</a></p>'
      };
    }

    const client = S.findClient(project.clientId);
    const key = String(project.chave || "").trim().toUpperCase();
    const briefings = key ? S.getSubmissions().filter(function (briefing) {
      return S.briefingKey(briefing) === key;
    }).sort(function (a, b) {
      return String(b.geradoEm || "").localeCompare(String(a.geradoEm || ""));
    }) : [];
    const latestWork = briefings[0] && briefings[0].obra || {};
    const fields = [
      ["Construtora ou proprietário", project.proprietario || latestWork.proprietario],
      ["Tipo de construção", latestWork.tipoConstrucao],
      ["Cidade / Estado", project.cidadeUf || latestWork.cidadeUf],
      ["Endereço", latestWork.endereco],
      ["Responsável Escala", project.responsavel],
      ["Observação interna", project.obs]
    ];
    const workFields = fields.filter(function (field) { return field[1]; }).map(function (field) {
      return '<div><dt>' + esc(field[0]) + '</dt><dd>' + esc(field[1]) + '</dd></div>';
    }).join("");
    const contact = client ? [client.contato, client.email, client.telefone].filter(Boolean) : [];
    const history = briefings.map(function (briefing, index) {
      return '<li class="project-briefing"><div><strong>' + (index === 0 ? "Ficha mais recente" : "Ficha anterior") + "</strong>" +
        '<div class="admin-row-meta"><span>' + esc(S.formatDate(briefing.geradoEm)) + "</span>" + subBadges(briefing) + '</div></div>' +
        '<button type="button" class="btn-secondary-sm is-strong" data-view-sub="' + esc(briefing.id) + '">Ver ficha</button></li>';
    }).join("");

    return {
      title: project.empreendimento,
      section: { bind: bindObras },
      html:
        '<header class="module-head project-head"><div><span class="key-pill">' + esc(project.chave) + '</span>' +
        '<h1 class="admin-title">' + esc(project.empreendimento) + '</h1></div></header>' +
        '<div class="project-overview"><section class="project-panel"><h2 class="summary-title">Dados da obra</h2>' +
        (workFields ? '<dl class="project-fields">' + workFields + '</dl>' : '<p class="admin-sub">Dados da obra ainda não informados.</p>') +
        '</section><section class="project-panel"><h2 class="summary-title">Cliente</h2>' +
        (!workspace.can("clientes") ? '<p class="admin-sub">Acesso restrito ao cadastro de clientes.</p>' :
        client ? '<p class="project-client-name">' + esc(client.nome) + '</p>' : '<p class="admin-sub">Nenhum cliente vinculado.</p>') +
        contact.map(function (value) { return '<p class="admin-sub">' + esc(value) + '</p>'; }).join("") +
        '<button type="button" class="btn-secondary-sm project-link-client" data-link-client="' + esc(project.id) + '">' +
        (client ? "Alterar cliente" : "Vincular cliente") + '</button></section></div>' +
        '<section class="project-panel project-history"><h2 class="summary-title">Fichas recebidas</h2>' +
        (history
          ? '<ul class="project-briefings">' + history + '</ul>'
          : '<p class="admin-sub">Nenhuma ficha recebida para esta obra.</p><div class="admin-row-actions project-link-client">' +
            projectBriefingControls(project) + '</div>') +
        "</section>"
    };
  }

  function stat() {
    const projects = S.getProjects();
    const waiting = projects.filter(function (p) { return p.status === "Aguardando"; }).length;
    const received = projects.filter(function (p) { return p.status === "Recebido"; }).length;
    return {
      value: projects.length,
      label: projects.length === 1 ? "obra cadastrada" : "obras cadastradas",
      detail: waiting + " aguardando cliente · " + received + " para revisar"
    };
  }

  function activity() {
    const items = [];
    S.getSubmissions().forEach(function (s) {
      items.push({
        at: s.geradoEm,
        text: "Briefing recebido · " + ((s.obra && s.obra.empreendimento) || "Sem nome"),
        route: "briefing"
      });
    });
    S.getProjects().forEach(function (p) {
      items.push({
        at: p.updatedAt,
        text: "Obra " + p.chave + " · " + p.empreendimento + " · " + p.status,
        route: "briefing"
      });
    });
    return items;
  }

  global.EscalaModules = global.EscalaModules || [];
  global.EscalaModules.push({
    id: "empreendimento",
    title: "Empreendimento",
    system: true,
    renderPage: renderProjectPage
  });
  global.EscalaModules.push({
    id: "briefing",
    order: 10,
    title: "Briefing Elétrico",
    kicker: "Obras",
    description: "Chaves das obras, links para o cliente e fichas recebidas.",
    stat: stat,
    activity: activity,
    sections: [{ id: "obras", label: "Obras", render: renderObras, bind: bindObras }]
  });
})(window);
