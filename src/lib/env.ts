import "server-only";

const DEFAULTS = {
  TRELLO_LISTS: "SEGUNDA-FEIRA,TERÇA-FEIRA,QUARTA-FEIRA,QUINTA-FEIRA",
  YOUTUBE_PRIVACY: "public",
  YOUTUBE_CATEGORY_ID: "27",
  TRELLO_MARK_COMPLETE: "true",
  AUTO_SCHEDULE: "false",
  AUTO_DAYS_AHEAD: "7",
};

const REQUIRED = ["APP_PASSWORD", "SESSION_SECRET", "TRELLO_KEY", "TRELLO_TOKEN", "TRELLO_BOARD", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] as const;
const OPTIONAL = ["YOUTUBE_REFRESH_TOKEN", "YOUTUBE_CHANNEL_ID", "YOUTUBE_STREAM_ID", "YOUTUBE_PLAYLIST_ID", "CRON_SECRET"] as const;

type Env = Record<(typeof REQUIRED)[number] | (typeof OPTIONAL)[number] | keyof typeof DEFAULTS, string>;

export function missingEnv(): string[] {
  return REQUIRED.filter((k) => !process.env[k]);
}

export function env(): Env {
  const out = { ...DEFAULTS } as Record<string, string>;
  for (const k of [...REQUIRED, ...OPTIONAL, ...Object.keys(DEFAULTS)]) {
    const v = process.env[k];
    if (v !== undefined && v !== "") out[k] = v.trim();
  }
  for (const k of REQUIRED) if (!out[k]) throw new Error(`Variável de ambiente ${k} não configurada.`);
  return out as Env;
}
