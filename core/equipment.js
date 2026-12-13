(function (global) {
  "use strict";

  const MODEL_LISTS = {
    chuveiro: ["5.500W", "6.500W", "6.800W"],
    split: ["7.500 BTU/h", "9.000 BTU/h", "12.000 BTU/h", "18.000 BTU/h", "22.000 BTU/h", "24.000 BTU/h", "30.000 BTU/h"],
    multisplit: ["18.000 BTU/h", "24.000 BTU/h", "27.000 BTU/h", "37.000 BTU/h", "42.000 BTU/h", "51.000 BTU/h", "54.000 BTU/h", "72.000 BTU/h"],
    cooktop: ["1 Boca", "2 Bocas", "4 Bocas"],
    forno: ["Até 30 litros", "De 30 a 60 litros", "Acima de 60 litros"],
    lavalouca: ["6 Serviços", "8 Serviços", "10 Serviços", "12 Serviços", "14 Serviços"],
    secadora: ["10kg", "11kg", "12kg", "20kg"],
    lavaseca: [
      "Lava e Seca - 8,5kg (Lavagem) / 5kg (Secagem)",
      "Lava e Seca - 9kg (Lavagem) / 9kg (Secagem)",
      "Lava e Seca - 10kg (Lavagem) / 6kg (Secagem)",
      "Lava e Seca - 11kg (Lavagem) / 7kg (Secagem)",
      "Lava e Seca - 13kg (Lavagem) / 8kg (Secagem)",
      "Lava e Seca - 14kg (Lavagem) / 9kg (Secagem)"
    ],
    grill: ["até 1270VA", "acima de 1270VA"],
    sauna: ["3m³", "6m³", "7,5m³", "10m³", "12,5m³", "15m³", "18m³", "21m³", "25m³", "30m³", "36m³", "40m³", "50m³"]
  };

  const UNIT_EQUIPMENT_CATALOG = [
    { id: "chuveiro_eletrico", name: "Chuveiro elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.chuveiro, note: "Circuito exclusivo." },
    { id: "chuveiro_gas", name: "Chuveiro a gás", voltage: "-", impact: false, models: [], note: "Sem impacto na entrada de energia." },
    { id: "ac_split_1", name: "Ar-Condicionado Split 1", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "ac_split_2", name: "Ar-Condicionado Split 2", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "ac_split_3", name: "Ar-Condicionado Split 3", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "ac_multisplit", name: "Ar-Condicionado Multisplit", voltage: "220V", impact: true, models: MODEL_LISTS.multisplit, note: "Circuito exclusivo." },
    { id: "cooktop_eletrico", name: "Cooktop Elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.cooktop, note: "Inclusão impacta a entrada de energia." },
    { id: "cooktop_inducao", name: "Cooktop de Indução", voltage: "220V", impact: true, models: MODEL_LISTS.cooktop, note: "Inclusão impacta a entrada de energia." },
    { id: "forno_eletrico", name: "Forno Elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.forno, note: "Inclusão impacta a entrada de energia." },
    { id: "fogao_gas", name: "Fogão a gás", voltage: "127V", impact: false, models: [], note: "Apenas acionamento elétrico." },
    { id: "forno_gas", name: "Forno a gás", voltage: "127V", impact: false, models: [], note: "Apenas acionamento elétrico." },
    { id: "lava_louca_127", name: "Máquina de Lavar Louça (127V)", voltage: "127V", impact: false, models: MODEL_LISTS.lavalouca, note: "Sem circuito exclusivo." },
    { id: "lava_louca_220", name: "Máquina de Lavar Louça (220V)", voltage: "220V", impact: true, models: MODEL_LISTS.lavalouca, note: "Circuito exclusivo." },
    { id: "secadora_127", name: "Máquina de Secar Roupa (127V)", voltage: "127V", impact: false, models: MODEL_LISTS.secadora, note: "Sem circuito exclusivo." },
    { id: "secadora_220", name: "Máquina de Secar Roupa (220V)", voltage: "220V", impact: true, models: MODEL_LISTS.secadora, note: "Circuito exclusivo." },
    { id: "lava_seca_127", name: "Máquina Lava e Seca (127V)", voltage: "127V", impact: false, models: MODEL_LISTS.lavaseca, note: "Sem circuito exclusivo." },
    { id: "lava_seca_220", name: "Máquina Lava e Seca (220V)", voltage: "220V", impact: true, models: MODEL_LISTS.lavaseca, note: "Circuito exclusivo." },
    { id: "aspiracao_central", name: "Aspiração Central", voltage: "220V", impact: false, models: [], note: "" },
    { id: "churrasqueira_127", name: "Churrasqueira Elétrica (127V)", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "churrasqueira_220", name: "Churrasqueira Elétrica (220V)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "hidro_eletrica", name: "Banheira Hidromassagem (Aquec. Elétrico)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "microondas", name: "Forno Micro-ondas", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "exaustor", name: "Exaustor", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "depurador", name: "Depurador", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "grill_127", name: "Grill Elétrico (127V)", voltage: "127V", impact: false, models: MODEL_LISTS.grill, note: "Sem circuito exclusivo." },
    { id: "grill_220", name: "Grill Elétrico (220V)", voltage: "220V", impact: true, models: MODEL_LISTS.grill, note: "Circuito exclusivo." }
  ];

  const COMMON_EQUIPMENT_CATALOG = [
    { id: "cm_chuveiro_el", name: "Chuveiro elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.chuveiro, note: "Circuito exclusivo." },
    { id: "cm_ac_split_1", name: "Ar-Condicionado Split", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "cm_ac_multisplit", name: "Ar-Condicionado Multisplit", voltage: "220V", impact: true, models: MODEL_LISTS.multisplit, note: "Circuito exclusivo." },
    { id: "cm_cooktop_el", name: "Cooktop Elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.cooktop, note: "Impacta entrada de energia." },
    { id: "cm_cooktop_ind", name: "Cooktop de Indução", voltage: "220V", impact: true, models: MODEL_LISTS.cooktop, note: "Impacta entrada de energia." },
    { id: "cm_forno_el", name: "Forno Elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.forno, note: "Impacta entrada de energia." },
    { id: "cm_sauna", name: "Sauna", voltage: "220V", impact: true, models: MODEL_LISTS.sauna, note: "Alimentador exclusivo." },
    { id: "cm_lavadora_ind", name: "Lavadora Industrial", voltage: "220V", impact: true, models: [], note: "Impacta entrada de energia." },
    { id: "cm_secadora_ind", name: "Secadora Industrial", voltage: "220V", impact: true, models: [], note: "Impacta entrada de energia." },
    { id: "cm_churrasqueira_220", name: "Churrasqueira Elétrica (220V)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "cm_grill_220", name: "Grill Elétrico (220V)", voltage: "220V", impact: true, models: MODEL_LISTS.grill, note: "Circuito exclusivo." },
    { id: "cm_esteira", name: "Esteira (Academia)", voltage: "220V", impact: true, models: [], note: "Impacta entrada de energia." },
    { id: "cm_bicicleta", name: "Bicicleta Ergométrica", voltage: "127V", impact: false, models: [], note: "" },
    { id: "cm_chopeira_127", name: "Chopeira Elétrica (127V)", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "cm_chopeira_220", name: "Chopeira Elétrica (220V)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "cm_hidro", name: "Banheira Hidromassagem (Aquec. Elétrico)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "cm_ev_charger", name: "Carregador de Veículo Elétrico", voltage: "220V", impact: true, models: [], note: "Impacta entrada de energia." },
    { id: "cm_microondas", name: "Forno Micro-ondas", voltage: "127V", impact: false, models: [], note: "" }
  ];


  const COMMERCIAL_UNIT_CATALOG = [
    { id: "ac_split_1", name: "Ar-Condicionado Split", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "ac_multisplit", name: "Ar-Condicionado Multisplit", voltage: "220V", impact: true, models: MODEL_LISTS.multisplit, note: "Circuito exclusivo." },
    { id: "ac_cassete", name: "Ar-Condicionado Cassete / Piso-teto", voltage: "220V", impact: true, models: MODEL_LISTS.split, note: "Circuito exclusivo." },
    { id: "chuveiro_eletrico", name: "Chuveiro elétrico (vestiário)", voltage: "220V", impact: true, models: MODEL_LISTS.chuveiro, note: "Circuito exclusivo." },
    { id: "boiler", name: "Aquecedor de água elétrico (boiler)", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "microondas", name: "Forno Micro-ondas", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "cafeteira", name: "Cafeteira elétrica", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "cooktop_inducao", name: "Cooktop de Indução", voltage: "220V", impact: true, models: MODEL_LISTS.cooktop, note: "Inclusão impacta a entrada de energia." },
    { id: "forno_eletrico", name: "Forno Elétrico", voltage: "220V", impact: true, models: MODEL_LISTS.forno, note: "Inclusão impacta a entrada de energia." },
    { id: "fritadeira", name: "Fritadeira elétrica", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "chapa", name: "Chapa elétrica", voltage: "220V", impact: true, models: [], note: "Circuito exclusivo." },
    { id: "refrig_comercial", name: "Refrigeração comercial (câmara fria / balcão)", voltage: "220V", impact: true, models: [], note: "Impacta entrada de energia." },
    { id: "exaustor", name: "Exaustor", voltage: "127V", impact: false, models: [], note: "Sem circuito exclusivo." },
    { id: "letreiro", name: "Letreiro / fachada iluminada", voltage: "127V", impact: false, models: [], note: "" },
    { id: "rack_ti", name: "Rack de TI / servidor", voltage: "127V", impact: false, models: [], note: "" }
  ];

  const KIND_LOJA = "Loja / Sala";

  function unitKindsForTipo(tipo) {
    if (tipo === "Condomínio de Casas") return ["Casa"];
    if (tipo === "Condomínio de Prédios") return ["Apartamento"];
    if (tipo === "Misto (Residencial + Comercial)") return ["Apartamento", KIND_LOJA];
    if (tipo === "Comercial") return [KIND_LOJA];
    return ["Apartamento", "Casa"];
  }

  function unitCatalog(kind) {
    return kind === KIND_LOJA ? COMMERCIAL_UNIT_CATALOG : UNIT_EQUIPMENT_CATALOG;
  }

  const equipmentById = new Map(
    [...COMMERCIAL_UNIT_CATALOG, ...UNIT_EQUIPMENT_CATALOG, ...COMMON_EQUIPMENT_CATALOG]
      .map(item => [item.id, item])
  );

  function areaUnidadeTexto(u) {
    if (u.kind === "Casa") return "construída " + (u.area || "—") + " m² · lote " + (u.areaLote || "—") + " m²";
    return (u.area || "—") + " m²";
  }

  function summarizeEquipments(catalog, equipment = {}) {
    // A equipe pode receber uma ficha de uma versão anterior do catálogo.
    const entries = catalog || Object.keys(equipment).map(id => equipmentById.get(id) || { id, name: id });
    return entries.filter(item => equipment[item.id]?.enabled).map(item => {
      const current = equipment[item.id];
      const parts = [item.name];
      if (current.qty) parts.push(current.qty + "x");
      if (current.model && current.model !== "-") parts.push(current.model);
      return { text: parts.join(" · "), impact: item.impact };
    });
  }

  function summaryChips(list) {
    if (!list.length) return '<span class="summary-k">Nenhum equipamento selecionado.</span>';
    const chips = list.map(item => '<span class="summary-chip' + (item.impact ? " impact" : "") +
      '">' + global.EscalaBriefing.esc(item.text) + "</span>");
    return '<div class="summary-chips">' + chips.join("") + "</div>";
  }

  function countCriticalLoads(sub) {
    const common = sub.areaComum || {};
    const areas = [...(sub.unidades || []), common, ...(common.anexosLista || [])];
    let total = 0;
    for (const area of areas) {
      for (const [id, equipment] of Object.entries(area.equipments || {})) {
        if (equipment?.enabled && equipmentById.get(id)?.impact) total++;
      }
    }
    return total;
  }

  global.EscalaEquipment = {
    COMMON_EQUIPMENT_CATALOG, KIND_LOJA, unitKindsForTipo, unitCatalog,
    areaUnidadeTexto, summarizeEquipments, summaryChips, countCriticalLoads
  };
})(window);
