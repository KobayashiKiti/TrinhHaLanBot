import { readFileSync, writeFileSync, existsSync } from "fs";
import { logger } from "./lib/logger";

const CONFIG_FILE = "./channel-config.json";

type GuildConfig = {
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

export function disableChannel(guildId: string, channelId: string): void {
  const config = load();
  if (!config[guildId]) config[guildId] = { disabledChannels: [] };
  if (!config[guildId].disabledChannels) config[guildId].disabledChannels = [];
  if (!config[guildId].disabledChannels.includes(channelId)) {
    config[guildId].disabledChannels.push(channelId);
    save(config);
  }
}

export function enableChannel(guildId: string, channelId: string): void {
  const config = load();
  if (!config[guildId]) return;
  if (!config[guildId].disabledChannels) config[guildId].disabledChannels = [];
  config[guildId].disabledChannels = config[guildId].disabledChannels.filter(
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
  const disabled = config[guildId]?.disabledChannels ?? [];
  return !disabled.includes(channelId);
}

export function getDisabledChannels(guildId: string): string[] {
  const config = load();
  return config[guildId]?.disabledChannels ?? [];
}
