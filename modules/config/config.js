(function (global) {
  "use strict";

  const S = global.EscalaStore;

  function renderSettings() {
    if (!global.EscalaWorkspace.isAdmin) {
      return '<p class="admin-sub">Os dados ficam no servidor da equipe. Solicite um backup ao administrador.</p>';
    }
    return '<p class="admin-sub">O backup inclui clientes, obras, fichas, arquivos, equipe e os dois cronogramas.</p>' +
      '<div class="export-actions">' +
      '<button type="button" class="btn-primary" id="btnExportBackup">Exportar backup completo (.zip)</button>' +
      '<label class="btn-secondary file-btn-wrap">Restaurar backup<input type="file" id="importBackupInput" accept=".zip,.json" /></label>' +
      '<button type="button" class="btn-secondary" id="btnRestoreDemos">Adicionar obra de exemplo</button>' +
      '<a class="btn-secondary" href="migrar.html">Recuperar dados antigos deste navegador</a>' +
      '</div><p role="status" id="backupStatus"></p>';
  }

  // Aparencia: escolha da fonte do site (ver core/fonte.js). Cada opcao mostra uma amostra na propria fonte.
  function renderAppearance() {
    const F = global.EscalaFonte;
    if (!F) return '<p class="admin-sub">Opção indisponível nesta página.</p>';
    const current = F.get();
    const cards = F.options.map(function (o) {
      const family = o.family ? o.family + ", sans-serif" : "var(--font-body)";
      return '<button type="button" class="font-option" data-font="' + o.id + '" aria-pressed="' + (o.id === current) + '">' +
        '<span class="font-option-sample" style="font-family:' + S.esc(family) + '">Aa</span>' +
        '<span class="font-option-text"><span class="font-option-name" style="font-family:' + S.esc(family) + '">' + S.esc(o.label) + '</span>' +
        '<span class="font-option-note">' + S.esc(o.note) + '</span></span></button>';
    }).join("");
    const B = global.EscalaWorkspace.can("equipe") && global.EscalaAniversario;
    const meId = B ? B.me() : "";
    const people = B ? B.people().slice().sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); }) : [];
    const who = B ? '<section class="font-settings me-settings"><h2 class="summary-title">Você</h2>' +
      '<p class="admin-sub">Quem usa este navegador. O painel chama você pelo nome e faz uma abertura especial no seu aniversário.</p>' +
      '<div class="me-row"><label class="field">Seu nome<select class="input" id="meSelect"><option value="">Não informar</option>' +
      people.map(function (p) {
        const id = p.id || B.identity(p.name);
        return '<option value="' + S.esc(id) + '"' + (id === meId ? " selected" : "") + ">" + S.esc(p.name) + "</option>";
      }).join("") + "</select></label>" +
      '<button type="button" class="btn-ghost" id="btnPreviewBday">Ver abertura de aniversário</button></div>' +
      '<p class="admin-row-meta">As datas de aniversário ficam em Equipe.</p></section>' : "";
    const Mo = global.EscalaMotion;
    const motionPref = Mo ? Mo.pref() : "";
    const motionOpts = [["", "Seguir o computador"], ["on", "Ativadas"], ["off", "Desativadas"]];
    const motion = Mo ? '<section class="font-settings me-settings"><h2 class="summary-title">Animações</h2>' +
      '<p class="admin-sub">Transições de página, abertura de painéis e a celebração de aniversário. Vale só neste navegador.</p>' +
      '<div class="segmented admin-filter motion-options" role="group" aria-label="Animações do site">' +
      motionOpts.map(function (o) {
        return '<button type="button" data-motion-pref="' + o[0] + '" aria-pressed="' + (o[0] === motionPref) + '"' +
          (o[0] === motionPref ? ' class="active"' : "") + ">" + o[1] + "</button>";
      }).join("") + "</div></section>" : "";
    return who + motion + '<section class="font-settings"><h2 class="summary-title">Fonte</h2>' +
      '<p class="admin-sub">Vale para todo o site neste navegador. Cada pessoa escolhe a sua.</p>' +
      '<div class="font-options" role="group" aria-label="Fonte do site">' + cards + '</div></section>';
  }

  function bindAppearance(mount, ctx) {
    const B = global.EscalaWorkspace.can("equipe") && global.EscalaAniversario;
    const meSelect = mount.querySelector("#meSelect");
    if (B && meSelect) {
      meSelect.addEventListener("change", function () {
        B.setMe(meSelect.value);
        ctx.toast(meSelect.value ? "Pronto, " + B.firstName(meSelect.selectedOptions[0].textContent) + "." : "Nome removido deste navegador.");
      });
      mount.querySelector("#btnPreviewBday").addEventListener("click", function () {
        const person = B.mePerson();
        B.celebrate({ preview: { name: person ? person.name : "Equipe Escala", mine: Boolean(person) } });
      });
    }
    const Mo = global.EscalaMotion;
    mount.querySelectorAll("[data-motion-pref]").forEach(function (button) {
      button.addEventListener("click", function () {
        const group = button.parentElement;
        const previous = Mo.segmentPosition(group);
        Mo.setPref(button.dataset.motionPref);
        mount.querySelectorAll("[data-motion-pref]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === button));
          b.classList.toggle("active", b === button);
        });
        Mo.slideSegment(group, previous);
        document.querySelector(".motion-notice")?.remove();
        ctx.toast(Mo.reduced() ? "Animações desativadas no site." : "Animações ativadas no site.");
      });
    });
    const F = global.EscalaFonte;
    if (!F) return;
    F.options.forEach(function (o) { F.loadCss(document, o); });
    mount.querySelectorAll("[data-font]").forEach(function (button) {
      button.addEventListener("click", function () {
        F.set(button.dataset.font);
        mount.querySelectorAll("[data-font]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === button));
        });
        ctx.toast("Fonte alterada para " + button.querySelector(".font-option-name").textContent + ".");
      });
    });
  }

  function bindSettings(mount, ctx) {
    const workspace = global.EscalaWorkspace;
    if (!workspace.isAdmin) return;
    const status = mount.querySelector("#backupStatus");
    const input = mount.querySelector("#importBackupInput");
    mount.querySelector("#btnExportBackup").onclick = async () => {
      await workspace.flush();
      location.href = "/api/backup";
    };

    input.onchange = async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      const legacy = file.name.toLowerCase().endsWith(".json");
      const message = legacy
        ? "O JSON substituirá cada lista incluída no arquivo, inclusive se estiver vazia. Exporte o backup atual antes de continuar."
        : "O ZIP substituirá os dados e anexos de toda a equipe. Exporte o backup atual antes de continuar.";
      if (!await global.EscalaDialogs.confirm("Restaurar backup?", message, "Restaurar")) return;
      input.disabled = true;
      try {
        await workspace.flush();
        const data = new FormData();
        data.append("backup", file);
        data.append("versions", JSON.stringify(workspace.versions));
        await escalaRequest("backup", "POST", data);
        await workspace.load();
        ctx.render();
        ctx.toast("Backup restaurado!");
      } catch (error) {
        status.textContent = error.message;
      } finally {
        input.disabled = false;
      }
    };

    mount.querySelector("#btnRestoreDemos").onclick = async () => {
      if (!await global.EscalaDialogs.confirm("Adicionar exemplo?", "Uma obra de demonstração será acrescentada à lista da equipe.", "Adicionar")) return;
      try {
        const result = await escalaRequest("examples", "POST");
        await workspace.load();
        ctx.toast(result.duplicate ? "O exemplo já existe." : "Exemplo adicionado.");
      } catch (error) {
        status.textContent = error.message;
      }
    };
  }

  function renderAccount() {
    const workspace = global.EscalaWorkspace;
    return '<form class="personal-account" id="passwordForm">' +
      '<h2 class="summary-title">' + S.esc(workspace.username) + '</h2>' +
      '<p class="admin-sub">' + (workspace.isAdmin ? "Administrador" : "Colaborador") + '</p>' +
      '<label class="field">Senha atual<input class="input" type="password" name="current" autocomplete="current-password" required></label>' +
      '<label class="field">Nova senha<input class="input" type="password" name="password" autocomplete="new-password" minlength="12" maxlength="256" placeholder="Mínimo de 12 caracteres" required></label>' +
      '<label class="field">Confirmar nova senha<input class="input" type="password" name="confirmation" autocomplete="new-password" required></label>' +
      '<p class="access-hint">Ao trocar a senha, você sairá de todos os dispositivos.</p>' +
      '<p class="key-error" role="alert"></p><button class="btn-primary btn-compact" type="submit">Alterar senha</button></form>';
  }

  function bindAccount(mount) {
    const form = mount.querySelector("#passwordForm");
    form.onsubmit = async event => {
      event.preventDefault();
      const { current, password, confirmation } = Object.fromEntries(new FormData(form));
      const submit = form.querySelector("button");
      const error = form.querySelector("[role=alert]");
      if (password !== confirmation) {
        error.textContent = "As senhas não conferem.";
        return;
      }
      submit.disabled = true;
      try {
        await global.EscalaWorkspace.flush();
        await escalaRequest("password", "POST", { current, password });
        location.replace("/login.html");
      } catch (failure) {
        error.textContent = failure.message;
        submit.disabled = false;
      }
    };
  }

  global.EscalaModules = global.EscalaModules || [];
  global.EscalaModules.push({
    id: "config",
    system: true,
    title: "Configurações",
    kicker: "Sistema",
    description: "Gerencie os acessos da equipe, sua conta e os dados do sistema.",
    sections: [
      { id: "aparencia", label: "Aparência", render: renderAppearance, bind: bindAppearance },
      { id: "conta", label: "Minha conta", render: renderAccount, bind: bindAccount },
      { id: "dados", label: "Dados e backup", render: renderSettings, bind: bindSettings }
    ]
  });
})(window);
