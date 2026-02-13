import { handleProducts } from '../src/agent/handlers/products';
import { HandlerParams, ShopifyStoreConfig } from '../src/types';

// Mock the Shopify client
jest.mock('../src/shopify/client', () => ({
  createAdminClient: () => ({
    getProducts: jest.fn().mockResolvedValue({
      products: {
        edges: [
          { node: { id: 'gid://shopify/Product/1', title: 'Test Product', handle: 'test-product', variants: { edges: [] }, images: { edges: [] }, collections: { edges: [] } } },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    }),
    createProduct: jest.fn().mockResolvedValue({
      productCreate: { product: { id: 'gid://shopify/Product/2', title: 'New Product', handle: 'new-product' }, userErrors: [] },
    }),
    updateProduct: jest.fn().mockResolvedValue({
      productUpdate: { product: { id: 'gid://shopify/Product/1', title: 'Updated', handle: 'updated' }, userErrors: [] },
    }),
    deleteProduct: jest.fn().mockResolvedValue({
      productDelete: { deletedProductId: 'gid://shopify/Product/1', userErrors: [] },
    }),
    getCollections: jest.fn().mockResolvedValue({
      collections: { edges: [{ node: { id: 'gid://shopify/Collection/1', title: 'All', handle: 'all', productsCount: 5 } }] },
    }),
    query: jest.fn().mockResolvedValue({ product: { id: 'gid://shopify/Product/1', title: 'Test' } }),
  }),
}));

const store: ShopifyStoreConfig = {
  shop: 'test.myshopify.com',
  accessToken: 'test-token',
  apiVersion: '2024-10',
  scopes: ['read_products'],
};

describe('Products Handler', () => {
  it('lists products', async () => {
    const result = await handleProducts({ action: 'products.list', data: {}, store });
    expect(result.success).toBe(true);
    expect((result.data as any).products).toHaveLength(1);
  });

  it('creates a product', async () => {
    const result = await handleProducts({
      action: 'products.create',
      data: { input: { title: 'New Product' } },
      store,
    });
    expect(result.success).toBe(true);
    expect((result.data as any).title).toBe('New Product');
  });

  it('updates a product', async () => {
    const result = await handleProducts({
      action: 'products.update',
      data: { input: { id: 'gid://shopify/Product/1', title: 'Updated' } },
      store,
    });
    expect(result.success).toBe(true);
  });

  it('deletes a product', async () => {
    const result = await handleProducts({
      action: 'products.delete',
      data: { id: 'gid://shopify/Product/1' },
      store,
    });
    expect(result.success).toBe(true);
  });

  it('lists collections', async () => {
    const result = await handleProducts({ action: 'products.collections', data: {}, store });
    expect(result.success).toBe(true);
  });

  it('returns error for unknown action', async () => {
    const result = await handleProducts({ action: 'products.unknown', data: {}, store });
    expect(result.success).toBe(false);
  });
});
