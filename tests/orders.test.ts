import { handleOrders } from '../src/agent/handlers/orders';
import { ShopifyStoreConfig } from '../src/types';

jest.mock('../src/shopify/client', () => ({
  createAdminClient: () => ({
    getOrders: jest.fn().mockResolvedValue({
      orders: {
        edges: [
          { node: { id: 'gid://shopify/Order/1', name: '#1001', email: 'test@example.com', createdAt: '2024-01-01', displayFinancialStatus: 'PAID', displayFulfillmentStatus: 'UNFULFILLED', totalPriceSet: { shopMoney: { amount: '99.99', currencyCode: 'USD' } }, lineItems: { edges: [] }, customer: null, shippingAddress: null } },
        ],
        pageInfo: { hasNextPage: false },
      },
    }),
    createDraftOrder: jest.fn().mockResolvedValue({
      draftOrderCreate: { draftOrder: { id: 'gid://shopify/DraftOrder/1', name: 'D1', status: 'OPEN', invoiceUrl: 'https://...' }, userErrors: [] },
    }),
    fulfillOrder: jest.fn().mockResolvedValue({
      fulfillmentCreateV2: { fulfillment: { id: 'gid://shopify/Fulfillment/1', status: 'SUCCESS' }, userErrors: [] },
    }),
    query: jest.fn().mockResolvedValue({ order: { id: 'gid://shopify/Order/1', name: '#1001' } }),
  }),
}));

const store: ShopifyStoreConfig = { shop: 'test.myshopify.com', accessToken: 'test', apiVersion: '2024-10', scopes: [] };

describe('Orders Handler', () => {
  it('lists orders', async () => {
    const result = await handleOrders({ action: 'orders.list', data: {}, store });
    expect(result.success).toBe(true);
    expect((result.data as any).orders).toHaveLength(1);
  });

  it('creates draft order', async () => {
    const result = await handleOrders({ action: 'orders.draft.create', data: { input: { lineItems: [] } }, store });
    expect(result.success).toBe(true);
  });

  it('fulfills order', async () => {
    const result = await handleOrders({ action: 'orders.fulfill', data: { input: {} }, store });
    expect(result.success).toBe(true);
  });

  it('returns error for unknown action', async () => {
    const result = await handleOrders({ action: 'orders.xyz', data: {}, store });
    expect(result.success).toBe(false);
  });
});
