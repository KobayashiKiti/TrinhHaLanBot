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
  isAutoChannel,
  isDisabledChannel,
  getAutoChannels,
  getDisabledChannels,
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
    .setDescription("Bật bot tự trả lời mọi tin nhắn ở kênh này (không cần mention)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName("bot-off")
    .setDescription("Tắt bot hoàn toàn ở kênh này")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName("bot-status")
    .setDescription("Xem trạng thái bot theo kênh")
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

  if (!guildId) {
    await interaction.reply({ content: "Lệnh này chỉ dùng trong server.", ephemeral: true });
    return;
  }

  const hasPermission = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
  if (!hasPermission) {
    await interaction.reply({ content: "❌ Bạn cần quyền **Manage Channels** để dùng lệnh này.", ephemeral: true });
    return;
  }

  if (interaction.commandName === "bot-on") {
    enableChannel(guildId, channelId);
    await interaction.reply({ content: "✅ Bot sẽ **tự trả lời mọi tin nhắn** ở kênh này (không cần mention).", ephemeral: true });
  } else if (interaction.commandName === "bot-off") {
    disableChannel(guildId, channelId);
    await interaction.reply({ content: "🔕 Bot đã **tắt hoàn toàn** ở kênh này.", ephemeral: true });
  } else if (interaction.commandName === "bot-status") {
    const auto = getAutoChannels(guildId);
    const disabled = getDisabledChannels(guildId);
    const lines = [
      auto.length > 0
        ? `✅ **Tự trả lời:** ${auto.map((id) => `<#${id}>`).join(", ")}`
        : "✅ **Tự trả lời:** (không có — bot chỉ phản hồi khi được mention)",
      disabled.length > 0
        ? `🔕 **Đã tắt:** ${disabled.map((id) => `<#${id}>`).join(", ")}`
        : "🔕 **Đã tắt:** (không có)",
    ];
    await interaction.reply({ content: lines.join("\n"), ephemeral: true });
  }
}

async function askAI(userContent: string): Promise<string | null> {
  const response = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      {
        role: "system",
        content: "Bạn là trợ lý AI thân thiện trên Discord. Trả lời ngắn gọn và hữu ích.",
      },
      { role: "user", content: userContent },
    ],
  });
  return response.choices[0]?.message?.content ?? null;
}

async function replyAI(message: Message, content: string): Promise<void> {
  try {
    await message.channel.sendTyping();
    const reply = await askAI(content);
    if (!reply) {
      await message.reply("Xin lỗi, tôi không thể trả lời ngay lúc này.");
      return;
    }
    if (reply.length > 2000) {
      const chunks = reply.match(/.{1,2000}/gs) ?? [];
      for (const chunk of chunks) await message.reply(chunk);
    } else {
      await message.reply(reply);
    }
  } catch (err) {
    logger.error({ err }, "Error calling Groq API");
    await message.reply("Có lỗi xảy ra. Vui lòng thử lại sau.");
  }
}

client.once(Events.ClientReady, async (readyClient) => {
  logger.info({ tag: readyClient.user.tag }, "Discord bot is ready");
  await registerCommands(process.env["DISCORD_TOKEN"]!, readyClient.user.id);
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
    const hasPermission = message.member?.permissions.has(PermissionFlagsBits.ManageChannels);
    if (!hasPermission) {
      await message.reply("❌ Bạn cần quyền **Manage Channels** để dùng lệnh này.");
      return;
    }
    if (lower === "!bot on") {
      enableChannel(guildId!, channelId);
      await message.reply("✅ Bot sẽ **tự trả lời mọi tin nhắn** ở kênh này.");
      return;
    }
    if (lower === "!bot off") {
      disableChannel(guildId!, channelId);
      await message.reply("🔕 Bot đã **tắt hoàn toàn** ở kênh này.");
      return;
    }
    if (lower === "!bot status") {
      const auto = getAutoChannels(guildId!);
      const disabled = getDisabledChannels(guildId!);
      await message.reply(
        (auto.length > 0 ? `✅ Tự trả lời: ${auto.map((id) => `<#${id}>`).join(", ")}` : "✅ Tự trả lời: (không có)") +
        "\n" +
        (disabled.length > 0 ? `🔕 Đã tắt: ${disabled.map((id) => `<#${id}>`).join(", ")}` : "🔕 Đã tắt: (không có)")
      );
      return;
    }
    if (lower === "!bot help") {
      await message.reply(
        "**Lệnh quản lý:**\n" +
        "`/bot-on` — Bật tự trả lời mọi tin nhắn ở kênh này\n" +
        "`/bot-off` — Tắt bot hoàn toàn ở kênh này\n" +
        "`/bot-status` — Xem trạng thái\n\n" +
        "_Kênh không bật/tắt: bot chỉ phản hồi khi được @mention_"
      );
      return;
    }
  }

  if (isDM) {
    const content = message.content.trim();
    if (content) await replyAI(message, content);
    return;
  }

  if (isDisabledChannel(guildId!, channelId)) return;

  if (isAutoChannel(guildId!, channelId)) {
    const content = message.content.trim();
    if (content) await replyAI(message, content);
    return;
  }

  const isMentioned = client.user && message.mentions.has(client.user);
  if (!isMentioned) return;

  const content = message.content.replace(`<@${client.user?.id}>`, "").trim();
  if (!content) {
    await message.reply("Bạn muốn hỏi gì?");
    return;
  }
  await replyAI(message, content);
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
