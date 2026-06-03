import { Client, Events, GatewayIntentBits, Message } from "discord.js";
import { GoogleGenAI } from "@google/genai";
import { logger } from "./lib/logger";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
});

const genai = new GoogleGenAI({ apiKey: process.env["GEMINI_API_KEY"] ?? "" });

client.once(Events.ClientReady, (readyClient) => {
  logger.info({ tag: readyClient.user.tag }, "Discord bot is ready");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const isMentioned = client.user && message.mentions.has(client.user);
  const isDM = !message.guild;

  if (!isMentioned && !isDM) return;

  const content = message.content
    .replace(`<@${client.user?.id}>`, "")
    .trim();

  if (!content) {
    await message.reply("Bạn muốn hỏi gì?");
    return;
  }

  try {
    await message.channel.sendTyping();

    const response = await genai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: content,
      config: {
        systemInstruction:
          "Bạn là trợ lý AI thân thiện trên Discord, được cung cấp bởi Gemini (Google). Trả lời ngắn gọn và hữu ích.",
      },
    });

    const reply = response.text;
    if (!reply) {
      await message.reply("Xin lỗi, tôi không thể trả lời ngay lúc này.");
      return;
    }

    if (reply.length > 2000) {
      const chunks = reply.match(/.{1,2000}/gs) ?? [];
      for (const chunk of chunks) {
        await message.reply(chunk);
      }
    } else {
      await message.reply(reply);
    }
  } catch (err) {
    logger.error({ err }, "Error calling Gemini API");
    await message.reply("Có lỗi xảy ra. Vui lòng thử lại sau.");
  }
});

export function startBot(): void {
  const token = process.env["DISCORD_TOKEN"];
  if (!token) {
    logger.warn("DISCORD_TOKEN not set — Discord bot will not start");
    return;
  }
  client.login(token).catch((err) => {
    logger.error({ err }, "Failed to login to Discord");
  });
}
