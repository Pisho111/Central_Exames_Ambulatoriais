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
| `ADMIN_EMAILS` | E-mails que administram técnicos e acessam a página de testes |

## Primeira execução

1. Abrir a URL de teste (`.../dev`) com a conta dona e autorizar.
2. Executar os testes em `.../dev?pagina=testes` (também roda `configurarPlanilha`).

## Produção

Implantação atual: **CEO 1.0.0** (versão 1), publicada em 11/12/2026 com autorização do responsável.

- URL: https://script.google.com/a/macros/aperam.com/s/AKfycbxTFz3II3wWkpBQk2UY_XCrWzArilg5nnOd2_dxDx8mDW-46KU700q24-W96hM_TdvCSA/exec
- Executa como: dono do script. Acesso: domínio aperam.com, filtrado por `ACESSO_EMAILS`.
- Acesso: `enfermagemambulatorio@aperam.com` (conta compartilhada dos técnicos) e `higor.fernandes1@aperam.com` (responsável e administrador), definidos em `CEO.PADRAO` (podem ser sobrescritos nas Propriedades do Script).
- Para atualizar: `clasp push`, `clasp create-version "CEO x.y.z"` e `clasp update-deployment AKfycbxTFz3II3wWkpBQk2UY_XCrWzArilg5nnOd2_dxDx8mDW-46KU700q24-W96hM_TdvCSA -V <versão>` (mantém a mesma URL).

### Como foi feita a primeira publicação

**Somente com autorização do responsável.** Ao autorizar:

1. `clasp version "CEO 1.0.0"` e criar uma implantação com essa versão (Implantar → Nova implantação → App da Web).
2. Executar como: quem implanta. Acesso: definir com o responsável (hoje `MYSELF` no manifesto). Ampliar o acesso exige autorização.
3. Preencher `ACESSO_EMAILS` com os técnicos autorizados.

Nada nesta implantação altera o Web App antigo do PD 4503.
