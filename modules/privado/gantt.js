(function (global) {
  "use strict";

  const S = global.EscalaStore;
  const esc = S.esc;
  const GANTT_KEY = "escala_gantt_v1";
  const DEMO_GANTT = [
    {
      id: "g_1",
      group: "Edifício Jorge Tibiriçá",
      title: "Anteprojeto Elétrico",
      owner: "Adriano",
      start: "2026-12-01",
      end: "2026-12-10",
      progress: 100,
      status: "Concluído"
    },
    {
      id: "g_2",
      group: "Edifício Jorge Tibiriçá",
      title: "Pré-Executivo",
      owner: "Pedro",
      start: "2026-12-08",
      end: "2026-12-18",
      progress: 60,
      status: "Em andamento"
    },
    {
      id: "g_3",
      group: "Edifício Jorge Tibiriçá",
      title: "Executivo",
      owner: "Caique",
      start: "2026-12-17",
      end: "2026-12-30",
      progress: 15,
      status: "Em andamento"
    },
    {
      id: "g_4",
      group: "Rotina Pessoal",
      title: "Portal de Briefing + Automações",
      owner: "Adriano",
      start: "2026-12-04",
      end: "2026-12-22",
      progress: 45,
      status: "Em andamento"
    }
  ];

  function getItems() { return S.loadList(GANTT_KEY, DEMO_GANTT); }
  function saveItems(list) { S.saveList(GANTT_KEY, list); }
  let filterText = "";
  let filterGroup = "Todos";
  let showAddForm = false;
  const expandedTasks = new Set();

  function subtasksOf(item) {
    return Array.isArray(item.subtasks) ? item.subtasks : [];
  }

  function renderTaskPanel(item, progress, panelId, expanded) {
    const subtasks = subtasksOf(item);
    const completed = subtasks.filter(function (task) { return task.done; }).length;
    const facts = [
      ["Obra / Grupo", item.group || "Geral"], ["Responsável", item.owner || "Não informado"],
      ["Início", formatShortDate(item.start, true)], ["Fim", formatShortDate(item.end, true)],
      ["Status", item.status || "Pendente"], ["Progresso", progress + "%"]
    ];
    return '<section class="gantt-task-panel" id="' + panelId + '" aria-label="Detalhes de ' + esc(item.title) + '"' +
      (expanded ? "" : " hidden") + '><dl class="gantt-task-facts">' +
      facts.map(function ([label, value]) {
        return '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>';
      }).join("") + '</dl>' +
      '<div class="gantt-task-notes"><h3>Observações e pendências</h3><p>' + esc(item.notes || "Nenhuma observação registrada.") + '</p></div>' +
      '<div class="gantt-subtasks"><h3>Subtarefas' +
      (subtasks.length ? ' <span>' + completed + ' de ' + subtasks.length + ' concluídas</span>' : '') + '</h3>' +
      (subtasks.length ? '<ul>' + subtasks.map(function (task) {
        return '<li><span>' + esc(task.title) + '</span><span class="badge-soft">' + (task.done ? 'Concluída' : 'Pendente') + '</span></li>';
      }).join("") + '</ul>' : '<p>Nenhuma subtarefa cadastrada.</p>') +
      '</div><button type="button" class="btn-secondary-sm" data-g-detail="' + esc(item.id) + '">Editar atividade</button></section>';
  }

  function openTaskDetails(item, ctx) {
    const dialog = document.createElement("dialog");
    dialog.className = "modal-sheet client-dialog gantt-detail";
    dialog.setAttribute("aria-labelledby", "ganttDetailTitle");
    dialog.innerHTML =
      '<form><div class="modal-head"><h2 class="modal-title" id="ganttDetailTitle">Detalhes da atividade</h2>' +
      '<button type="button" class="btn-secondary-sm" data-g-close aria-label="Fechar">✕</button></div>' +
      '<div class="field-grid">' +
      '<div class="field field-full"><label for="gdTitle">Atividade</label><input class="input" id="gdTitle" name="title" required></div>' +
      '<div class="field"><label for="gdGroup">Obra / Grupo</label><input class="input" id="gdGroup" name="group"></div>' +
      '<div class="field"><label for="gdOwner">Responsável</label><input class="input" id="gdOwner" name="owner"></div>' +
      '<div class="field"><label for="gdStart">Início</label><input class="input" type="date" id="gdStart" name="start" required></div>' +
      '<div class="field"><label for="gdEnd">Fim</label><input class="input" type="date" id="gdEnd" name="end" required></div>' +
      '<div class="field"><label for="gdProgress">Progresso (%)</label><input class="input" type="number" id="gdProgress" name="progress" min="0" max="100" step="1" required></div>' +
      '<div class="field field-full"><label for="gdNotes">Observações e pendências</label><textarea class="textarea" id="gdNotes" name="notes"></textarea></div>' +
      '</div>' +
      '<fieldset class="client-fields gantt-detail-subtasks"><legend>Subtarefas</legend><ul></ul>' +
      '<button type="button" class="btn-secondary-sm" data-g-add-subtask>+ Adicionar subtarefa</button></fieldset>' +
      '<div class="field-error" role="alert" hidden></div>' +
      '<div class="modal-actions"><button type="button" class="btn-secondary" data-g-close>Cancelar</button>' +
      '<button type="submit" class="btn-primary">Salvar atividade</button></div></form>';

    const form = dialog.querySelector("form");
    const list = dialog.querySelector(".gantt-detail-subtasks ul");
    const error = dialog.querySelector('[role="alert"]');
    ["title", "group", "owner", "start", "end", "progress", "notes"].forEach(function (key) {
      form.elements[key].value = item[key] ?? (key === "progress" ? 0 : "");
    });

    function addSubtask(task) {
      const row = document.createElement("li");
      row.innerHTML = '<input type="checkbox" aria-label="Subtarefa concluída">' +
        '<input type="text" class="input" aria-label="Nome da subtarefa" placeholder="Descreva a subtarefa" required>' +
        '<button type="button" class="btn-link-danger" aria-label="Remover subtarefa">✕</button>';
      const [done, title] = row.querySelectorAll("input");
      done.checked = Boolean(task.done);
      title.value = task.title || "";
      row.querySelector("button").addEventListener("click", function () {
        row.remove();
        dialog.querySelector("[data-g-add-subtask]").focus();
      });
      list.appendChild(row);
      return title;
    }

    subtasksOf(item).forEach(addSubtask);
    dialog.querySelector("[data-g-add-subtask]").addEventListener("click", function () {
      addSubtask({}).focus();
    });
    dialog.querySelectorAll("[data-g-close]").forEach(function (button) {
      button.addEventListener("click", function () { dialog.close(); });
    });
    dialog.addEventListener("close", function () { dialog.remove(); }, { once: true });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      error.hidden = true;
      const values = Object.fromEntries(new FormData(form));
      const title = values.title.trim();
      if (!title || values.end < values.start) {
        error.textContent = title ? "A data final deve ser igual ou posterior à inicial." : "Informe o nome da atividade.";
        error.hidden = false;
        form.elements[title ? "end" : "title"].focus();
        return;
      }
      const items = getItems();
      const current = items.find(function (entry) { return entry.id === item.id; });
      if (!current) {
        error.textContent = "Esta atividade já foi removida do cronograma.";
        error.hidden = false;
        return;
      }
      const progress = Number(values.progress);
      const status = progress === Number(item.progress || 0) ? current.status
        : progress === 100 ? "Concluído" : progress > 0 ? "Em andamento" : "Pendente";
      const subtasks = Array.from(list.children, function (row) {
        const [done, title] = row.querySelectorAll("input");
        return { title: title.value.trim(), done: done.checked };
      }).filter(function (task) { return task.title; });
      Object.assign(current, values, {
        title: title, group: values.group.trim() || "Geral", owner: values.owner.trim(),
        notes: values.notes.trim(), progress: progress, status: status, subtasks: subtasks
      });
      saveItems(items);
      dialog.close();
      ctx.render();
      const trigger = Array.from(document.querySelectorAll("[data-g-detail]")).find(function (button) {
        return button.dataset.gDetail === item.id;
      });
      if (trigger) trigger.focus({ preventScroll: true });
      ctx.toast("Atividade atualizada.");
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    form.elements.title.focus();
  }

  function parseDay(str) {
    const parts = String(str || "").split("-");
    if (parts.length !== 3) return NaN;
    return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function formatShortDate(str, includeYear) {
    const parts = String(str || "").split("-");
    if (parts.length !== 3) return str || "—";
    return parts[2] + "/" + parts[1] + (includeYear ? "/" + parts[0] : "");
  }

  function render() {
    const items = getItems();
    const groups = ["Todos"];
    items.forEach(function (it) {
      if (it.group && groups.indexOf(it.group) === -1) groups.push(it.group);
    });

    const q = filterText.trim().toLowerCase();
    const visible = items.filter(function (it) {
      const matchGroup = filterGroup === "Todos" || it.group === filterGroup;
      const hay = [it.group, it.title, it.owner, it.status].join(" ").toLowerCase();
      return matchGroup && (!q || hay.indexOf(q) !== -1);
    });

    let minTs = Infinity;
    let maxTs = -Infinity;
    visible.forEach(function (it) {
      const s = parseDay(it.start);
      const e = parseDay(it.end);
      if (!isNaN(s) && s < minTs) minTs = s;
      if (!isNaN(e) && e > maxTs) maxTs = e;
    });
    if (!isFinite(minTs) || !isFinite(maxTs) || maxTs <= minTs) {
      const now = new Date();
      minTs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
      maxTs = minTs + 30 * 86400000;
    }
    const span = Math.max(86400000, maxTs - minTs);
    const todayTs = Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const todayPct = ((todayTs - minTs) / span) * 100;

    const addBox = showAddForm
      ? '<div class="disclosure" style="margin-bottom:18px">' +
        '<div class="field-grid">' +
        '<div class="field"><label for="gGroup">Obra / Grupo</label><input id="gGroup" class="input" type="text" placeholder="Ex.: Edifício Jorge Tibiriçá" /></div>' +
        '<div class="field"><label for="gOwner">Responsável</label><input id="gOwner" class="input" type="text" placeholder="Ex.: Adriano" /></div>' +
        '<div class="field field-full"><label for="gTitle">Atividade / Etapa</label><input id="gTitle" class="input" type="text" placeholder="Ex.: Revisão de Entrada de Energia" /></div>' +
        '<div class="field"><label for="gStart">Início</label><input id="gStart" class="input" type="date" /></div>' +
        '<div class="field"><label for="gEnd">Fim</label><input id="gEnd" class="input" type="date" /></div>' +
        "</div>" +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '<button type="button" class="btn-secondary-sm" id="btnCancelGantt">Cancelar</button>' +
        '<button type="button" class="btn-primary" id="btnSaveGantt" style="min-height:40px;padding:8px 18px;font-size:13px">Salvar tarefa</button>' +
        "</div>" +
        "</div>"
      : "";

    const rows = visible.length
      ? visible
          .map(function (it) {
            const s = parseDay(it.start);
            const e = parseDay(it.end);
            const leftPct = !isNaN(s) ? Math.max(0, Math.min(96, ((s - minTs) / span) * 100)) : 0;
            const rawWidth = !isNaN(s) && !isNaN(e) ? ((Math.max(e, s + 86400000) - s) / span) * 100 : 20;
            const widthPct = Math.max(4, Math.min(100 - leftPct, rawWidth));
            const pct = Math.max(0, Math.min(100, Number(it.progress || 0)));
            const barClass = it.status === "Concluído" ? "done" : it.status === "Pendente" ? "pending" : "active";
            const expanded = expandedTasks.has(it.id);
            const panelId = "gantt-task-" + esc(encodeURIComponent(it.id));
            const toggleAttrs = ' data-g-toggle="' + esc(it.id) + '" aria-controls="' + panelId + '" aria-expanded="' + expanded + '"';

            return (
              '<div class="gantt-row">' +
              '<div class="gantt-meta">' +
              '<button type="button" class="gantt-title gantt-task-toggle"' + toggleAttrs +
              '><span class="gantt-chevron" aria-hidden="true"></span><span>' + esc(it.title) + "</span></button>" +
              '<div class="gantt-sub">' + esc(it.group || "Geral") + " · " + esc(it.owner || "—") + " · " + esc(formatShortDate(it.start)) + " → " + esc(formatShortDate(it.end)) + "</div>" +
              "</div>" +
              '<div class="gantt-track">' +
              (todayPct >= 0 && todayPct <= 100 ? '<div class="gantt-today" style="left:' + todayPct.toFixed(2) + '%"></div>' : "") +
              '<button type="button" class="gantt-bar ' + barClass + '"' + toggleAttrs +
              ' aria-label="Detalhes de ' + esc(it.title) + ', progresso ' + pct + '%" style="left:' + leftPct.toFixed(2) + "%;width:" + widthPct.toFixed(2) + '%">' +
              '<span class="gantt-bar-fill" style="width:' + pct + '%"></span>' +
              '<span class="gantt-bar-label">' + pct + "%</span>" +
              "</button>" +
              "</div>" +
              '<div class="gantt-actions">' +
              '<select class="status-select status-' + (it.status === "Concluído" ? "Aprovado" : it.status === "Pendente" ? "Aguardando" : "Recebido") + '" data-g-status="' + esc(it.id) + '">' +
              ["Pendente", "Em andamento", "Concluído"]
                .map(function (st) {
                  return '<option value="' + st + '"' + (it.status === st ? " selected" : "") + ">" + st + "</option>";
                })
                .join("") +
              "</select>" +
              '<button type="button" class="btn-link-danger" data-g-del="' + esc(it.id) + '" aria-label="Excluir atividade">✕</button>' +
              "</div>" +
              renderTaskPanel(it, pct, panelId, expanded) +
              "</div>"
            );
          })
          .join("")
      : '<div class="admin-empty">Nenhuma atividade cadastrada neste filtro.</div>';

    return (
      '<div class="admin-toolbar">' +
      '<button type="button" class="btn-primary btn-compact" id="btnToggleAddGantt">+ Nova atividade</button>' +
      "</div>" +
      addBox +
      '<div class="admin-toolbar">' +
      '<input type="search" class="input admin-search" id="gSearch" placeholder="Filtrar atividade, obra ou responsável..." value="' + esc(filterText) + '" />' +
      '<div class="segmented">' +
      groups
        .map(function (g) {
          return '<button type="button" class="' + (filterGroup === g ? "active" : "") + '" data-g-group="' + esc(g) + '">' + esc(g) + "</button>";
        })
        .join("") +
      "</div>" +
      "</div>" +
      '<div class="gantt-wrap">' + rows + "</div>"
    );
  }

  function bind(mount, ctx) {
    const btnToggleAdd = document.getElementById("btnToggleAddGantt");
    if (btnToggleAdd) {
      btnToggleAdd.addEventListener("click", function () {
        showAddForm = !showAddForm;
        ctx.render();
      });
    }

    const btnCancel = document.getElementById("btnCancelGantt");
    if (btnCancel) {
      btnCancel.addEventListener("click", function () {
        showAddForm = false;
        ctx.render();
      });
    }

    const btnSave = document.getElementById("btnSaveGantt");
    if (btnSave) {
      btnSave.addEventListener("click", function () {
        const title = (document.getElementById("gTitle").value || "").trim();
        const start = document.getElementById("gStart").value;
        const end = document.getElementById("gEnd").value;
        if (!title || !start || !end || end < start) {
          ctx.toast(!title || !start || !end ? "Informe atividade, início e fim." : "A data final deve ser igual ou posterior à inicial.");
          return;
        }
        const items = getItems();
        items.push({
          id: "g_" + Date.now(),
          group: (document.getElementById("gGroup").value || "").trim() || "Geral",
          title: title,
          owner: (document.getElementById("gOwner").value || "").trim() || "Adriano",
          start: start,
          end: end,
          progress: 0,
          status: "Pendente"
        });
        saveItems(items);
        showAddForm = false;
        ctx.toast("Atividade adicionada!");
        ctx.render();
      });
    }

    const gSearch = document.getElementById("gSearch");
    if (gSearch) {
      gSearch.addEventListener("input", function () {
        filterText = gSearch.value;
        ctx.render();
        const el = document.getElementById("gSearch");
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }

    mount.querySelectorAll("[data-g-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        filterGroup = btn.dataset.gGroup;
        ctx.render();
      });
    });

    mount.querySelectorAll("[data-g-status]").forEach(function (sel) {
      sel.addEventListener("change", function () {
        const items = getItems();
        items.forEach(function (it) {
          if (it.id === sel.dataset.gStatus) {
            it.status = sel.value;
            if (sel.value === "Concluído") it.progress = 100;
            else if (sel.value === "Pendente") it.progress = 0;
            else if (it.progress === 0 || it.progress === 100) it.progress = 50;
          }
        });
        saveItems(items);
        ctx.render();
      });
    });

    mount.querySelectorAll("[data-g-detail]").forEach(function (button) {
      button.addEventListener("click", function () {
        const item = getItems().find(function (entry) { return entry.id === button.dataset.gDetail; });
        if (item) openTaskDetails(item, ctx);
      });
    });

    mount.querySelectorAll("[data-g-toggle]").forEach(function (button) {
      button.addEventListener("click", function () {
        const panel = document.getElementById(button.getAttribute("aria-controls"));
        panel.hidden = !panel.hidden;
        if (panel.hidden) expandedTasks.delete(button.dataset.gToggle);
        else expandedTasks.add(button.dataset.gToggle);
        button.closest(".gantt-row").querySelectorAll("[data-g-toggle]").forEach(function (trigger) {
          trigger.setAttribute("aria-expanded", String(!panel.hidden));
        });
      });
    });

    mount.querySelectorAll("[data-g-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        saveItems(getItems().filter(function (it) { return it.id !== btn.dataset.gDel; }));
        ctx.render();
      });
    });
  }

  global.EscalaModules = global.EscalaModules || [];
  global.EscalaModules.push({
    id: "gantt",
    order: 90,
    title: "Cronograma",
    kicker: "Planejamento",
    description: "Planejamento de prazos e carga da equipe.",
    sections: [
      {
        id: "gantt",
        label: "Gantt da equipe",
        icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h8m-4 6h10m-6 6h8M4 3v18"/></svg>',
        render: function () {
          return '<iframe class="gantt-team-frame" src="modules/privado/gantt-semanal.html?v=20261211-43" title="Gantt semanal da equipe"></iframe>' +
            '<div class="gantt-horizontal-bar"><div class="gantt-horizontal-scroll" role="region" tabindex="0" aria-label="Rolagem horizontal do Gantt"><div></div></div></div>';
        }
      },
      {
        id: "pessoal",
        label: "Atividades pessoais",
        icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        render: render,
        bind: bind
      }
    ]
  });
})(window);
