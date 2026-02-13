import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleProducts(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'products.list':
      case 'products.search': {
        const result = await client.getProducts(
          (data.limit as number) || 50,
          data.query as string | undefined,
        );
        const products = result.products.edges.map((e: any) => e.node);
        return { success: true, data: { products, count: products.length } };
      }

      case 'products.get': {
        const result = await client.query(`query($id: ID!) {
          product(id: $id) {
            id title handle descriptionHtml vendor productType status tags
            variants(first: 100) { edges { node { id title price sku inventoryQuantity selectedOptions { name value } } } }
            images(first: 10) { edges { node { url altText } } }
            metafields(first: 20) { edges { node { namespace key value type } } }
          }
        }`, { id: data.id });
        return { success: true, data: result.product };
      }

      case 'products.create': {
        const result = await client.createProduct(data.input as Record<string, unknown>);
        if (result.productCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.productCreate.userErrors) };
        }
        return { success: true, data: result.productCreate.product };
      }

      case 'products.update': {
        const result = await client.updateProduct(data.input as Record<string, unknown>);
        if (result.productUpdate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.productUpdate.userErrors) };
        }
        return { success: true, data: result.productUpdate.product };
      }

      case 'products.delete': {
        const result = await client.deleteProduct(data.id as string);
        if (result.productDelete.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.productDelete.userErrors) };
        }
        return { success: true, data: { deletedId: result.productDelete.deletedProductId } };
      }

      case 'products.collections': {
        const result = await client.getCollections((data.limit as number) || 50);
        return { success: true, data: result.collections.edges.map((e: any) => e.node) };
      }

      default:
        return { success: false, error: `Unknown product action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Products handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
