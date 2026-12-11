import './equipe-dados.js?v=20261211-1';

export const phaseName = name => window.EscalaGanttVinculos.taskName(name).replace(/\s*[-–—]\s*sem cronograma\s*$/iu, '').trim();
export const phaseKey = name => window.EscalaEquipe.identity(phaseName(name)).replace(/[^a-z0-9]/g, '');

export function projectStages(tree) {
  const root = tree.find(task => task.sec && phaseKey(task.name) === 'template');
  if (!root) return [];
  const children = Map.groupBy(tree, task => task.pid);
  const templates = (children.get(root.uid) || [])
    .filter(task => phaseKey(task.name) === 'clienteprojetoconcessionaria')
    .map(task => children.get(task.uid) || []);
  // A versão mais completa inclui Viabilidade e Início de Obra.
  const complete = templates.reduce((longest, stages) => stages.length > longest.length ? stages : longest, []);
  return complete.map((task, order) => {
    const name = phaseName(task.name);
    const key = phaseKey(name);
    const aliases = name.split(/\s+[-/]\s+/u).map(phaseKey);
    return { uid: task.uid, name, key, order, aliases };
  });
}

export function stageFor(stages, name) {
  const key = phaseKey(name);
  return stages.find(stage => stage.key === key || stage.aliases.includes(key));
}

// O painel de tarefas do Gantt é montado no mesmo documento do painel.
window.EscalaGanttFases = { projectStages, stageFor, phaseKey };
