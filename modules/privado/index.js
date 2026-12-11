/* Cronograma, equipe e vínculos com a carteira de empreendimentos. */
import "./gantt.js?v=20261211-43";
import "./equipe-dados.js?v=20261211-1";
import "./gantt-dados.js";
import "./gantt-vinculos.js?v=20261211-14";
import "./gantt-cadastro.js?v=20261211";
import "./equipe.js?v=20261211-18";
import "./empreendimento-cronograma.js?v=20261211-15";

const css = document.createElement("link");
css.rel = "stylesheet";
css.href = new URL("./gantt.css?v=20261211-31", import.meta.url);
document.head.appendChild(css);
const detailsCss = document.createElement('link');
detailsCss.rel = 'stylesheet';
detailsCss.href = new URL('./gantt-detalhes.css?v=20261211-29', import.meta.url);
document.head.appendChild(detailsCss);
