(function (global) {
  "use strict";

  function openDialog(title, message, confirmLabel, copyValue) {
    const dialog = document.createElement("dialog");
    dialog.className = "modal-sheet site-action-dialog";
    dialog.setAttribute("aria-labelledby", "siteActionTitle");
    dialog.setAttribute("aria-describedby", "siteActionDescription");
    dialog.innerHTML =
      '<form method="dialog">' +
      '<h2 class="modal-title" id="siteActionTitle"></h2>' +
      '<p class="admin-sub" id="siteActionDescription"></p>' +
      '<div class="field" data-copy-field hidden>' +
        '<label for="siteActionLink">Link do briefing</label>' +
        '<input class="input" id="siteActionLink" type="text" readonly />' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn-secondary" type="submit" value="cancel" autofocus></button>' +
        '<button class="btn-primary site-action-danger" type="submit" value="confirm" hidden></button>' +
      '</div></form>';

    const cancel = dialog.querySelector('[value="cancel"]');
    const submit = dialog.querySelector('[value="confirm"]');
    dialog.querySelector("#siteActionTitle").textContent = title;
    dialog.querySelector("#siteActionDescription").textContent = message;
    cancel.textContent = confirmLabel ? "Cancelar" : "Fechar";
    submit.textContent = confirmLabel || "";
    submit.hidden = !confirmLabel;
    if (copyValue !== undefined) {
      dialog.querySelector("[data-copy-field]").hidden = false;
      const input = dialog.querySelector("#siteActionLink");
      input.value = copyValue;
      cancel.autofocus = false;
      input.autofocus = true;
    }
    document.body.appendChild(dialog);
    dialog.showModal();
    if (copyValue !== undefined) dialog.querySelector("#siteActionLink").select();
    return new Promise(function (resolve) {
      dialog.addEventListener("close", function () {
        const confirmed = dialog.returnValue === "confirm";
        dialog.remove();
        resolve(confirmed);
      }, { once: true });
    });
  }

  global.EscalaDialogs = {
    confirm: function (title, message, label) { return openDialog(title, message, label); },
    copyLink: function (link) {
      return openDialog("Copiar link do briefing", "O link está selecionado para você copiar.", undefined, link);
    }
  };
})(window);
