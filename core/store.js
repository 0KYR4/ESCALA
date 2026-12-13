(function (global) {
  "use strict";

  const workspace = global.EscalaWorkspace;
  const getProjects = () => workspace.read("projects");
  const getClients = () => workspace.read("clients");
  const getSubmissions = () => workspace.read("submissions");
  const saveProjects = projects => workspace.save({ projects });
  const saveSubmissions = submissions => workspace.save({ submissions });

  function buildClientUrl(project) {
    const link = new URL("/briefing/", location.origin);
    link.hash = "convite=" + encodeURIComponent(project.invite);
    return link.href;
  }

  function findClient(id) {
    return id ? getClients().find(function (client) { return client.id === id; }) || null : null;
  }

  function recordId(prefix) {
    return prefix + "_" + global.crypto.getRandomValues(new Uint32Array(4)).join("_");
  }

  function clientRecord(data, id) {
    const nome = String(data.nome || "").trim();
    if (!nome) throw new Error("Informe o nome do cliente.");
    return {
      id: id || recordId("cli"),
      nome: nome,
      contato: String(data.contato || "").trim(),
      email: String(data.email || "").trim(),
      telefone: String(data.telefone || "").trim()
    };
  }

  async function saveClient(data, id) {
    const clients = getClients();
    const index = id ? clients.findIndex(function (client) { return client.id === id; }) : -1;
    if (id && index < 0) throw new Error("Cliente não encontrado.");
    const client = clientRecord(data, id);
    if (index < 0) clients.push(client);
    else clients[index] = Object.assign({}, clients[index], client);
    await workspace.save({ clients });
    return client;
  }

  async function assignClient(target, choice) {
    const clients = getClients();
    const client = choice.create
      ? clientRecord(choice.create)
      : clients.find(function (item) { return item.id === choice.clientId; });
    if (!client) throw new Error("Selecione um cliente cadastrado.");
    const projects = getProjects();
    const changes = {};
    if (choice.create) {
      clients.push(client);
      changes.clients = clients;
    }

    if (target.projectId) {
      const project = projects.find(function (item) { return item.id === target.projectId; });
      if (!project) throw new Error("Empreendimento não encontrado.");
      project.clientId = client.id;
      project.updatedAt = new Date().toISOString();
      changes.projects = projects;
      await workspace.save(changes);
      return project;
    }

    const submissions = getSubmissions();
    const submission = submissions.find(function (item) { return item.id === target.submissionId; });
    if (!submission) throw new Error("Briefing não encontrado.");
    const originalKey = briefingKey(submission);
    if (originalKey && projects.some(function (item) {
      return String(item.chave || "").trim().toUpperCase() === originalKey;
    })) throw new Error("Este briefing já está vinculado a uma obra.");
    const obra = submission.obra || {};
    const chave = originalKey || nextProjectKey();
    const project = {
      id: recordId("proj"),
      clientId: client.id,
      chave: chave,
      proprietario: obra.proprietario || client.nome,
      empreendimento: obra.empreendimento || "Obra sem nome",
      cidadeUf: obra.cidadeUf || "",
      responsavel: "",
      status: "Recebido",
      obs: "Criada a partir do briefing recebido.",
      updatedAt: new Date().toISOString()
    };
    projects.unshift(project);
    submission.acesso = Object.assign({}, submission.acesso || {}, { chave: chave });
    Object.assign(changes, { projects, submissions });
    await workspace.save(changes);
    return project;
  }

  function findProjectByKey(chave) {
    const upper = String(chave || "").trim().toUpperCase();
    if (!upper) return null;
    return getProjects().find(function (p) {
      return p && String(p.chave || "").toUpperCase() === upper;
    }) || null;
  }

  function nextProjectKey(projects = getProjects()) {
    const used = projects.map(function (p) { return String(p.chave || "").trim().toUpperCase(); });
    const year = new Date().getFullYear();
    let n = used.length + 1;
    while (used.indexOf("ESC-" + year + "-" + String(n).padStart(2, "0")) !== -1) n++;
    return "ESC-" + year + "-" + String(n).padStart(2, "0");
  }

  function briefingKey(submission) {
    return String((submission && submission.acesso && submission.acesso.chave) || "").trim().toUpperCase();
  }

  function latestBriefingsByKey(submissions) {
    const latest = new Map();
    submissions.forEach(function (submission) {
      const key = briefingKey(submission);
      if (!key) return;
      const previous = latest.get(key);
      if (!previous || String(submission.geradoEm || "") > String(previous.geradoEm || "")) {
        latest.set(key, submission);
      }
    });
    return latest;
  }

  async function linkBriefing(subId, projectId) {
    const submissions = getSubmissions();
    const projects = getProjects();
    const submission = submissions.find(item => item.id === subId);
    const project = projects.find(item => item.id === projectId);
    if (!submission || !project) throw new Error("Ficha ou obra indisponível.");
    submission.acesso = { ...submission.acesso, chave: project.chave };
    if (project.status === "Aguardando") {
      project.status = "Recebido";
      project.updatedAt = new Date().toISOString();
    }
    await workspace.save({ projects, submissions });
  }

  global.EscalaStore = {
    ...global.EscalaBriefing, buildClientUrl, getProjects, saveProjects, getClients,
    findClient, saveClient, assignClient, findProjectByKey, nextProjectKey,
    getSubmissions, briefingKey, latestBriefingsByKey, saveSubmissions, linkBriefing
  };
})(window);
