(function (global) {
  "use strict";

  const S = global.EscalaStore;

  function renderSettings() {
    return (
      '<div class="editorial-callout">' +
      '<div class="callout-kicker">Onde ficam os dados</div>' +
      '<p class="callout-quote">Nesta prévia, tudo fica salvo neste navegador. Para juntar respostas de vários computadores, use <strong>Importar .JSON</strong> em Briefing Elétrico. Quando o banco em nuvem for ligado, esta etapa deixa de ser necessária.</p>' +
      "</div>" +
      '<div class="export-actions">' +
      '<button type="button" class="btn-primary" id="btnExportBackup">Exportar backup completo (.json)</button>' +
      '<label class="btn-secondary file-btn-wrap">Restaurar backup (.json)<input type="file" id="importBackupInput" accept=".json,application/json" /></label>' +
      '<button type="button" class="btn-secondary" id="btnRestoreDemos">Restaurar exemplos de demonstração</button>' +
      "</div>"
    );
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
    const B = global.EscalaAniversario;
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
    const B = global.EscalaAniversario;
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
    const btnExportBackup = document.getElementById("btnExportBackup");
    if (btnExportBackup) {
      btnExportBackup.addEventListener("click", function () {
        ctx.downloadJson(S.exportFullBackup(), "escala-briefings-backup.json");
      });
    }

    const importBackupInput = document.getElementById("importBackupInput");
    if (importBackupInput) {
      importBackupInput.addEventListener("change", function () {
        const file = importBackupInput.files && importBackupInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || "{}"));
            if (!S.importFullBackup(parsed)) throw new Error("Inválido");
            ctx.toast("Backup restaurado!");
            ctx.render();
          } catch (_) {
            ctx.toast("Arquivo de backup inválido.");
          }
        };
        reader.readAsText(file);
      });
    }

    const btnRestoreDemos = document.getElementById("btnRestoreDemos");
    if (btnRestoreDemos) {
      btnRestoreDemos.addEventListener("click", function () {
        S.restoreDemos();
        ctx.toast("Exemplos restaurados.");
        ctx.render();
      });
    }
  }

  global.EscalaModules = global.EscalaModules || [];
  global.EscalaModules.push({
    id: "config",
    system: true,
    title: "Configurações",
    kicker: "Sistema",
    description: "Aparência, backup, restauração e dados de demonstração.",
    sections: [
      { id: "aparencia", label: "Aparência", render: renderAppearance, bind: bindAppearance },
      { id: "dados", label: "Dados e backup", render: renderSettings, bind: bindSettings }
    ]
  });
})(window);
