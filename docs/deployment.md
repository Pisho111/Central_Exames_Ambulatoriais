# Implantação

## Projetos Apps Script

| Projeto | Script ID | Observação |
|---|---|---|
| CEO (novo, standalone) | `1zR57copax09M6q14C2leVS7hxeSw21xp5a8LHnEjDux4MW_DwO97LxfB` | Código em `CEO/` |
| PD 4503 (antigo, vinculado à planilha) | `1INv5wnaOm59xHgnGV78-olEgQh_D1_UyiXr4qPwDlgYMgxyPmUBPL04I` | **Não alterar nem publicar** |

## Enviar código

```bash
npm install -g @google/clasp
clasp login            # conta dona da planilha
cd CEO
clasp push
```

O `.claspignore` envia apenas `appsscript.json`, `core/`, `modulos/`, `ui/`, `pdf/`, `assets/` e `testes/`.

## Configuração (Propriedades do Script, opcionais)

| Chave | Uso |
|---|---|
| `PLANILHA_ID` | Outra planilha (padrão: CEA) |
| `PASTA_RAIZ_ID` | Outra pasta raiz no Drive (padrão: CEA) |
| `ACESSO_EMAILS` | E-mails autorizados, separados por vírgula |
| `ADMIN_EMAILS` | E-mails de administradores garantidos no código |

## Primeira execução

1. Abrir a URL de teste (`.../dev`) com a conta dona e autorizar.
2. Executar os testes em `.../dev?pagina=testes` (também roda `configurarPlanilha`).

## Produção

Implantação atual: **CEO 1.3.0** (versão 4), publicada em 29/12/2026 com autorização do responsável.

- URL: https://script.google.com/a/macros/aperam.com/s/AKfycbxTFz3II3wWkpBQk2UY_XCrWzArilg5nnOd2_dxDx8mDW-46KU700q24-W96hM_TdvCSA/exec
- Executa como: dono do script. Acesso: domínio aperam.com, filtrado por `ACESSO_EMAILS`.
- Contas: `ADMIN_EMAILS` (administradores) e `ACESSO_EMAILS` (contas compartilhadas dos técnicos) ficam em `core/ContasLocais.gs`, que vai para o Apps Script mas não para o GitHub. Para um computador novo, copie `core/ContasLocais.exemplo.txt` ou faça `clasp pull`.
- Voltar para a anterior: `clasp update-deployment` com a versão 3 (CEO 1.2.0).
- Abas criadas pela 1.2.0 na primeira abertura (só acrescenta, nada é apagado): `Empresas`, `Acessos` e `Alteracoes`, além de colunas novas no fim de `Registros`, `ETIL_Dados` e `TOX_Dados`. A 1.0.x continua funcionando com elas.
- Acessos: valem os e-mails do código (sempre) somados aos da aba `Acessos` (tela Cadastros › Acessos).
- Exames podem ser corrigidos ou cancelados em até 24 horas (`CEO.PRAZO_ALTERACAO_H`). A versão anterior fica na aba `Alteracoes` e o PDF antigo continua no Drive, marcado no nome como SUBSTITUIDO ou CANCELADO.
- Para atualizar: `clasp push`, `clasp create-version "CEO x.y.z"` e `clasp update-deployment AKfycbxTFz3II3wWkpBQk2UY_XCrWzArilg5nnOd2_dxDx8mDW-46KU700q24-W96hM_TdvCSA -V <versão>` (mantém a mesma URL).

## Leitor de e-mails da Revista Aleatória

CEO 1.3.0 publicada e planilha `CEO - Convocados` criada em 29/12/2026. O leitor está no projeto `CEO - Leitor da Revista Aleatória`, na conta da recepção (cópia compacta de `CEO_Recepcao/Leitor.gs`), e só passa a funcionar depois que essa conta autoriza e `instalar` é executado.

Para refazer a instalação, **somente com autorização do responsável**, nesta ordem:

1. Em um computador com `clasp` conectado à conta dona, conferir se `CEO/core/ContasLocais.gs` existe (senão, `clasp pull`: um push sem ele **remove as contas do app**) e acrescentar `RECEPCAO_EMAIL`.
2. Publicar a CEO como descrito acima e abrir o app uma vez: ele cria a planilha `CEO - Convocados`, grava `CONVOCADOS_ID` nas propriedades e compartilha só essa planilha com a recepção.
3. Na conta da recepção, criar um projeto Apps Script com os dois arquivos de `CEO_Recepcao/`, preencher a propriedade `PLANILHA_ID` com o ID dessa planilha e executar `instalar` uma vez (o Google pede autorização de leitura do Gmail).

Para parar o recebimento: executar `desinstalar` nesse projeto. O leitor entra a partir de 29/12/2026 (`INICIO` em `Leitor.gs`) e olha os últimos 3 dias a cada verificação.

### Como foi feita a primeira publicação

**Somente com autorização do responsável.** Ao autorizar:

1. `clasp version "CEO 1.0.0"` e criar uma implantação com essa versão (Implantar → Nova implantação → App da Web).
2. Executar como: quem implanta. Acesso: definir com o responsável (hoje `MYSELF` no manifesto). Ampliar o acesso exige autorização.
3. Preencher `ACESSO_EMAILS` com os técnicos autorizados.

Nada nesta implantação altera o Web App antigo do PD 4503.
