export const STOCK_LIMIT = 24;
export const DELIVERY_SIZE = 4;
export const newMarket = () => ({ stock: 20, sales: 0, missed: 0, deliveries: 0 });

export function marketArrival(market, route) {
  if (route.type === 'market') {
    if (market.stock > 0) {
      market.stock--;
      market.sales++;
    } else market.missed++;
  }
  if (route.id === 'freight-market') {
    market.deliveries++;
    market.stock = Math.min(STOCK_LIMIT, market.stock + DELIVERY_SIZE);
  }
}
