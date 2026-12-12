const TelegramBot = require('node-telegram-bot-api');

const token = '9081579113:AAEN8-8NCy2P8QILB1HJO4TEwQCls0-4C-I';

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(200).send('Bublo bot endpoint is active.');
  }

  const bot = new TelegramBot(token);
  const update = req.body;

  try {
    if (update.message) {
      const chatId = update.message.chat.id;
      const text = update.message.text || '';
      const firstName = update.message.from?.first_name || 'there';

      if (text === '/start') {
        await bot.sendMessage(
          chatId,
          `Hey ${firstName}! Main hoon Bublo 🤖\nBata aaj kya kaam hai? /help likh kar options dekh sakta hai.`
        );
      } else if (text === '/help') {
        await bot.sendMessage(
          chatId,
          `Bublo Commands:\n/start - Bot shuru karne ke liye\n/help - Commands dekhne ke liye\nYa seedha koi message bhej de.`
        );
      } else {
        await bot.sendMessage(
          chatId,
          `Bublo ne tera message sun liya: "${text}"`
        );
      }
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Bublo webhook error:', error);
    return res.status(500).json({ ok: false });
  }
};
