/* Cronograma, equipe e vínculos com a carteira de empreendimentos. */
const workspace = window.EscalaWorkspace;
if (workspace.can("gantt") || workspace.can("pessoal")) await import("./gantt.js");
if (workspace.can("gantt") || workspace.can("equipe")) await import("./equipe-dados.js");
if (workspace.can("gantt")) {
  await import("./gantt-dados.js");
  await import("./gantt-vinculos.js");
  if (workspace.can("briefing")) await import("./empreendimento-cronograma.js");
}
if (workspace.can("equipe")) await import("./equipe.js");

const css = document.createElement("link");
css.rel = "stylesheet";
css.href = new URL("./gantt.css?v=20261211-31", import.meta.url);
document.head.appendChild(css);
const detailsCss = document.createElement('link');
detailsCss.rel = 'stylesheet';
detailsCss.href = new URL('./gantt-detalhes.css?v=20261211-29', import.meta.url);
document.head.appendChild(detailsCss);
