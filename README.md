# ESCALA

O portal usa Flask e Waitress para servir o formulário, o painel e a API na mesma origem. O SQLite armazena cadastros, fichas, anexos, equipe, atividades, Gantt semanal e contas. A equipe precisa entrar no painel. O cliente pode abrir um convite ou preencher uma ficha livre.

## Executar

Na raiz do projeto, com Python 3.12, execute os comandos abaixo. Para usar um banco em outro local, defina `ESCALA_DB` com um caminho absoluto **antes** de criar as contas e use o mesmo valor ao iniciar o serviço.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/flask --app server usuario admin --admin
.venv/bin/waitress-serve --listen=0.0.0.0:3000 --call server:create_app
```

O comando de cadastro pede a senha duas vezes. Use entre 12 e 256 caracteres. Não há senha padrão. Se preferir criar o primeiro administrador pelo navegador, substitua a linha de cadastro por `.venv/bin/flask --app server ativacao`. Guarde o código exibido em local privado. Na página de login, clique em **Ativar primeiro administrador**, cole o código e escolha usuário e senha. O código vale por 24 horas e uma única utilização. Um novo código invalida o anterior. Após a criação do administrador a ativação fica indisponível.

- [Portal](http://127.0.0.1:3000/)
- [Briefing](http://127.0.0.1:3000/briefing/)
- [Painel](http://127.0.0.1:3000/admin.html)

Na primeira inicialização, o servidor importa `server/catalog.json` e `server/gantt.json` e gera os convites. Depois disso, as alterações ficam em `instance/escala.sqlite3` ou no arquivo configurado em `ESCALA_DB`. A base original também fornece o modelo do cronograma. Restrinja o acesso ao repositório, ao histórico, ao disco e aos backups. Eles contêm informações da equipe e dos clientes. **Nunca publique a pasta do projeto inteira como site estático.**

## Contas e permissões

Entre como administrador e abra **Acessos → Novo usuário**. Defina o usuário, a senha inicial e o perfil. Cada colaborador começa sem módulos liberados. Selecione as permissões por área e clique em **Criar usuário**. Para alterar o perfil, redefinir a senha ou desativar uma conta, use **Editar acessos**. Desmarque **Conta ativa** para suspender o login. As alterações encerram as sessões dessa pessoa. O servidor verifica as permissões a cada requisição. Uma aba aberta verifica a sessão ao voltar a ficar visível e a cada 30 segundos.

| Permissão | O que permite |
| --- | --- |
| Sem acesso | Oculta o módulo e bloqueia seus dados e operações no servidor. |
| Consultar | Permite ver os registros do módulo e baixar os arquivos associados. |
| Editar | Inclui consulta, criação, alteração, exclusão e, em Obras e briefings, importação e acesso aos convites. |

As permissões valem para todos os registros da área. São independentes para Clientes, Obras e briefings, Equipe, Gantt da equipe e Atividades pessoais. A ficha mantém seus próprios dados de contato e o Gantt mostra os nomes dos responsáveis pelas tarefas. Consultar o cadastro completo correspondente exige acesso a Clientes ou Equipe. O cadastro em **Equipe** não cria uma conta de login.

Administradores têm acesso total, inclusive à gestão de contas e aos backups. O sistema impede desativar a própria conta ou remover o último administrador. Qualquer usuário pode alterar a própria senha em **Configurações → Minha conta**. A sessão dura oito horas.

Bancos anteriores recebem as novas colunas automaticamente. Os logins de colaboradores antigos começam com os módulos bloqueados até a revisão pelo administrador. Pelo terminal, o comando `.venv/bin/flask --app server usuario NOME` também cria ou redefine uma conta de colaborador. Acrescente `--admin` para definir o perfil de administrador. O comando reativa a conta e encerra as sessões anteriores.

## Uso e migração

1. Copie o link da obra no painel e envie-o apenas a quem deve preencher a ficha. O convite permite ver a identificação da obra e enviar respostas. A chave digitada e os links antigos com `?k=` ficam sujeitos à conferência da equipe. Use **Atualizar** para ver novas fichas no painel.
2. Os rascunhos e arquivos ficam no IndexedDB do navegador, separados por convite. A ficha livre tem um rascunho próprio. Em computadores compartilhados, limpe o rascunho após conferir o recebimento. Se aparecer um erro de armazenamento, baixe o JSON antes de fechar a aba.
3. Cada ficha aceita até 30 arquivos e 100 MB no total, incluindo o KML ou KMZ do terreno. O envio confirma a gravação de ficha e arquivos em uma única transação. O JSON baixado também inclui os arquivos selecionados. Arquivos dos quais a versão antiga gravou só o nome precisam ser solicitados novamente.
4. Antes da migração, faça um backup do painel. Para recuperar dados locais, abra `migrar.html` no **domínio antigo**, com o mesmo navegador e perfil usados antes. Baixe o JSON e, no novo painel, entre como administrador em **Configurações → Dados e backup**. A restauração substitui as listas presentes no arquivo. Para reunir fichas de vários navegadores, importe os JSONs individuais no módulo de briefings. O navegador não transfere rascunhos entre domínios.
5. O administrador pode exportar e restaurar um ZIP com os cadastros, fichas, arquivos, equipe e ambos os cronogramas. O servidor valida a estrutura e confere o SHA-256 dos anexos antes de confirmar a troca. A restauração de um JSON antigo com fichas é bloqueada se substituir arquivos já recebidos. O ZIP contém links de convite e dados privados. Contas, sessões, preferências locais e rascunhos não enviados ficam de fora.

## Publicação

- Hospede a aplicação na raiz de um domínio HTTPS com disco persistente. Mantenha o servidor atrás de um proxy HTTPS, defina `ESCALA_HTTPS=1` para proteger os cookies e limite o acesso direto à porta interna. Configure o proxy para comportar os uploads. O limite de restauração pela API é 1 GiB por requisição, com até 64 MiB para `dados.json` dentro do ZIP. Para bases maiores ou recuperação de contas, use também backups consistentes do SQLite pelo mecanismo de backup do banco.
- No GitHub, defina a variável de Actions `ESCALA_APP_URL` com a origem HTTPS do servidor, por exemplo `https://app.exemplo.com.br`. O workflow do Pages executa `python3 scripts/pages.py` e publica somente `public-site/`. O redirecionamento mantém os parâmetros e o fragmento de convite. Sem a variável, o Pages oferece o formulário para baixar JSON e encaminhá-lo manualmente. A página de migração continua acessível nos dois modos.
- As alterações de publicação entram em vigor após a implantação. Restringir o site não remove versões já distribuídas ou disponíveis no histórico Git.

## Testar

Os testes criam contas temporárias e bancos isolados. A suíte de navegador usa o Chromium do sistema quando disponível. Se necessário, instale o navegador com `.venv/bin/python -m playwright install chromium`.

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests -v
```
