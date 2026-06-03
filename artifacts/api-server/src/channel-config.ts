import { readFileSync, writeFileSync, existsSync } from "fs";
import { logger } from "./lib/logger";

const CONFIG_FILE = "./channel-config.json";

type GuildConfig = {
  autoChannels: string[];
  disabledChannels: string[];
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

function getGuild(config: Config, guildId: string): GuildConfig {
  if (!config[guildId]) {
    config[guildId] = { autoChannels: [], disabledChannels: [] };
  }
  if (!config[guildId].autoChannels) config[guildId].autoChannels = [];
  if (!config[guildId].disabledChannels) config[guildId].disabledChannels = [];
  return config[guildId];
}

export function enableChannel(guildId: string, channelId: string): void {
  const config = load();
  const guild = getGuild(config, guildId);
  if (!guild.autoChannels.includes(channelId)) guild.autoChannels.push(channelId);
  guild.disabledChannels = guild.disabledChannels.filter((id) => id !== channelId);
  save(config);
}

export function disableChannel(guildId: string, channelId: string): void {
  const config = load();
  const guild = getGuild(config, guildId);
  guild.autoChannels = guild.autoChannels.filter((id) => id !== channelId);
  if (!guild.disabledChannels.includes(channelId)) guild.disabledChannels.push(channelId);
  save(config);
}

export function isAutoChannel(guildId: string, channelId: string): boolean {
  const config = load();
  return config[guildId]?.autoChannels?.includes(channelId) ?? false;
}

export function isDisabledChannel(guildId: string, channelId: string): boolean {
  const config = load();
  return config[guildId]?.disabledChannels?.includes(channelId) ?? false;
}

export function getAutoChannels(guildId: string): string[] {
  const config = load();
  return config[guildId]?.autoChannels ?? [];
}

export function getDisabledChannels(guildId: string): string[] {
  const config = load();
  return config[guildId]?.disabledChannels ?? [];
}
