const TelegramBot = require('node-telegram-bot-api');

const BOT_TOKEN = '9081579113:AAEN8-8NCy2P8QILB1HJO4TEwQCls0-4C-I';
const GEMINI_API_KEY = 'AQ.Ab8RN6KW-dt83jDcdJR6j300mz7Ph8rALN0WQhQ4Vv-h_LkPxA';
const LOGO_URL = 'https://raw.githubusercontent.com/nasiul75-coder/bublo/main/logo.jpg';

// Short-term conversation memory
const chatHistory = new Map();

// Gemini ke Markdown ko Telegram-safe HTML mein convert karna
function formatToTelegramHTML(text) {
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Code blocks ```...```
  html = html.replace(/```(?:\w+)?\n([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  // Inline code `...`
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold **...**
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
  // Headings ### ...
  html = html.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>');
  // Bullet points * item -> • item
  html = html.replace(/^\s*[\*\-]\s+/gm, '• ');

  return html;
}

async function askGemini(chatId, userMessage) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

  // Last 8 turns ki memory maintain karna
  const history = chatHistory.get(chatId) || [];
  history.push({ role: 'user', parts: [{ text: userMessage }] });
  const recentHistory = history.slice(-8);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [
          {
            text:
              "You are Bublo, a sharp, warm, friendly, and professional AI assistant on Telegram. " +
              "Give well-structured, clear, and attractive answers using short paragraphs, bullet points, and bold text for key points. " +
              "Keep answers concise unless the user asks for deep detail. Use emojis tastefully. " +
              "Always reply in the same language/style the user uses (English, Hindi, or Hinglish)."
          }
        ]
      },
      contents: recentHistory
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || 'Gemini API error');
  }

  const replyText =
    data.candidates?.[0]?.content?.parts?.[0]?.text ||
    "Thoda glitch aa gaya, ek baar phir se bhejna 😅";

  recentHistory.push({ role: 'model', parts: [{ text: replyText }] });
  chatHistory.set(chatId, recentHistory.slice(-8));

  return replyText;
}

async function sendSafeHTML(bot, chatId, htmlText, extra = {}) {
  try {
    await bot.sendMessage(chatId, htmlText, { parse_mode: 'HTML', ...extra });
  } catch {
    const plain = htmlText.replace(/<[^>]+>/g, '');
    await bot.sendMessage(chatId, plain, extra);
  }
}

const mainKeyboard = {
  inline_keyboard: [
    [
      { text: '⚡ Features', callback_data: 'show_features' },
      { text: '🔄 Reset Chat', callback_data: 'reset_chat' }
    ],
    [
      { text: 'ℹ️ About Bublo', callback_data: 'about_bublo' }
    ]
  ]
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(200).send('Bublo AI Bot is live! 🦝');
  }

  const bot = new TelegramBot(BOT_TOKEN);
  const update = req.body;

  try {
    // 1. Handle Inline Button Clicks
    if (update.callback_query) {
      const query = update.callback_query;
      const chatId = query.message.chat.id;
      const action = query.data;

      await bot.answerCallbackQuery(query.id);

      if (action === 'show_features') {
        await sendSafeHTML(
          bot,
          chatId,
          `⚡ <b>What Bublo Can Do</b>\n\n` +
            `• 🧠 <b>Smart Q&A:</b> Study, coding, ideas, aur daily help\n` +
            `• ✍️ <b>Writing Pro:</b> Captions, scripts, emails & summaries\n` +
            `• 💬 <b>Context Memory:</b> Pichhli baat yaad rakh ke reply\n` +
            `• 🌐 <b>Multilingual:</b> English, Hindi & Hinglish support\n\n` +
            `<i>Seedha koi bhi sawal type karke bhej do!</i>`
        );
      } else if (action === 'reset_chat') {
        chatHistory.delete(chatId);
        await sendSafeHTML(
          bot,
          chatId,
          `🔄 <b>Chat memory cleared!</b>\nAb hum bilkul fresh topic se start kar sakte hain 🦝`
        );
      } else if (action === 'about_bublo') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>About Bublo AI</b>\n\n` +
            `Bublo ek fast, friendly aur smart AI chat helper & supporter hai — powered by Gemini AI.\n\n` +
            `• <b>Access:</b> Unlimited Chat ⚡\n` +
            `• <b>Status:</b> Online 24/7`
        );
      }

      return res.status(200).json({ ok: true });
    }

    // 2. Handle Normal Messages & Commands
    if (update.message && update.message.text) {
      const chatId = update.message.chat.id;
      const text = update.message.text.trim();
      const firstName = update.message.from?.first_name || 'Friend';

      if (text === '/start') {
        const welcomeCaption =
          `🦝 <b>Hey ${firstName}! Welcome to Bublo AI</b> ✨\n\n` +
          `Hi, I'm <b>Bublo</b> — your cute & smart AI chat helper and supporter! 😎\n\n` +
          `Chahe study doubts hon, creative ideas chahiye, ya koi bhi quick help — bas apna message bhej do.\n\n` +
          `👇 Neeche buttons se explore karo ya seedha chat shuru karo!`;

        try {
          await bot.sendPhoto(chatId, LOGO_URL, {
            caption: welcomeCaption,
            parse_mode: 'HTML',
            reply_markup: mainKeyboard
          });
        } catch {
          await sendSafeHTML(bot, chatId, welcomeCaption, {
            reply_markup: mainKeyboard
          });
        }
        return res.status(200).json({ ok: true });
      }

      if (text === '/help') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>Bublo Commands</b>\n\n` +
            `/start — Welcome screen & menu\n` +
            `/reset — Conversation memory clear karo\n` +
            `/about — Bublo ke baare mein\n\n` +
            `<i>AI se baat karne ke liye koi bhi normal message bhej do!</i>`
        );
        return res.status(200).json({ ok: true });
      }

      if (text === '/reset') {
        chatHistory.delete(chatId);
        await sendSafeHTML(
          bot,
          chatId,
          `🔄 <b>Memory reset ho gayi!</b> Naya sawal puchho 🦝`
        );
        return res.status(200).json({ ok: true });
      }

      if (text === '/about') {
        await sendSafeHTML(
          bot,
          chatId,
          `🦝 <b>Bublo AI</b>\nYour smart AI chat helper & supporter — fast, clean, and always ready to help! ⚡`
        );
        return res.status(200).json({ ok: true });
      }

      // 3. Ask Gemini AI (No Limit)
      await bot.sendChatAction(chatId, 'typing');
      const aiReply = await askGemini(chatId, text);
      const formattedReply = formatToTelegramHTML(aiReply);

      // Telegram 4096 char limit handling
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
        `⚠️ Thoda technical issue aa gaya, thodi der baad try karna!\n(${error.message})`
      );
    }
    return res.status(200).json({ ok: false });
  }
};
