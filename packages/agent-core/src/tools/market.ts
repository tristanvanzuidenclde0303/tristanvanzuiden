import { z } from 'zod';
import { defineTool } from '../defineTool';

/**
 * Reads one price from the official read-only market-data source you chose. It cannot trade: the port
 * only has quote(). Every price carries its source and time. Without a source it says so.
 */
export const marketRead = defineTool({
  name: 'market.read',
  description: 'Lees één koers uit je gekozen officiële marktdatabron (alleen lezen), met bron en tijdstip. Kan niet handelen.',
  risk: 'low',
  policy: 'auto',
  external: true,
  requires: [],
  input: z.object({ symbol: z.string().trim().min(1).max(30) }),
  summarize: (input) => `Koers lezen: ${input.symbol}`,
  async run(input, deps) {
    if (!deps.market) throw new Error('Geen marktdata verbonden. Kies een officiële bron met MARKET_DATA_PROVIDER in .env.');
    const q = await deps.market.quote(input.symbol);
    return { data: q, origin: q.origin };
  },
});
