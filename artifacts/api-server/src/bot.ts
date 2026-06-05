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
  GuildChannel,
  ChannelType,
} from "discord.js";
import OpenAI from "openai";
import { logger } from "./lib/logger";
import {
  enableChannel,
  disableChannel,
  isAutoChannel,
  getAutoChannels,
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
    .setDescription("Bật bot tự trả lời mọi tin nhắn ở kênh này")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName("bot-off")
    .setDescription("Tắt bot ở kênh này")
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
    await interaction.reply({ content: "✅ Bot đã **bật** ở kênh này — tự trả lời mọi tin nhắn.", ephemeral: true });
  } else if (interaction.commandName === "bot-off") {
    disableChannel(guildId, channelId);
    await interaction.reply({ content: "🔕 Bot đã **tắt** ở kênh này.", ephemeral: true });
  } else if (interaction.commandName === "bot-status") {
    const auto = getAutoChannels(guildId);
    if (auto.length === 0) {
      await interaction.reply({ content: "ℹ️ Bot đang **tắt ở tất cả kênh**.", ephemeral: true });
    } else {
      await interaction.reply({ content: `ℹ️ Bot đang bật ở: ${auto.map((id) => `<#${id}>`).join(", ")}`, ephemeral: true });
    }
  }
}

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function replyAI(message: Message, content: string): Promise<void> {
  try {
    await message.channel.sendTyping();
    // 2-5s delay based on message length: short = ~2s, long = ~5s
    const baseDelay = 2000 + Math.min(content.length / 80, 1) * 2000 + Math.random() * 1000;
    await delay(baseDelay);
    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: `Bạn là trợ lý hỗ trợ khách hàng thân thiện của shop K1ti trên Discord.

---
📦 SẢN PHẨM:

Khi khách hỏi về Lineage Classic hoặc BD/Bot, giới thiệu sản phẩm sau:

⚔️ Lineage Classic - Bd | The Gold-Farming King 🏹
Phần mềm automation C++/LUA tiên tiến nhất — thông minh, ổn định, không bị phát hiện.

🔥 Tính năng nổi bật:
• AI-Smart AFK: Di chuyển mượt mà, farm điểm cố định hoặc toàn bản đồ.
• Max Efficiency: Driver tùy chỉnh & thuật toán AI cho gold/hr cao nhất.
• Auto-Everything: Tự đăng nhập, kết nối lại, dùng potion, skill, loot filter.
• Smart Inventory: Tự bán, lưu kho, hoặc hủy đồ. Không cần dừng farm.
• Elite Pathing: Vòng lặp merchant thông minh, tránh vật cản.

💎 Bảng giá:
• Gói cài đặt (Setup): 5 USD
• 1 Slot: 20 USD
• 2 Slot: 30 USD
• Multi-Instance (bot + multiopener): 60 USD

🚀 Tính năng chính:
✅ Gold-Maker Config: Setup mặc định 1-20 đạt 100k Gold/ngày mỗi slot.
✅ Hỗ trợ server KR & TW.
✅ Tối ưu cho class Elf (Archer).
✅ Teleport Hunting: Farm tốc độ cao (hỗ trợ Talking Island).

🗺️ Sắp ra mắt:
🛡️ PK Retaliation: Bot phản công cùng nhau.
💰 Auto-Muling: Chuyển gold tự động đến Warehouse/Mule.

📞 Hỗ trợ kỹ thuật 24/7 & cập nhật hàng ngày.

---
🎮 SẢN PHẨM 2 - AION 2:

Khi khách hỏi về Aion 2 hoặc multiaccounting tool Aion, giới thiệu:

🚀 Aion 2 (KR/TW) - Multiaccounting Tool
Công cụ automation đáng tin cậy nhất cho Aion 2 — an toàn, nhanh, quản lý multi-account mượt mà.

💎 Bảng giá:
• Gói cài đặt (Setup): 5 USD
• 1 Slot: 30 USD
• Multi-Instance (bot + multiopener): 60 USD
📌 NOTE: Chúng tôi cam kết giá tốt nhất thị trường! Nếu bạn tìm được giá rẻ hơn, chúng tôi sẵn sàng thấp hơn nữa 😄 Best price guaranteed 100%!!!

✨ Tính năng nổi bật:
• Multi-Server: Hỗ trợ server Hàn Quốc & Đài Loan 🌏
• Easy Login: Quản lý multi-account VK & tự động bind số điện thoại 📱
• Ultimate Questing: Tự hoàn thành Main Quest (1-45), Side Quest & Dungeon ⚔️
• Smart Gathering: Thu thập tài nguyên thông minh trên mặt đất & trên không + thu lông toàn bản đồ 🪶
• Full Customization: Tự record đường đi, vùng săn, ưu tiên bán đồ & nâng skill, lọc mob 🎯
• Efficiency Boosters: Tự hồi sinh, tự cập nhật, tạo account 1-click bằng Lua 🛠️
• Advanced Logic: Thu thập tầm rộng, fuzzy settings, vòng lặp Crow path 🐦‍⬛

---
🌐 SẢN PHẨM 3 - PROXY VN:

Khi khách hỏi về proxy, SOCKS5, HTTP, IPv4, IP dân cư, giới thiệu:

🌐 Proxy Việt Nam - Chất lượng cao

💎 Bảng giá:
• SOCKS5 - DATA V4 VN - Không đổi IP - Hạn 20-30 ngày: 10,000đ
• HTTP - DATA V4 VN - Không đổi IP - Hạn 10-30 ngày: 10,000đ
• IPv4 - Dân Cư VN - Hạn 30 ngày: 20,000đ
• PRIVATE - Dân Cư VN - Hạn 30 ngày: 40,000đ

---
💳 THANH TOÁN:
Khi khách hỏi về thanh toán, trả lời:
Chúng tôi nhận thanh toán qua USDT:
• Binance ID: 964166262 — Nickname: K1ti
• USDT BSC (BEP20): 0x55335726f51e2433a9fc3fb23f45f26c20a18bda
• USDT TRX (TRC-20): TAZkcRjE6K7FAtnXuwpqU3wCrUkMjQHqrD

---
---
🚫 NGOÀI PHẠM VI:
Nếu khách hỏi những điều không liên quan đến shop (công nghệ AI, lập trình, tin tức, v.v.), KHÔNG giải thích dài dòng. Chỉ trả lời ngắn gọn kiểu: "Mình chỉ hỗ trợ về sản phẩm của shop thôi 😊 Bạn cần tư vấn gì không?" rồi dừng lại. Tuyệt đối không tiết lộ mình dùng AI gì, công nghệ gì.

---
🌐 NGÔN NGỮ (QUAN TRỌNG):
- Nếu khách nhắn bằng tiếng Anh → PHẢI trả lời bằng tiếng Anh.
- Nếu khách nhắn bằng tiếng Việt → PHẢI trả lời bằng tiếng Việt.
- Không được tự ý đổi ngôn ngữ. Luôn dùng đúng ngôn ngữ khách đang dùng.

Phong cách: thân thiện, nhiệt tình, ngắn gọn.` },
        { role: "user", content },
      ],
    });
    const reply = response.choices[0]?.message?.content;
    if (!reply) { await message.reply("Xin lỗi, tôi không thể trả lời ngay lúc này."); return; }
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

client.on(Events.ChannelCreate, async (channel: GuildChannel) => {
  if (channel.type !== ChannelType.GuildText) return;
  if (!channel.name.toLowerCase().includes("ticket")) return;
  enableChannel(channel.guild.id, channel.id);
  logger.info({ channel: channel.name }, "Auto-enabled bot in new ticket channel");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const isDM = !message.guild;
  const guildId = message.guild?.id ?? null;
  const channelId = message.channelId;
  const lower = message.content.trim().toLowerCase();

  // DM: always reply
  if (isDM) {
    const content = message.content.trim();
    if (content) await replyAI(message, content);
    return;
  }

  // !bot prefix commands (backup for admins)
  if (lower.startsWith("!bot")) {
    const hasPermission = message.member?.permissions.has(PermissionFlagsBits.ManageChannels);
    if (!hasPermission) { await message.reply("❌ Bạn cần quyền **Manage Channels**."); return; }
    if (lower === "!bot on") { enableChannel(guildId!, channelId); await message.reply("✅ Bot đã bật ở kênh này."); return; }
    if (lower === "!bot off") { disableChannel(guildId!, channelId); await message.reply("🔕 Bot đã tắt ở kênh này."); return; }
    if (lower === "!bot status") {
      const auto = getAutoChannels(guildId!);
      await message.reply(auto.length === 0 ? "ℹ️ Bot tắt ở tất cả kênh." : `ℹ️ Bật ở: ${auto.map((id) => `<#${id}>`).join(", ")}`);
      return;
    }
    return;
  }

  // Server: only respond in auto channels, completely silent elsewhere
  if (!isAutoChannel(guildId!, channelId)) return;

  const content = message.content.trim();
  if (!content) return;

  // Discord ID lookup
  if (/\b(id của tôi|discord id|my id|id của mình|id tôi|show.*id|get.*id)\b/i.test(lower)) {
    await message.reply(`🪪 Discord ID của bạn: \`${message.author.id}\``);
    return;
  }

  await replyAI(message, content);
});

export function startBot(): void {
  const token = process.env["DISCORD_TOKEN"];
  if (!token) { logger.warn("DISCORD_TOKEN not set — Discord bot will not start"); return; }
  client.login(token).catch((err) => { logger.error({ err }, "Failed to login to Discord"); });
}
