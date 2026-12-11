# Banco de dados (planilha CEA)

Planilha: `193fmQN76t_ZnRJK6AnPMMR3NvO1vJqcQdggEXjFErSs`. A CEO acessa colunas pelo **nome do cabeçalho**, então a ordem das colunas pode mudar sem quebrar o sistema.

`configurarPlanilha()` cria somente as abas ausentes. Abas existentes nunca são limpas, reordenadas ou renomeadas; cabeçalhos ausentes só são acrescentados no fim, em células vazias.

## Registros (central, um exame por linha)

`ID_Exame, Tipo, Data_Exame, Hora_Exame, Empregado_ID, Nome, Registro_AC, R3, Empresa, Data_Nascimento, Contato, Tecnico_ID, Tecnico_Nome, Tecnico_COREN, Motivo, Resultado, PDF_ID, PDF_Link, PDF_Nome, Status, Criado_Em, Versao_Modulo, Teste`

- `ID_Exame`: `VED-`, `TOX-` ou `ETI-` + `AAAAMMDD` + 4 caracteres hexadecimais; único.
- Dados do empregado e do técnico são *snapshot* do momento do exame.
- `Status`: `PDF_PENDENTE` ou `CONCLUIDO`. `Teste`: `SIM` para registros de teste.

## Detalhes por módulo (ligados por `ID_Exame`)

| Aba | Colunas |
|---|---|
| `TOX_Dados` | ID_Exame, Temperatura_C, Medicamento_1, Medicamento_2, Medicamento_3, Resultado_Urina, Positivo_Para, Observacao |
| `ETIL_Dados` | ID_Exame, N_Etilometro, Valor_mgl, N_Teste, Ocorrencias |
| `PD4503_Dados` | ID_Exame + os 61 campos do formulário original, com os mesmos nomes (texto) |

## Cadastros

| Aba | Colunas |
|---|---|
| `Empregados` | ID (`EMP000001`), Registro_AC, R3, Nome, Data_Nascimento, Empresa, Contato, Atualizado_Em |
| `Tec_Enfermagem` | ID (`TEC001`), Registro COREN, Nome, Ativo (`SIM`/`NÃO`) |

Empresas não têm aba própria: a lista é formada pelos nomes usados em Empregados e Registros.

## Log

`Data_Hora, Usuario, Acao, Entidade, Referencia, Detalhes` — sem dados clínicos.

## Abas pré-existentes

`Registros_PD4503` (sistema antigo) e `Página1` não são lidas nem alteradas pela CEO.
