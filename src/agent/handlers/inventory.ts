import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleInventory(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'inventory.locations': {
        const result = await client.getLocations();
        return { success: true, data: result.locations.edges.map((e: any) => e.node) };
      }

      case 'inventory.levels': {
        const locationId = data.locationId as string;
        if (!locationId) return { success: false, error: 'locationId required' };
        const result = await client.getInventoryLevels(locationId, (data.limit as number) || 50);
        return { success: true, data: result.location.inventoryLevels.edges.map((e: any) => e.node) };
      }

      case 'inventory.adjust': {
        const { inventoryItemId, locationId, delta } = data as any;
        if (!inventoryItemId || !locationId || delta === undefined) {
          return { success: false, error: 'inventoryItemId, locationId, and delta required' };
        }
        const result = await client.adjustInventory(inventoryItemId, locationId, delta);
        if (result.inventoryAdjustQuantities.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.inventoryAdjustQuantities.userErrors) };
        }
        return { success: true, data: { adjusted: true, delta } };
      }

      case 'inventory.check_sku': {
        // Find inventory item by SKU across all locations
        const sku = data.sku as string;
        if (!sku) return { success: false, error: 'sku required' };
        const result = await client.query(`query($query: String!) {
          productVariants(first: 5, query: $query) {
            edges {
              node {
                id sku title
                inventoryQuantity
                inventoryItem {
                  id
                  inventoryLevels(first: 10) {
                    edges { node { id quantities(names: ["available"]) { name quantity } location { id name } } }
                  }
                }
                product { id title }
              }
            }
          }
        }`, { query: `sku:${sku}` });
        return { success: true, data: result.productVariants.edges.map((e: any) => e.node) };
      }

      // Metafields
      case 'metafields.get': {
        const result = await client.getMetafields(data.ownerId as string, data.namespace as string);
        return { success: true, data: result.node?.metafields?.edges?.map((e: any) => e.node) || [] };
      }

      case 'metafields.set': {
        const result = await client.setMetafield(data as any);
        if (result.metafieldsSet.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.metafieldsSet.userErrors) };
        }
        return { success: true, data: result.metafieldsSet.metafields };
      }

      default:
        return { success: false, error: `Unknown inventory action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Inventory handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
