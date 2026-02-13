import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleAnalytics(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'analytics.sales_summary': {
        // Use orders to compute sales summary
        const since = (data.since as string) || new Date(Date.now() - 30 * 86400000).toISOString();
        const result = await client.query(`query($query: String) {
          orders(first: 250, query: $query) {
            edges {
              node {
                createdAt
                totalPriceSet { shopMoney { amount currencyCode } }
                displayFinancialStatus
              }
            }
          }
        }`, { query: `created_at:>='${since}'` });

        const orders = result.orders.edges.map((e: any) => e.node);
        const totalSales = orders.reduce((sum: number, o: any) =>
          sum + parseFloat(o.totalPriceSet.shopMoney.amount), 0);
        const currency = orders[0]?.totalPriceSet?.shopMoney?.currencyCode || 'USD';

        return {
          success: true,
          data: {
            period: { since },
            totalOrders: orders.length,
            totalSales: totalSales.toFixed(2),
            currency,
            averageOrderValue: orders.length ? (totalSales / orders.length).toFixed(2) : '0',
          },
        };
      }

      case 'analytics.top_products': {
        const result = await client.query(`{
          products(first: 50, sortKey: BEST_SELLING) {
            edges {
              node {
                id title handle
                totalInventory
                variants(first: 1) { edges { node { price } } }
              }
            }
          }
        }`);
        return { success: true, data: result.products.edges.map((e: any) => e.node).slice(0, (data.limit as number) || 10) };
      }

      case 'analytics.order_stats': {
        const result = await client.query(`{
          ordersCount: orders(first: 1) { edges { cursor } }
          pendingOrders: orders(first: 1, query: "fulfillment_status:unfulfilled") { edges { cursor } }
        }`);
        return { success: true, data: result };
      }

      case 'analytics.reports': {
        const result = await client.getSalesReport(data.since as string);
        return { success: true, data: result };
      }

      default:
        return { success: false, error: `Unknown analytics action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Analytics handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
