# CondoManager

Aplicação didática baseada no [protótipo do Figma](https://www.figma.com/design/TtEgWqmwWIWPv1df5L6cLs/CondoManager---Prot%C3%B3tipo-do-Sistema?node-id=0-1).

Frontend em **React + JavaScript + CSS**, API em **Python/Flask**, banco **SQLite**, instalação **PWA** e execução com **Docker Compose**. Esta é uma primeira versão funcional para estudo e demonstração; os módulos pendentes estão descritos abaixo.

## Executar com Docker

Instale e abra o Docker Desktop com suporte a containers Linux. Na pasta deste projeto:

```powershell
Copy-Item .env.example .env
```

Edite `SECRET_KEY` no arquivo `.env`, substituindo o exemplo por uma sequência aleatória longa. Se tiver Python, gere uma chave com `python -c "import secrets; print(secrets.token_hex(32))"`.

```powershell
docker compose up --build -d
```

Abra **http://localhost:8080**. O Compose inicia:

| Serviço | Responsabilidade |
| --- | --- |
| frontend | Nginx entrega o HTML, CSS e JavaScript e encaminha `/api` ao Python. |
| backend | Flask/Waitress valida os dados, controla permissões e acessa o SQLite. |
| condo_data | Volume persistente com o banco e as fotos enviadas. |

O endereço é restrito ao próprio computador por padrão. Para parar sem perder os registros: `docker compose down`. Não use `down -v` se quiser preservar o banco.

## Experimentar os perfis

Use uma das contas abaixo com a senha **CondoDemo2026!**:

| Perfil | E-mail | Pode fazer |
| --- | --- | --- |
| Morador | morador@demo.local | Reservas, suas ocorrências, visitantes e enquetes. |
| Síndico | sindico@demo.local | Gerenciar moradores, publicar comunicados, atender ocorrências e validar visitas. |
| Portaria | portaria@demo.local | Consultar autorizações, conferir documentos e registrar entrada. |

Essas contas e os dados fictícios só são criados com `DEMO_MODE=true` e banco vazio. O convite `VISITA-DEMO` é válido da primeira inicialização até três horas depois; depois disso, gere outro pela conta de morador. Não use documentos reais na demonstração.

Desativar `DEMO_MODE` remove o botão e a rota de acesso rápido, mas **não apaga contas de demonstração existentes**. Antes de uso real, provisione uma base própria, usuários reais, HTTPS, backups e política de tratamento de dados. Esta entrega não inclui esse provisionamento.

## Desenvolver sem Docker, no Windows

Requisitos: Node.js 22.12+ e Python 3.11+. O Docker não é necessário para este modo.

Primeiro terminal, na raiz do projeto:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
$env:DEMO_MODE = 'true'
.\.venv\Scripts\python.exe backend/aplicacao.py
```

Segundo terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Abra o endereço exibido pelo Vite, normalmente **http://127.0.0.1:5173**. O Vite encaminha `/api` para a porta 5000. O banco deste modo fica em `backend/data/condo.db`, separado do volume Docker. Use `Ctrl+C` nos dois terminais para encerrar.

Se o comando `py` apontar para uma instalação antiga, use o caminho do seu Python atual. Não é necessário ativar o ambiente virtual: os comandos acima usam seu executável diretamente.

## Convenções de nomes

Os arquivos de código e os identificadores próprios usam português, sem acentos: 
agora_brasilia, criar_aplicacao, identificador e morador. Nomes exigidos pelas ferramentas (Dockerfile, package.json, requirements.txt), bibliotecas, atributos HTML, contratos JSON da API e campos do banco conservam seus nomes técnicos.

## Como entender o código

1. `frontend/index.html` é a página HTML inicial.
2. `frontend/src/inicio.jsx` carrega o React, a fonte e os estilos.
3. `frontend/src/Aplicacao.jsx` controla sessão, navegação e carregamento dos dados.
4. `frontend/src/paginas/` contém as telas agrupadas por assunto.
5. `frontend/src/componentes.jsx` reúne peças reutilizáveis, como cartão, campo e janela modal.
6. `frontend/src/api.js` faz as chamadas HTTP com `fetch`.
7. `backend/aplicacao.py` recebe as chamadas, confere permissões e executa consultas SQL parametrizadas.
8. `backend/estrutura.sql` define as tabelas; `backend/dados_iniciais.py` cria os exemplos.

Exemplo: ao clicar em **Confirmar reserva**, a página `Reservas.jsx` envia `POST /api/reservations`. O Python confere data, área e aceite das regras. Um índice único no SQLite impede que duas pessoas reservem o mesmo horário. Depois, o React consulta os dados novamente e atualiza a tela.

Não há TypeScript, Tailwind, Redux ou ORM nesta versão. JSX é a sintaxe do React para escrever a interface; o restante é JavaScript. A navegação usa o fragmento da URL, como `#reservations`, para manter o exemplo simples.

Para organizar automaticamente a indentação após editar o frontend, execute `npm.cmd run format` dentro de `frontend`.

![Prévia do painel](docs/dashboard-preview.png)

## Funcionalidades implementadas

- Login, logout, troca de senha, sessão HttpOnly e limitação de tentativas de login.
- Painel do morador e painel administrativo com dados reais da base local.
- Calendário mensal de reservas, consulta de disponibilidade, confirmação e cancelamento.
- Ocorrências privadas, envio de até três fotos, mensagens e atualização de status pelo síndico.
- Cadastro de moradores, dependentes, veículos e animais.
- Publicação de avisos e enquetes; um voto por usuário em cada enquete.
- Convites de visitantes com validade, confirmação pelo morador e código aleatório.
- Portaria: documento conferido, identidade correspondente, janela válida e convite de uso único, com registro de quem tomou a decisão.
- Edição do próprio perfil, preferências e layouts para computador e celular.
- Encomendas: registro com foto, aviso interno, consulta privada e retirada com código individual, sem duplicidade.
- Financeiro: cobranças em centavos, vencimentos, inadimplência, registro manual de pagamento e demonstrativo/recibo informativo em TXT.
- Notificações pessoais dentro do aplicativo; foto de perfil e período de gestão editável pelo síndico.

## PWA

O build gera manifesto, ícones 192/512 e service worker. Use a opção de instalação do navegador ou o botão **Instalar aplicativo**, quando suportado. No iPhone, use Safari → Compartilhar → Adicionar à Tela de Início.

O PWA funciona em **HTTPS** ou em `localhost`. Para testar num celular pela rede, será necessário um endereço HTTPS acessível ao aparelho e configuração de rede apropriada; `localhost` no celular é o próprio celular.

O service worker armazena somente os arquivos estáticos. **Não há edição offline, cache de dados pessoais, sincronização posterior ou push nesta versão.** Sem internet, a interface já visitada pode abrir e informa que é necessário reconectar. Login e operações precisam da API. Alterações no app exibem uma opção para atualizar a versão.

Em desenvolvimento, o service worker não é registrado. Para validar o PWA, use o build Docker ou `npm.cmd run build` seguido de `npm.cmd run preview` com o backend em execução.

## Relação com o Figma e pendências

Foram obtidos o contexto detalhado e a imagem de referência de 12 telas: login, dashboard do morador, reservas, ocorrências, painel do síndico, perfil/configurações, moradores, comunicação, nova ocorrência, validação da portaria, financeiro e encomendas.

Financeiro, encomendas e configurações foram consultados novamente e implementados nesta atualização. Situação dos módulos:

| Tela | Situação nesta entrega |
| --- | --- |
| Visitantes Seguro | Fluxo funcional inicial; fidelidade visual ainda não conferida. |
| Gestão Financeira | Controle local funcional; emissão e conciliação bancária pendentes. |
| Controle de Encomendas | Recebimento, foto, aviso interno e retirada por código implementados. |
| Configurações | Perfil, foto, período de gestão, preferências e troca de senha. |
| Seleção de Áreas Comuns | Seleção simples dentro da reserva; tela dedicada pendente. |

Também ficam pendentes: emissão/2ª via de boletos e integração bancária, notificações push e e-mail, recuperação automática de senha, autenticação em duas etapas, rascunhos persistentes e integração física com portões/catracas. A confirmação da chegada é consultada manualmente pela portaria. Nenhum código abre um portão.

As rotas novas ficam em `backend/servicos.py`. Moradores consultam somente suas cobranças, encomendas e códigos. A portaria acessa encomendas e uma lista reduzida de nomes/unidades, sem acesso ao financeiro. O síndico registra pagamentos manualmente com referência do comprovante; a ação não movimenta dinheiro. “Notificar” cria avisos na central do aplicativo. Não há envio a terceiros.

Os números do protótipo eram exemplos visuais. A aplicação usa contagens reais do banco; não simula faturamento, inadimplência ou notificações enviadas. Datas de demonstração são relativas à inicialização para permitir testes atuais. Alguns controles do protótipo foram adaptados a formulários acessíveis; não se trata de uma reprodução estática pixel a pixel de todas as telas.

Os arquivos originais estão em `frontend/public/assets`. `design/contexts.json` guarda as referências recebidas; URLs temporárias do Figma não são usadas em execução. `scripts/baixar-recursos.mjs` só serve para recuperar os arquivos enquanto essas URLs forem válidas. Não é necessário executá-lo para iniciar o projeto.

## Teste gratuito no Render

O arquivo `render.yaml` configura um único serviço Docker gratuito. O `Dockerfile` da raiz compila o frontend e o entrega pelo mesmo servidor Python da API. O Docker Compose continua disponível para execução local.

1. Entre no Render e conecte o GitHub, permitindo acesso ao repositório privado `sauloadones/condomanager`.
2. Escolha **New → Blueprint**, selecione o repositório e a branch `master`.
3. Confira o plano **Free**, sem banco gerenciado ou disco pago, e aplique o Blueprint.
4. Aguarde o deploy e abra o endereço HTTPS exibido pelo Render.

O Blueprint gera a `SECRET_KEY`, ativa cookies seguros e inicializa dados fictícios. Use as contas de demonstração descritas acima. O endereço público fornecido pelo Render é usado para conferir a origem das requisições.

Esta configuração é somente para teste: o SQLite e as fotos são temporários e podem ser apagados em reinicializações e novos deploys. O serviço gratuito pode suspender por inatividade e demorar a responder no primeiro acesso. Não cadastre dados reais. Consulte os limites em https://render.com/docs/free.

## Verificações locais

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend -v
cd frontend
npm.cmd run build
npm.cmd audit --omit=dev
```

Os testes de API cobrem as regras de negócio, incluindo permissões, privacidade, reservas duplicadas, fotos opcionais, uploads inválidos, voto único, entrada de visitantes, valores financeiros, retirada de encomendas e alterações de perfil. O build gerou o PWA. O audit das dependências de produção retornou zero vulnerabilidades na primeira entrega; permanecem alertas transitivos nas ferramentas de build relacionados ao `picomatch`, sem versão corrigida disponível naquela consulta. Não exponha o servidor Vite à internet.

No navegador, foram verificados login por perfil, confirmação de reserva, envio de ocorrência sem foto e navegação administrativa. O layout de reservas foi conferido em 390 pixels de largura, sem transbordamento horizontal ou imagens ausentes. A instalação em um celular real e o comportamento offline do service worker ainda não foram testados em dispositivo.

Docker não estava instalado no ambiente desta implementação: os arquivos de container foram preparados, mas a execução via Docker ainda precisa ser validada em uma máquina com Docker Desktop.

Horários: o sistema usa America/Sao_Paulo (Brasília) no Python, no Docker e na interface, independentemente do fuso do computador ou navegador. Os registros existentes sem offset são tratados como horários de Brasília; datas de vencimento e de reserva permanecem datas de calendário. Teste de fusos da interface: node --test frontend/testes/horarios.test.js.
