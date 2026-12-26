# Motion Irresistível — Área de membros

Área de membros estática + funções serverless na Vercel.
Comprador entra só digitando o e-mail da compra (sem código, sem senha).
Compra aprovada na Cakto libera o e-mail; reembolso/chargeback bloqueia.
O administrador (`ramonsbomfim@gmail.com`) entra com o código de
administrador, para o painel não abrir só com o e-mail público dele, e vê
o painel (membros, bloqueio manual, adicionar motion com prompt + link
de vídeo).

## Variáveis de ambiente na Vercel (Settings → Environment Variables)

| Nome | Para quê |
|---|---|
| `SESSION_SECRET` | assina a sessão de login (valor longo e aleatório) |
| `ADMIN_ACCESS_CODE` | código que o administrador digita para entrar |
| `CAKTO_WEBHOOK_SECRET` | segredo do webhook da Cakto |
| `BLOB_READ_WRITE_TOKEN` | criado automaticamente ao conectar o Vercel Blob (privado) |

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
