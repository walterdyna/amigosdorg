const TG = 'https://api.telegram.org';

async function tg(method, params) {
  const r = await fetch(`${TG}/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return r.json();
}

const responder = (msg, texto) =>
  tg('sendMessage', { chat_id: msg.chat.id, reply_to_message_id: msg.message_id, text: texto });

module.exports = async (req, res) => {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

  // Ativar o bot: abrir /api/telegram?setup=SEGREDO uma vez no navegador
  if (req.method === 'GET' && secret && req.query.info === secret) {
    const eu = await tg('getMe', {});
    const hook = await tg('getWebhookInfo', {});
    return res.status(200).json({ bot_ok: eu.ok, bot: eu.result && eu.result.username, erro: eu.description, webhook: hook.result });
  }
  if (req.method === 'GET') {
    if (!secret || req.query.setup !== secret) return res.status(403).send('negado');
    const out = await tg('setWebhook', {
      url: `https://${req.headers.host}/api/telegram`,
      secret_token: secret,
      allowed_updates: ['message'],
    });
    return res.status(200).json(out);
  }

  if (req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(403).end();

  const msg = req.body && req.body.message;
  console.log('update', msg && msg.from && msg.from.id, msg && msg.chat && msg.chat.id, !!(msg && msg.document));
  if (msg && msg.text === '/id') {
    await responder(msg, 'Seu ID: ' + msg.from.id);
    return res.status(200).end();
  }
  if (!msg || !msg.document) return res.status(200).end();
  if (String(msg.from.id) !== process.env.TELEGRAM_OWNER_ID) {
    await responder(msg, 'Arquivo ignorado: o ID ' + msg.from.id + ' nao esta autorizado.');
    return res.status(200).end();
  }

  try {
    const doc = msg.document;
    if (doc.file_size > 20 * 1024 * 1024) {
      await responder(msg, 'Arquivo acima de 20 MB: o Telegram não deixa o bot baixar. Esse precisa subir por outro caminho.');
      return res.status(200).end();
    }

    const info = await tg('getFile', { file_id: doc.file_id });
    if (!info.ok) {
      await responder(msg, 'Não consegui pegar esse arquivo no Telegram.');
      return res.status(200).end();
    }
    const baixar = await fetch(`${TG}/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${info.result.file_path}`);
    const buffer = Buffer.from(await baixar.arrayBuffer());

    const nomeArquivo = (doc.file_name || 'arquivo').replace(/[^\w.\-]+/g, '_');
    const caminho = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}/${nomeArquivo}`;
    const base = process.env.SUPABASE_URL;
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;

    const up = await fetch(`${base}/storage/v1/object/programas/${caminho}`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': doc.mime_type || 'application/octet-stream' },
      body: buffer,
    });
    if (!up.ok) throw new Error('storage ' + up.status + ' ' + (await up.text()));

    const nome = (doc.file_name || 'Sem nome').replace(/\.[^.]+$/, '').replace(/_+/g, ' ');
    const ins = await fetch(`${base}/rest/v1/programas`, {
      method: 'POST',
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ nome, arquivo_path: caminho, tamanho: doc.file_size, publicado: false, telegram_unique_id: doc.file_unique_id }),
    });
    if (ins.status === 409) {
      await responder(msg, 'Esse arquivo já foi recebido antes.');
    } else if (!ins.ok) {
      throw new Error('banco ' + ins.status + ' ' + (await ins.text()));
    } else {
      await responder(msg, `Recebido: ${nome}. Está como rascunho e ainda não aparece no site.`);
    }
  } catch (e) {
    console.error(e);
    await responder(msg, 'Deu erro ao processar esse arquivo.');
  }
  return res.status(200).end();
};