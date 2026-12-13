const form = document.querySelector("#loginForm");
const toggle = document.querySelector("#activate");
const title = document.querySelector("#loginTitle");
const hint = document.querySelector("#loginHint");
const submit = form.querySelector("button[type=submit]");
const show = document.querySelector("#showPassword");
const error = form.querySelector("[role=alert]");
const { password, confirmation, code, user } = form.elements;
let activating = false;

function showPassword(visible) {
  password.type = visible ? "text" : "password";
  show.textContent = visible ? "Ocultar" : "Mostrar";
  show.setAttribute("aria-label", show.textContent + " senha");
  show.setAttribute("aria-pressed", String(visible));
}

show.onclick = () => showPassword(password.type === "password");
toggle.onclick = () => {
  activating = !activating;
  form.reset();
  error.textContent = "";
  showPassword(false);
  title.textContent = activating ? "Criar administrador" : "Painel da equipe";
  hint.textContent = activating ? "Use o código de ativação do servidor e escolha uma senha de pelo menos 12 caracteres."
    : "Entre com seu usuário e senha.";
  toggle.textContent = activating ? "Voltar ao login" : "Ativar primeiro administrador";
  submit.textContent = activating ? "Criar conta e entrar" : "Entrar";
  for (const input of [confirmation, code]) {
    input.closest("label").hidden = !activating;
    input.disabled = !activating;
    input.required = activating;
  }
  password.minLength = activating ? 12 : 0;
  password.autocomplete = activating ? "new-password" : "current-password";
  (activating ? code : user).focus();
};

escalaRequest("activation").then(result => {
  toggle.hidden = !result.available;
}).catch(() => { /* O login continua disponível. */ });

form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  error.textContent = "";
  if (activating && password.value !== confirmation.value) {
    error.textContent = "As senhas não conferem.";
    confirmation.focus();
    return;
  }
  submit.disabled = toggle.disabled = true;
  const credentials = { user: user.value.trim(), password: password.value };
  try {
    if (activating) {
      await escalaRequest("activation", "POST", { ...credentials, code: code.value });
      toggle.onclick();
      toggle.hidden = true;
      user.value = credentials.user;
      hint.textContent = "Administrador criado. Entre com a senha escolhida.";
    }
    await escalaRequest("login", "POST", credentials);
    location.replace("/admin.html" + location.hash);
  } catch (failure) {
    error.textContent = failure.message;
    submit.disabled = toggle.disabled = false;
  }
};
