import { z } from 'zod';
import { defineTool } from '../defineTool';

export const tradingChangeInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('limits'), accountId: z.string().max(60), limits: z.record(z.string().max(40), z.number()) }).strict(),
  z.object({ kind: z.literal('instruments'), accountId: z.string().max(60), instruments: z.array(z.string().regex(/^[A-Z0-9]{5,12}$/)).min(1).max(8) }).strict(),
  z.object({ kind: z.literal('strategy'), accountId: z.string().max(60), strategyId: z.string().max(60), version: z.string().max(20) }).strict(),
  z.object({ kind: z.literal('paper_trade'), accountId: z.string().max(60), signalId: z.string().max(120) }).strict(),
]);
export type TradingChange = z.infer<typeof tradingChangeInput>;

/**
 * Changes in Trading Lab that take more risk. Everything stays virtual: this tool cannot send an order,
 * switch live trading on or link a broker, because no such function exists.
 */
export const tradingChange = defineTool({
  name: 'trading.change',
  description: 'Verruimt een limiet, zet een strategie aan of opent één paper trade, alleen met virtueel geld en na jouw goedkeuring.',
  risk: 'medium',
  policy: 'approval',
  external: false,
  requires: [],
  input: tradingChangeInput,
  summarize: (input) =>
    ({ limits: 'Paper trading: limieten verruimen', instruments: 'Paper trading: andere instrumenten', strategy: 'Paper trading: strategie aanzetten', paper_trade: 'Paper trading: één virtuele trade openen' })[input.kind],
  async preview(input, deps) {
    return deps.trading?.describe(input).preview;
  },
  async details(input, deps) {
    const d = deps.trading?.describe(input);
    return { action: d?.action ?? 'Onbekend', target: d?.target ?? 'Trading Lab', sends: 'Niets: dit blijft op deze computer. Er gaat geen order naar een broker.', files: [] };
  },
  async run(input, deps) {
    if (!deps.trading) throw new Error('Trading Lab is niet beschikbaar.');
    return { data: await deps.trading.apply(input), origin: 'user' };
  },
});
