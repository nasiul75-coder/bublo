const TelegramBot = require('node-telegram-bot-api');

const BOT_TOKEN = '9081579113:AAEN8-8NCy2P8QILB1HJO4TEwQCls0-4C-I';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const LOGO_URL = 'https://raw.githubusercontent.com/nasiul75-coder/bublo/main/logo.jpg';

// Mandatory Join Settings
const CHANNEL_INVITE_LINK = 'https://t.me/+RIW-APDI62Y0ZTRl';
const FORCE_CHANNEL_ID = '-1005976643399';

const BRAND_FOOTER = `\n\n━━━━━━━━━━━━━━━━━━\n👨‍💻 <b>Developed by:</b> IMAGINARY XD\n⚡ <b>Powered by:</b> INSTA CREDIT`;

// Fastest models first — auto-fallback if any model has high demand
const MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest'
];

// Short-term conversation memory & membership cache
const chatHistory = new Map();
const memberCache = new Map();

function formatToTelegramHTML(text) {
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  html = html.replace(/```(?:\w+)?\n([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
  html = html.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>');
  html = html.replace(/^\s*[\*\-]\s+/gm, '• ');

  return html;
}

async function sendSafeHTML(bot, chatId, htmlText, extra = {}) {
  try {
    await bot.sendMessage(chatId, htmlText, { parse_mode: 'HTML', ...extra });
  } catch {
    const plain = htmlText.replace(/<[^>]+>/g, '');
    await bot.sendMessage(chatId, plain, extra);
  }
}

// Check if user has joined the mandatory channel (with 5-min speed cache)
async function isUserMember(bot, userId, forceFresh = false) {
  if (!forceFresh) {
    const expiresAt = memberCache.get(userId);
    if (expiresAt && Date.now() < expiresAt) {
      return true;
    }
  }
  try {
    const member = await bot.getChatMember(FORCE_CHANNEL_ID, userId);
    const joined = ['member', 'administrator', 'creator'].includes(member.status);
    if (joined) {
      memberCache.set(userId, Date.now() + 5 * 60 * 1000);
    } else {
      memberCache.delete(userId);
    }
    return joined;
  } catch (err) {
    console.error('Membership check error:', err.message);
    return false;
  }
}

const joinKeyboard = {
  inline_keyboard: [
    [{ text: '📢 Join Official Channel', url: CHANNEL_INVITE_LINK }],
    [{ text: '✅ Joined — Start Bot', callback_data: 'verify_join' }]
  ]
};

const mainKeyboard = {
  inline_keyboard: [
    [
      { text: '⚡ Features', callback_data: 'show_features' },
      { text: '🔄 Reset Chat', callback_data: 'reset_chat' }
    ],
    [
      { text: '📢 Official Channel', url: CHANNEL_INVITE_LINK },
      { text: 'ℹ️ About Bublo', callback_data: 'about_bublo' }
    ]
  ]
};

async function sendJoinGate(bot, chatId, firstName) {
  const gateText =
    `🔒 <b>Access Required, ${firstName}!</b>\n\n` +
    `To unlock and start using <b>Bublo AI</b>, you must first join our official channel.\n\n` +
    `<b>How to start:</b>\n` +
    `1️⃣ Tap <b>Join Official Channel</b> below\n` +
    `2️⃣ Come back and tap <b>✅ Joined — Start Bot</b>` +
    BRAND_FOOTER;

  try {
    await bot.sendPhoto(chatId, LOGO_URL, {
      caption: gateText,
      parse_mode: 'HTML',
      reply_markup: joinKeyboard
    });
  } catch {
    await sendSafeHTML(bot, chatId, gateText, { reply_markup: joinKeyboard });
  }
}

async function sendWelcome(bot, chatId, firstName) {
  const welcomeCaption =
    `🦝 <b>Hey ${firstName}! Welcome to Bublo AI</b> ✨\n\n` +
    `Hi, I'm <b>Bublo</b> — your smart, fast, and reliable AI chat assistant! 😎\n\n` +
    `Ask me anything — study help, creative ideas, writing, coding, or quick daily answers. Just type your message below and let's go!` +
    BRAND_FOOTER;

  try {
    await bot.sendPhoto(chatId, LOGO_URL, {
      caption: welcomeCaption,
      parse_mode: 'HTML',
      reply_markup: mainKeyboard
    });
  } catch {
    await sendSafeHTML(bot, chatId, welcomeCaption, { reply_markup: mainKeyboard });
  }
}

async function callGeminiModel(model, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': GEMINI_API_KEY
      },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  } finally {
    clearTimeout(timeout);
  }
}

async function askGemini(chatId, userMessage) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is missing in Vercel Environment Variables.');
  }

  const history = chatHistory.get(chatId) || [];
  history.push({ role: 'user', parts: [{ text: userMessage }] });
  const recentHistory = history.slice(-6);

  let lastError = 'AI servers are busy right now. Please try again in a few seconds!';

  for (const model of MODELS) {
    const generationConfig = { maxOutputTokens: 700 };
    if (model === 'gemini-2.5-flash' || model === 'gemini-flash-latest') {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    const payload = {
      system_instruction: {
        parts: [
          {
            text:
              "You are Bublo, a sharp, friendly, and professional AI assistant on Telegram, developed by IMAGINARY XD and powered by INSTA CREDIT. " +
              "Always reply in clear, natural, and well-structured English (unless the user explicitly asks for another language). " +
              "Use short paragraphs, bullet points, and bold text for readability. Keep answers concise, accurate, and engaging with light emojis."
          }
        ]
      },
      contents: recentHistory,
      generationConfig
    };

    const result = await callGeminiModel(model, payload);

    if (result.ok) {
      const replyText =
        result.data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "I couldn't generate a response right now. Please try again!";

      recentHistory.push({ role: 'model', parts: [{ text: replyText }] });
      chatHistory.set(chatId, recentHistory.slice(-6));
      return replyText;
    }

    lastError = result.data?.error?.message || result.error || lastError;
    console.error(`Model ${model} failed (${result.status}):`, lastError);
  }

  throw new Error(lastError);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(200).send('Bublo AI Bot is live! Developed by IMAGINARY XD | Powered by INSTA CREDIT 🦝');
  }

  const bot = new TelegramBot(BOT_TOKEN);
  const update = req.body;

  try {
    // 1. Handle Inline Button Clicks
    if (update.callback_query) {
      const query = update.callback_query;
      const chatId = query.message.chat.id;
      const userId = query.from.id;
      const firstName = query.from?.first_name || 'Friend';
      const action = query.data;

      if (action === 'verify_join') {
        const joined = await isUserMember(bot, userId, true);
        if (!joined) {
          await bot.answerCallbackQuery(query.id, {
            text: '❌ You have not joined the channel yet! Please join first, then tap Verify again.',
            show_alert: true
          });
          return res.status(200).json({ ok: true });
        }

        await bot.answerCallbackQuery(query.id, { text: '✅ Verified! Welcome to Bublo AI 🦝' });
        await sendWelcome(bot, chatId, firstName);
        return res.status(200).json({ ok: true });
      }

      const joined = await isUserMember(bot, userId);
      if (!joined) {
        await bot.answerCallbackQuery(query.id, {
          text: '🔒 Please join our channel first to use Bublo AI!',
          show_alert: true
        });
        await sendJoinGate(bot, chatId, firstName);
        return res.status(200).json({ ok: true });
      }

      await bot.answerCallbackQuery(query.id);

      if (action === 'show_features') {
        await sendSafeHTML(
          bot,
          chatId,
          `⚡ <b>What Bublo AI Can Do</b>\n\n` +
            `• 🧠 <b>Smart Q&A:</b> Study help, coding, tech & general knowledge\n` +
            `• ✍️ <b>Pro Writing:</b> Captions, scripts, emails & summaries\n` +
            `• 💬 <b>Context Memory:</b> Remembers your recent chat for better replies\n` +
            `• 🚀 <b>Fast & Unlimited:</b> Instant 24/7 AI responses\n\n` +
            `<i>Just type any question and send it!</i>` +
            BRAND_FOOTER
        );
      } else if (action === 'reset_chat') {
        chatHistory.delete(chatId);
        await sendSafeHTML(
          bot,
          chatId,
          `🔄 <b>Chat Memory Cleared!</b>\nWe're ready for a fresh conversation. Ask me anything! 🦝`
        );
      } else if (action === 'about_bublo') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>About Bublo AI</b>\n\n` +
            `Bublo is a fast, clean, and intelligent AI assistant built to help you with answers, writing, and ideas 24/7.\n\n` +
            `• <b>Access:</b> Unlimited AI Chat ⚡\n` +
            `• <b>Status:</b> Online 24/7` +
            BRAND_FOOTER
        );
      }

      return res.status(200).json({ ok: true });
    }

    // 2. Handle Normal Messages & Commands
    if (update.message && update.message.text) {
      const chatId = update.message.chat.id;
      const userId = update.message.from.id;
      const text = update.message.text.trim();
      const firstName = update.message.from?.first_name || 'Friend';

      // Always check live on /start, use fast cache on normal chat
      const joined = await isUserMember(bot, userId, text === '/start');
      if (!joined) {
        await sendJoinGate(bot, chatId, firstName);
        return res.status(200).json({ ok: true });
      }

      if (text === '/start') {
        await sendWelcome(bot, chatId, firstName);
        return res.status(200).json({ ok: true });
      }

      if (text === '/help') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>Bublo AI Commands</b>\n\n` +
            `/start — Welcome screen & main menu\n` +
            `/reset — Clear conversation memory\n` +
            `/about — About Bublo AI\n\n` +
            `<i>Simply send any message to start chatting with AI!</i>` +
            BRAND_FOOTER
        );
        return res.status(200).json({ ok: true });
      }

      if (text === '/reset') {
        chatHistory.delete(chatId);
        await sendSafeHTML(
          bot,
          chatId,
          `🔄 <b>Chat memory has been reset!</b> Send a new question anytime 🦝`
        );
        return res.status(200).json({ ok: true });
      }

      if (text === '/about') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>Bublo AI</b>\nYour smart, fast, and reliable AI assistant — always ready to help! ⚡` +
            BRAND_FOOTER
        );
        return res.status(200).json({ ok: true });
      }

      // 3. Ask Gemini AI (with auto-fallback)
      bot.sendChatAction(chatId, 'typing').catch(() => {});
      const aiReply = await askGemini(chatId, text);
      const formattedReply = formatToTelegramHTML(aiReply);

      if (formattedReply.length <= 4096) {
        await sendSafeHTML(bot, chatId, formattedReply);
      } else {
        const chunks = formattedReply.match(/[\s\S]{1,3900}/g) || [];
        for (const chunk of chunks) {
          await sendSafeHTML(bot, chatId, chunk);
        }
      }
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Bublo error:', error);
    if (update.message?.chat?.id) {
      await bot.sendMessage(
        update.message.chat.id,
        `⚠️ ${error.message}`
      ).catch(() => {});
    }
    return res.status(200).json({ ok: true });
  }
};
