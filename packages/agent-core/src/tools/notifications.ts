import { z } from 'zod';
import { defineTool } from '../defineTool';
import { newId } from '../ids';

export const notificationsPrepare = defineTool({
  name: 'notifications.prepare',
  description: 'Zet een bericht klaar als concept. Versturen gebeurt nooit automatisch.',
  risk: 'low',
  policy: 'auto',
  external: false,
  input: z.object({
    channel: z.enum(['email', 'push', 'chat']),
    to: z.string().min(1).max(300),
    subject: z.string().max(300).default(''),
    body: z.string().min(1).max(20_000),
  }),
  summarize: (input) => `Conceptbericht (${input.channel}) aan ${input.to}`,
  async run(input, deps) {
    const saved = await deps.notifications.save({
      id: newId('ntf'),
      ...input,
      status: 'draft',
      createdAt: deps.now().toISOString(),
    });
    return { data: saved, origin: 'user' };
  },
});
