/*
 * Tensão e concessionária sugeridas pela cidade da obra.
 *
 * É uma SUGESTÃO: a tensão pode variar dentro do mesmo estado e até da mesma cidade.
 * O formulário mostra a sugestão com o aviso para confirmar com a concessionária.
 *
 * Fontes (levantamento de dez/2026, sem tabela oficial única da ANEEL):
 *  - https://ecoviagem.com.br/blogs/frederico-pimentel/voltagem-das-cidades-brasileiras-127v-ou-220v/
 *  - https://manualdoseletrodomesticos.com/voltagem
 * Para ampliar: inclua cidades em CIDADES (chave "UF|cidade" sem acento, minúsculas).
 */
(function (global) {
  "use strict";

  const T127 = "127 / 220 V";
  const T220 = "220 / 380 V";

  // Padrão por estado. varia: a tensão muda conforme a cidade (não sugerir pelo estado).
  const ESTADOS = {
    AC: { distribuidoras: ["Energisa Acre"], tensao: T127 },
    AL: { distribuidoras: ["Equatorial Alagoas"], tensao: T220 },
    AP: { distribuidoras: ["Equatorial Amapá"], tensao: T127 },
    AM: { distribuidoras: ["Âmbar Energia (antiga Amazonas Energia)"], tensao: T127 },
    BA: { distribuidoras: ["Neoenergia Coelba"], tensao: null, varia: true, nota: "Na Bahia a Coelba atende 299 municípios em 220 V e 118 em 127 V." },
    CE: { distribuidoras: ["Enel Ceará"], tensao: T220 },
    DF: { distribuidoras: ["Neoenergia Brasília"], tensao: T220 },
    ES: { distribuidoras: ["EDP Espírito Santo"], tensao: T127, nota: "Algumas cidades do sul do estado podem receber 220 V." },
    GO: { distribuidoras: ["Equatorial Goiás"], tensao: T220 },
    MA: { distribuidoras: ["Equatorial Maranhão"], tensao: T220 },
    MT: { distribuidoras: ["Energisa Mato Grosso"], tensao: T127, nota: "Algumas áreas do interior podem receber 220 V." },
    MS: { distribuidoras: ["Energisa Mato Grosso do Sul"], tensao: T127 },
    MG: { distribuidoras: ["Cemig"], tensao: T127, nota: "Algumas cidades são atendidas por outras distribuidoras." },
    PA: { distribuidoras: ["Equatorial Pará"], tensao: T127 },
    PB: { distribuidoras: ["Energisa Paraíba"], tensao: T220 },
    PR: { distribuidoras: ["Copel"], tensao: T127 },
    PE: { distribuidoras: ["Neoenergia Pernambuco"], tensao: T220 },
    PI: { distribuidoras: ["Equatorial Piauí"], tensao: T220 },
    RJ: { distribuidoras: ["Light", "Enel Rio"], tensao: T127 },
    RN: { distribuidoras: ["Neoenergia Cosern"], tensao: T220 },
    RS: { distribuidoras: ["RGE (CPFL)", "CEEE Equatorial"], tensao: null, varia: true, nota: "No Rio Grande do Sul a tensão varia por cidade e até por região da cidade." },
    RO: { distribuidoras: ["Energisa Rondônia"], tensao: T127 },
    RR: { distribuidoras: ["Âmbar Energia (antiga Roraima Energia)"], tensao: null, varia: true, nota: "Em Roraima a norma prevê 127 V e 220 V sem indicar onde vale cada uma." },
    SC: { distribuidoras: ["Celesc"], tensao: T220 },
    SP: { distribuidoras: ["Enel São Paulo", "CPFL Paulista", "CPFL Piratininga", "EDP São Paulo", "Elektro (Neoenergia)"], tensao: T127 },
    SE: { distribuidoras: ["Energisa Sergipe"], tensao: T127, nota: "Algumas áreas do interior podem receber 220 V." },
    TO: { distribuidoras: ["Energisa Tocantins"], tensao: T220 }
  };

  // Cidades conhecidas. tensao null = varia na própria cidade (só mostra a concessionária).
  const CIDADES = {
    // Capitais
    "AC|rio branco": { distribuidora: "Energisa Acre", tensao: T127 },
    "AL|maceio": { distribuidora: "Equatorial Alagoas", tensao: T220 },
    "AP|macapa": { distribuidora: "Equatorial Amapá", tensao: T127 },
    "AM|manaus": { distribuidora: "Âmbar Energia (antiga Amazonas Energia)", tensao: T127 },
    "BA|salvador": { distribuidora: "Neoenergia Coelba", tensao: T127 },
    "CE|fortaleza": { distribuidora: "Enel Ceará", tensao: T220 },
    "DF|brasilia": { distribuidora: "Neoenergia Brasília", tensao: T220 },
    "ES|vitoria": { distribuidora: "EDP Espírito Santo", tensao: T127 },
    "GO|goiania": { distribuidora: "Equatorial Goiás", tensao: T220 },
    "MA|sao luis": { distribuidora: "Equatorial Maranhão", tensao: T220 },
    "MT|cuiaba": { distribuidora: "Energisa Mato Grosso", tensao: T127 },
    "MS|campo grande": { distribuidora: "Energisa Mato Grosso do Sul", tensao: T127 },
    "MG|belo horizonte": { distribuidora: "Cemig", tensao: T127 },
    "PA|belem": { distribuidora: "Equatorial Pará", tensao: T127 },
    "PB|joao pessoa": { distribuidora: "Energisa Paraíba", tensao: T220 },
    "PR|curitiba": { distribuidora: "Copel", tensao: T127 },
    "PE|recife": { distribuidora: "Neoenergia Pernambuco", tensao: T220 },
    "PI|teresina": { distribuidora: "Equatorial Piauí", tensao: T220 },
    "RJ|rio de janeiro": { distribuidora: "Light", tensao: T127 },
    "RN|natal": { distribuidora: "Neoenergia Cosern", tensao: T220 },
    "RS|porto alegre": { distribuidora: "CEEE Equatorial", tensao: null, nota: "Em Porto Alegre há 127 V e 220 V, conforme o endereço." },
    "RO|porto velho": { distribuidora: "Energisa Rondônia", tensao: T127 },
    "SC|florianopolis": { distribuidora: "Celesc", tensao: T220 },
    "SP|sao paulo": { distribuidora: "Enel São Paulo", tensao: T127 },
    "SE|aracaju": { distribuidora: "Energisa Sergipe", tensao: T127 },
    "TO|palmas": { distribuidora: "Energisa Tocantins", tensao: T220 },
    // Bahia: cidades em 127 V
    "BA|lauro de freitas": { distribuidora: "Neoenergia Coelba", tensao: T127 },
    "BA|camacari": { distribuidora: "Neoenergia Coelba", tensao: T127 },
    "BA|feira de santana": { distribuidora: "Neoenergia Coelba", tensao: T127 },
    "BA|ilheus": { distribuidora: "Neoenergia Coelba", tensao: T127 },
    // Espírito Santo: podem receber 220 V
    "ES|alegre": { distribuidora: "EDP Espírito Santo", tensao: null, nota: "Pode receber 220 V; confirme." },
    "ES|guacui": { distribuidora: "EDP Espírito Santo", tensao: null, nota: "Pode receber 220 V; confirme." },
    // Rio de Janeiro
    "RJ|niteroi": { distribuidora: "Enel Rio", tensao: T127 },
    // Rio Grande do Sul
    "RS|caxias do sul": { distribuidora: "RGE (CPFL)", tensao: T220 },
    "RS|canoas": { distribuidora: "RGE (CPFL)", tensao: null, nota: "127 V ou 220 V conforme a região da cidade." },
    "RS|sao leopoldo": { distribuidora: "RGE (CPFL)", tensao: null, nota: "127 V ou 220 V conforme a região da cidade." },
    "RS|nova santa rita": { distribuidora: "RGE (CPFL)", tensao: null, nota: "127 V ou 220 V conforme a região da cidade." },
    "RS|general camara": { distribuidora: "RGE (CPFL)", tensao: null, nota: "127 V ou 220 V conforme a região da cidade." },
    // Santa Catarina
    "SC|joinville": { distribuidora: "Celesc", tensao: T220 },
    // São Paulo
    "SP|campinas": { distribuidora: "CPFL Paulista", tensao: T127 },
    "SP|ribeirao preto": { distribuidora: "CPFL Paulista", tensao: T127 },
    "SP|olimpia": { distribuidora: "CPFL Paulista", tensao: T127 },
    "SP|santos": { distribuidora: "CPFL Piratininga", tensao: T127 },
    "SP|sorocaba": { distribuidora: "CPFL Piratininga", tensao: T127 },
    "SP|indaiatuba": { distribuidora: "CPFL Piratininga", tensao: T127 },
    "SP|sao jose dos campos": { distribuidora: "EDP São Paulo", tensao: T127 }
  };

  function normaliza(txt) {
    return String(txt || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  // Aceita "Ribeirão Preto / SP", "Ribeirão Preto - SP" ou "Ribeirão Preto, SP".
  function separaCidadeUf(cidadeUf) {
    const m = String(cidadeUf || "").match(/^(.*?)[\s]*[\/\-,][\s]*([A-Za-z]{2})\s*$/);
    if (!m) return null;
    return { cidade: m[1].trim(), uf: m[2].toUpperCase() };
  }

  // Retorna { tensao, distribuidora, nivel: "cidade" | "estado", nota } ou null.
  function sugerir(cidadeUf) {
    const p = separaCidadeUf(cidadeUf);
    if (!p || !ESTADOS[p.uf]) return null;
    const est = ESTADOS[p.uf];
    const cid = CIDADES[p.uf + "|" + normaliza(p.cidade)];
    if (cid) {
      return { cidade: p.cidade, uf: p.uf, tensao: cid.tensao, distribuidora: cid.distribuidora, nivel: "cidade", nota: cid.nota || "" };
    }
    return {
      cidade: p.cidade,
      uf: p.uf,
      tensao: est.varia ? null : est.tensao,
      distribuidora: est.distribuidoras.length === 1 ? est.distribuidoras[0] : "",
      distribuidorasDoEstado: est.distribuidoras,
      nivel: "estado",
      nota: est.nota || ""
    };
  }

  global.EscalaTensao = { sugerir: sugerir, T127: T127, T220: T220 };
})(window);
