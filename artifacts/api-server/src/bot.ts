import { Client, Events, GatewayIntentBits, Message, PermissionFlagsBits } from "discord.js";
import OpenAI from "openai";
import { logger } from "./lib/logger";
import {
  enableChannel,
  disableChannel,
  isChannelEnabled,
  getEnabledChannels,
} from "./channel-config";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
});

const groq = new OpenAI({
  apiKey: process.env["GROQ_API_KEY"],
  baseURL: "https://api.groq.com/openai/v1",
});

client.once(Events.ClientReady, (readyClient) => {
  logger.info({ tag: readyClient.user.tag }, "Discord bot is ready");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const isDM = !message.guild;
  const guildId = message.guild?.id ?? null;
  const channelId = message.channelId;

  const lower = message.content.trim().toLowerCase();

  if (!isDM && lower.startsWith("!bot")) {
    const member = message.member;
    const hasPermission = member?.permissions.has(PermissionFlagsBits.ManageChannels);

    if (!hasPermission) {
      await message.reply("❌ Bạn cần quyền **Manage Channels** để dùng lệnh này.");
      return;
    }

    if (lower === "!bot on") {
      enableChannel(guildId!, channelId);
      await message.reply("✅ Bot đã được **bật** ở kênh này.");
      return;
    }

    if (lower === "!bot off") {
      disableChannel(guildId!, channelId);
      const enabled = getEnabledChannels(guildId!);
      if (enabled.length === 0) {
        await message.reply("🔕 Bot đã được **tắt** ở kênh này. (Hiện không có kênh nào được bật → bot sẽ phản hồi ở tất cả kênh khi được mention)");
      } else {
        await message.reply(`🔕 Bot đã được **tắt** ở kênh này. Bot còn bật ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`);
      }
      return;
    }

    if (lower === "!bot status") {
      const enabled = getEnabledChannels(guildId!);
      if (enabled.length === 0) {
        await message.reply("ℹ️ Bot đang phản hồi ở **tất cả kênh** (chưa giới hạn kênh nào).");
      } else {
        await message.reply(`ℹ️ Bot chỉ phản hồi ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`);
      }
      return;
    }

    if (lower === "!bot help") {
      await message.reply(
        "**Lệnh quản lý kênh** (cần quyền Manage Channels):\n" +
        "`!bot on` — Bật bot ở kênh này\n" +
        "`!bot off` — Tắt bot ở kênh này\n" +
        "`!bot status` — Xem kênh nào đang bật\n" +
        "`!bot help` — Hiện trợ giúp"
      );
      return;
    }
  }

  const isMentioned = client.user && message.mentions.has(client.user);
  if (!isMentioned && !isDM) return;

  if (!isChannelEnabled(guildId, channelId)) {
    return;
  }

  const content = message.content
    .replace(`<@${client.user?.id}>`, "")
    .trim();

  if (!content) {
    await message.reply("Bạn muốn hỏi gì?");
    return;
  }

  try {
    await message.channel.sendTyping();

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content:
            "Bạn là trợ lý AI thân thiện trên Discord. Trả lời ngắn gọn và hữu ích.",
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
    logger.error({ err }, "Error calling Groq API");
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
