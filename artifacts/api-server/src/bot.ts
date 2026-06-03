import { Client, Events, GatewayIntentBits, Message } from "discord.js";
import OpenAI from "openai";
import { logger } from "./lib/logger";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
});

const grok = new OpenAI({
  apiKey: process.env["XAI_API_KEY"],
  baseURL: "https://api.x.ai/v1",
});

client.once(Events.ClientReady, (readyClient) => {
  logger.info({ tag: readyClient.user.tag }, "Discord bot is ready");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const isMentioned =
    client.user && message.mentions.has(client.user);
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

    const response = await grok.chat.completions.create({
      model: "grok-3",
      messages: [
        {
          role: "system",
          content:
            "Bạn là trợ lý AI thân thiện trên Discord, được cung cấp bởi Grok (xAI). Trả lời ngắn gọn và hữu ích.",
        },
        { role: "user", content },
      ],
    });

    const reply = response.choices[0]?.message?.content;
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
    logger.error({ err }, "Error calling Grok API");
    await message.reply("Có lỗi xảy ra khi gọi Grok. Vui lòng thử lại sau.");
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
