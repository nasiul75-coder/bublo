const TelegramBot = require('node-telegram-bot-api');

const BOT_TOKEN = '9081579113:AAEN8-8NCy2P8QILB1HJO4TEwQCls0-4C-I';
const GEMINI_API_KEY = 'AQ.Ab8RN6KW-dt83jDcdJR6j300mz7Ph8rALN0WQhQ4Vv-h_LkPxA';
const LOGO_URL = 'https://raw.githubusercontent.com/nasiul75-coder/bublo/main/logo.jpg';

async function askGemini(userMessage) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [
          {
            text: "You are Bublo, a cute, friendly, cool, and supportive AI chat helper and supporter. Keep replies warm, helpful, and natural. Use emojis lightly. Reply in the same language the user writes in (English, Hindi, or Hinglish)."
          }
        ]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userMessage }]
        }
      ]
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || 'Gemini API error');
  }

  return data.candidates?.[0]?.content?.parts?.[0]?.text || "Oops! Samajh nahi aaya, ek baar phir se bolna 😅";
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(200).send('Bublo AI Bot is live! 🦝');
  }

  const bot = new TelegramBot(BOT_TOKEN);
  const update = req.body;

  try {
    if (update.message && update.message.text) {
      const chatId = update.message.chat.id;
      const text = update.message.text.trim();
      const firstName = update.message.from?.first_name || 'friend';

      if (text === '/start') {
        const welcomeCaption =
          `Hey ${firstName}! 🦝✨\n\n` +
          `Hi, I'm *Bublo* — your cute AI chat helper & supporter! 😎\n\n` +
          `Chahe koi sawal ho, ideas chahiye, ya bas thodi baat karni ho — main hamesha yahan hoon. Seedha apna message bhej do! 💬`;

        try {
          await bot.sendPhoto(chatId, LOGO_URL, {
            caption: welcomeCaption,
            parse_mode: 'Markdown'
          });
        } catch (photoError) {
          // Agar logo upload nahi hua ho toh text welcome bhej dega
          await bot.sendMessage(chatId, welcomeCaption, { parse_mode: 'Markdown' });
        }
      } else if (text === '/help') {
        await bot.sendMessage(
          chatId,
          `🦝 *Bublo Help*\n\nBas mujhe koi bhi sawal ya message bhej do, aur main AI se turant reply dunga!\n\nCommands:\n/start - Welcome screen\n/help - Help menu`,
          { parse_mode: 'Markdown' }
        );
      } else {
        await bot.sendChatAction(chatId, 'typing');
        const aiReply = await askGemini(text);
        await bot.sendMessage(chatId, aiReply);
      }
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Bublo error:', error);
    if (update.message?.chat?.id) {
      await bot.sendMessage(
        update.message.chat.id,
        `Arre, thoda technical glitch aa gaya 🦝⚡ (${error.message})`
      );
    }
    return res.status(200).json({ ok: false });
  }
};
