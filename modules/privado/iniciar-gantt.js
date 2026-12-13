(async function () {
  const workspace = window.EscalaWorkspace;
  if (window.frameElement) await workspace.flush();
  else await workspace.load();
  const script = document.createElement("script");
  script.src = "gantt-semanal.js";
  script.onerror = () => workspace.showError(new Error("Falha ao carregar o cronograma."));
  document.head.appendChild(script);
})().catch(window.EscalaWorkspace.showError);
