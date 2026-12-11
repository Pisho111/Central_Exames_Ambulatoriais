# Testes

Todos os testes usam apenas dados fictícios. Nenhum dado médico real é utilizado.

## Testes locais (Node.js, sem Google)

```bash
node CEO/tests/local/run.js
```

Cobrem: sintaxe de todos os arquivos `.gs` e scripts das telas; validações (datas, horas, decimais, limites, listas fechadas); proteção contra injeção de fórmula; nomes de arquivos e pastas; regras dos módulos Toxicológico e Etilômetro; textos institucionais; e a **equivalência do PD 4503**: o objeto entregue ao template pela CEO é comparado com o produzido pelo código original (`legado/`), e o template/logo são comparados byte a byte.

Pré-visualização das telas e dos PDFs com dados simulados:

```bash
node CEO/tests/local/preview.js <pasta-de-saida>
```

## Testes de integração (Apps Script)

Página `.../dev?pagina=testes` (somente administrador). Etapas:

1. Comunicação navegador ↔ servidor e recusa de payload inválido.
2. Planilha: abas existentes preservadas, abas da CEO criadas, segunda execução sem alterações.
3. Cadastros: técnico, empregado, pesquisa por nome/AC/R3, duplicidade, injeção de fórmula, empresa nova.
4. Exames: um de cada tipo, PDF no Drive (nome, pasta, nº de páginas, não público), detalhes ligados pelo ID, recusa de dados inválidos, base64 para impressão, `Registros_PD4503` intocada.
5. Concorrência: 5 gravações simultâneas → IDs únicos, uma linha por ID.
6. Histórico e dashboard: filtros por tipo, AC, R3, examinador e datas; paginação; testes ocultos por padrão.

### Identificação dos dados de teste

- Coluna `Teste = SIM`; nomes com `TESTE CEO`; códigos `TST-AC-n`/`TST-R3-n`.
- PDFs em `CEA/_Testes CEO/<Tipo>/<Ano>/<Mês>`.
- Excluídos do dashboard e do histórico, salvo quando o administrador marca "Incluir registros de teste".
- Nada é apagado automaticamente; a remoção, se desejada, é manual.

## Verificação visual pendente

- Cabeçalho SOU+ dos PDFs de Toxicológico e Etilômetro (logotipo oficial fornecido em `CEO/assets/Sou+.png`).
- Aprovação do layout dos PDFs pelo responsável.
