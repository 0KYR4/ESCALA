(function (global) {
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
    const saved = global.EscalaWorkspace.read("team");
    const members = new Map();
    for (const person of saved) {
      if (typeof person?.name !== 'string' || !isPerson(person.name)) continue;
      const id = memberId(person.id || person.name);
      const name = canonicalName(id) || person.name.trim();
      const existing = members.get(id);
      if (!existing || identity(person.name) === id) members.set(id, { ...existing, ...person, id, name });
    }
    const people = [...members.values()];
    return people.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  function include(incomingNames) {
    const people = list();
    const identities = new Set(people.map(person => person.id));
    for (const raw of incomingNames) {
      const name = String(raw || '').trim();
      const id = memberId(name);
      if (!isPerson(name) || identities.has(id)) continue;
      identities.add(id);
      people.push({ id, name: canonicalName(id) || name });
    }
    return people.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  // Atualiza dados de uma pessoa (ex.: aniversario). Valor vazio apaga o campo.
  async function update(id, patch) {
    const people = list();
    const person = people.find(member => member.id === id);
    if (!person) throw new Error("Pessoa não encontrada.");
    for (const [field, value] of Object.entries(patch)) {
      if (value === '' || value == null) delete person[field];
      else person[field] = value;
    }
    await global.EscalaWorkspace.save({ team: people });
    return true;
  }

  global.EscalaEquipe = { list, include, update, identity, isPerson, memberId, canonicalName };
})(window);
