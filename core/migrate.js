(function () {
  "use strict";

  const button = document.getElementById("download");
  const message = document.getElementById("message");
  const week = document.getElementById("week");
  const keys = {
    clients: "escala_clients_v1", projects: "escala_briefing_projects_v1",
    submissions: "escala_briefing_submissions_v1", team: "escala_equipe_v1",
    activities: "escala_gantt_v1"
  };
  try {
    const prefix = "instagantt_widget_v4_";
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) week.add(new Option(key.slice(prefix.length), key));
    }
    week.parentElement.hidden = week.length < 2;
    const found = week.length || Object.values(keys).some(key => localStorage.getItem(key) !== null);
    button.disabled = !found;
    message.textContent = found
      ? "O administrador pode restaurar o JSON em Configurações → Dados e backup no novo painel."
      : "Nenhum dado do painel antigo encontrado neste navegador.";
  } catch {
    message.textContent = "O navegador bloqueou o acesso aos dados locais.";
  }

  button.onclick = () => {
    try {
      const saved = { format: "ESCALA-LOCAL-1" };
      if (week.value) keys.weekly = week.value;
      for (const [key, name] of Object.entries(keys)) {
        const value = localStorage.getItem(name);
        if (value !== null) saved[key] = JSON.parse(value);
      }
      const link = document.createElement("a");
      link.download = "escala-dados-locais.json";
      link.href = URL.createObjectURL(new Blob([JSON.stringify(saved)], { type: "application/json" }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      message.textContent = "Falha ao ler os dados. Preserve o armazenamento deste navegador.";
    }
  };
})();
