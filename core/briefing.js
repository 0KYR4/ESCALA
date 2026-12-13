(function (global) {
  "use strict";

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
        return String(voltagem.justificativaCliente || "").trim() || "Outra configuração sem detalhes";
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

  global.EscalaBriefing = {
    TIPOS_CONSTRUCAO, normalizaTipo, porteFields, porteResumo, areaComumPerfil,
    areaComumResumo, TIPOS_ANEXO, anexosResumo, configuracaoTensaoResumo,
    esc, formatDate, decodeKeyPayload
  };
})(window);
