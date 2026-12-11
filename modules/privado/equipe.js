import { phaseKey, phaseName, projectStages, stageFor } from './gantt-fases.js?v=20261211-15';

const store = window.EscalaStore;
const team = window.EscalaEquipe;
const links = window.EscalaGanttVinculos;
const esc = store.esc;
const statusLabels = { all: 'Todas', open: 'Em aberto', late: 'Em atraso', done: 'Concluídas' };
const dueFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' });

function render(assigned, people) {
  return '<form class="equipe-form" id="equipeForm">' +
    '<label class="field">Nome da pessoa<input class="input" name="person" maxlength="100" required></label>' +
    '<button class="btn-primary btn-compact" type="submit">Adicionar pessoa</button>' +
    '<p id="equipeFeedback" role="status"></p></form>' +
    '<ul class="admin-list equipe-list" aria-label="Pessoas cadastradas">' +
    people.map(person => {
      const url = '#/equipe/' + encodeURIComponent(person.id);
      const B = window.EscalaAniversario;
      const isToday = B && person.aniversario && B.birthdaysToday().some(p => p.name === person.name);
      return '<li><div><a class="equipe-task-link" href="' + url + '">' + esc(person.name) + '</a>' +
        (isToday ? ' <span class="equipe-bday-today">Aniversário hoje 🎂</span>' : '') +
        '<div class="admin-row-meta">' + taskCount(assigned.get(person.id)?.length || 0) + '</div></div>' +
        '<div class="equipe-row-actions"><label class="equipe-bday">Aniversário' +
        '<input class="input" data-bday="' + esc(person.id) + '" value="' + esc(B ? B.formatBirthday(person.aniversario) : '') +
        '" placeholder="dd/mm" inputmode="numeric" maxlength="5" autocomplete="off" aria-label="Aniversário de ' + esc(person.name) + ' (dia/mês)"></label>' +
        '<a class="btn-secondary-sm" href="' + url + '">Abrir painel →</a></div></li>';
    }).join('') + '</ul>';
}

function taskCount(count) {
  return count + (count === 1 ? ' tarefa' : ' tarefas');
}

function taskStatus(task, today) {
  if (task.done || Number(task.pct) >= 100) return 'done';
  return task.due && task.due < today ? 'late' : 'open';
}

function workPhase(path, branch, stages, parents) {
  const branchIndex = path.indexOf(branch);
  const node = stageFor(stages, branch.name) ? branch : path[branchIndex + 1];
  if (node) {
    const stage = stageFor(stages, node.name);
    if (stage) return { ...stage, uid: node.uid };
    if (node.ganttPhase || parents.has(node.uid)) return { key: phaseKey(node.name), name: phaseName(node.name), order: stages.length, uid: node.uid };
  }
  return { key: '', name: 'Sem fase definida', order: stages.length + 1 };
}

function groupTasks(rows, data, stages) {
  const index = new Map(data.tree.map(task => [task.uid, task]));
  const parents = new Set(data.tree.map(task => task.pid));
  const projects = new Map(store.getProjects().map(project => [project.id, project]));
  const groups = new Map();
  for (const row of rows) {
    const path = [...links.ancestry(index, row.task), row.task];
    const link = links.projectLink(index, row.task);
    const project = projects.get(link.id);
    const parent = path.at(-2);
    const parentGroup = path.at(-3);
    const phase = project ? workPhase(path, link.root, stages, parents) : {
      key: parent?.uid || '',
      name: [parentGroup && !parentGroup.sec ? parentGroup.name : '', parent?.name].filter(Boolean).join(' · ') || 'Sem fase definida',
      order: 0,
    };
    const key = project?.id || '';
    if (!groups.has(key)) groups.set(key, { project, phases: new Map() });
    const phases = groups.get(key).phases;
    if (!phases.has(phase.key)) phases.set(phase.key, { ...phase, rows: [] });
    phases.get(phase.key).rows.push({ ...row, phaseTask: phase.uid === row.task.uid });
  }
  const withoutProject = groups.get('');
  groups.delete('');
  return withoutProject ? [...groups.values(), withoutProject] : [...groups.values()];
}

function renderTask({ task, status, phaseTask }) {
  const due = task.due ? new Date(task.due + 'T12:00:00') : null;
  const deadline = due && !Number.isNaN(due.getTime()) ?
    '<time class="equipe-task-due" datetime="' + esc(task.due) + '">Prazo ' +
      esc(dueFormat.formatToParts(due).filter(part => part.type !== 'literal').map(part => part.value.replace('.', '')).join('/')) + '</time>' :
    '<span class="equipe-task-due">Sem prazo</span>';
  const name = phaseTask ? 'Abrir fase no Gantt' : esc(task.name);
  const label = phaseTask ? ' aria-label="Abrir fase ' + esc(task.name) + ' no Gantt"' : '';
  return '<li class="equipe-task-row"><a class="equipe-task-link" href="' + esc(links.taskUrl(task.uid)) + '"' + label + '>' +
    name + '</a>' + deadline + '<span class="equipe-task-status" data-state="' + status + '">' +
    (status === 'done' ? 'Concluída' : statusLabels[status]) + '</span></li>';
}

function renderWorkGroups(groups, filter) {
  const cards = groups.map(({ project, phases }) => {
    const visible = [...phases.values()].map(phase => ({
      ...phase, rows: phase.rows.filter(row => filter === 'all' || row.status === filter),
    })).filter(phase => phase.rows.length).sort((a, b) => a.order - b.order);
    if (!visible.length) return '';
    const first = visible.find(phase => phase.rows.some(row => row.status !== 'done')) || visible[0];
    const title = project ? '<span class="key-pill">' + esc(project.chave) + '</span><h2>' +
      esc(project.empreendimento) + '</h2>' : '<h2>Sem empreendimento vinculado</h2>';
    const link = project ? '<a class="btn-secondary-sm is-strong equipe-open-work" href="' +
      esc(links.projectUrl(project.id)) + '">Abrir empreendimento →</a>' : '';
    return '<article class="project-panel equipe-work"><header class="equipe-work-head"><div class="admin-row-title">' +
      title + '</div>' + link + '</header><div class="equipe-work-phases">' + visible.map(phase =>
      '<details class="project-phase equipe-phase"' + (filter !== 'all' || phase === first ? ' open' : '') + '><summary>' +
      '<strong>' + esc(phase.name) + '</strong><span class="project-phase-status">' + taskCount(phase.rows.length) +
      '</span><span class="client-chevron" aria-hidden="true"></span></summary>' +
      '<ul class="equipe-tasks" aria-label="' + esc(phase.name) + '">' + phase.rows.map(renderTask).join('') + '</ul></details>'
    ).join('') + '</div></article>';
  }).join('');
  return cards || '<p class="admin-sub" role="status">Nenhuma tarefa com este status.</p>';
}

function renderDashboard(person, tasks, data, stages) {
  const title = '<header class="module-head equipe-head"><h1 class="admin-title">' +
    esc(person.name) + '</h1><p class="admin-sub">Tarefas atribuídas</p></header>';
  if (!tasks.length) return { title: person.name, html: title + '<p class="admin-sub">Nenhuma tarefa atribuída.</p>' };

  const priority = { late: 0, open: 1, done: 2 };
  const rows = tasks.map(task => ({ task, status: taskStatus(task, data.today) }))
    .sort((a, b) => priority[a.status] - priority[b.status] || (a.task.due || '9999').localeCompare(b.task.due || '9999'));
  const counts = Map.groupBy(rows, row => row.status);
  const groups = groupTasks(rows, data, stages);
  const filters = '<div class="segmented admin-filter equipe-filters" role="group" aria-label="Filtrar tarefas por status">' +
    Object.entries(statusLabels).map(([key, label]) => '<button type="button" data-status="' + key +
      '" aria-controls="equipeWorks" aria-pressed="' + (key === 'all') + '"' + (key === 'all' ? ' class="active"' : '') +
      '>' + label + ' <span class="filter-count">' + (key === 'all' ? rows.length : counts.get(key)?.length || 0) +
      '</span></button>').join('') + '</div>';
  const bind = mount => {
    const toolbar = mount.querySelector('.equipe-filters');
    const cards = mount.querySelector('#equipeWorks');
    toolbar.addEventListener('click', event => {
      const button = event.target.closest('button[data-status]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      toolbar.querySelectorAll('button').forEach(tab => {
        tab.setAttribute('aria-pressed', String(tab === button));
        tab.classList.toggle('active', tab === button);
      });
      cards.innerHTML = renderWorkGroups(groups, button.dataset.status);
    });
  };
  return {
    title: person.name, section: { bind },
    html: title + filters + '<div class="equipe-works" id="equipeWorks">' + renderWorkGroups(groups, 'all') + '</div>',
  };
}

function renderPage(personId) {
  const base = window.EscalaGanttBase;
  const data = links.load(base);
  const inactive = links.inactiveTaskIds(data.tree);
  const people = team.include(data.tree.map(task => task.person));
  const assigned = Map.groupBy(data.tree.filter(task => !task.sec && !inactive.has(task.uid)),
    task => team.memberId(task.personId || task.person));
  if (!personId || personId === 'pessoas') return {
    section: { bind },
    html: '<header class="module-head"><h1 class="admin-title">Equipe</h1></header>' + render(assigned, people)
  };
  let id;
  try { id = team.memberId(decodeURIComponent(personId)); } catch { /* Rota inválida. */ }
  const person = people.find(member => member.id === id);
  if (!person) return { html: '<h1 class="admin-title">Colaborador não encontrado</h1>' };
  return renderDashboard(person, assigned.get(person.id) || [], data, projectStages(base.tree));
}

function bindBirthdays(mount, ctx) {
  const B = window.EscalaAniversario;
  mount.querySelectorAll('[data-bday]').forEach(input => {
    input.addEventListener('change', () => {
      const value = B.parseBirthday(input.value);
      if (value === null) {
        input.setAttribute('aria-invalid', 'true');
        ctx.toast('Data inválida. Use dia/mês, como 15/03.');
        return;
      }
      input.removeAttribute('aria-invalid');
      try { team.update(input.dataset.bday, { aniversario: value }); }
      catch { ctx.toast('Não foi possível guardar neste navegador.'); return; }
      input.value = B.formatBirthday(value);
      ctx.toast(value ? 'Aniversário salvo: ' + B.longBirthday(value) + '.' : 'Aniversário removido.');
    });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
  });
}

function bind(mount, ctx) {
  bindBirthdays(mount, ctx);
  const form = mount.querySelector('#equipeForm');
  form.onsubmit = event => {
    event.preventDefault();
    const name = form.elements.person.value.trim();
    const feedback = mount.querySelector('#equipeFeedback');
    if (!team.isPerson(name)) { feedback.textContent = 'Informe o nome de uma pessoa.'; return; }
    if (team.list().some(person => person.id === team.memberId(name))) {
      feedback.textContent = 'Essa pessoa já está na equipe.';
      return;
    }
    try { team.include([name], { requireWrite: true }); } catch { feedback.textContent = 'Não foi possível guardar a pessoa neste navegador.'; return; }
    ctx.render();
    mount.querySelector('#equipeForm input').focus();
    ctx.toast('Pessoa adicionada à equipe.');
  };
}

window.EscalaModules.push({
  id: 'equipe', order: 91, title: 'Equipe', kicker: 'Pessoas',
  description: 'Painel de tarefas e empreendimentos de cada colaborador.',
  renderPage
});
