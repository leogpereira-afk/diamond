# Gestão comercial do Diamond

## Acesso e uso

**Espelho → Gestão comercial** abre o diário compartilhado. O menu principal também dá acesso direto ao módulo. O login Domo e o administrador têm acesso à área. Para designar outra pessoa, o administrador abre **Configurações → Acesso à coordenação comercial**, escolhe a conta individual, marca **Coordenador comercial** e salva. A habilitação vale para a senha individual do responsável. A gestão de credenciais e as configurações gerais ficam com o administrador.

| Área | O que a equipe pode fazer |
| --- | --- |
| Diário de bordo | Registrar quem precisa de contato, quem já recebeu orientação, ações agendadas ou realizadas e novos parceiros estratégicos. Filtrar por período, responsável, corretor, imobiliária ou parceiro. Abrir um contato para agendar a próxima ação. |
| Calendário | Consultar dia, semana e mês. Criar café, jantar, visita, treinamento ou reunião, indicar local, responsável e participantes. Registrar realização, presença ou cancelamento. A agenda avisa quando há conflito de horário com outro compromisso do responsável. |
| Metas e demandas | Definir período, responsável, indicador e quantidade. O progresso usa os registros da equipe. Cada demanda tem prazo, prioridade e situação. |
| Retornos | Reunir contatos comerciais, retornos de clientes e acompanhamentos de propostas por vencimento. Abrir o registro original para dar continuidade. |
| Origem dos clientes | Registrar o canal no primeiro contato do CRM, vincular a campanha e acompanhar clientes, propostas enviadas e unidades vendidas pelos vínculos de cadastro. Origens desconhecidas aparecem como “Não informada”. |
| Marketing | Cadastrar ações de marketing com objetivo, canal, período, responsável, investimento, evento e resultado. Consultar Instagram Insights, Google Analytics 4, Search Console, Perfil da Empresa, Google Ads e Meta Ads por fonte e período. Os números podem ser lançados pela equipe ou importados de um arquivo de métricas Domo compatível. O painel informa a origem e a atualização dos dados. |
| Resumo semanal | Conferir contatos, parceiros, ações, propostas enviadas e unidades com venda datada na semana. |
| Corretores | No menu principal, cadastrar corretor avulso ou vinculado, foto, Instagram e telefone. Cadastrar a imobiliária com foto, endereço e responsável. Consultar o ranking por período e abrir as propostas ou unidades que compõem o resultado. |

Para copiar os indicadores, abra **Gestão Léo → Marketing → Domo → Visão geral → Preparar análise para Aurora → Resumo para copiar**. No Diamond, entre em **Gestão comercial → Marketing**, escolha a fonte, abra **Lançar indicadores** e cole o resumo. Clique em **Preencher para revisão**, confira o período, o escopo, a moeda e os indicadores e clique em **Salvar indicadores**. Repita para os canais desejados. O mesmo formulário aceita valores copiados de uma planilha.

O ranking distingue proposta registrada, envio confirmado e venda. Duas aberturas do mesmo link contam como um envio. O total histórico de vendas inclui unidades vendidas sem data confirmada. O filtro de período usa a data efetiva disponível. A atribuição usa o cadastro e os vínculos históricos para preservar a autoria quando um corretor muda de imobiliária.

## Piloto DOMO Experience

**Gestão comercial → DOMO Experience → Criar ciclo piloto** abre um rascunho editável de 30 dias. A equipe escolhe participantes e responsável e pode simular a pontuação antes de ativar o ciclo.

| Atividade com presença confirmada | Pontos sugeridos | Limite por participante no ciclo |
| --- | ---: | ---: |
| Café | 5 | 2 |
| Visita | 10 | 2 |
| Treinamento | 15 | 1 |

O modelo sugere um kit de boas-vindas por 25 pontos e começa com estoque zero. O responsável informa o estoque real e ativa o ciclo. Uma ação realizada no calendário pode ser vinculada ao ciclo. O crédito considera a presença registrada, a regra vigente e o limite individual. O resgate reserva o item e debita os pontos. A equipe pode aprovar, entregar ou cancelar. O cancelamento devolve pontos e estoque. O histórico registra as operações.

## Desempenho medido em desenvolvimento

Mediana de três aberturas no Chrome com sessão Domo fictícia. Cada abertura começou em um contexto novo, com 60 ms de latência simulada e o service worker desligado. O computador usou 9 Mb/s e largura de 1.366 px. O celular usou 3,2 Mb/s, processador limitado a um terço e largura de 390 px. A cronometragem vai da navegação até aparecer o controle da tela. Em Corretores, o marco é a estrutura da página, anterior ao término da consulta do ranking.

| Primeira abertura | Computador anterior | Computador atual | Celular anterior | Celular atual |
| --- | ---: | ---: | ---: | ---: |
| Espelho | 1,89 s | 1,37 s | 4,44 s | 2,92 s |
| Corretores | 1,90 s | 1,37 s | 4,45 s | 2,92 s |
| Propostas | 1,90 s | 1,37 s | 4,47 s | 2,93 s |
| Gestão comercial | — | 1,87 s | — | 3,42 s |

Com os dados sintéticos, a primeira linha do novo ranking apareceu em 1,37 s no computador e 3,43 s no celular.

O navegador passa a carregar a biblioteca de PDF na emissão do documento e os módulos de caixa e previsão ao abrir o painel correspondente. A API pagina os registros comerciais e pode trazer a listagem sem as fotos. A verificação de inicialização do banco compartilha leituras simultâneas. A API continua verificando as permissões a cada operação.

A medição pode ser repetida com o script `tests/medir-carregamento-comercial.mjs`. Os testes de integração usam dados sintéticos. A prévia local pode ser reiniciada com `node tests/serve-comercial-preview.mjs` e recria esses dados a cada início.

## Etapa de integração

A versão de teste usa o catálogo de indicadores Domo do Gestão Léo. Uma atualização automática entre os sistemas exige uma fonte autorizada que entregue os agregados Domo. A Central fornece o resumo para cópia na conta autorizada. A conexão automática e a publicação em produção estão pendentes.

Para uma publicação futura, o código inclui as migrações de Gestão Comercial e DOMO Experience, a atualização da função dmd-api e o site Diamond com cache v83. O banco e a função precisam estar disponíveis antes de servir a nova interface. Em uma instalação com banco vazio, o primeiro administrador depende dos secrets de servidor `DMD_BOOTSTRAP_ADMIN_LOGIN` e `DMD_BOOTSTRAP_ADMIN_HASH`. Bancos que já têm contas usam os cadastros existentes.

## Prompt consolidado

Implemente a Gestão comercial dentro do Diamond. Reutilize os cadastros, as propostas, as vendas, o CRM e a identidade visual existentes. Entregue um diário de bordo geral da equipe com corretores contatados e a contatar, compromissos, ações realizadas e novos parceiros estratégicos. Vincule essas atividades ao calendário, às metas e às demandas. Identifique responsáveis, datas, presenças e próximos passos. Disponibilize a fila de retornos, a origem dos clientes e o resumo semanal.

Permita que o administrador atribua e revogue o perfil de coordenador comercial em uma conta individual. Esse perfil acessa a operação do Diamond e a Gestão comercial. Reserve as configurações e a administração de credenciais ao administrador. Habilite o módulo também no acesso Domo. Confirme as permissões na interface e no servidor, inclusive após uma revogação durante a sessão.

Na página Corretores, permita cadastrar avulsos e vinculados a imobiliárias. Inclua foto, Instagram e contato. Na imobiliária, registre nome, foto, responsável e endereço. Permita atribuir propostas e vendas por identificador. Mostre as propostas registradas, os envios comprovados e as vendas por corretor e período, com acesso aos registros que justificam cada total.

Na área de marketing, registre campanhas, objetivos, investimento e resultados. Use os indicadores Domo de Instagram, Google e site disponíveis no Gestão Léo, identificando fonte, escopo e período. Diferencie zero de dado pendente e permita colar os resultados ou lançá-los manualmente. Associe campanhas a eventos, clientes, propostas e vendas por vínculos verificáveis.

Desenvolva o piloto DOMO Experience com ciclos editáveis, participantes, regras de pontos, presenças, extrato e catálogo de brindes. Controle estoque, aprovação e entrega. Registre ajustes e estornos com motivo e proteja a operação contra repetição ou solicitações concorrentes.

Meça o tempo de abertura antes e depois, em computador e celular. Carregue os módulos pesados quando forem necessários e evite leituras repetidas. Verifique os fluxos com dados fictícios, incluindo indisponibilidade temporária, recuperação, perfis de acesso e preservação dos cadastros anteriores. Entregue a prévia local e os resultados das verificações.
