import logger from '../logger';

export class StorefrontClient {
  private baseUrl: string;

  constructor(
    private shop: string,
    private storefrontToken: string,
    private apiVersion = '2024-10',
  ) {
    this.baseUrl = `https://${shop}/api/${apiVersion}/graphql.json`;
  }

  async query<T = any>(query: string, variables?: Record<string, unknown>): Promise<T> {
    logger.debug('Storefront query', { query: query.slice(0, 80) });
    const res = await fetch(this.baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': this.storefrontToken,
      },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json() as any;
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    return json.data as T;
  }

  // ─── Cart ───

  async createCart(lines?: Array<{ merchandiseId: string; quantity: number }>) {
    return this.query(`mutation($input: CartInput!) {
      cartCreate(input: $input) {
        cart {
          id checkoutUrl
          lines(first: 50) { edges { node { id quantity merchandise { ... on ProductVariant { id title price { amount currencyCode } } } } } }
          cost { totalAmount { amount currencyCode } subtotalAmount { amount currencyCode } }
        }
        userErrors { field message }
      }
    }`, { input: { lines: lines || [] } });
  }

  async addToCart(cartId: string, lines: Array<{ merchandiseId: string; quantity: number }>) {
    return this.query(`mutation($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart {
          id checkoutUrl
          lines(first: 50) { edges { node { id quantity merchandise { ... on ProductVariant { id title price { amount currencyCode } } } } } }
          cost { totalAmount { amount currencyCode } }
        }
        userErrors { field message }
      }
    }`, { cartId, lines });
  }

  async updateCartLine(cartId: string, lines: Array<{ id: string; quantity: number }>) {
    return this.query(`mutation($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart {
          id
          lines(first: 50) { edges { node { id quantity } } }
          cost { totalAmount { amount currencyCode } }
        }
        userErrors { field message }
      }
    }`, { cartId, lines });
  }

  async removeCartLine(cartId: string, lineIds: string[]) {
    return this.query(`mutation($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart { id cost { totalAmount { amount currencyCode } } }
        userErrors { field message }
      }
    }`, { cartId, lineIds });
  }

  async getCart(cartId: string) {
    return this.query(`query($cartId: ID!) {
      cart(id: $cartId) {
        id checkoutUrl
        lines(first: 50) { edges { node { id quantity merchandise { ... on ProductVariant { id title price { amount currencyCode } product { title handle } } } } } }
        cost { totalAmount { amount currencyCode } subtotalAmount { amount currencyCode } totalTaxAmount { amount currencyCode } }
        buyerIdentity { email phone }
      }
    }`, { cartId });
  }

  // ─── Product browsing ───

  async browseProducts(first = 20, query?: string) {
    return this.query(`query($first: Int!, $query: String) {
      products(first: $first, query: $query) {
        edges {
          node {
            id title handle description availableForSale
            priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
            images(first: 3) { edges { node { url altText } } }
            variants(first: 20) { edges { node { id title availableForSale price { amount currencyCode } } } }
          }
        }
      }
    }`, { first, query });
  }
}
