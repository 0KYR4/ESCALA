import { phaseKey, phaseName, projectStages, stageFor } from './gantt-fases.js?v=20261211-15';

const store = window.EscalaStore;
const team = window.EscalaEquipe;
const links = window.EscalaGanttVinculos;
const esc = store.esc;

function phaseState(roots, children) {
  if (!roots.length) return 'unlinked';
  const leavesOf = task => children.has(task.uid) ? children.get(task.uid).flatMap(leavesOf) : [task];
  const leaves = roots.flatMap(leavesOf);
  const progress = task => task.done ? 100 : Number(task.pct) || 0;
  if (leaves.every(task => progress(task) >= 100)) return 'done';
  if (leaves.some(task => progress(task) > 0) || roots.some(task => !task._edited && progress(task) > 0)) return 'active';
  return 'pending';
}

function renderTasks(tasks, children, people) {
  return '<ul class="project-phase-tasks">' + tasks.map(task => {
    const owner = people.get(task.personId) || (team.isPerson(task.person) ? task.person : 'Sem responsável');
    const subtasks = children.get(task.uid);
    return '<li><div class="project-phase-task"><a class="equipe-task-link" href="' + esc(links.taskUrl(task.uid)) +
      '">' + esc(task.name) + '</a><span>' + esc(owner) + '</span></div>' +
      (subtasks ? renderTasks(subtasks, children, people) : '') + '</li>';
  }).join('') + '</ul>';
}

function renderPhase(phase, current, children, people) {
  const labels = { unlinked: 'Sem cronograma', inactive: 'Desativada', done: 'Concluída', active: 'Em andamento', pending: 'Não iniciada' };
  const groups = phase.roots.map(root => {
    const tasks = children.get(root.uid);
    const heading = tasks ? '<div class="project-phase-actions"><a class="btn-secondary-sm" href="' +
      esc(links.taskUrl(root.uid)) + '">Abrir fase no Gantt →</a></div>' : '';
    return renderTasks(tasks || [root], children, people) + heading;
  });
  return '<details class="project-phase' + (phase === current ? ' is-current' : '') + '"><summary>' +
    '<strong>' + esc(phase.name) + '</strong><span class="project-phase-status">' + labels[phase.state] +
    '</span><span class="client-chevron" aria-hidden="true"></span></summary>' +
    '<div class="project-phase-body">' + (groups.join('') || '<p class="admin-sub">' +
      (phase.state === 'inactive' ? 'Fase desativada nesta obra.' : 'Nenhuma tarefa vinculada a esta fase.') + '</p>') +
    '</div></details>';
}

const projectModule = window.EscalaModules.find(module => module.id === 'empreendimento');
if (projectModule) {
  const renderProject = projectModule.renderPage;
  projectModule.renderPage = function (routeId) {
    const page = renderProject.call(this, routeId);
    const project = store.getProjects().find(record => encodeURIComponent(record.id) === routeId);
    if (!project) return page;

    const base = window.EscalaGanttBase;
    const data = links.load(base);
    const inactive = links.inactiveTaskIds(data.tree);
    const index = new Map(data.tree.map(task => [task.uid, task]));
    const linked = data.tree.filter(task => links.projectLink(index, task).id === project.id);
    if (!linked.length) return page;

    const children = Map.groupBy(linked, task => task.pid);
    const activeChildren = Map.groupBy(linked.filter(task => !inactive.has(task.uid)), task => task.pid);
    const linkedIds = new Set(linked.map(task => task.uid));
    const stages = projectStages(base.tree);
    const phases = new Map(stages.map(stage => [stage.key, { name: stage.name, roots: [] }]));
    const branches = linked.filter(task => !linkedIds.has(task.pid));
    for (const branch of branches) {
      const branchPhases = stageFor(stages, branch.name) ? [branch] : children.get(branch.uid) || [branch];
      for (const task of branchPhases) {
        const key = stageFor(stages, task.name)?.key || phaseKey(task.name);
        if (!phases.has(key)) phases.set(key, { name: phaseName(task.name), roots: [] });
        phases.get(key).roots.push(task);
      }
    }
    const ordered = [...phases.values()];
    ordered.forEach(phase => {
      const active = phase.roots.filter(task => !inactive.has(task.uid));
      phase.state = phase.roots.length && !active.length ? 'inactive' : phaseState(active, activeChildren);
      phase.roots = active;
    });
    const current = ordered.find(phase => phase.state === 'active');
    const next = ordered.find(phase => phase.state === 'pending' || phase.state === 'unlinked');
    const stage = current ? 'Estágio atual · ' + current.name :
      next ? 'Próximo estágio · ' + next.name :
      ordered.some(phase => phase.state === 'done') ? 'Cronograma concluído' : 'Sem fases ativas';
    const people = new Map(team.list().map(person => [person.id, person.name]));
    const timeline = '<section class="project-panel project-history project-schedule" aria-labelledby="project-schedule-title">' +
      '<h2 class="summary-title" id="project-schedule-title">Fases do cronograma</h2>' +
      '<div class="project-phases">' + ordered.map(phase => renderPhase(phase, current, activeChildren, people)).join('') + '</div></section>';

    const bind = page.section.bind;
    page.section.bind = (mount, ctx) => {
      mount.querySelector('.project-head .admin-title').insertAdjacentHTML(
        'afterend', '<span class="badge-soft project-stage">' + esc(stage) + '</span>');
      mount.querySelector('.project-overview').insertAdjacentHTML('afterend', timeline);
      bind(mount, ctx);
    };
    return page;
  };
}
