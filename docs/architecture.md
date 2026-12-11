# Arquitetura

## Visão geral

```
Navegador (ui/*)  ──google.script.run──▶  core/Api.gs  ──▶  core/* + modulos/*
                                                          │
                                   Planilha CEA ◀─────────┤ (Registros, detalhes, cadastros, Log)
                                   Drive CEA    ◀─────────┘ (PDFs por tipo/ano/mês)
```

- **Projeto Apps Script próprio** (standalone), independente do Web App antigo do PD 4503.
- Usa a mesma planilha CEA sem alterar abas existentes (`Registros_PD4503`, `Página1`).
- Sem monólito: cada tipo de exame é um módulo com as mesmas operações.

## Núcleo (`CEO/core`)

| Arquivo | Responsabilidade |
|---|---|
| `Config.gs` | Constantes, IDs padrão (sobrescritos por Propriedades do Script), definição das abas |
| `Validacao.gs` | Validador de campos (texto, data DD/MM/AAAA, hora, decimal, opção) e sanitização contra injeção de fórmula |
| `Repositorio.gs` | Acesso à planilha por nome de cabeçalho, `LockService`, geração de IDs únicos |
| `Setup.gs` | `configurarPlanilha()` idempotente: cria só o que falta |
| `Log.gs` | Registro de ações (sem dados clínicos) |
| `App.gs` | `doGet`, `include`, controle de acesso |
| `Empregados.gs`, `Tecnicos.gs` | Cadastros |
| `Exames.gs` | Fluxo de gravação de um exame (comum a todos os módulos) |
| `Arquivos.gs`, `Pdf.gs` | Pastas, nomes e gravação dos PDFs no Drive |
| `Historico.gs`, `Dashboard.gs` | Consultas paginadas e indicadores |
| `Api.gs` | Únicas funções chamáveis pelo navegador (`api_*`), com tratamento de erros uniforme |

## Contrato de um módulo (`CEO/modulos`)

Cada módulo retorna um objeto com: `id`, `nome`, `prefixoId`, `pastaDrive`, `rotuloArquivo`, `versao`,
`abaDetalhes`, `cabecalhosDetalhes`, `template`, `validar(payload)`, `paraLinhaDetalhes`, `deLinhaDetalhes`,
`dadosDoPdf(exame)` e, opcionalmente, `renderizar` (usado pelo PD 4503).
Novos exames entram registrando o módulo em `modulos/Registro.gs`.

## Fluxo de gravação

1. Validação no servidor (empregado, técnico ativo, campos do módulo).
2. Sob `LockService`: grava/atualiza o empregado, gera o ID, grava em `Registros` (status `PDF_PENDENTE`) e na aba de detalhes, registra no Log.
3. Gera o PDF a partir do *snapshot* gravado, salva no Drive (sem sobrescrever) e marca `CONCLUIDO`.
4. Se o PDF falhar, o exame fica salvo e pode ter o PDF gerado de novo pelo histórico.

## PD 4503 (adaptador)

- `pdf/PdfTemplate.html` e `assets/AperamLogo.html` são cópias byte a byte do original (verificadas por hash e pelos testes locais).
- `modulos/PD4503.gs` contém cópias fiéis de `normalizeRecord_` e `buildPdfView_` e renderiza com o mesmo método do original. O teste local compara o objeto entregue ao template com o produzido pelo código original.
- O alias `include('AperamLogo')` → `assets/AperamLogo` permite usar o template sem editá-lo.

## Segurança

- Validação sempre no servidor; listas fechadas para opções; limites de tamanho.
- Prefixo `'` em valores iniciados por `= + - @` (injeção de fórmula).
- Templates usam `<?= ?>` (escapado) para dados.
- O navegador recebe apenas o necessário (histórico sem data de nascimento, contato ou dados clínicos).
- PDFs nunca são compartilhados publicamente; nenhuma rotina apaga ou move arquivos.
- Acesso: implantação restrita + listas `ACESSO_EMAILS` e `ADMIN_EMAILS` nas Propriedades do Script.
