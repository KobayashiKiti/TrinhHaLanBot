import {
  Client,
  Events,
  GatewayIntentBits,
  Message,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ChatInputCommandInteraction,
} from "discord.js";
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

const commands = [
  new SlashCommandBuilder()
    .setName("bot-on")
    .setDescription("Bật bot ở kênh hiện tại")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName("bot-off")
    .setDescription("Tắt bot ở kênh hiện tại")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName("bot-status")
    .setDescription("Xem kênh nào đang bật")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
].map((cmd) => cmd.toJSON());

async function registerCommands(token: string, clientId: string): Promise<void> {
  const rest = new REST().setToken(token);
  try {
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    logger.info("Slash commands registered");
  } catch (err) {
    logger.error({ err }, "Failed to register slash commands");
  }
}

async function handleSlashCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId;
  const channelId = interaction.channelId;
  const hasPermission = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);

  if (!hasPermission) {
    await interaction.reply({ content: "❌ Bạn cần quyền **Manage Channels** để dùng lệnh này.", ephemeral: true });
    return;
  }

  if (interaction.commandName === "bot-on") {
    enableChannel(guildId!, channelId);
    await interaction.reply({ content: "✅ Bot đã được **bật** ở kênh này.", ephemeral: true });
  } else if (interaction.commandName === "bot-off") {
    disableChannel(guildId!, channelId);
    const enabled = getEnabledChannels(guildId!);
    if (enabled.length === 0) {
      await interaction.reply({ content: "🔕 Bot đã **tắt** ở kênh này. (Chưa giới hạn → bot phản hồi tất cả kênh)", ephemeral: true });
    } else {
      await interaction.reply({ content: `🔕 Bot đã **tắt** ở kênh này. Bot còn bật ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`, ephemeral: true });
    }
  } else if (interaction.commandName === "bot-status") {
    const enabled = getEnabledChannels(guildId!);
    if (enabled.length === 0) {
      await interaction.reply({ content: "ℹ️ Bot đang phản hồi ở **tất cả kênh** (chưa giới hạn).", ephemeral: true });
    } else {
      await interaction.reply({ content: `ℹ️ Bot chỉ phản hồi ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`, ephemeral: true });
    }
  }
}

client.once(Events.ClientReady, async (readyClient) => {
  logger.info({ tag: readyClient.user.tag }, "Discord bot is ready");
  const token = process.env["DISCORD_TOKEN"]!;
  await registerCommands(token, readyClient.user.id);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  await handleSlashCommand(interaction).catch((err) => {
    logger.error({ err }, "Error handling slash command");
  });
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
      await message.reply(enabled.length === 0
        ? "🔕 Bot đã **tắt** ở kênh này. (Chưa giới hạn → bot phản hồi tất cả kênh)"
        : `🔕 Bot đã **tắt** ở kênh này. Bot còn bật ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`
      );
      return;
    }
    if (lower === "!bot status") {
      const enabled = getEnabledChannels(guildId!);
      await message.reply(enabled.length === 0
        ? "ℹ️ Bot đang phản hồi ở **tất cả kênh**."
        : `ℹ️ Bot chỉ phản hồi ở: ${enabled.map((id) => `<#${id}>`).join(", ")}`
      );
      return;
    }
    if (lower === "!bot help") {
      await message.reply(
        "**Lệnh quản lý kênh** (cần quyền Manage Channels):\n" +
        "`/bot-on` hoặc `!bot on` — Bật bot ở kênh này\n" +
        "`/bot-off` hoặc `!bot off` — Tắt bot ở kênh này\n" +
        "`/bot-status` hoặc `!bot status` — Xem kênh nào đang bật"
      );
      return;
    }
  }

  const isMentioned = client.user && message.mentions.has(client.user);
  if (!isMentioned && !isDM) return;

  if (!isChannelEnabled(guildId, channelId)) return;

  const content = message.content.replace(`<@${client.user?.id}>`, "").trim();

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
          content: "Bạn là trợ lý AI thân thiện trên Discord. Trả lời ngắn gọn và hữu ích.",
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
