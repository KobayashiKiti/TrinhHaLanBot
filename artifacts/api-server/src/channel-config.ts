import { readFileSync, writeFileSync, existsSync } from "fs";
import { logger } from "./lib/logger";

const CONFIG_FILE = "./channel-config.json";

type Config = Record<string, string[]>;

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
  if (!config[guildId]) config[guildId] = [];
  if (!config[guildId].includes(channelId)) {
    config[guildId].push(channelId);
    save(config);
  }
}

export function disableChannel(guildId: string, channelId: string): void {
  const config = load();
  if (!config[guildId]) return;
  config[guildId] = config[guildId].filter((id) => id !== channelId);
  save(config);
}

export function isAutoChannel(guildId: string, channelId: string): boolean {
  const config = load();
  return config[guildId]?.includes(channelId) ?? false;
}

export function getAutoChannels(guildId: string): string[] {
  const config = load();
  return config[guildId] ?? [];
}
