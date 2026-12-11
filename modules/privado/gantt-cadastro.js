const timeC = 'time-c-geral-xlsx-c02a80b6650e';
const appliedKey = 'escala_cadastro_gantt_' + timeC;
const bildKey = 'escala_bild_cadastro_real_v1';
const bildNames = ['Bild Desenvolvimento', 'Bild'];

// Empreendimentos identificados nos grupos de projetos. As referências são os IDs
// do export, para manter o vínculo mesmo que o título exibido no Gantt seja editado.
const catalog = [
  [bildNames, [
    ['2.1', 'Major Freire'],
    ['2.2', 'Ramon Urtiza'],
    ['4.2', 'Edifício Jorge Tibiriçá', 'Jorge Tibiriçá'],
    ['8.1', 'Casa Lebrinha'],
    ['8.2', 'Adolfo Pinheiro'],
    ['8.6', 'João Baldinato (Alborés)', 'João Baldinato', 'Alborés'],
    ['9.2', 'Antártica'],
    ['11.3', 'Núcleo Alpha'],
  ]],
  [['BP8'], [
    ['3.1', 'Guarulhos 03', 'Guarulhos Lote 03'],
    ['3.2', 'Comandante Sampaio'],
    ['3.6', 'Elói Mendes'],
    ['3.7', 'POP Osasco'],
    ['4.3', 'POP Granja'],
    ['4.6', 'Residencial Maro (Guarulhos 01)', 'Residencial Maro', 'Guarulhos 01', 'Guarulhos Lote 01'],
  ]],
  [['Direcional'], [
    ['3.3', 'Carlos Liviero'],
    ['8.3', 'Paim'],
    ['11.2', 'Cariris'],
  ]],
  [['Integra'], [
    ['3.4', 'Quintal 04'],
    ['4.7', 'Quintal 03'],
    ['4.8', 'Cupecê'],
    ['8.4', 'Osiris'],
    ['9.5', 'Edmundo Lins'],
  ]],
  [['Marquise'], [
    ['3.5', 'Jovita'],
    ['5.1', 'Carrão (Comendador Gil Pinheiro)', 'Carrão', 'Comendador Gil Pinheiro'],
    ['6.2', 'Clélia'],
  ]],
  [['Unitá'], [
    ['3.8', 'Vila das Belezas'],
    ['6.1', 'Vila Matilde'],
  ]],
  [['Árbore'], [
    ['4.1', 'Gyotoku'],
    ['6.3', 'Vista Park'],
    ['6.5', 'Osasco Quadra 03'],
    ['6.6', 'Harmonia'],
    ['6.7', 'Boituva Sky (Quadra D)', 'Boituva Sky'],
    ['6.8', 'Margaridas'],
  ]],
  [['Enplan'], [
    ['4.4', 'Capão Redondo'],
    ['4.5', 'Top Campo Limpo'],
  ]],
  [['HM'], [['4.9', 'Duque de Caxias']]],
  [['Lavita'], [['4.10', 'Esplêndida']]],
  [['Maxxin'], [
    ['7.1', 'Taboão'],
    ['7.2', 'Upsky'],
    ['9.1', 'Alto Obelisco (Poá)', 'Alto Obelisco'],
  ]],
  [['Rev3'], [
    ['8.5', 'Mármore'],
    ['9.7', 'Acari'],
  ]],
  [['Incorpx'], [
    ['9.3', 'Boulevard'],
    ['9.4', 'Odair Pacheco'],
  ]],
  [['Mundo Apto'], [['9.6', 'Voluntários da Pátria']]],
  [['Ribeira'], [['9.8', 'Julio Simões']]],
  [['Tarraf'], [
    ['9.9', 'Brasilia Square'],
    ['11.4', 'Quinta das Amoras'],
  ]],
  [['Ticem'], [['9.10', 'Grand Garden Maia']]],
  [['SPL'], [['11.1 12.1', 'Brisas Residence', 'Brisas']]],
];

const nameKey = value => String(value || '').normalize('NFD')
  .replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function upsertCatalog(store, base, clients, projects, branches) {
  const saved = window.EscalaGanttVinculos.load(base);
  const linkedIds = new Map(saved.tree.map(task => [task.uid, task.projectId]));
  const now = new Date().toISOString();

  for (const [[clientName, ...clientAliases], works] of catalog) {
    const clientNames = new Set([clientName, ...clientAliases].map(nameKey));
    const matchingClients = clients.filter(item => clientNames.has(nameKey(item.nome)));
    let client = matchingClients.find(item => !item.demo) || matchingClients[0];
    if (!client) {
      client = { id: 'cli_' + crypto.randomUUID(), nome: clientName, contato: '', email: '', telefone: '' };
      clients.push(client);
    }
    const clientIds = new Set([...matchingClients, client].map(item => item.id));

    for (const [refs, workName, ...workAliases] of works) {
      const ids = refs.split(' ').map(ref => 'instagantt-' + ref);
      const workNames = new Set([workName, ...workAliases].map(nameKey));
      const matchesName = item => workNames.has(nameKey(item.empreendimento));
      let project = projects.find(item => clientIds.has(item.clientId) && ids.some(uid => linkedIds.get(uid) === item.id)) ||
        projects.find(item => item.ganttBranches?.[timeC]?.some(uid => ids.includes(uid))) ||
        projects.find(item => clientIds.has(item.clientId) && matchesName(item)) ||
        projects.find(item => !item.clientId && clientNames.has(nameKey(item.proprietario)) && matchesName(item));
      if (!project) {
        const task = branches.get(ids[0]);
        project = {
          id: 'proj_' + crypto.randomUUID(), clientId: client.id, chave: store.nextProjectKey(projects),
          proprietario: client.nome, empreendimento: workName, cidadeUf: '',
          responsavel: task?.person || '', status: 'Aguardando',
          obs: task?.name.endsWith('CANCELADO') ? 'Cancelado no cronograma do TIME C – GERAL.' : '',
          updatedAt: now,
        };
        projects.push(project);
      } else if (!project.clientId) {
        project.clientId = client.id;
      }
      project.ganttBranches = { ...project.ganttBranches, [timeC]: ids };
    }
  }
}

function retireBildDemo(clients, projects, submissions, branches) {
  const demo = clients.find(item => item.id === 'cli_demo_2' && item.demo);
  if (demo) {
    const names = bildNames.map(nameKey);
    const real = clients.find(item => !item.demo && names.includes(nameKey(item.nome)));
    if (demo.contato === 'Eng. Carlos Mendes' && !demo.email && !demo.telefone) demo.contato = '';
    if (real) {
      for (const field of ['contato', 'email', 'telefone']) {
        if (!real[field] && demo[field]) real[field] = demo[field];
      }
      projects.filter(item => item.clientId === demo.id).forEach(item => { item.clientId = real.id; });
      clients.splice(clients.indexOf(demo), 1);
    } else {
      delete demo.demo;
    }
  }

  const isExample = item => item.id === 'SUB-DEMO-1' && item.geradoEm === '2026-12-07T10:30:00.000Z';
  const received = submissions.filter(item => !isExample(item));
  const exampleProject = projects.find(item => item.id === 'proj_demo_2' && item.chave === 'ESC-2026-02' &&
    nameKey(item.empreendimento) === nameKey('Edifício Jorge Tibiriçá'));
  if (exampleProject) {
    const hasBriefing = received.some(item => item.acesso?.chave === exampleProject.chave);
    if (exampleProject.obs === 'Exemplo de obra já respondida.') {
      exampleProject.obs = '';
      if (!hasBriefing && exampleProject.status === 'Recebido') exampleProject.status = 'Aguardando';
    }
    if (exampleProject.cidadeUf === 'Ribeirão Preto / SP') exampleProject.cidadeUf = '';
    if (exampleProject.responsavel === 'Marina Navarro') {
      exampleProject.responsavel = branches.get('instagantt-4.2')?.person || '';
    }
  }
  return received;
}

function importCatalog(store, base) {
  if (base.sourceId !== timeC || window.EscalaPublishedData?.ganttSource === base.sourceId) return;
  const applied = localStorage.getItem(appliedKey);
  const bildCleaned = localStorage.getItem(bildKey);
  if (applied && bildCleaned) return;

  const clients = store.getClients();
  const projects = store.getProjects();
  const branches = new Map(base.tree.map(task => [task.uid, task]));
  const submissions = bildCleaned ? undefined : retireBildDemo(clients, projects, store.getSubmissions(), branches);
  if (!applied) upsertCatalog(store, base, clients, projects, branches);
  store.importFullBackup({ clients, projects, submissions });
  localStorage.setItem(appliedKey, '1');
  localStorage.setItem(bildKey, '1');
}

try {
  importCatalog(window.EscalaStore, window.EscalaGanttBase);
} catch (error) {
  console.error('Falha ao carregar os cadastros do TIME C – GERAL.', error);
}
