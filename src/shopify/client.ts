import { shopifyApi, LATEST_API_VERSION, Session } from '@shopify/shopify-api';
import '@shopify/shopify-api/adapters/node';
import { ShopifyStoreConfig } from '../types';
import logger from '../logger';

const shopify = shopifyApi({
  apiKey: process.env.SHOPIFY_API_KEY || '',
  apiSecretKey: process.env.SHOPIFY_API_SECRET || '',
  scopes: (process.env.SHOPIFY_SCOPES || '').split(','),
  hostName: (process.env.SHOPIFY_HOST || '').replace(/^https?:\/\//, ''),
  apiVersion: LATEST_API_VERSION,
  isEmbeddedApp: false,
});

export { shopify };

export class ShopifyAdminClient {
  private session: Session;

  constructor(private config: ShopifyStoreConfig) {
    this.session = new Session({
      id: `${config.shop}_session`,
      shop: config.shop,
      state: 'active',
      isOnline: false,
      accessToken: config.accessToken,
    });
  }

  // ─── REST Client ───

  private get rest() {
    return new shopify.clients.Rest({ session: this.session });
  }

  async restGet<T = any>(path: string, query?: Record<string, string>): Promise<T> {
    logger.debug(`REST GET ${path}`, { query });
    const res = await this.rest.get({ path, query });
    return res.body as unknown as T;
  }

  async restPost<T = any>(path: string, data: unknown): Promise<T> {
    logger.debug(`REST POST ${path}`);
    const res = await this.rest.post({ path, data: data as Record<string, any>, type: 'application/json' as any });
    return res.body as unknown as T;
  }

  async restPut<T = any>(path: string, data: unknown): Promise<T> {
    logger.debug(`REST PUT ${path}`);
    const res = await this.rest.put({ path, data: data as Record<string, any>, type: 'application/json' as any });
    return res.body as unknown as T;
  }

  async restDelete(path: string): Promise<void> {
    logger.debug(`REST DELETE ${path}`);
    await this.rest.delete({ path });
  }

  // ─── GraphQL Client ───

  private get graphql() {
    return new shopify.clients.Graphql({ session: this.session });
  }

  async query<T = any>(query: string, variables?: Record<string, unknown>): Promise<T> {
    logger.debug('GraphQL query', { query: query.slice(0, 100) });
    const res = await this.graphql.request(query, { variables });
    return res.data as T;
  }

  // ─── Convenience Methods ───

  async getShopInfo() {
    return this.query(`{
      shop {
        name
        email
        myshopifyDomain
        plan { displayName }
        currencyCode
        primaryDomain { url host }
        features { storefront }
      }
    }`);
  }

  // Products
  async getProducts(first = 50, query?: string) {
    return this.query(`query($first: Int!, $query: String) {
      products(first: $first, query: $query) {
        edges {
          node {
            id title handle descriptionHtml vendor productType status
            variants(first: 100) {
              edges { node { id title price sku inventoryQuantity } }
            }
            images(first: 5) {
              edges { node { url altText } }
            }
            collections(first: 10) {
              edges { node { id title } }
            }
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }`, { first, query });
  }

  async createProduct(input: Record<string, unknown>) {
    return this.query(`mutation($input: ProductInput!) {
      productCreate(input: $input) {
        product { id title handle }
        userErrors { field message }
      }
    }`, { input });
  }

  async updateProduct(input: Record<string, unknown>) {
    return this.query(`mutation($input: ProductInput!) {
      productUpdate(input: $input) {
        product { id title handle }
        userErrors { field message }
      }
    }`, { input });
  }

  async deleteProduct(id: string) {
    return this.query(`mutation($input: ProductDeleteInput!) {
      productDelete(input: $input) {
        deletedProductId
        userErrors { field message }
      }
    }`, { input: { id } });
  }

  // Orders
  async getOrders(first = 50, query?: string) {
    return this.query(`query($first: Int!, $query: String) {
      orders(first: $first, query: $query) {
        edges {
          node {
            id name email createdAt displayFinancialStatus displayFulfillmentStatus
            totalPriceSet { shopMoney { amount currencyCode } }
            lineItems(first: 50) {
              edges { node { title quantity variant { sku } } }
            }
            customer { id firstName lastName email }
            shippingAddress { address1 city province country zip }
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }`, { first, query });
  }

  async createDraftOrder(input: Record<string, unknown>) {
    return this.query(`mutation($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) {
        draftOrder { id name status invoiceUrl }
        userErrors { field message }
      }
    }`, { input });
  }

  async fulfillOrder(fulfillmentInput: Record<string, unknown>) {
    return this.query(`mutation($fulfillment: FulfillmentV2Input!) {
      fulfillmentCreateV2(fulfillment: $fulfillment) {
        fulfillment { id status }
        userErrors { field message }
      }
    }`, { fulfillment: fulfillmentInput });
  }

  // Customers
  async getCustomers(first = 50, query?: string) {
    return this.query(`query($first: Int!, $query: String) {
      customers(first: $first, query: $query) {
        edges {
          node {
            id firstName lastName email phone
            ordersCount numberOfOrders
            totalSpent: amountSpent { amount currencyCode }
            createdAt
            addresses { address1 city province country zip }
            tags
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }`, { first, query });
  }

  async createCustomer(input: Record<string, unknown>) {
    return this.query(`mutation($input: CustomerInput!) {
      customerCreate(input: $input) {
        customer { id firstName lastName email }
        userErrors { field message }
      }
    }`, { input });
  }

  // Inventory
  async getInventoryLevels(locationId: string, first = 50) {
    return this.query(`query($locationId: ID!, $first: Int!) {
      location(id: $locationId) {
        inventoryLevels(first: $first) {
          edges {
            node {
              id
              quantities(names: ["available", "incoming", "committed"]) {
                name quantity
              }
              item { id sku variant { id title product { id title } } }
            }
          }
        }
      }
    }`, { locationId, first });
  }

  async adjustInventory(inventoryItemId: string, locationId: string, delta: number) {
    return this.query(`mutation($input: InventoryAdjustQuantitiesInput!) {
      inventoryAdjustQuantities(input: $input) {
        inventoryAdjustmentGroup { reason }
        userErrors { field message }
      }
    }`, {
      input: {
        reason: 'correction',
        name: 'available',
        changes: [{ inventoryItemId, locationId, delta }],
      },
    });
  }

  // Discounts
  async createDiscountCode(input: Record<string, unknown>) {
    return this.query(`mutation($basicCodeDiscount: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
        codeDiscountNode { id codeDiscount { ... on DiscountCodeBasic { title codes(first:1) { edges { node { code } } } } } }
        userErrors { field message }
      }
    }`, { basicCodeDiscount: input });
  }

  async getDiscounts(first = 50) {
    return this.query(`query($first: Int!) {
      codeDiscountNodes(first: $first) {
        edges {
          node {
            id
            codeDiscount {
              ... on DiscountCodeBasic {
                title status startsAt endsAt
                codes(first: 5) { edges { node { code } } }
              }
            }
          }
        }
      }
    }`, { first });
  }

  // Collections
  async getCollections(first = 50) {
    return this.query(`query($first: Int!) {
      collections(first: $first) {
        edges { node { id title handle productsCount } }
      }
    }`, { first });
  }

  // Metafields
  async getMetafields(ownerId: string, namespace?: string) {
    return this.query(`query($ownerId: ID!) {
      node(id: $ownerId) {
        ... on HasMetafields {
          metafields(first: 50${namespace ? `, namespace: "${namespace}"` : ''}) {
            edges { node { id namespace key value type } }
          }
        }
      }
    }`, { ownerId });
  }

  async setMetafield(input: { ownerId: string; namespace: string; key: string; value: string; type: string }) {
    return this.query(`mutation($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id namespace key value }
        userErrors { field message }
      }
    }`, { metafields: [input] });
  }

  // Locations
  async getLocations() {
    return this.query(`{ locations(first: 50) { edges { node { id name isActive address { address1 city province country zip } } } } }`);
  }

  // Analytics (basic — reports via REST)
  async getSalesReport(sinceDate?: string) {
    const params: Record<string, string> = {};
    if (sinceDate) params.since = sinceDate;
    return this.restGet('reports.json', params);
  }
}

export function createAdminClient(config: ShopifyStoreConfig): ShopifyAdminClient {
  return new ShopifyAdminClient(config);
}
