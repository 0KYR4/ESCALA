(function (global) {
  "use strict";

  const KEYS = {
    projects: "escala_briefing_projects_v1",
    submissions: "escala_briefing_submissions_v1",
    clients: "escala_clients_v1",
    flags: "escala_feature_flags_v1"
  };

  const DEMO_PROJECTS = [
    {
      id: "proj_demo_1",
      clientId: "cli_demo_1",
      chave: "ESC-DEMO",
      proprietario: "Construtora Exemplo",
      empreendimento: "Residencial Parque Horizonte",
      cidadeUf: "Ribeirão Preto / SP",
      responsavel: "Adriano Oliveira",
      status: "Aguardando",
      obs: "Chave de demonstração para testes internos.",
      updatedAt: "2026-12-07T10:00:00.000Z"
    },
    {
      id: "proj_demo_2",
      clientId: "cli_demo_2",
      chave: "ESC-2026-02",
      proprietario: "Bild Desenvolvimento",
      empreendimento: "Edifício Jorge Tibiriçá",
      cidadeUf: "Ribeirão Preto / SP",
      responsavel: "Marina Navarro",
      status: "Recebido",
      obs: "Exemplo de obra já respondida.",
      updatedAt: "2026-12-07T10:30:00.000Z"
    }
  ];

  const DEMO_CLIENTS = [
    { id: "cli_demo_1", nome: "Construtora Exemplo", contato: "", email: "", telefone: "", demo: true },
    { id: "cli_demo_2", nome: "Bild Desenvolvimento", contato: "Eng. Carlos Mendes", email: "", telefone: "", demo: true }
  ];

  const DEMO_SUBMISSIONS = [
    {
      id: "SUB-DEMO-1",
      geradoEm: "2026-12-07T10:30:00.000Z",
      versaoModelo: "FichaBriefing-EL-V06-Web",
      acesso: { chave: "ESC-2026-02", confirmado: true },
      obra: {
        proprietario: "Bild Desenvolvimento",
        empreendimento: "Edifício Jorge Tibiriçá",
        padrao: "Alto",
        responsavel: "Eng. Carlos Mendes",
        cep: "14015-040",
        cidadeUf: "Ribeirão Preto / SP",
        endereco: "Rua Jorge Tibiriçá, 840 — Centro",
        numTorres: "2",
        numPavimentos: "18",
        faseado: "Não",
        fasesDetalhes: "",
        kmz: { name: "jorge-tibirica-implantacao.kmz", size: 248320 }
      },
      voltagem: {
        cidadeTensao: "127 / 220 V",
        cidadeTensaoOutra: "",
        preferenciaCliente: "Misto (220 V + 127 V)",
        confirmacaoEconomica: "Sim",
        justificativaCliente: ""
      },
      unidades: [
        {
          name: "Tipo 1",
          kind: "Apartamento",
          qty: "72",
          area: "94",
          equipments: {
            chuveiro_eletrico: { enabled: true, qty: "2", model: "6.800W" },
            ac_multisplit: { enabled: true, qty: "1", model: "27.000 BTU/h" },
            cooktop_inducao: { enabled: true, qty: "1", model: "4 Bocas" }
          }
        }
      ],
      areaComum: {
        equipments: {
          cm_ev_charger: { enabled: true, qty: "4", model: "Wallbox 7,4kW" },
          cm_sauna: { enabled: true, qty: "1", model: "15m³" }
        },
        medicaoBusway: "Sim",
        medicaoGas: "Sim",
        cftvProjeto: "Não",
        cftvPreverPontos: "Sim",
        cftvAmbientes: "Portaria, garagens, elevadores e lazer",
        gerador: "Sim",
        geradorLocal: "Subsolo 1",
        geradorCargas: "Elevadores, bombas, portões e portaria",
        dafee: "Sim",
        tomadasHall: "220 V",
        tomadasImplantacao: "127 V",
        alarmePerimetral: "Sim",
        garagemAcionamento: "Sensor de presença",
        portariaFacial: "Sim",
        portariaBiometria: "Não",
        spdaAterramento: "Ferragens da fundação",
        spdaDescidas: "Ferro embutido na estrutura",
        fotovoltaico: "Sim"
      },
      observacoesFinais: "Prever infraestrutura seca para carregadores extras no subsolo 2."
    }
  ];


  // Campos de porte da Etapa 1 conforme o tipo de construção.
  // Uma única definição usada pelo formulário, pela validação, pela revisão e pelo painel.
  const TIPOS_CONSTRUCAO = ["Condomínio de Casas", "Condomínio de Prédios", "Misto (Residencial + Comercial)", "Comercial"];

  // Rascunhos e briefings antigos gravaram o tipo em minúsculas.
  function normalizaTipo(tipo) {
    const t = String(tipo || "");
    for (let i = 0; i < TIPOS_CONSTRUCAO.length; i++) {
      if (TIPOS_CONSTRUCAO[i].toLowerCase() === t.toLowerCase()) return TIPOS_CONSTRUCAO[i];
    }
    return t;
  }

  function num(key, label, opts) {
    return Object.assign({ key: key, label: label, type: "number", min: 1 }, opts || {});
  }

  // Característica marcada num cartão: ligada = on, desligada = off.
  function toggle(key, label, desc, children, on, off) {
    return { key: key, label: label, desc: desc, type: "toggle", on: on || "Sim", off: off || "Não", children: children || [] };
  }

  function porteFields(obra) {
    const o = obra || {};
    const tipo = normalizaTipo(o.tipoConstrucao);
    let list = [];

    if (tipo === "Condomínio de Casas") {
      list = [
        num("numLotes", "Número de condomínios", { placeholder: "Ex.: 120" }),
        num("numCasas", "Número de casas", { hint: "construídas pela construtora", placeholder: "Ex.: 80", min: 0 }),
        { key: "pavimentosCasa", label: "Pavimentos por casa", type: "dd", options: ["Térrea", "Sobrado", "3 pavimentos"], placeholder: "Selecione", full: true }
      ];
    } else if (tipo === "Condomínio de Prédios" || tipo === "Misto (Residencial + Comercial)") {
      list = [
        num("numTorres", "Número de torres", { placeholder: "Ex.: 2" }),
        num("numPavimentos", "Pavimentos por torre", { placeholder: "Ex.: 18" }),
        num("numSubsolos", "Subsolos de garagem", { placeholder: "Ex.: 1", min: 0 }),
        num("elevadoresPorTorre", "Elevadores por torre", { placeholder: "Ex.: 2", min: 0 })
      ];
      if (tipo === "Misto (Residencial + Comercial)") {
        list.push(
          num("pavimentosComerciais", "Pavimentos comerciais", { hint: "ex.: térreo + 1", placeholder: "Ex.: 2" }),
          num("numLojas", "Número de lojas / salas", { placeholder: "Ex.: 12" })
        );
      }
    } else if (tipo === "Comercial") {
      list = [
        // Logo abaixo do endereço: diz se as instalações do comercial são separadas.
        { key: "matricula", label: "Matrícula do terreno", hint: "define se as instalações ficam separadas", type: "seg", options: ["Matrícula separada", "Mesma do condomínio"], full: true },
        { key: "usoComercial", label: "Uso comercial", type: "dd", options: ["Lojas", "Escritórios", "Galpão", "Centro comercial"], placeholder: "Selecione o uso", full: true },
        num("numTorres", "Número de blocos", { placeholder: "Ex.: 1" }),
        num("numPavimentos", "Pavimentos por bloco", { placeholder: "Ex.: 4" }),
        num("numSubsolos", "Subsolos de garagem", { placeholder: "Ex.: 1", min: 0 }),
        num("elevadoresPorTorre", "Elevadores por bloco", { placeholder: "Ex.: 2", min: 0 }),
        num("numLojas", "Número de lojas / salas", { placeholder: "Ex.: 30" }),
        num("areaConstruida", "Área construída aproximada (m²)", { placeholder: "Ex.: 5000" })
      ];
    } else {
      return [];
    }

    list.push(
      toggle("viarioInterno", "Viário interno", "Ruas e vias dentro do empreendimento", [
        { key: "iluminacaoViario", label: "Iluminação do viário", type: "seg", options: ["Ornamental", "Pública"], full: true }
      ]),
      tipo === "Condomínio de Casas"
        ? { key: "vagasGaragem", label: "Vagas", desc: "Vagas de garagem das casas", type: "cardseg", options: ["Coletivas", "Particulares"] }
        : toggle("edificioGaragem", "Edifício garagem", "Prédio separado só para vagas", [
            num("pavEdificioGaragem", "Pavimentos do edifício garagem", { placeholder: "Ex.: 3" })
          ])
    );
    // Elevadores zoneados: só onde há elevadores.
    if (tipo !== "Condomínio de Casas" && String(o.elevadoresPorTorre == null ? "" : o.elevadoresPorTorre).trim() !== "0") {
      list.push(
        toggle("elevadoresZoneados", "Elevadores zoneados", "Cada grupo de elevadores atende só alguns pavimentos", [
          { key: "zoneamentoElevadores", label: "Zoneamento por pavimento", type: "text", placeholder: "Ex.: Elevadores 1 e 2 do térreo ao 10º; 3 e 4 do 11º ao 20º", full: true }
        ])
      );
    }

    // Resolve os campos condicionais (só aparecem com "Sim").
    const out = [];
    list.forEach(function (f) {
      out.push(f);
      if (f.children && f.children.length && o[f.key] === (f.on || "Sim")) {
        f.children.forEach(function (c) { out.push(Object.assign({ child: true, parent: f.key }, c)); });
      }
    });
    return out;
  }

  function porteResumo(obra) {
    const o = obra || {};
    const fields = porteFields(o);
    if (!fields.length) {
      // Briefings antigos, sem tipo de construção.
      if (o.numTorres || o.numPavimentos) {
        return [["Torres e pavimentos", (o.numTorres || "—") + " torre(s) · " + (o.numPavimentos || "—") + " pavimentos"]];
      }
      return [];
    }
    return fields.map(function (f) {
      if (f.type === "toggle") return [f.label, o[f.key] === f.on ? f.on : f.off];
      return [f.label, String(o[f.key] || "").trim() || "Não informado"];
    });
  }

  // Etapa 4: o que aparece na área comum conforme o tipo de construção.
  function areaComumPerfil(obra) {
    const o = obra || {};
    const tipo = normalizaTipo(o.tipoConstrucao);
    const casas = tipo === "Condomínio de Casas";
    const comercial = tipo === "Comercial";
    const semElevador = casas || String(o.elevadoresPorTorre == null ? "" : o.elevadoresPorTorre).trim() === "0";
    return {
      casas: casas,
      comercial: comercial,
      hall: !casas,
      dafee: !semElevador,
      garagem: !casas || o.vagasGaragem === "Coletivas",
      guarita: casas,
      portariaResidencial: !comercial,
      acessoComercial: comercial
    };
  }

  const TIPOS_ANEXO = [
    "Clube / salão de festas",
    "Guarita / portaria",
    "Área técnica (bombas, gerador, subestação)",
    "Quiosque / churrasqueira",
    "Academia / vestiários",
    "Piscina / casa de máquinas",
    "Outro"
  ];

  function anexosResumo(obra, comum) {
    const o = obra || {};
    const c = comum || {};
    const lista = Array.isArray(c.anexosLista) ? c.anexosLista : [];
    if (!lista.length) {
      // Briefings antigos: só um texto na Etapa 1.
      return o.anexos === "Sim" ? [["Anexos", String(o.anexosDescricao || "").trim() || "Não detalhados"]] : [];
    }
    return lista.map(function (a, i) {
      const nome = String(a.nome || "").trim() || "Anexo " + (i + 1);
      const partes = [a.tipo || "Tipo não informado"];
      if (String(a.pavimentos || "").trim()) partes.push(a.pavimentos + " pav.");
      if (String(a.dentro || "").trim()) partes.push(String(a.dentro).trim());
      return ["Anexo · " + nome, partes.join(" · ")];
    });
  }

  function areaComumResumo(obra, comum) {
    const c = comum || {};
    const p = areaComumPerfil(obra);
    const v = function (x) { return String(x || "").trim() || "—"; };
    const rows = [];
    const nome = String(c.nome || "").trim();
    if (nome) rows.push(["Nome da área comum", nome]);
    rows.push(["Medição Bus-Way / Gás", "Bus-Way: " + v(c.medicaoBusway) + " · Gás/Água: " + v(c.medicaoGas)]);
    rows.push(p.dafee
      ? ["Gerador / DAFEE", "Gerador: " + v(c.gerador) + " · DAFEE: " + v(c.dafee)]
      : ["Gerador", v(c.gerador)]);
    rows.push(p.hall
      ? ["Tomadas Hall / Implantação", "Hall: " + v(c.tomadasHall) + " · Implantação: " + v(c.tomadasImplantacao)]
      : ["Tomadas da implantação", v(c.tomadasImplantacao)]);
    if (p.garagem) {
      rows.push(["Garagem · acionamento", c.garagemAcionamento === "Outro" ? v(c.garagemOutro) : v(c.garagemAcionamento)]);
    }
    if (p.guarita) {
      rows.push(["Portaria / portões", v(c.portariaTipo) + " · Portões: " + v(c.portoesAcionamento)]);
    }
    if (p.portariaResidencial) {
      rows.push(["Portaria · facial / biometria", "Facial: " + v(c.portariaFacial) + " · Biometria: " + v(c.portariaBiometria)]);
    }
    if (p.acessoComercial) {
      rows.push(["Controle de acesso / estacionamento", v(c.controleAcesso) + " · Cancela: " + v(c.estacionamentoCancela)]);
    }
    rows.push(["SPDA / Fotovoltaico", v(c.spdaAterramento) + " · FV: " + v(c.fotovoltaico)]);
    return anexosResumo(obra, c).concat(rows);
  }

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function configuracaoTensaoResumo(voltagem) {
    switch (voltagem.confirmacaoEconomica) {
      case "Manter 220 V":
        return "Tomadas e iluminação em 220 V";
      case "Sim":
        return "Tomadas em 220 V e iluminação em 127 V";
      case "Não":
        return (voltagem.justificativaCliente || "").trim() || "Outra configuração sem detalhes";
      default:
        return "Configuração não informada";
    }
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return iso;
    }
  }

  function encodeKeyPayload(obj) {
    const json = JSON.stringify(obj);
    let bin = "";
    if (typeof TextEncoder !== "undefined") {
      const bytes = new TextEncoder().encode(json);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    } else {
      bin = unescape(encodeURIComponent(json));
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeKeyPayload(raw) {
    if (!raw) return null;
    try {
      const b64 = raw.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((raw.length + 3) % 4);
      const bin = atob(b64);
      let json = "";
      if (typeof TextDecoder !== "undefined") {
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        json = new TextDecoder().decode(bytes);
      } else {
        json = decodeURIComponent(escape(bin));
      }
      const data = JSON.parse(json);
      if (!data || (!data.c && !data.chave && !data.e && !data.empreendimento)) return null;
      return {
        chave: String(data.c || data.chave || "").trim().toUpperCase(),
        proprietario: String(data.p || data.proprietario || "").trim(),
        empreendimento: String(data.e || data.empreendimento || "").trim(),
        cidadeUf: String(data.u || data.cidadeUf || "").trim()
      };
    } catch (_) {
      return null;
    }
  }

  function getSiteRoot() {
    const clean = global.location.href.split("?")[0].split("#")[0];
    return clean
      .replace(/\/briefing\/(?:index\.html)?$/i, "/")
      .replace(/\/(?:index|admin)\.html$/i, "/");
  }

  function buildClientUrl(proj) {
    const root = getSiteRoot();
    const isFile = global.location.protocol === "file:";
    const target = isFile ? root + "briefing/index.html" : root + "briefing/";
    const token = encodeKeyPayload({
      c: proj.chave || "",
      p: proj.proprietario || "",
      e: proj.empreendimento || "",
      u: proj.cidadeUf || ""
    });
    return target + "?k=" + token;
  }

  function loadList(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (raw === null) {
        global.localStorage.setItem(key, JSON.stringify(fallback));
        return JSON.parse(JSON.stringify(fallback));
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function saveList(key, list) {
    try {
      global.localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {
      /* ignore quota errors */
    }
  }

  function getProjects() {
    const projects = loadList(KEYS.projects, global.EscalaPublishedData?.projects || DEMO_PROJECTS);
    let migrated = false;
    projects.forEach(function (project) {
      if (project.clientId) return;
      const demo = DEMO_PROJECTS.find(function (sample) {
        return project.id === sample.id && project.chave === sample.chave &&
          project.proprietario === sample.proprietario && project.empreendimento === sample.empreendimento;
      });
      if (demo) {
        project.clientId = demo.clientId;
        migrated = true;
      }
    });
    if (migrated) saveProjects(projects);
    return projects;
  }

  function saveProjects(list) {
    saveList(KEYS.projects, list);
  }

  function getClients() {
    const clients = loadList(KEYS.clients, global.EscalaPublishedData?.clients || []);
    const projects = getProjects();
    const missingDemos = DEMO_CLIENTS.filter(function (demo) {
      return projects.some(function (project) { return project.clientId === demo.id; }) &&
        !clients.some(function (client) { return client.id === demo.id; });
    });
    if (!missingDemos.length) return clients;
    const updated = clients.concat(missingDemos);
    saveList(KEYS.clients, updated);
    return updated;
  }

  function findClient(id) {
    return id ? getClients().find(function (client) { return client.id === id; }) || null : null;
  }

  function writeRecords(entries) {
    const storage = global.localStorage;
    const previous = entries.map(function (entry) { return storage.getItem(entry[0]); });
    let written = 0;
    try {
      entries.forEach(function (entry) {
        storage.setItem(entry[0], JSON.stringify(entry[1]));
        written++;
      });
    } catch (error) {
      while (written > 0) {
        written--;
        const key = entries[written][0];
        if (previous[written] === null) storage.removeItem(key);
        else storage.setItem(key, previous[written]);
      }
      throw error;
    }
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

  function saveClient(data, id) {
    const clients = getClients();
    const index = id ? clients.findIndex(function (client) { return client.id === id; }) : -1;
    if (id && index < 0) throw new Error("Cliente não encontrado.");
    const client = clientRecord(data, id);
    if (index < 0) clients.push(client);
    else clients[index] = Object.assign({}, clients[index], client);
    writeRecords([[KEYS.clients, clients]]);
    return client;
  }

  function assignClient(target, choice) {
    const clients = getClients();
    const client = choice.create
      ? clientRecord(choice.create)
      : clients.find(function (item) { return item.id === choice.clientId; });
    if (!client) throw new Error("Selecione um cliente cadastrado.");
    const projects = getProjects();
    const changes = [];
    if (choice.create) {
      clients.push(client);
      changes.push([KEYS.clients, clients]);
    }

    if (target.projectId) {
      const project = projects.find(function (item) { return item.id === target.projectId; });
      if (!project) throw new Error("Empreendimento não encontrado.");
      project.clientId = client.id;
      project.updatedAt = new Date().toISOString();
      changes.push([KEYS.projects, projects]);
      writeRecords(changes);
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
    changes.push([KEYS.projects, projects], [KEYS.submissions, submissions]);
    writeRecords(changes);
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

  function getSubmissions() {
    return loadList(KEYS.submissions, global.EscalaPublishedData?.submissions || DEMO_SUBMISSIONS);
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

  function saveSubmissions(list) {
    saveList(KEYS.submissions, list);
  }

  function addSubmission(payload) {
    const list = getSubmissions();
    list.unshift(payload);
    saveSubmissions(list);
    if (payload.acesso && payload.acesso.chave) {
      const targetKey = String(payload.acesso.chave).toUpperCase();
      const projects = getProjects();
      projects.forEach(function (p) {
        if (p && String(p.chave || "").toUpperCase() === targetKey) {
          p.status = "Recebido";
          p.updatedAt = payload.geradoEm;
        }
      });
      saveProjects(projects);
    }
  }

  function getFlags() {
    try {
      const parsed = JSON.parse(global.localStorage.getItem(KEYS.flags) || "{}");
      return { privateMode: Boolean(parsed && parsed.privateMode) };
    } catch (_) {
      return { privateMode: false };
    }
  }

  function setFlag(name, value) {
    const flags = getFlags();
    flags[name] = Boolean(value);
    try {
      global.localStorage.setItem(KEYS.flags, JSON.stringify(flags));
    } catch (_) {
      /* ignore */
    }
    return flags;
  }

  function exportFullBackup() {
    return {
      exportedAt: new Date().toISOString(),
      clients: getClients(),
      projects: getProjects(),
      submissions: getSubmissions()
    };
  }

  function importFullBackup(parsed) {
    if (!parsed || typeof parsed !== "object") return false;
    const entries = [];
    if (Array.isArray(parsed.clients)) entries.push([KEYS.clients, parsed.clients]);
    if (Array.isArray(parsed.projects)) entries.push([KEYS.projects, parsed.projects]);
    if (Array.isArray(parsed.submissions)) entries.push([KEYS.submissions, parsed.submissions]);
    writeRecords(entries);
    return true;
  }

  function applyPublishedData(data) {
    if (!data) return;
    const marker = "escala_publicacao_dados";
    if (global.localStorage.getItem(marker) === JSON.stringify(data.version)) return;

    const clients = new Map(getClients().map(client => [client.id, client]));
    for (const client of data.clients) {
      const current = clients.get(client.id);
      if (!current || (current.demo && !client.demo)) clients.set(client.id, client);
    }

    const submissions = new Map(getSubmissions().filter(submission =>
      !DEMO_SUBMISSIONS.some(sample => sample.id === submission.id && sample.geradoEm === submission.geradoEm)
    ).map(submission => [submission.id, submission]));
    for (const submission of data.submissions) {
      if (!submissions.has(submission.id)) submissions.set(submission.id, submission);
    }
    const briefingKeys = new Set([...submissions.values()].map(briefingKey));
    const projects = new Map(getProjects().map(project => [project.id, project]));
    const keyOf = project => String(project.chave || "").trim().toUpperCase();
    const keyCounts = new Map();
    for (const project of projects.values()) {
      const key = keyOf(project);
      keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
    }

    const publishedIds = new Set(data.projects.map(project => project.id));
    const keepKey = project => {
      const key = keyOf(project);
      return !publishedIds.has(project.id) || !project.ganttBranches || keyCounts.get(key) === 1 || briefingKeys.has(key);
    };
    const reserved = new Set([...projects.values()].filter(keepKey).map(keyOf));
    for (const project of data.projects) {
      const current = projects.get(project.id);
      const sample = DEMO_PROJECTS.find(demo => demo.id === project.id);
      const isExample = sample && current && Object.keys(sample).every(field => current[field] === sample[field]);
      const record = current && !isExample ? { ...project, ...current } : { ...project };
      if (!current || !keepKey(current)) {
        const key = keyOf(project);
        record.chave = reserved.has(key) ? nextProjectKey([
          ...data.projects, ...[...reserved].map(chave => ({ chave }))
        ]) : project.chave;
        reserved.add(keyOf(record));
      }
      projects.set(record.id, record);
    }

    const peopleKey = "escala_equipe_v1";
    const activitiesKey = "escala_gantt_v1";
    const mergeList = (saved, published) => {
      const byId = new Map(published.map(item => [item.id, item]));
      for (const item of saved) byId.set(item.id, item);
      return [...byId.values()];
    };
    // Pessoas: junta campo a campo, para um dado publicado (ex.: aniversario) chegar a quem ja tinha a pessoa salva.
    const mergePeople = (saved, published) => {
      const byId = new Map(published.map(item => [item.id, item]));
      for (const item of saved) byId.set(item.id, { ...byId.get(item.id), ...item });
      return [...byId.values()];
    };
    writeRecords([
      [KEYS.clients, [...clients.values()]],
      [KEYS.projects, [...projects.values()]],
      [KEYS.submissions, [...submissions.values()]],
      [peopleKey, mergePeople(loadList(peopleKey, []), data.team)],
      [activitiesKey, mergeList(loadList(activitiesKey, []), data.activities)],
      [marker, data.version]
    ]);
  }

  function restoreDemos() {
    saveProjects(JSON.parse(JSON.stringify(DEMO_PROJECTS)));
    saveSubmissions(JSON.parse(JSON.stringify(DEMO_SUBMISSIONS)));
  }

  global.EscalaStore = {
    KEYS: KEYS,
    esc: esc,
    TIPOS_CONSTRUCAO: TIPOS_CONSTRUCAO,
    normalizaTipo: normalizaTipo,
    porteFields: porteFields,
    porteResumo: porteResumo,
    areaComumPerfil: areaComumPerfil,
    areaComumResumo: areaComumResumo,
    TIPOS_ANEXO: TIPOS_ANEXO,
    anexosResumo: anexosResumo,
    configuracaoTensaoResumo: configuracaoTensaoResumo,
    formatDate: formatDate,
    encodeKeyPayload: encodeKeyPayload,
    decodeKeyPayload: decodeKeyPayload,
    buildClientUrl: buildClientUrl,
    getProjects: getProjects,
    saveProjects: saveProjects,
    getClients: getClients,
    findClient: findClient,
    saveClient: saveClient,
    assignClient: assignClient,
    findProjectByKey: findProjectByKey,
    nextProjectKey: nextProjectKey,
    getSubmissions: getSubmissions,
    briefingKey: briefingKey,
    latestBriefingsByKey: latestBriefingsByKey,
    saveSubmissions: saveSubmissions,
    addSubmission: addSubmission,
    loadList: loadList,
    saveList: saveList,
    getFlags: getFlags,
    setFlag: setFlag,
    exportFullBackup: exportFullBackup,
    importFullBackup: importFullBackup,
    restoreDemos: restoreDemos
  };
  try { applyPublishedData(global.EscalaPublishedData); }
  catch (error) { console.error("Falha ao carregar os dados publicados da Escala.", error); }
})(window);
