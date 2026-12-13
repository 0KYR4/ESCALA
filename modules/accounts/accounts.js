const { esc } = window.EscalaStore;
const workspace = window.EscalaWorkspace;
const levels = [["", "Sem acesso"], ["view", "Consultar"], ["edit", "Editar"]];

function render() {
  return `<section class="access-page" aria-labelledby="accessTitle">
    <div class="access-heading">
      <div><h2 id="accessTitle" class="summary-title">Usuários e permissões</h2>
      <p class="admin-sub">Defina quais áreas cada pessoa pode consultar ou editar.</p></div>
      <button class="btn-primary btn-compact" id="newAccount" disabled>+ Novo usuário</button>
    </div>
    <div class="access-tools">
      <input type="search" class="input" id="accountSearch" placeholder="Buscar usuário" aria-label="Buscar usuário">
      <span id="accountCount" role="status"></span>
    </div>
    <div class="admin-list account-list" id="accountList">Carregando contas…</div>
  </section>`;
}

function accountRow(user, modules, index) {
  const own = user.name === workspace.username;
  const admin = user.role === "admin";
  const summary = admin ? "Acesso total" : Object.entries(modules)
    .filter(([key]) => user.permissions[key])
    .map(([key, label]) => label + (user.permissions[key] === "view" ? " (consulta)" : "")).join(" · ");
  return `<article class="account-row">
    <span class="account-avatar" aria-hidden="true">${esc(user.name.slice(0, 1).toLocaleUpperCase("pt-BR"))}</span>
    <div class="account-name"><strong>${esc(user.name)}</strong>${own ? " (você)" : ""}
      <div>${admin ? "Administrador" : "Colaborador"}</div></div>
    <span class="account-state ${user.active ? "" : "inactive"}">${user.active ? "Ativo" : "Desativado"}</span>
    <span class="account-summary">${esc(summary || "Sem módulos liberados")}</span>
    ${own ? '<a class="btn-secondary-sm" href="#/config/conta">Minha conta</a>' :
      `<button type="button" class="btn-secondary-sm" data-edit-user="${index}" aria-label="Editar acessos de ${esc(user.name)}">Editar acessos</button>`}
  </article>`;
}

function accessRow(key, label, selected) {
  return `<div class="access-row" role="radiogroup" aria-labelledby="permission-${key}">
    <span id="permission-${key}">${esc(label)}</span>
    <div class="access-options">${levels.map(([value, title]) =>
      `<label><input type="radio" name="${key}" value="${value}" ${selected === value ? "checked" : ""}>
        <span>${title}</span></label>`).join("")}</div>
  </div>`;
}

function editAccount(user, modules, ctx) {
  const dialog = document.createElement("dialog");
  dialog.className = "modal-sheet client-dialog access-dialog";
  dialog.setAttribute("aria-labelledby", "accountTitle");
  const admin = user?.role === "admin";
  dialog.innerHTML = `<form autocomplete="off">
    <div class="modal-head">
      <h2 class="modal-title" id="accountTitle">${user ? "Editar acessos" : "Novo usuário"}</h2>
      <button type="button" class="btn-clear" data-close aria-label="Fechar">✕</button>
    </div>
    <div class="field-grid">
      <label class="field">Usuário
        <input class="input" name="username" maxlength="80" autocomplete="off" required value="${esc(user?.name)}" ${user ? "readonly" : ""}>
      </label>
      <label class="field">Perfil
        <select class="select" name="role">
          <option value="team">Colaborador</option>
          <option value="admin" ${admin ? "selected" : ""}>Administrador</option>
        </select>
      </label>
      <label class="field field-full">${user ? "Nova senha (opcional)" : "Senha inicial"}
        <input type="password" class="input" name="password" autocomplete="new-password" minlength="12" maxlength="256"
          placeholder="${user ? "Deixe em branco para manter a senha" : "Mínimo de 12 caracteres"}" ${user ? "" : "required"}>
      </label>
    </div>
    <label class="account-enabled"><input type="checkbox" name="active" ${user?.active === false ? "" : "checked"}> Conta ativa</label>
    <p class="access-info" id="adminInfo">Administradores têm acesso total, inclusive à gestão de usuários, aos backups e à restauração dos dados.</p>
    <div id="permissions">
      <h3 class="summary-title">Permissões por área</h3>
      <p class="access-hint">Consultar permite ver dados e baixar arquivos da área. Editar também permite criar, alterar e excluir registros.</p>
      ${Object.entries(modules).map(([key, title]) =>
        accessRow(key, title, !admin && user?.permissions[key] || "")).join("")}
    </div>
    ${user ? '<p class="access-hint">Ao salvar, a pessoa precisará entrar novamente.</p>' : ""}
    <p role="alert" class="key-error"></p>
    <div class="modal-actions">
      <button type="button" class="btn-secondary btn-compact" data-close>Cancelar</button>
      <button type="submit" class="btn-primary btn-compact">${user ? "Salvar alterações" : "Criar usuário"}</button>
    </div>
  </form>`;

  const form = dialog.querySelector("form");
  const role = form.elements.role;
  function updateProfile() {
    dialog.querySelector("#permissions").hidden = role.value === "admin";
    dialog.querySelector("#adminInfo").hidden = role.value !== "admin";
  }
  role.onchange = updateProfile;
  updateProfile();
  dialog.querySelectorAll("[data-close]").forEach(button => button.onclick = () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector("[type=submit]");
    if (submit.disabled) return;
    const data = new FormData(form);
    const permissions = {};
    if (role.value === "team") {
      for (const key of Object.keys(modules)) {
        if (data.get(key)) permissions[key] = data.get(key);
      }
    }
    const payload = {
      name: data.get("username").trim(), role: role.value, password: data.get("password"),
      active: data.has("active"), permissions, revision: user?.revision
    };
    submit.disabled = true;
    try {
      await escalaRequest("users", user ? "PATCH" : "POST", payload);
      dialog.close();
      ctx.render();
      ctx.toast(user ? "Acessos atualizados." : "Usuário criado.");
    } catch (error) {
      dialog.querySelector("[role=alert]").textContent = error.message;
      submit.disabled = false;
    }
  };
  document.body.appendChild(dialog);
  dialog.showModal();
  (user ? role : form.elements.username).focus();
}

async function bind(mount, ctx) {
  const list = mount.querySelector("#accountList");
  const search = mount.querySelector("#accountSearch");
  const count = mount.querySelector("#accountCount");
  const create = mount.querySelector("#newAccount");
  try {
    const { users, modules } = await escalaRequest("users");
    if (!list.isConnected) return;
    function filter() {
      const query = search.value.trim().toLocaleLowerCase("pt-BR");
      const rows = users.map((user, index) => user.name.toLocaleLowerCase("pt-BR").includes(query)
        ? accountRow(user, modules, index) : "").filter(Boolean);
      list.innerHTML = rows.join("") || '<p class="admin-empty">Nenhum usuário encontrado.</p>';
      count.textContent = rows.length + (rows.length === 1 ? " conta" : " contas");
    }
    search.oninput = filter;
    list.onclick = event => {
      const button = event.target.closest("[data-edit-user]");
      if (button) editAccount(users[button.dataset.editUser], modules, ctx);
    };
    create.disabled = false;
    create.onclick = () => editAccount(null, modules, ctx);
    filter();
  } catch (error) {
    list.textContent = error.message;
    const retry = document.createElement("button");
    retry.className = "btn-secondary-sm";
    retry.textContent = "Atualizar lista";
    retry.onclick = ctx.render;
    list.appendChild(retry);
  }
}

export const accessSection = { id: "acessos", label: "Acessos", render, bind };
