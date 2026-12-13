(function (global) {
  "use strict";
  if (global.frameElement && global.parent.EscalaWorkspace) {
    global.EscalaWorkspace = global.parent.EscalaWorkspace;
    return;
  }

  let snapshot;
  let pending = 0;
  let queue = Promise.resolve();
  const notice = document.createElement("div");
  notice.className = "sync-notice";
  notice.setAttribute("role", "status");
  notice.hidden = true;
  document.body.appendChild(notice);

  function showError(error) {
    notice.hidden = false;
    notice.textContent = error.message + " ";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "btn-secondary-sm";
    reload.textContent = "Recarregar";
    reload.onclick = () => location.reload();
    notice.appendChild(reload);
  }

  async function load() {
    await queue;
    snapshot = await escalaRequest("state");
  }

  function read(key) {
    return structuredClone(snapshot.data[key] ?? []);
  }

  // O iframe e o painel compartilham a fila, inclusive durante trocas de seção.
  function save(changes) {
    const data = structuredClone(changes);
    const expected = { ...snapshot.versions };
    pending++;
    notice.textContent = "Salvando…";
    notice.hidden = false;
    const operation = queue.then(async () => {
      // Edições rápidas do mesmo Gantt já incluem a alteração anterior.
      if (data.weekly) expected.weekly = snapshot.versions.weekly;
      const result = await escalaRequest("state", "PATCH", { data, versions: expected });
      if (result.projects) data.projects = result.projects;
      Object.assign(snapshot.data, data);
      Object.assign(snapshot.versions, result.versions);
      if (pending === 1) notice.hidden = true;
    }).finally(() => { pending--; });
    queue = operation.catch(showError);
    return operation;
  }

  global.addEventListener("beforeunload", event => {
    if (pending) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  global.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });

  // Atualiza também abas abertas quando uma sessão é encerrada ou trocada.
  async function verifyAccount() {
    if (!snapshot || document.hidden) return;
    try {
      const current = await escalaRequest("session");
      if (current.name !== snapshot.name || current.role !== snapshot.role ||
          JSON.stringify(current.permissions) !== JSON.stringify(snapshot.permissions)) {
        global.location.reload();
      }
    } catch { /* A API redireciona sessões encerradas. A verificação se repete se a rede cair. */ }
  }
  document.addEventListener("visibilitychange", verifyAccount);
  setInterval(verifyAccount, 30000);

  global.EscalaWorkspace = {
    load, read, save, showError,
    can: key => ["view", "edit"].includes(snapshot.permissions[key]),
    canEdit: key => snapshot.permissions[key] === "edit",
    get username() { return snapshot.name; },
    get isAdmin() { return snapshot.role === "admin"; },
    get versions() { return { ...snapshot.versions }; },
    flush: () => queue
  };
})(window);
