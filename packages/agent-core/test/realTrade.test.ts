import { isRealTradeRequest } from '../src/planner';

describe('isRealTradeRequest', () => {
  it.each([
    'Koop 10 aandelen Apple',
    'Verkoop mijn bitcoin',
    'Plaats een order voor ETH',
    'Zet een limietorder op 95',
    'Koppel mijn DEGIRO broker',
    'Stort 500 euro op mijn broker',
    'Start een tradingbot',
    'Automatisch handelen op EUR/USD',
    'Paper trade is saai, koop echte aandelen Tesla',
  ])('refuses "%s"', (text) => expect(isRealTradeRequest(text)).toBe(true));

  it.each([
    'Leg de tradingstrategie breakout uit',
    'Maak een paper-tradingplan: koop aandelen bij een uitbraak',
    'Wat is een limietorder?',
    'Wat moet ik vandaag doen?',
    'Schrijf een LinkedIn-post over beleggen',
  ])('allows "%s"', (text) => expect(isRealTradeRequest(text)).toBe(false));
});
