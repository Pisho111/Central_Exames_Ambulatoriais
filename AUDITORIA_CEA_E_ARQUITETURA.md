# CEA — Central de Exames Ocupacionais
## Fase 0 — Auditoria, Arquitetura e Planejamento

**Data da auditoria:** 10/12/2026
**Diretório auditado:** `D:\Github\Projeto Extensionista\CEA`
**Natureza:** somente leitura. Nenhum arquivo existente foi alterado, nenhuma planilha, pasta, permissão ou PDF foi criado ou modificado. Este relatório é o único arquivo produzido.

---

## Sumário executivo

1. **O código do PD 4503 não está no diretório auditado.** Os 7 arquivos de código (`Código.gs`, `Index.html`, `Scripts.html`, `Style.html`, `PdfTemplate.html`, `AperamLogo.html`, `appsscript.json`) existem, mas têm **0 bytes**, tanto no disco quanto no histórico Git (foram versionados vazios no commit inicial). Apenas o `README.md` tem conteúdo. Por isso, o mapeamento do PD 4503 (seção 3) foi feito a partir do briefing e da estrutura de nomes dos arquivos, e precisa ser validado sobre o código real antes da Fase 1.
2. **A pasta de referência do Drive não está acessível** pela conta Google conectada a esta sessão (a API responde "não encontrado"). Fica como pendência de confirmação (seção 8).
3. Os **quatro formulários originais** (imagens enviadas) foram analisados e comparados com a transcrição do briefing. Foram encontradas **divergências** que precisam de validação, sendo a mais importante um "o" a mais no texto do termo do Etilômetro no documento original (seção 4.5).
4. A arquitetura recomendada é **modular com registro de módulos**: um núcleo compartilhado (planilha, Drive, PDF, empregados, técnicos, histórico, dashboard) e três módulos independentes (`PD4503`, `TOXICOLOGICO`, `ETILOMETRO`), cada um com campos, validações, regras e template de PDF próprios.
5. Para os dados, recomenda-se um **modelo híbrido**: uma aba central `Registros` com as colunas comuns a todos os exames, e uma aba de detalhes por módulo, ligadas pelo `ID_Exame`. JSON em célula é desaconselhado como armazenamento principal.

---

## 1. Inventário dos arquivos existentes

### 1.1 Diretório de trabalho

| Arquivo | Tamanho | Conteúdo | Função provável (pelo nome, padrão Apps Script) |
|---|---|---|---|
| `Código.gs` | 0 B | vazio | Backend: `doGet`, `include`, gravação na planilha, geração de PDF, Drive |
| `Index.html` | 0 B | vazio | Página principal do Web App |
| `Scripts.html` | 0 B | vazio | JavaScript do frontend (incluído via `include`) |
| `Style.html` | 0 B | vazio | CSS do frontend (incluído via `include`) |
| `PdfTemplate.html` | 0 B | vazio | Template HTML do PDF do PD 4503 (**não alterar**) |
| `AperamLogo.html` | 0 B | vazio | Logo em base64/SVG para uso no PDF e/ou interface |
| `appsscript.json` | 0 B | vazio | Manifesto: fuso, escopos OAuth, configuração do Web App |
| `README.md` | 33 B | `Central de exames Ambulatoriais` | Descrição do repositório |
| `.git/` | — | repositório Git | Versionamento |

### 1.2 Histórico Git

- Remoto: `https://github.com/Pisho111/Central_Exames_Ambulatoriais.git`, branch `master`.
- 2 commits:
  1. "Initial commit: Central Exames Ambulatoriais project" — cria os 7 arquivos de código **vazios** (blob vazio `e69de29`).
  2. "Add title to README.md" — adiciona a linha do README.
- A cópia local está sincronizada com `origin/master`. Não há outras branches locais.

### 1.3 Conclusões do inventário

- Os nomes dos arquivos confirmam o padrão clássico de Web App Apps Script (`HtmlService` + `include()` de `Style`/`Scripts` + template de PDF separado), o que é compatível com o briefing.
- **O código-fonte funcional vive hoje apenas no editor do Apps Script** (provavelmente vinculado à planilha do PD 4503, numa conta corporativa). Ele precisa ser trazido para o repositório antes de qualquer refatoração.
- Há duas inconsistências de nome a confirmar: o README e o repositório dizem "Exames **Ambulatoriais**", e o briefing define "Exames **Ocupacionais**"; e o dono do remoto é `Pisho111`, diferente do usuário GitHub `Pisho777`.

---

## 2. Diagnóstico da arquitetura atual

Como o código não está disponível, este diagnóstico descreve a arquitetura **inferida** e os pontos que precisam ser verificados no código real.

### 2.1 Arquitetura inferida

```
[Navegador]  Index.html  +  Style.html  +  Scripts.html
     │  google.script.run (chamadas assíncronas)
     ▼
[Apps Script]  Código.gs
     ├── doGet() → HtmlService.createTemplateFromFile('Index')
     ├── salvarRegistro() → SpreadsheetApp (planilha do PD 4503)
     ├── gerarPdf() → HtmlService.createTemplateFromFile('PdfTemplate')
     │                  .evaluate().getBlob().getAs('application/pdf')
     ├── DriveApp → pasta de destino dos PDFs
     └── consultas / busca de empregados
```

### 2.2 Pontos fortes (segundo o briefing)

- Fluxo completo já em produção: formulário, validação, gravação, PDF aprovado, Drive e consulta.
- Template de PDF em HTML separado da interface, o que facilita isolá-lo como "template do módulo PD 4503".

### 2.3 Limitações estruturais esperadas (a confirmar no código)

| Ponto | Risco típico em projetos de arquivo único | Verificar |
|---|---|---|
| `Código.gs` monolítico | Regras do PD 4503 misturadas com infraestrutura (planilha, Drive, PDF) | Separação de funções |
| Nomes de abas e IDs fixos no código | Dificulta criar a planilha CEA nova | Constantes e IDs de pasta/planilha |
| Gravação com `appendRow` sem `LockService` | Linhas sobrepostas ou IDs repetidos com dois técnicos ao mesmo tempo | Uso de `LockService` |
| Validação só no frontend | Dados inválidos chegam à planilha via chamada direta | Validação no servidor |
| Consulta devolve a aba inteira ao navegador | Exposição de dados pessoais além do necessário | Tamanho e campos retornados |
| Nome de PDF sem identificador único | Sobrescrita ou ambiguidade | Padrão de nome atual |
| Manifesto com escopos amplos (`drive` completo) | Permissão maior que a necessária | `appsscript.json` |

### 2.4 Pré-requisito para a Fase 1

Trazer o código real para o repositório **sem alterá-lo**, de preferência com `clasp clone <scriptId>` (ou cópia manual de cada arquivo do editor), e fazer um commit "estado de produção do PD 4503". Esse commit passa a ser a referência para garantir que o PDF continua idêntico.

---

## 3. Mapeamento das funcionalidades do PD 4503

Lista baseada no briefing. Cada item deve ser marcado como "confirmado" quando o código real for inspecionado.

| # | Funcionalidade | Destino na nova arquitetura | Status |
|---|---|---|---|
| 1 | Formulário do Ensaio de Vedação Qualitativo de EPR | `form_PD4503.html` (módulo) | a confirmar |
| 2 | Identificação do empregado | Serviço comum `Empregados` | a confirmar |
| 3 | Validação e tratamento dos dados | `PD4503.validar()` (servidor) + validação de UX (cliente) | a confirmar |
| 4 | Gravação em planilha | Núcleo `Repositorio` + aba de detalhes `PD4503_Dados` | a confirmar |
| 5 | Geração de PDF a partir de `PdfTemplate.html` | Template mantido **byte a byte**, só renomeado/movido se necessário | a confirmar |
| 6 | Logo (`AperamLogo.html`) | Mantido como ativo do PD 4503 | a confirmar |
| 7 | Armazenamento no Drive | Serviço comum `Arquivos` (pasta `Ensaios de Vedação/AAAA/MM - Mês`) | a confirmar |
| 8 | Consulta dos registros | Histórico unificado da Central | a confirmar |
| 9 | Campos do ensaio (agente de teste, resultado por exercício, modelo/tamanho do EPR, etc.) | Lista a extrair do código | **desconhecido** |
| 10 | Identificação do examinador | Hoje provavelmente por e-mail ou texto livre; passará a `Tec_Enfermagem` | **desconhecido** |

**Regra de preservação:** o HTML e o CSS do `PdfTemplate.html` não serão reescritos. As únicas mudanças admissíveis são externas a ele: o nome do arquivo (se houver conflito), a forma como o objeto de dados chega ao template (um adaptador converte o registro novo para o formato antigo) e a pasta de destino. A aprovação visual será feita comparando um PDF gerado antes e depois com os mesmos dados.

---

## 4. Análise dos quatro documentos de Toxicológico e Etilômetro

Referência: quatro fotografias de formulários impressos e preenchidos à mão (exemplo real). Observações gerais:

- Formato A4 retrato, fonte sem serifa (aparenta Arial/Helvetica), títulos em negrito centralizados, rótulos em negrito com linhas sublinhadas para preenchimento.
- **Cabeçalho:** logo "SOU+" com o slogan "saudável + seguro + sustentável" no canto superior esquerdo. Não há logo Aperam no cabeçalho.
- **Rodapé:** "Confidencial – Área de Saúde da Aperam", em negrito, centralizado na base da página.
- Não há número de página impresso.
- Opções marcáveis no formato "(   ) Opção", com parênteses.
- As fotos estão inclinadas e cortadas (a página 3 tem o logo parcialmente fora do enquadramento). Servem para estrutura e texto, mas **não para medidas exatas**; o arquivo digital original (DOCX/PDF) e o logo SOU+ em alta resolução são necessários.

### 4.1 Etilômetro — Página 1 (Termo de Anuência)

Ordem dos elementos no original:

1. Logo SOU+.
2. Título "Teste Etilômetro (Bafômetro)" e, **na linha abaixo**, subtítulo "Termo de Anuência" (não há travessão).
3. "Identificação do Colaborador ou Terceiro:"
4. "Nome" numa linha e "Completo:" na linha seguinte com sublinhado, seguido de "DN" na **mesma linha**, à direita.
5. "Empresa:", "Registro AC:", "Contato:" — uma linha cada.
6. Parágrafo de anuência (justificado).
7. "Assinatura do colaborador ou terceiro:" com linha.
8. "Data:" no formato `__/__/__.` (dois dígitos para o ano no exemplo, seguido de ponto).
9. Grande espaço em branco e rodapé.

### 4.2 Etilômetro — Página 2 (Registro do teste)

1. Logo SOU+ e título "Teste Etilômetro (Bafômetro)" (sem subtítulo).
2. "Nome do Examinador:" e "Registro COREN:".
3. "Motivo do teste:" com seis opções em coluna: Admissional, Sorteio, Rotina, Spot/Parada, Atividades especiais, Veículos leves/Carretas.
4. "Data da realização:" à esquerda e "Hora da realização: __:__" à direita, **na mesma linha**.
5. "Nº Etilômetro:".
6. "Valor detectado: ____ mg/l" à esquerda e "Nº Teste:" à direita, **na mesma linha**.
7. "Ocorrências:" — **uma única linha**.
8. "Resultado:" com "( ) Apto" e "( ) Inapto" em negrito.
9. "Assinatura do Examinador:" com "(e carimbo)" abaixo, e área livre à direita onde o carimbo foi aplicado.
10. "Data:" `__/__/__.`
11. Rodapé.

### 4.3 Toxicológico — Página 3 (Termo de Anuência)

Mesma estrutura da página 1, com título "Teste Toxicológico (Urina)" e o texto de anuência próprio. O parágrafo ocupa cinco linhas no original.

### 4.4 Toxicológico — Página 4 (Registro da coleta e resultado)

1. Logo SOU+ e título "Teste Toxicológico (Urina)".
2. "Nome do Examinador:", "Registro COREN:".
3. "Motivo do teste:" com as mesmas seis opções.
4. "Data da Coleta:", "Hora da coleta: __:__", "Temperatura da urina: __ °C" — **uma linha cada**, empilhadas (diferente do Etilômetro).
5. "Medicamentos que faz uso:" seguido de **três linhas** de largura total.
6. "Resultado do teste Urina:" com "( ) negativo" e "( ) positivo, para: ________".
7. "Observação:" seguido de **uma linha** terminada em ponto.
8. "Resultado:" com "( ) Apto" e "( ) Inapto", recuados em relação à margem (diferente da página 2).
9. "Assinatura do Examinador:" / "(e carimbo)", e "Data:".
10. Rodapé.

### 4.5 Divergências entre a transcrição do briefing e o original (para validação)

| # | Local | Briefing | Documento original | Recomendação |
|---|---|---|---|---|
| D1 | Etilômetro p.1, texto do termo | "...de acordo com a NTA 24-0065, manifestando..." | "...de acordo com a NTA 24-0065 **o,** manifestando..." (há um "o" solto antes da vírgula) | Decisão do responsável pelo documento: reproduzir literalmente (inclusive o erro) ou usar a versão corrigida. A regra "não corrigir editorialmente" indica reproduzir; o Toxicológico não tem esse "o". **Confirmar.** |
| D2 | Títulos p.1 e p.3 | "Teste Etilômetro (Bafômetro) — Termo de Anuência" | Título e subtítulo em linhas separadas, sem travessão | Seguir o original. |
| D3 | Campo nome | "Nome Completo" | "Nome" / "Completo:" em duas linhas, com "DN" na mesma linha | Seguir o original. |
| D4 | Toxicológico p.4 | "Negativo", "Positivo, para:" | "negativo", "positivo, para:" (minúsculas) | Seguir o original. |
| D5 | Etilômetro p.2 | Data e hora listadas separadamente; valor detectado e Nº Teste separados | Data + Hora na mesma linha; Valor detectado + Nº Teste na mesma linha | Seguir o original. |
| D6 | Datas | "Data" | Formato `__/__/__.` com ano de 2 dígitos; DN escrito com 4 dígitos | Confirmar se o PDF usa `DD/MM/AA` (fiel) ou `DD/MM/AAAA`. |
| D7 | Registro COREN | "Registro COREN" | Carimbo do exemplo traz "COREN-MG" e número | Confirmar se o PDF imprime só o número ou "COREN-MG nº". |
| D8 | Numeração | Páginas "1 a 4" | Nenhuma numeração impressa; cada exame é um documento de 2 páginas | Gerar PDFs de 2 páginas por módulo, sem número de página (a menos que seja pedido). |
| D9 | Etilômetro p.1 | — | Traço vermelho curto abaixo do logo | Provável marca de caneta na folha fotografada. Confirmar que não faz parte do modelo. |
| D10 | Ocorrências / Observação | Sem número de linhas | Uma linha cada | Texto longo precisará de regra: quebrar em linhas adicionais ou limitar caracteres. **Confirmar.** |

### 4.6 Textos institucionais (a reproduzir sem alteração)

Os dois parágrafos de anuência serão armazenados como constantes do módulo, **copiados do documento digital original** quando ele for fornecido (não da transcrição nem desta auditoria), para evitar erros de digitação.

---

## 5. Requisitos funcionais de cada módulo

### 5.1 Comuns aos três módulos

- RF-C1: Selecionar ou cadastrar o empregado (Nome completo, DN, Empresa, Registro AC, Contato), com preenchimento automático quando já existir no cadastro.
- RF-C2: Selecionar o examinador em lista de `Tec_Enfermagem`; o COREN é preenchido automaticamente e não é editável na tela.
- RF-C3: Gravar o registro com ID único, data/hora do servidor e snapshot dos dados do empregado e do examinador (o registro não muda se o cadastro mudar depois).
- RF-C4: Gerar o PDF, salvar na pasta correta do Drive e vincular o ID do arquivo ao registro.
- RF-C5: Após salvar, exibir confirmação com botões "Abrir PDF", "Imprimir" e "Novo exame".
- RF-C6: Validação no servidor de todos os campos obrigatórios, formatos e listas fechadas.
- RF-C7: Assinaturas e carimbo nunca são preenchidos digitalmente; o PDF deixa as linhas em branco.

### 5.2 Módulo ETILOMETRO

| Campo | Tipo | Obrigatório | Validação |
|---|---|---|---|
| Identificação do empregado | referência | sim | RF-C1 |
| Examinador / COREN | referência | sim | RF-C2 |
| Motivo do teste | opção única (6) | sim | lista fechada |
| Data da realização | data | sim | não futura |
| Hora da realização | hora `HH:MM` | sim | 00:00–23:59 |
| Nº Etilômetro | texto curto | sim | alfanumérico |
| Valor detectado (mg/l) | decimal | sim | ≥ 0, até 3 casas decimais |
| Nº Teste | texto curto | sim | alfanumérico |
| Ocorrências | texto | não | limite de caracteres (D10) |
| Resultado | Apto / Inapto | sim | lista fechada |

Regra de negócio a confirmar: o sistema **não** deve decidir Apto/Inapto automaticamente pelo valor detectado. Se a empresa tiver um limite (definido na NTA 24-0065), a tela pode apenas alertar quando o valor e o resultado escolhido parecerem incoerentes.

### 5.3 Módulo TOXICOLOGICO

| Campo | Tipo | Obrigatório | Validação |
|---|---|---|---|
| Identificação / Examinador / Motivo | como no Etilômetro | sim | — |
| Data da coleta | data | sim | não futura |
| Hora da coleta | `HH:MM` | sim | — |
| Temperatura da urina (°C) | decimal | sim | faixa plausível; alerta fora de faixa a definir |
| Medicamentos que faz uso | até 3 linhas | não | limite por linha |
| Resultado do teste de urina | negativo / positivo | sim | lista fechada |
| Positivo, para | texto | **obrigatório se positivo**, vazio se negativo | regra condicional |
| Observação | texto | não | limite (D10) |
| Resultado | Apto / Inapto | sim | lista fechada |

Observação: a faixa de temperatura de aceitação da amostra é regra técnica do programa. O sistema deve apenas alertar, com a faixa configurável, e só depois que a área de saúde informar o valor.

### 5.4 Módulo PD4503

- Manter exatamente os campos, validações e regras atuais.
- Acrescentar somente o vínculo com `Tec_Enfermagem` e com `Empregados`, desde que isso não altere o PDF. Se o PDF atual não tem campo de COREN, ele **não** ganha esse campo; o examinador fica registrado apenas na planilha.

---

## 6. Proposta de interface da Central

### 6.1 Princípios

- Visual acolhedor e corporativo: fundo claro levemente quente, cartões com cantos arredondados, sombras suaves, tipografia sem serifa legível (Inter/Roboto, que já está disponível no Google Fonts), bastante espaço em branco.
- Uma cor de destaque por tipo de exame (usada em ícone, etiqueta e borda), aplicada de forma discreta, para reconhecimento rápido no histórico.
- Não usar o logo SOU+ ou Aperam na interface sem autorização; o nome "CEA — Central de Exames Ocupacionais" basta como identidade do app.

### 6.2 Navegação

Barra lateral fixa (recolhível em telas menores) com quatro itens:

1. **Início (Dashboard)** — cartões: total de exames, exames no mês, distribuição por tipo (barras simples), lista dos 10 registros mais recentes com link para o PDF.
2. **Novo exame** — três cartões grandes: Ensaio de Vedação, Teste Toxicológico, Teste de Etilômetro.
3. **Histórico** — tabela paginada com filtros por tipo, empregado (nome ou Registro AC), período e examinador; ações "Abrir PDF" e "Imprimir" por linha.
4. **Cadastros** — técnicos de enfermagem e empregados (somente leitura na primeira versão; ver seção 10).

A navegação é feita dentro de uma única página (troca de seções via JavaScript), o que evita recarregar o Web App e perder o estado.

### 6.3 Fluxo de preenchimento (Toxicológico e Etilômetro)

Assistente em etapas, com indicador de progresso:

1. **Colaborador** — busca por Registro AC ou nome; se encontrado, mostra os dados para conferência; se não, formulário de cadastro rápido.
2. **Termo de anuência** — exibe o texto oficial somente para leitura e lembra que o colaborador assinará no papel.
3. **Registro do teste** — campos agrupados: Examinador → Motivo → Data/Hora → Dados do teste → Resultado.
4. **Revisão** — resumo de tudo, com botão "Gerar documento".
5. **Concluído** — confirmação com o ID do exame e os botões "Abrir PDF", "Imprimir" e "Novo exame".

O PD 4503 é aberto dentro da mesma moldura, mantendo seu formulário atual nas primeiras versões.

### 6.4 "Exames realizados" no dashboard

O briefing lista "Quantidade total de exames" e "Exames realizados" como itens distintos. Proposta: total geral e total do período selecionado (mês atual por padrão). **Confirmar o significado desejado.**

---

## 7. Estrutura recomendada da planilha CEA

### 7.1 Comparação dos modelos

| Critério | Aba central + JSON | Abas independentes por módulo | **Híbrido (recomendado)** |
|---|---|---|---|
| Histórico e dashboard | fácil (uma aba) | difícil (unir várias abas) | fácil (aba `Registros`) |
| Leitura humana da planilha | ruim (JSON ilegível) | boa | boa |
| Filtros e fórmulas no Sheets | ruins | bons | bons |
| Integridade e validação | fraca (sem colunas tipadas) | boa | boa |
| Adicionar novo exame | fácil | médio | fácil (nova aba de detalhes) |
| Risco de limite de 50.000 caracteres por célula | sim | não | não |

### 7.2 Abas

**`Registros`** (uma linha por exame, colunas comuns)

| Coluna | Conteúdo |
|---|---|
| ID_Exame | ex.: `TOX-20261210-7F3A` (prefixo + data + sufixo aleatório) |
| Tipo | `PD4503` / `TOXICOLOGICO` / `ETILOMETRO` |
| Data_Exame | data informada no exame |
| Hora_Exame | hora informada |
| Empregado_ID | chave do cadastro de empregados |
| Nome, DN, Empresa, Registro_AC, Contato | **snapshot** no momento do exame |
| Tecnico_ID, Tecnico_Nome, Tecnico_COREN | snapshot do examinador |
| Motivo | quando aplicável |
| Resultado | Apto / Inapto (ou resultado do PD 4503) |
| PDF_ID, PDF_Nome | arquivo no Drive |
| Status | `ATIVO` / `CANCELADO` (nunca apagar linhas) |
| Criado_Em | carimbo de data/hora do servidor |
| Versao_Modulo | versão do formulário usada (rastreabilidade) |

**`TOX_Dados`**: ID_Exame, Temperatura, Medicamento_1, Medicamento_2, Medicamento_3, Resultado_Urina, Positivo_Para, Observacao.

**`ETIL_Dados`**: ID_Exame, N_Etilometro, Valor_mgl, N_Teste, Ocorrencias.

**`PD4503_Dados`**: colunas atuais do ensaio de vedação, mantidas com os mesmos nomes.

**`Empregados`**: ID, Registro_AC, Nome, DN, Empresa, Contato, Tipo (Colaborador/Terceiro), Atualizado_Em.

**`Tec_Enfermagem`**: A ID, B Registro COREN, C Nome (conforme o briefing), com uma coluna D `Ativo` (S/N) sugerida (seção 10).

**`Config`** (opcional; pode ser substituída por *Script Properties*): ID da pasta raiz, versão do schema, limites configuráveis.

**`Log`**: data/hora, ação (criar, cancelar, regerar PDF), ID_Exame, técnico selecionado. Somente gravação pelo script.

### 7.3 Boas práticas

- Cabeçalhos protegidos (*Proteger intervalo*) e abas de dados editáveis só pelo dono do script.
- Acesso por nome de coluna (mapa cabeçalho → índice), nunca por posição fixa.
- Datas gravadas como data do Sheets, não como texto.
- Migração dos registros existentes do PD 4503 para a planilha CEA: a definir (ver seção 13).

---

## 8. Estrutura recomendada do Google Drive

### 8.1 Estrutura

```
CEA/
├── Planilha CEA
├── Ensaios de Vedação/AAAA/MM - Mês/
├── Toxicológico/AAAA/MM - Mês/
└── Etilômetro/AAAA/MM - Mês/
```

- O script guarda **apenas o ID da pasta raiz `CEA`**. As subpastas de tipo, ano e mês são localizadas por nome e criadas sob demanda (`getOrCreate`), com `LockService` para evitar pastas duplicadas quando dois técnicos salvam ao mesmo tempo.
- Nome do mês com dois dígitos e nome em português (`01 - Janeiro` … `12 - Dezembro`), para ordenação correta.
- A pasta usada é a da **data do exame**, não a da data de gravação.

### 8.2 Nomenclatura dos PDFs

Sugestão do briefing: `NOME_DO_COLABORADOR - TIPO_DO_EXAME - DD-MM-AAAA.pdf`.

Problema: o mesmo colaborador pode fazer dois exames do mesmo tipo no mesmo dia (reteste), gerando nomes iguais. Proposta:

`NOME DO COLABORADOR - TIPO - DD-MM-AAAA - ID.pdf`

Exemplo: `MARIA DA SILVA - TOXICOLOGICO - 10-12-2026 - 7F3A.pdf`

- Nome sem acentos problemáticos e sem caracteres inválidos (`/ \ : * ? " < > |`).
- O sufixo do ID garante unicidade e liga o arquivo ao registro.
- Regerar um PDF cria um arquivo novo; o anterior é mantido e a troca fica registrada no `Log`. Nada é sobrescrito sem rastro.

### 8.3 Pasta de referência existente

URL fornecida: `https://drive.google.com/drive/folders/1iEQOifu4zcL7VlO6mjbKAnvBQvt4seHl`

**Resultado da inspeção:** não acessível pela conta Google conectada nesta sessão (resposta "não encontrado"), o que indica que ela pertence a outra conta (provavelmente a corporativa). Nada foi alterado.

**Pendências:** confirmar se essa pasta é a pasta atual dos PDFs do PD 4503, se deve virar a raiz `CEA` ou se fica como arquivo histórico. Recomendação provisória: não mover nada; criar `CEA/` como pasta nova e, se ela for a pasta atual do PD 4503, referenciá-la como pasta legada no módulo PD 4503 até a migração ser aprovada.

---

## 9. Estratégia de geração e impressão dos PDFs

### 9.1 Geração

- Cada módulo tem seu template HTML (`pdf_Toxicologico.html`, `pdf_Etilometro.html`, e o `PdfTemplate.html` atual do PD 4503).
- Conversão via `HtmlService.createTemplateFromFile(...).evaluate().getBlob().getAs('application/pdf')`, o mesmo mecanismo que o PD 4503 já usa (a confirmar no código).
- O conversor HTML→PDF do Google tem suporte limitado a CSS: **flexbox e grid não são confiáveis**, fontes externas geralmente não carregam e `@page` tem suporte parcial. Os templates novos devem usar tabelas e larguras fixas (mm/pt), fonte Arial e `page-break-after: always` entre as duas páginas.
- Logo SOU+ embutido em base64, a partir do **arquivo oficial** (não redesenhado). Pendente: obter o arquivo.
- Linhas de assinatura em branco com espaço suficiente; área livre à direita da assinatura do examinador para o carimbo, como no original.
- Caixas de opção renderizadas como "( X )" para a opção marcada e "(   )" para as demais, mantendo o formato do papel.
- Validação de fidelidade: imprimir o PDF gerado e sobrepor à folha original contra a luz (ou comparar digitalmente com o arquivo original), página por página.

### 9.2 Experiência após a geração

1. O servidor gera o PDF, salva no Drive e grava o registro numa única operação (se o PDF falhar, o registro fica marcado como `PDF_PENDENTE` e pode ser regerado).
2. A tela mostra a confirmação com o ID do exame.
3. **Abrir PDF:** abre o arquivo no visualizador do Drive em nova aba.
4. **Imprimir:** o servidor devolve o PDF em base64; o navegador cria um `Blob` local, carrega num `iframe` oculto e chama a impressão do navegador. Se o navegador bloquear, abre o PDF em nova aba com o visualizador nativo, onde basta `Ctrl+P`.
5. **Novo exame:** limpa o formulário mantendo o examinador selecionado (agiliza a sequência de exames do dia).

Nenhum botão fica dentro do próprio PDF, conforme exigido.

---

## 10. Estratégia de cadastro dos técnicos

- Aba `Tec_Enfermagem` com A ID, B Registro COREN, C Nome, como no briefing. Sugere-se **D Ativo (S/N)**: um técnico que sai da equipe é desativado, some do dropdown e continua aparecendo corretamente nos exames antigos. Nunca apagar linhas.
- ID simples e estável (`TEC001`, `TEC002`…), nunca reaproveitado.
- Administração na própria planilha, pelo responsável, na primeira versão. Uma tela de cadastro no app pode vir depois, se houver controle de quem pode editar.
- O dropdown mostra "Nome — COREN" para evitar confusão entre homônimos; o COREN é preenchido e bloqueado.
- O registro grava **ID, nome e COREN** (snapshot), para que uma correção futura no cadastro não altere documentos já emitidos.
- O app pode lembrar o último técnico escolhido neste navegador (`localStorage`) para agilizar, sempre exibindo o nome em destaque para conferência.

**Limitação de auditoria:** como todos usam o mesmo e-mail, o sistema só sabe quem **foi selecionado**, não quem **realmente operou**. Opções a avaliar (não obrigatórias): um PIN curto por técnico guardado com hash na aba, ou a assinatura física no PDF como evidência principal (que já existe).

---

## 11. Arquitetura modular recomendada

### 11.1 Organização dos arquivos (Apps Script + clasp)

O Apps Script tem um único espaço de nomes global; a separação é feita por arquivos e por objetos-namespace. Com `clasp`, os nomes com `/` aparecem como pastas no repositório.

```
appsscript.json
core/
  Config.gs          constantes, IDs (via Script Properties)
  App.gs             doGet(), include(), roteamento de páginas
  Api.gs             únicas funções públicas chamadas pelo frontend
  Repositorio.gs     leitura/gravação nas abas, mapa de cabeçalhos, LockService
  Empregados.gs      busca e upsert de empregados
  Tecnicos.gs        lista de técnicos ativos
  Arquivos.gs        pastas tipo/ano/mês, nome do PDF, salvar
  Pdf.gs             renderização genérica template → PDF
  Historico.gs       consulta filtrada e paginada
  Dashboard.gs       indicadores agregados
  Validacao.gs       utilitários (data, hora, número, lista)
  Log.gs             trilha de auditoria
modulos/
  Registro.gs        MODULOS = { PD4503, TOXICOLOGICO, ETILOMETRO }
  PD4503.gs
  Toxicologico.gs
  Etilometro.gs
ui/
  Index.html  Style.html  App.js.html
  Dashboard.html  Historico.html  NovoExame.html
  form_PD4503.html  form_Toxicologico.html  form_Etilometro.html
pdf/
  PdfTemplate.html   (PD 4503, inalterado)
  pdf_Toxicologico.html  pdf_Etilometro.html
assets/
  AperamLogo.html  LogoSOU.html
```

### 11.2 Contrato de módulo

Cada módulo registra um objeto com a mesma interface:

```js
var MODULO_TOXICOLOGICO = {
  id: 'TOXICOLOGICO',
  nome: 'Teste Toxicológico (Urina)',
  prefixoId: 'TOX',
  pastaDrive: 'Toxicológico',
  abaDetalhes: 'TOX_Dados',
  versao: '1.0',
  campos: [ /* definição: nome, tipo, obrigatório, opções */ ],
  validar: function (dados) { /* regras próprias; devolve lista de erros */ },
  paraLinhaDetalhes: function (dados) { /* objeto → colunas da aba */ },
  template: 'pdf/pdf_Toxicologico',
  dadosDoPdf: function (registro) { /* objeto para o template */ }
};
```

O núcleo executa sempre o mesmo fluxo para qualquer módulo:
`validar comum → módulo.validar → gravar Registros + detalhes → Pdf.gerar(módulo.template) → Arquivos.salvar(módulo.pastaDrive) → Log`.

**Novo exame no futuro** = um arquivo de módulo + um formulário + um template + uma linha no registro de módulos + uma aba de detalhes. Dashboard, histórico, Drive e cadastros funcionam sem mudança.

### 11.3 Adaptador do PD 4503

`PD4503.dadosDoPdf()` converte o registro novo para o **mesmo objeto** que o `PdfTemplate.html` recebe hoje, permitindo manter o template sem tocar nele.

---

## 12. Auditoria de segurança

As configurações reais não puderam ser inspecionadas (código e manifesto vazios no repositório; planilha e Web App não acessíveis daqui). Abaixo estão os pontos a verificar e as recomendações.

| Área | Verificar | Recomendação |
|---|---|---|
| Acesso ao Web App | "Executar como" e "Quem tem acesso" na implantação atual | Executar como o **dono do script**; acesso restrito ao domínio da empresa (nunca "Qualquer pessoa"). |
| Planilha | Com quem está compartilhada | Somente o dono e os administradores; os técnicos não precisam de acesso direto à planilha, pois o script executa como dono. |
| Drive / PDFs | Compartilhamento da pasta e dos arquivos | Pasta `CEA` restrita; nenhum link "qualquer pessoa com o link". PDFs herdam a permissão da pasta. |
| Escopos OAuth | `appsscript.json` | Declarar escopos explícitos e mínimos (`spreadsheets.currentonly` se a planilha for vinculada, `drive` só se necessário). |
| Validação no servidor | Todas as funções chamadas pelo cliente | Toda entrada revalidada no servidor; o cliente valida só para UX. Funções internas terminadas em `_` (não expostas a `google.script.run`). |
| Exposição no frontend | O que o histórico devolve | Paginação e somente as colunas exibidas; nunca devolver a planilha inteira; nenhum ID de pasta ou planilha no HTML. |
| Injeção | Dados inseridos no template e na planilha | Usar `<?= ?>` (escapado) nos templates, nunca `<?!= ?>` com dados do usuário; prefixar com `'` valores que comecem com `=`, `+`, `-`, `@` para evitar injeção de fórmula. |
| Integridade | Edição e exclusão | Nunca apagar: cancelar com status e motivo; trilha na aba `Log`; abas protegidas. |
| Concorrência | Gravações simultâneas | `LockService.getScriptLock()` em gravação, geração de ID e criação de pastas. |
| Identidade | E-mail compartilhado | Registrar o técnico selecionado e reconhecer a limitação (seção 10). Recomenda-se que, a médio prazo, cada técnico tenha conta própria. |
| LGPD | Natureza dos dados | Resultados de toxicológico e etilômetro são **dados pessoais sensíveis referentes à saúde** (LGPD art. 5º, II, e art. 11). Exigem: finalidade definida (Programa de Conscientização do Uso de Álcool e Drogas / NTA 24-0065), acesso restrito a quem precisa (área de saúde), minimização (coletar só os campos do formulário), prazo de retenção definido e documentado, e cuidado com cópias (downloads locais, impressões esquecidas). **Confirmar com o DPO/Jurídico** a base legal e o prazo de guarda. |

---

## 13. Riscos de migração

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Código real do PD 4503 indisponível no repositório | Alto | Clonar o projeto Apps Script antes de qualquer trabalho (Fase 0.5). |
| R2 | Alteração involuntária do PDF do PD 4503 | Alto | Template intocado; adaptador de dados; teste comparativo com os mesmos dados antes/depois. |
| R3 | Interromper o PD 4503 em produção | Alto | Construir a CEA como **projeto e implantação novos**; o Web App atual continua no ar até a CEA ser aprovada. |
| R4 | Migração dos registros antigos do PD 4503 | Médio | Decidir: migrar para `Registros`/`PD4503_Dados` com script de cópia (a planilha antiga fica intacta) ou manter histórico legado só para consulta. |
| R5 | PDFs antigos em pasta diferente da nova estrutura | Médio | Não mover; o histórico guarda o ID do arquivo, que funciona em qualquer pasta. |
| R6 | Limitações do conversor HTML→PDF do Google | Médio | Templates com tabelas e medidas fixas; protótipo do layout logo no início da Fase 2. |
| R7 | Cotas do Apps Script (tempo de execução de 6 min, cotas diárias do Drive) | Baixo | Volume de exames ocupacionais é baixo; histórico paginado. |
| R8 | Planilha crescer e ficar lenta | Baixo/médio | Leituras por intervalo, cache curto (`CacheService`) para listas de técnicos e empregados. |
| R9 | Divergências documentais não resolvidas | Médio | Validar a tabela 4.5 antes da Fase 2. |
| R10 | Dois técnicos com o mesmo e-mail sem rastreio real | Médio | Ver seção 10. |

---

## 14. Plano de implementação dividido em fases

A ordem do briefing foi mantida, com dois ajustes por dependência técnica: uma etapa curta de preparação (0.5) e a extração dos serviços comuns já na Fase 1.

| Fase | Escopo | Entregas | Critério de aceite |
|---|---|---|---|
| **0 — Auditoria** | Este relatório | `AUDITORIA_CEA_E_ARQUITETURA.md` | Aprovação do planejamento e respostas às pendências |
| **0.5 — Preparação** | Trazer o código real do PD 4503 para o Git (clasp), sem alterações; obter documentos digitais originais e logo SOU+; confirmar contas/pastas | Commit "estado de produção"; ativos originais | Código completo versionado |
| **1 — Central** | Nova planilha CEA (abas da seção 7), projeto Apps Script novo, núcleo (`core/`), registro de módulos, interface (navegação, dashboard e histórico básicos), leitura dos técnicos e empregados | Web App de testes da Central | Navegação funcionando; técnicos no dropdown; nada do PD 4503 alterado |
| **2 — Toxicológico** | Formulário em etapas, validações, aba `TOX_Dados`, PDF de 2 páginas, pasta no Drive, abrir/imprimir | Módulo completo | PDF aprovado visualmente contra o original |
| **3 — Etilômetro** | Idem, reaproveitando o padrão da Fase 2 | Módulo completo | PDF aprovado visualmente |
| **4 — PD 4503** | Integrar à Central via adaptador, template intocado, decidir migração dos dados antigos | Módulo integrado | PDF idêntico ao atual com os mesmos dados |
| **5 — Histórico e Dashboard** | Filtros completos, indicadores, refinamentos de UX | Versão 1.0 | Aceite do usuário |
| **6 — Implantação** | Revisão de permissões, implantação no domínio, desativação gradual do Web App antigo | Produção | Checklist de segurança da seção 12 |

---

## Recomendação técnica final

**Reaproveitar**
- O `PdfTemplate.html` do PD 4503 e o `AperamLogo.html`, sem alteração.
- A lógica já validada do PD 4503 (campos, validações, regras), encapsulada no módulo `PD4503`.
- O mecanismo de geração de PDF por HtmlService e o padrão `include()` de Style/Scripts.

**Refatorar**
- O `Código.gs` (presumidamente monolítico) em núcleo + módulo `PD4503`, com um adaptador de dados para o template.
- O acesso à planilha (por nome de coluna, com lock) e ao Drive (pasta raiz configurável, subpastas automáticas).
- A consulta de registros, transformada no histórico unificado e paginado.

**Desenvolver do zero**
- Interface da Central (navegação, dashboard, histórico, novo exame).
- Módulos `TOXICOLOGICO` e `ETILOMETRO` (formulários, validações, templates de PDF de 2 páginas).
- Planilha CEA com `Registros`, abas de detalhes, `Empregados`, `Tec_Enfermagem` e `Log`.
- Serviços de empregados, técnicos, arquivos, impressão e trilha de auditoria.

**Não alterar**
- Conteúdo e aparência do PDF do PD 4503.
- Textos institucionais dos termos de anuência e o layout dos quatro documentos originais.
- O Web App, a planilha e as pastas atuais do PD 4503 até a CEA ser aprovada.
- Arquivos já armazenados no Drive (nada será movido, renomeado ou excluído).

**Informações a confirmar**
1. Onde está o projeto Apps Script atual do PD 4503 (ID do script / conta) e autorização para cloná-lo ao repositório.
2. Acesso à pasta de referência do Drive e qual é a função dela (pasta atual dos PDFs, futura raiz `CEA` ou histórico).
3. Arquivo digital original dos quatro formulários (DOCX/PDF) e o logo SOU+ oficial em alta resolução.
4. Divergência D1: reproduzir o "o" solto do termo do Etilômetro ou usar a versão corrigida.
5. Formato de data no PDF (D6) e forma de exibir o COREN (D7).
6. Regra para textos longos em Ocorrências e Observação (D10).
7. Se existe limite de mg/l e faixa de temperatura de urina definidos na NTA 24-0065 (apenas para alertas).
8. Chave do cadastro de empregados para **terceiros** sem Registro AC.
9. Se os registros antigos do PD 4503 devem ser migrados para a planilha CEA.
10. Significado de "Exames realizados" no dashboard.
11. Base legal e prazo de retenção dos dados (DPO/Jurídico), e quem pode ver o histórico.
12. Nome definitivo do sistema e do repositório ("Ocupacionais" x "Ambulatoriais") e conta dona do repositório (`Pisho111` x `Pisho777`).

**Nenhuma implementação será iniciada antes da aprovação deste planejamento.**
