// Posting to the officers' team chat through an incoming webhook: Slack, Microsoft Teams, Discord or Google Chat.
// The webhook address is made in the chat app for one channel and kept in config.json (chat_webhook), never in the vault.
const { SendError } = require('./mailer');

function kind(url) {
  const u = String(url || '');
  if (/hooks\.slack\.com/i.test(u)) return 'slack';
  if (/discord(app)?\.com\/api\/webhooks/i.test(u)) return 'discord';
  if (/chat\.googleapis\.com/i.test(u)) return 'google';
  if (/webhook\.office\.com|logic\.azure\.com|powerautomate|powerplatform/i.test(u)) return 'teams';
  return 'slack';
}
const NAMES = { slack: 'Slack', discord: 'Discord', google: 'Google Chat', teams: 'Microsoft Teams' };

// @mention for a chat member ID (Slack U0123ABC, Discord's numeric user ID). Teams and Google Chat webhooks can't mention, so the name is used.
function mention(cfg, id, name) {
  const k = kind(cfg.chat_webhook), v = String(id || '').trim();
  if (v && (k === 'slack' || k === 'discord')) return `<@${v.replace(/^<?@?|>$/g, '')}>`;
  return name || '';
}

// text uses *bold* and line breaks; each app gets it in the shape it expects.
async function postChat(cfg, text) {
  const url = String(cfg.chat_webhook || '').trim();
  if (!url) throw new SendError("No Slack (or other chat) address is saved yet. In Messages, Set up, Officers' chat, paste the webhook address and click Save.");
  const k = kind(url);
  const body = k === 'discord' ? { content: text.replace(/\*([^*\n]+)\*/g, '**$1**').slice(0, 2000) }
    : k === 'teams' ? { type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', content: { $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', body: [{ type: 'TextBlock', wrap: true, text: text.replace(/\*([^*\n]+)\*/g, '**$1**').replace(/\n/g, '\n\n') }] } }] }
    : { text };
  let res;
  try { res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { throw new SendError(`Could not reach ${NAMES[k]}: ${e.message}`); }
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new SendError(res.status === 404 || res.status === 403 || /no_service|invalid_token|channel_not_found/.test(t)
      ? `${NAMES[k]} refused the webhook. It may have been removed; make a new one and paste it in Messages, Set up.` : `${NAMES[k]} said: ${t || res.status}`);
  }
  return { ok: true, app: NAMES[k] };
}

module.exports = { postChat, mention, chatKind: url => NAMES[kind(url)] };
