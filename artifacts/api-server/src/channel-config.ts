import { readFileSync, writeFileSync, existsSync } from "fs";
import { logger } from "./lib/logger";

const CONFIG_FILE = "./channel-config.json";

type GuildConfig = {
  enabledChannels: string[];
};

type Config = Record<string, GuildConfig>;

function load(): Config {
  try {
    if (existsSync(CONFIG_FILE)) {
      return JSON.parse(readFileSync(CONFIG_FILE, "utf-8")) as Config;
    }
  } catch (err) {
    logger.error({ err }, "Failed to load channel config");
  }
  return {};
}

function save(config: Config): void {
  try {
    writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  } catch (err) {
    logger.error({ err }, "Failed to save channel config");
  }
}

export function enableChannel(guildId: string, channelId: string): void {
  const config = load();
  if (!config[guildId]) config[guildId] = { enabledChannels: [] };
  if (!config[guildId].enabledChannels.includes(channelId)) {
    config[guildId].enabledChannels.push(channelId);
    save(config);
  }
}

export function disableChannel(guildId: string, channelId: string): void {
  const config = load();
  if (!config[guildId]) return;
  config[guildId].enabledChannels = config[guildId].enabledChannels.filter(
    (id) => id !== channelId,
  );
  save(config);
}

export function isChannelEnabled(
  guildId: string | null,
  channelId: string,
): boolean {
  if (!guildId) return true;
  const config = load();
  const guildConfig = config[guildId];
  if (!guildConfig || guildConfig.enabledChannels.length === 0) return true;
  return guildConfig.enabledChannels.includes(channelId);
}

export function getEnabledChannels(guildId: string): string[] {
  const config = load();
  return config[guildId]?.enabledChannels ?? [];
}
