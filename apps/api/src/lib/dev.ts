// Codes and links are only ever shown on screen to a browser on this computer, outside production.
import config from "../config.ts";

export const showDevSecrets = (req: { ip?: string }) => !config.isProd && !config.onVercel && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip || "");
