import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';

async function bootstrap() {
  const dbStatus = await connectDatabase();
  const app = createApp();
  const port =
    env.NODE_ENV === 'production' ? env.PORT : env.BACKEND_PORT;

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[backend] Zenith MVC API listening on http://0.0.0.0:${port} (db=${dbStatus.mode})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[backend] Fatal startup error:', err);
  process.exit(1);
});
