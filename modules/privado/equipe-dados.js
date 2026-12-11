(function (global) {
  const key = 'escala_equipe_v1';
  const initial = [
    ['Adriano Oliveira', 'Adriano'],
    ['Bruno Reis', 'Bruno'],
    ['Caique Paixão', 'Caique'],
    ['Gabriel Casula', 'Gabriel C.', 'Gabriel C'],
    ['Gabriel Negrisoli Garcia', 'Gabriel N.', 'Gabriel N'],
    ['Isabelly Nascimento', 'Isabelly'],
    ['Maria Gabriela de Souza Ferreira', 'Maria Gabriela'],
    ['Marina'],
    ['Matheus Silva', 'Matheus'],
    ['Pablo Luiz Alves', 'Pablo'],
    ['Pedro Henrique do Nascimento Dias', 'Pedro'],
    ['Ricardo Oliveira'],
    ['Thales Morais', 'Thales'],
    ['Valdinete']
  ];
  const identity = name => String(name || '').trim().replace(/\s+/g, ' ').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
  const isPerson = name => !['', '-', '—', 'sem responsavel', 'ausencias (time c)'].includes(identity(name));
  const names = new Map(initial.map(([name]) => [identity(name), name]));
  const aliases = new Map(initial.flatMap(([name, ...shortNames]) => shortNames.map(alias => [identity(alias), identity(name)])));

  function memberId(value) {
    const id = identity(value);
    return aliases.get(id) || id;
  }

  function canonicalName(value) {
    return names.get(memberId(value));
  }

  function list() {
    let saved;
    try { saved = JSON.parse(global.localStorage.getItem(key)); } catch { /* Usa o cadastro inicial. */ }
    if (!Array.isArray(saved)) saved = [...names].map(([id, name]) => ({ id, name }));
    const members = new Map();
    for (const person of saved) {
      if (typeof person?.name !== 'string' || !isPerson(person.name)) continue;
      const id = memberId(person.id || person.name);
      const name = canonicalName(id) || person.name.trim();
      const existing = members.get(id);
      if (!existing || identity(person.name) === id) members.set(id, { ...existing, ...person, id, name });
    }
    const people = [...members.values()];
    if (people.length !== saved.length || people.some((person, index) =>
      person.id !== saved[index].id || person.name !== saved[index].name)) {
      try { global.localStorage.setItem(key, JSON.stringify(people)); } catch { /* A lista continua disponível. */ }
    }
    return people.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  function include(incomingNames, { requireWrite = false } = {}) {
    const people = list();
    const identities = new Set(people.map(person => person.id));
    let changed = false;
    for (const raw of incomingNames) {
      const name = String(raw || '').trim();
      const id = memberId(name);
      if (!isPerson(name) || identities.has(id)) continue;
      identities.add(id);
      people.push({ id, name: canonicalName(id) || name });
      changed = true;
    }
    if (changed) {
      try { global.localStorage.setItem(key, JSON.stringify(people)); }
      catch (error) { if (requireWrite) throw error; }
    }
    return people.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  // Atualiza dados de uma pessoa (ex.: aniversario). Valor vazio apaga o campo.
  function update(id, patch) {
    const people = list();
    const person = people.find(member => member.id === id);
    if (!person) return false;
    for (const [field, value] of Object.entries(patch)) {
      if (value === '' || value == null) delete person[field];
      else person[field] = value;
    }
    global.localStorage.setItem(key, JSON.stringify(people));
    return true;
  }

  global.EscalaEquipe = { list, include, update, identity, isPerson, memberId, canonicalName };
})(window);
