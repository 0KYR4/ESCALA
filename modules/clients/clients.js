(function (global) {
  "use strict";

  const S = global.EscalaStore;
  const workspace = global.EscalaWorkspace;
  const esc = S.esc;
  const collapsedWorks = new Set();
  let searchQuery = "";
  const searchText = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");

  function clientOptions(clients, selectedId) {
    return clients.slice().sort(function (a, b) {
      return a.nome.localeCompare(b.nome, "pt-BR");
    }).map(function (client) {
      const detail = client.email || client.contato || client.telefone;
      const label = detail ? client.nome + " · " + detail : client.nome;
      return '<option value="' + esc(client.id) + '"' + (client.id === selectedId ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
  }

  function clientFields(data) {
    return (
      '<div class="field-grid">' +
      '<div class="field field-full"><label for="clientName">Nome da empresa ou do proprietário</label><input id="clientName" name="nome" class="input" required value="' + esc(data.nome) + '" /></div>' +
      '<div class="field field-full"><label for="clientContact">Pessoa de contato</label><input id="clientContact" name="contato" class="input" value="' + esc(data.contato) + '" /></div>' +
      '<div class="field"><label for="clientEmail">E-mail</label><input id="clientEmail" name="email" type="email" class="input" value="' + esc(data.email) + '" /></div>' +
      '<div class="field"><label for="clientPhone">Telefone</label><input id="clientPhone" name="telefone" type="tel" class="input" value="' + esc(data.telefone) + '" /></div>' +
      "</div>"
    );
  }

  function briefingContact(submission) {
    const obra = (submission && submission.obra) || {};
    return {
      contato: String(obra.responsavel || "").trim(),
      email: String(obra.responsavelEmail || "").trim(),
      telefone: String(obra.responsavelTelefone || "").trim()
    };
  }

  function openClientDialog(ctx, options) {
    const { client, project, submission, sourceBriefing } = options || {};
    const linking = Boolean(project || submission);
    const canCreate = workspace.canEdit("clientes");
    const clients = linking ? S.getClients() : [];
    const source = submission || sourceBriefing;
    const obra = (source && source.obra) || {};
    const contact = briefingContact(source);
    const title = submission ? "Cadastrar obra do briefing" : project ? "Vincular cliente" : client ? "Editar cliente" : "Novo cliente";
    const data = client
      ? {
          nome: client.nome,
          contato: contact.contato || client.contato,
          email: contact.email || client.email,
          telefone: contact.telefone || client.telefone
        }
      : Object.assign({ nome: obra.proprietario || (project && project.proprietario) }, contact);
    const dialog = document.createElement("dialog");
    dialog.className = "modal-sheet client-dialog";
    dialog.setAttribute("aria-labelledby", "clientDialogTitle");
    dialog.innerHTML =
      '<form>' +
      '<div class="modal-head"><h2 class="modal-title" id="clientDialogTitle">' + title + '</h2>' +
      '<button class="btn-clear" type="button" data-close aria-label="Fechar">✕</button></div>' +
      (linking
        ? '<p class="admin-sub">' + esc(project ? project.empreendimento : obra.empreendimento || "Obra sem nome") + '</p>' +
          '<div class="field"><label for="clientChoice">Cliente</label><select id="clientChoice" class="select" required>' +
          '<option value="">Selecione um cliente</option>' +
          clientOptions(clients, project && project.clientId) +
          (canCreate ? '<option value="new"' + (!clients.length ? " selected" : "") + '>Criar novo cliente</option>' : "") +
          '</select></div>'
        : sourceBriefing ? '<p class="admin-sub">Confira os dados de contato da ficha antes de salvar.</p>' : "") +
      '<fieldset class="client-fields">' + clientFields(data) + '</fieldset>' +
      '<div class="modal-actions"><p class="field-error" role="alert" hidden></p>' +
      '<button type="submit" class="btn-primary">' + (submission ? "Cadastrar obra" : project ? "Salvar vínculo" : "Salvar cliente") + '</button></div>' +
      '</form>';

    const form = dialog.querySelector("form");
    const fields = dialog.querySelector("fieldset");
    const select = dialog.querySelector("select");
    function toggleFields() {
      const editing = !select || select.value === "new";
      fields.hidden = !editing;
      fields.disabled = !editing;
    }
    toggleFields();
    if (select) select.addEventListener("change", toggleFields);
    dialog.querySelector("[data-close]").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("close", function () { dialog.remove(); });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const error = form.querySelector('[role="alert"]');
      error.hidden = true;
      const values = Object.fromEntries(new FormData(form));
      try {
        if (linking) {
          const target = project ? { projectId: project.id } : { submissionId: submission.id };
          const choice = select.value === "new" ? { create: values } : { clientId: select.value };
          await S.assignClient(target, choice);
        } else {
          await S.saveClient(values, client && client.id);
        }
      } catch (failure) {
        error.textContent = failure instanceof DOMException
          ? "Não foi possível salvar os dados neste navegador."
          : failure.message;
        error.hidden = false;
        return;
      }
      dialog.close();
      ctx.toast(submission ? "Obra cadastrada e briefing vinculado." : project ? "Cliente vinculado à obra." : "Cliente salvo.");
      ctx.render();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    (select || form.elements.nome).focus();
  }

  function renderClientWork(project, briefing, client) {
    const contact = briefingContact(briefing);
    const fields = Object.values(contact).filter(Boolean);
    const canUseContact = Object.keys(contact).some(function (key) {
      return contact[key] && contact[key] !== client[key];
    });
    return (
      '<li class="client-work"><div>' +
      '<div class="admin-row-title"><span class="key-pill">' + esc(project.chave) + '</span><span class="admin-row-name">' + esc(project.empreendimento) + '</span></div>' +
      '<div class="admin-row-meta"><span>' + esc(project.status || "Aguardando") + "</span>" +
      (briefing ? "<span>Ficha de " + esc(S.formatDate(briefing.geradoEm)) + "</span>" : "<span>Ainda sem ficha</span>") +
      "</div>" +
      (fields.length ? '<p class="admin-row-meta">Contato da ficha: ' + esc(fields.join(" · ")) + "</p>" : "") +
      "</div>" +
      '<div class="admin-row-actions">' +
      '<a class="btn-secondary-sm is-strong" href="#/empreendimento/' + esc(encodeURIComponent(project.id)) + '">Abrir empreendimento <span aria-hidden="true">→</span></a>' +
      (workspace.canEdit("clientes") && canUseContact
        ? '<button type="button" class="btn-secondary-sm" data-use-contact="' + esc(briefing.id) + '" data-client-id="' + esc(client.id) + '">Usar contato da ficha</button>'
        : "") +
      "</div>" +
      "</li>"
    );
  }

  function renderClientRows() {
    const clients = S.getClients().sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR"); });
    const projects = S.getProjects();
    const latest = S.latestBriefingsByKey(S.getSubmissions());
    const terms = searchText(searchQuery).trim().split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    const rows = clients.map(function (client) {
      const contact = [client.contato, client.email, client.telefone].filter(Boolean);
      const clientText = searchText([client.nome, ...contact].join(" "));
      const clientMatches = terms.every(term => clientText.includes(term));
      const clientWorks = projects.filter(project => project.clientId === client.id);
      const works = clientMatches ? clientWorks : clientWorks.filter(function (project) {
        const workText = clientText + " " + searchText([project.empreendimento, project.chave].join(" "));
        return terms.every(term => workText.includes(term));
      });
      if (!clientMatches && !works.length) return "";
      const open = searching || !collapsedWorks.has(client.id);
      const worksId = "client-works-" + esc(encodeURIComponent(client.id));
      return (
        '<article class="client-row"><div class="client-heading">' +
        '<div class="client-identity">' +
        '<div class="admin-row-title"><span class="admin-row-name">' + esc(client.nome) + "</span>" +
        (client.demo ? '<span class="badge-soft">Demonstração</span>' : "") + "</div>" +
        (contact.length ? '<div class="admin-row-meta">' + contact.map(function (value) { return "<span>" + esc(value) + "</span>"; }).join("") + "</div>" : "") +
        "</div>" +
        (workspace.canEdit("clientes") ? '<button type="button" class="btn-secondary-sm client-edit" data-edit-client="' + esc(client.id) + '">Editar cliente</button>' : "") +
        '</div>' +
        (workspace.can("briefing") ? '<div class="client-works-bar">' +
        (works.length
          ? '<button type="button" class="btn-secondary-sm client-works-toggle" data-client-works="' + esc(client.id) + '" aria-expanded="' + open + '" aria-controls="' + worksId + '">Empreendimentos <span class="filter-count">' + works.length + '</span><span class="client-chevron" aria-hidden="true"></span></button>'
          : '<span class="client-works-empty">Sem empreendimentos</span>') +
        "</div>" : "") +
        (works.length
          ? '<ul class="client-works" id="' + worksId + '"' + (open ? "" : " hidden") + ">" +
            works.map(function (project) {
              return renderClientWork(project, latest.get(String(project.chave || "").trim().toUpperCase()), client);
            }).join("") + "</ul>"
          : "") +
        "</article>"
      );
    }).join("");

    return rows || '<p class="admin-empty">' + (searching ? "Nenhum cliente ou empreendimento encontrado." : "Nenhum cliente cadastrado.") + "</p>";
  }

  function renderClients() {
    return '<div class="admin-toolbar"><input type="search" class="input admin-search" id="clientSearch" ' +
      'aria-label="Buscar cliente, empreendimento ou chave" placeholder="Buscar cliente, obra ou chave..." value="' + esc(searchQuery) + '">' +
      '<div class="toolbar-actions"><button type="button" class="btn-primary btn-compact" id="btnNewClient">+ Novo cliente</button></div></div>' +
      '<div class="client-list">' + renderClientRows() + '</div>';
  }

  function bindClients(mount, ctx) {
    if (!workspace.canEdit("clientes")) mount.querySelector("#btnNewClient").remove();
    mount.querySelector("#btnNewClient")?.addEventListener("click", function () { openClientDialog(ctx); });
    const results = mount.querySelector(".client-list");
    mount.querySelector("#clientSearch").addEventListener("input", function (event) {
      searchQuery = event.target.value;
      results.innerHTML = renderClientRows();
    });
    results.addEventListener("click", function (event) {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-client-works")) {
        const list = document.getElementById(button.getAttribute("aria-controls"));
        list.hidden = !list.hidden;
        button.setAttribute("aria-expanded", String(!list.hidden));
        if (!searchQuery.trim()) {
          if (list.hidden) collapsedWorks.add(button.dataset.clientWorks);
          else collapsedWorks.delete(button.dataset.clientWorks);
        }
      } else if (button.hasAttribute("data-edit-client")) {
        const client = S.findClient(button.dataset.editClient);
        if (client) openClientDialog(ctx, { client: client });
      } else if (button.hasAttribute("data-use-contact")) {
        const briefing = S.getSubmissions().find(function (item) { return item.id === button.dataset.useContact; });
        const client = S.findClient(button.dataset.clientId);
        if (client && briefing) openClientDialog(ctx, { client: client, sourceBriefing: briefing });
      }
    });
  }

  global.EscalaClients = { clientOptions: clientOptions, openDialog: openClientDialog };
  global.EscalaModules = global.EscalaModules || [];
  global.EscalaModules.push({
    id: "clientes",
    order: 5,
    title: "Clientes",
    kicker: "Cadastro",
    description: "Consulte as obras, fichas e contatos de cada cliente.",
    sections: [{ id: "cadastro", label: "Cadastro", render: renderClients, bind: bindClients }]
  });
})(window);
