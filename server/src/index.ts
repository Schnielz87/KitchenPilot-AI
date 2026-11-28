import nodemailer from 'nodemailer';
import { buildApp } from './app';

const env = process.env;
const production = env.NODE_ENV === 'production';

let sendMail: ((to: string, subject: string, text: string) => Promise<void>) | undefined;
if (env.SMTP_URL) {
  const t = nodemailer.createTransport(env.SMTP_URL);
  sendMail = async (to, subject, text) => { await t.sendMail({ from: env.MAIL_FROM, to, subject, text }); };
} else if (!production) {
  // Entwicklung: E-Mails werden nur lokal in der Konsole angezeigt.
  sendMail = async (to, subject, text) => { console.log(`\n[DEV-E-MAIL an ${to}] ${subject}\n${text}\n`); };
}

const app = await buildApp({
  dbPath: env.DB_PATH ?? './data/kitchenpilot.db',
  publicUrl: env.PUBLIC_URL ?? 'http://localhost:5173',
  corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  kek: env.SERVER_KEK || undefined,
  serverKeys: { openai: env.OPENAI_API_KEY || undefined, anthropic: env.ANTHROPIC_API_KEY || undefined },
  defaultProvider: (env.AI_DEFAULT_PROVIDER as 'anthropic' | 'openai') ?? 'anthropic',
  monthlyLimitUsd: Number(env.AI_MONTHLY_LIMIT_USD_PER_USER ?? 5),
  sendMail,
  production,
});
await app.listen({ port: Number(env.PORT ?? 8787), host: env.HOST ?? '0.0.0.0' });
console.log(`KitchenPilot AI Server läuft auf Port ${env.PORT ?? 8787}`);
