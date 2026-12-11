(function (global) {
  function storageKey(base) {
    return 'instagantt_widget_v4_' + (base.sourceId || base.today);
  }

  function load(base, { restore = false } = {}) {
    let saved;
    if (!restore) {
      try {
        saved = JSON.parse(global.localStorage.getItem(storageKey(base)));
      } catch { /* Usa a base importada. */ }
    }
    const data = Array.isArray(saved?.tree) && Array.isArray(saved?.sections) ? saved : structuredClone(base);
    reconcileTaskOwners(data);
    applyImportedProjectLinks(base, data);
    return data;
  }

  function reconcileTaskOwners(data) {
    const team = global.EscalaEquipe;
    const normalize = task => {
      const id = team.memberId(task.personId || task.person);
      const name = team.canonicalName(id);
      if (name) Object.assign(task, { personId: id, person: name });
    };
    data.tree = data.tree.filter(task => task && typeof task === 'object');
    data.tree.forEach(normalize);
    const sections = new Map();
    for (const section of data.sections) {
      if (!section || typeof section.person !== 'string') continue;
      section.items = Array.isArray(section.items) ? section.items.filter(task => task && typeof task === 'object') : [];
      section.items.forEach(normalize);
      section.person = team.canonicalName(section.person) || section.person;
      const existing = sections.get(section.person);
      if (!existing) {
        sections.set(section.person, section);
        continue;
      }
      const taskIds = new Set(existing.items.map(task => task.uid).filter(Boolean));
      existing.items.push(...section.items.filter(task => !taskIds.has(task.uid)));
    }
    data.sections = [...sections.values()];
  }

  function applyImportedProjectLinks(base, data) {
    if (!base.sourceId) return;
    const store = global.EscalaStore || global.parent.EscalaStore;
    const projects = store?.getProjects() || [];
    const projectByTask = new Map(projects.flatMap(project =>
      (project.ganttBranches?.[base.sourceId] || []).map(uid => [uid, project.id])));
    for (const task of data.tree) {
      // Um vínculo salvo, inclusive vazio, representa uma escolha feita no painel.
      if (!Object.hasOwn(task, 'projectId') && projectByTask.has(task.uid)) {
        task.projectId = projectByTask.get(task.uid);
      }
    }
  }

  function ancestry(index, task) {
    const path = [];
    for (let parent = index.get(task.pid); parent; parent = index.get(parent.pid)) path.unshift(parent);
    return path;
  }

  function projectLink(index, task) {
    const path = [...ancestry(index, task), task];
    const source = path.findLast(node => node.projectId);
    return { id: source?.projectId || '' };
  }

  function projectUrl(id) {
    return '#/empreendimento/' + encodeURIComponent(id);
  }

  function taskUrl(uid) {
    return '?tarefa=' + encodeURIComponent(uid) + '#/gantt/gantt';
  }

  global.EscalaGanttVinculos = { storageKey, load, ancestry, projectLink, projectUrl, taskUrl };
})(window);
