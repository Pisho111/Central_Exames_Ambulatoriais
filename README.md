# CEO — Centro de Exames Ocupacionais

Sistema web (Google Apps Script) para registrar exames ocupacionais e gerar os documentos em PDF:

- **Ensaio de Vedação (PD 4503)**: reaproveita, sem alterações, o template de PDF do sistema original.
- **Teste Toxicológico (Urina)**: termo de anuência e registro da coleta.
- **Teste Etilômetro (Bafômetro)**: termo de anuência e registro do teste.

Os dados ficam na planilha CEA, os PDFs no Google Drive (pasta CEA), e a interface roda como Web App.

## Estrutura do repositório

| Pasta | Conteúdo |
|---|---|
| `CEO/` | Projeto Apps Script da CEO (enviado com `clasp push`) |
| `CEO/core/` | Núcleo: configuração, validação, repositório, cadastros, exames, histórico, dashboard, API |
| `CEO/modulos/` | Um arquivo por tipo de exame (regras, campos e aba de detalhes) |
| `CEO/ui/` | Interface (HTML/CSS/JS) e formulários de cada módulo |
| `CEO/pdf/` | Templates de PDF (o do PD 4503 é cópia idêntica do original) |
| `CEO/assets/` | Logotipo original do PD 4503 e área reservada do cabeçalho SOU+ |
| `CEO/testes/` | Testes de integração executados no Apps Script |
| `CEO/tests/local/` | Testes locais em Node.js e pré-visualização sem Google |
| `legado/PD4503_original/` | Código original do PD 4503 recuperado com clasp (não editar) |
| `backup/` | Cópia de segurança do código original |
| `docs/` | Arquitetura, banco de dados, implantação e testes |

Os arquivos vazios na raiz (`Código.gs`, `Index.html` etc.) são anteriores ao projeto e foram mantidos sem alteração.

## Comandos rápidos

```bash
node CEO/tests/local/run.js            # testes locais
cd CEO && clasp push                    # envia o código para o projeto Apps Script da CEO
```

Veja `docs/deployment.md` antes de qualquer implantação.
