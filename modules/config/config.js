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
    description: "Backup, restauração e dados de demonstração.",
    sections: [{ id: "dados", label: "Dados e backup", render: renderSettings, bind: bindSettings }]
  });
})(window);
