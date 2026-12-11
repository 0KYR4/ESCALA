// Fonte do site escolhida em Configurações > Aparência. Fica salva neste navegador
// e vale para todas as páginas (Home, Briefing, Painel e o Gantt dentro do iframe).
// Carregue no <head>, antes dos estilos, para a página já abrir com a fonte certa.
(function (global) {
  "use strict";

  const KEY = "escala_fonte";
  const SYSTEM = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif';
  const GOOGLE = "https://fonts.googleapis.com/css2?display=swap&family=";

  const OPTIONS = [
    { id: "sistema", label: "Sistema", note: "Padrão do computador.", family: "" },
    { id: "roboto", label: "Roboto", note: "Compacta e neutra.", family: '"Roboto"', css: "Roboto:wght@400;500;600;700" },
    { id: "inter", label: "Inter", note: "Moderna, com números alinhados.", family: '"Inter"', css: "Inter:wght@400;500;600;700;800" },
    { id: "plex", label: "IBM Plex Sans", note: "Técnica, boa para números.", family: '"IBM Plex Sans"', css: "IBM+Plex+Sans:wght@400;500;600;700" },
    { id: "source", label: "Source Sans 3", note: "Estreita, legível em tamanho pequeno.", family: '"Source Sans 3"', css: "Source+Sans+3:wght@400;500;600;700;800" },
    { id: "arial", label: "Arial", note: "Clássica e familiar.", family: '"Helvetica Neue", Helvetica, Arial' }
  ];

  function find(id) {
    return OPTIONS.find(function (o) { return o.id === id; }) || OPTIONS[0];
  }

  function get() {
    try { return find(global.localStorage.getItem(KEY)).id; } catch (_) { return OPTIONS[0].id; }
  }

  function loadCss(doc, option) {
    if (!option.css) return;
    const id = "escala-fonte-" + option.id;
    if (doc.getElementById(id)) return;
    const link = doc.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = GOOGLE + option.css;
    doc.head.appendChild(link);
  }

  function apply(doc) {
    doc = doc || global.document;
    const option = find(get());
    const root = doc.documentElement;
    if (!option.family) {
      root.style.removeProperty("--font-body");
      root.style.removeProperty("--font-display");
      return;
    }
    loadCss(doc, option);
    const stack = option.family + ", " + SYSTEM;
    root.style.setProperty("--font-body", stack);
    root.style.setProperty("--font-display", stack);
  }

  function set(id) {
    try { global.localStorage.setItem(KEY, find(id).id); } catch (_) { /* sem armazenamento: vale só nesta página */ }
    apply();
    // O iframe do Gantt e outras abas recebem o evento "storage" e se atualizam sozinhos.
  }

  apply();
  global.addEventListener("storage", function (event) {
    if (event.key === KEY) apply();
  });

  global.EscalaFonte = { options: OPTIONS, get: get, set: set, apply: apply, loadCss: loadCss };
})(window);
