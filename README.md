# Motion Irresistível — Área de membros

Área de membros estática + funções serverless na Vercel.
Login por e-mail da compra + código de 6 dígitos. Compra aprovada na
Cakto libera o e-mail; reembolso/chargeback bloqueia. O administrador
(`ramonsbomfim@gmail.com`) sempre entra com o código de administrador
e vê o painel (membros, bloqueio manual, códigos pendentes, adicionar
motion com prompt + link de vídeo).

## Variáveis de ambiente na Vercel (Settings → Environment Variables)

| Nome | Para quê |
|---|---|
| `SESSION_SECRET` | assina a sessão de login (valor longo e aleatório) |
| `ADMIN_ACCESS_CODE` | código que o administrador digita para entrar |
| `CAKTO_WEBHOOK_SECRET` | segredo do webhook da Cakto |
| `BLOB_READ_WRITE_TOKEN` | criado automaticamente ao conectar o Vercel Blob (privado) |
| `RESEND_API_KEY` | (opcional) envio automático do código por e-mail |
| `EMAIL_FROM` | (opcional) remetente, ex.: `Motion Irresistível <acesso@seudominio.com>` |

Sem `RESEND_API_KEY`/`EMAIL_FROM`, o código é gerado e aparece no
painel do administrador para repasse manual.

## Webhook na Cakto

Aponte o webhook do produto para:

```
https://SEU-DOMINIO/api/cakto-webhook?secret=VALOR_DO_CAKTO_WEBHOOK_SECRET
```

Eventos: compra aprovada/paga libera; reembolso, chargeback e
cancelamento bloqueiam. O administrador nunca é bloqueado.

## Armazenamento

Estado (membros, códigos, eventos, motions adicionados) em um JSON
privado no Vercel Blob: `motion-irresistivel/state.json`.

## Limite conhecido

Este repositório é público: os arquivos da biblioteca (prompts, fotos
e narrações dos previews) ficam visíveis para quem tiver o link do
repositório. O login controla a entrada pela página, não esconde o
conteúdo de quem baixar os arquivos direto do GitHub. Para trava
total, migrar o conteúdo para armazenamento privado servido só após
login.

Deploy de produção com variáveis e Blob conectados.
