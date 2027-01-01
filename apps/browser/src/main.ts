import { startBox } from './box.ts';

const secret = process.env.BOX_SECRET ?? '';
if (secret.length < 32) throw new Error('BOX_SECRET is missing');
await startBox({
  secret,
  profile: process.env.BOX_PROFILE ?? '/data/profile',
  port: Number(process.env.PORT ?? 8000),
  executable: process.env.BOX_CHROMIUM,
});
