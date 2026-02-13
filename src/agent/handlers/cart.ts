import { StorefrontClient } from '../../shopify/storefront';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

function getStorefront(params: HandlerParams): StorefrontClient {
  if (!params.store.storefrontToken) {
    throw new Error('Storefront API token not configured');
  }
  return new StorefrontClient(params.store.shop, params.store.storefrontToken, params.store.apiVersion);
}

export async function handleCart(params: HandlerParams): Promise<HandlerResult> {
  const { action, data } = params;

  try {
    const sf = getStorefront(params);

    switch (action) {
      case 'cart.create': {
        const lines = (data.lines as any[]) || [];
        const result = await sf.createCart(lines);
        if (result.cartCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.cartCreate.userErrors) };
        }
        return { success: true, data: result.cartCreate.cart };
      }

      case 'cart.get': {
        const result = await sf.getCart(data.cartId as string);
        return { success: true, data: result.cart };
      }

      case 'cart.add': {
        const result = await sf.addToCart(data.cartId as string, data.lines as any[]);
        if (result.cartLinesAdd.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.cartLinesAdd.userErrors) };
        }
        return { success: true, data: result.cartLinesAdd.cart };
      }

      case 'cart.update': {
        const result = await sf.updateCartLine(data.cartId as string, data.lines as any[]);
        if (result.cartLinesUpdate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.cartLinesUpdate.userErrors) };
        }
        return { success: true, data: result.cartLinesUpdate.cart };
      }

      case 'cart.remove': {
        const result = await sf.removeCartLine(data.cartId as string, data.lineIds as string[]);
        if (result.cartLinesRemove.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.cartLinesRemove.userErrors) };
        }
        return { success: true, data: result.cartLinesRemove.cart };
      }

      case 'cart.browse': {
        const result = await sf.browseProducts(
          (data.limit as number) || 20,
          data.query as string | undefined,
        );
        return { success: true, data: result.products.edges.map((e: any) => e.node) };
      }

      default:
        return { success: false, error: `Unknown cart action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Cart handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
