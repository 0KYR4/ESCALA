(function (global) {
  function load(base, { restore = false } = {}) {
    const data = restore ? structuredClone(base) : global.EscalaWorkspace.read("weekly");
    reconcileTaskOwners(data);
    applyImportedProjectLinks(base, data);
    return data;
  }

  function reconcileTaskOwners(data) {
    const team = global.EscalaEquipe;
    const normalize = task => {
      for (const field of ['name', 'label', 'displayTitle']) {
        if (typeof task[field] === 'string') task[field] = taskName(task[field]);
      }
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

  function taskName(name) {
    return name.replace(/\s+[-–—]\s*\d+\s+dias?(?:\s+(?:úteis|corridos))?(?=\s+(?:[-–—])\s|\s*$)/giu, '').trim();
  }

  function inactiveTaskIds(tree) {
    const pending = tree.filter(task => task.phaseInactive);
    const inactive = new Set();
    if (!pending.length) return inactive;
    const children = Map.groupBy(tree, task => task.pid);
    while (pending.length) {
      const { uid } = pending.pop();
      if (inactive.has(uid)) continue;
      inactive.add(uid);
      pending.push(...(children.get(uid) || []));
    }
    return inactive;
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
    const source = path.find(node => node.projectId);
    return { id: source?.projectId || '', root: source };
  }

  function projectUrl(id) {
    return '#/empreendimento/' + encodeURIComponent(id);
  }

  function taskUrl(uid) {
    return '?tarefa=' + encodeURIComponent(uid) + '#/gantt/gantt';
  }

  function progressOf(task) {
    return task.done ? 100 : Math.max(0, Math.min(100, parseFloat(task.pct ?? task.prog) || 0));
  }

  function computeTreeMeta(nodes, inactive = inactiveTaskIds(nodes)) {
    const parentsWithInactivePhases = new Set(nodes.filter(node => node.phaseInactive).map(node => node.pid));
    nodes = nodes.filter(node => !inactive.has(node.uid));
    const meta = {}, chMap = {};
    nodes.forEach(n => {
      meta[n.uid] = {
        start: n.start||'', due: n.due||'', pct: progressOf(n),
        leaves: 0, completedUnits: 0,
        eh: Number(n.eh || 0), ah: Number(n.ah || 0), ec: Number(n.ec || 0), ac: Number(n.ac || 0),
      };
      if (n.pid) (chMap[n.pid] = chMap[n.pid]||[]).push(n);
    });
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i], m = meta[n.uid], ch = chMap[n.uid];
      if ((!ch || !ch.length) && parentsWithInactivePhases.has(n.uid)) {
        Object.assign(m, { start: '', due: '', pct: 0, eh: 0, ah: 0, ec: 0, ac: 0 });
      } else if (!ch || !ch.length) { m.leaves = 1; m.completedUnits = m.pct / 100; }
      else {
        let minS = '', maxD = '', sumL = 0, sumDL = 0, eh = 0, ah = 0, ec = 0, ac = 0;
        ch.forEach(c => {
          const cm = meta[c.uid];
          const start = cm.start || cm.due;
          const due = cm.due || cm.start;
          if (start && (!minS || start < minS)) minS = start;
          if (due && (!maxD || due > maxD)) maxD = due;
          sumL += cm.leaves; sumDL += cm.completedUnits;
          eh += cm.eh; ah += cm.ah; ec += cm.ec; ac += cm.ac;
        });
        m.start = minS; m.due = maxD; m.leaves = sumL; m.completedUnits = sumDL;
        m.eh = eh || Number(n.eh || 0); m.ah = ah || Number(n.ah || 0);
        m.ec = ec || Number(n.ec || 0); m.ac = ac || Number(n.ac || 0);
        m.pct = n._edited ? (sumL ? Math.round((sumDL/sumL)*100) : 0) : (n.origPct ?? n.pct ?? 0);
      }
    }
    return meta;
  }
  global.EscalaGanttVinculos = { progressOf, computeTreeMeta, load, taskName, inactiveTaskIds, ancestry, projectLink, projectUrl, taskUrl };
})(window);
