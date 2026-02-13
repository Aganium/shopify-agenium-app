import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleCustomers(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'customers.list':
      case 'customers.search': {
        const result = await client.getCustomers(
          (data.limit as number) || 50,
          data.query as string | undefined,
        );
        return { success: true, data: { customers: result.customers.edges.map((e: any) => e.node) } };
      }

      case 'customers.get': {
        const result = await client.query(`query($id: ID!) {
          customer(id: $id) {
            id firstName lastName email phone
            numberOfOrders amountSpent { amount currencyCode }
            createdAt updatedAt
            orders(first: 20) { edges { node { id name createdAt totalPriceSet { shopMoney { amount currencyCode } } displayFulfillmentStatus } } }
            addresses { address1 address2 city province country zip }
            tags note
            metafields(first: 20) { edges { node { namespace key value type } } }
          }
        }`, { id: data.id });
        return { success: true, data: result.customer };
      }

      case 'customers.create': {
        const result = await client.createCustomer(data.input as Record<string, unknown>);
        if (result.customerCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.customerCreate.userErrors) };
        }
        return { success: true, data: result.customerCreate.customer };
      }

      case 'customers.update': {
        const result = await client.query(`mutation($input: CustomerInput!) {
          customerUpdate(input: $input) {
            customer { id firstName lastName email }
            userErrors { field message }
          }
        }`, { input: data.input });
        if (result.customerUpdate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.customerUpdate.userErrors) };
        }
        return { success: true, data: result.customerUpdate.customer };
      }

      case 'customers.top_spenders': {
        const result = await client.getCustomers(
          (data.limit as number) || 10,
          'order_count:>0',
        );
        const customers = result.customers.edges
          .map((e: any) => e.node)
          .sort((a: any, b: any) => parseFloat(b.totalSpent?.amount || 0) - parseFloat(a.totalSpent?.amount || 0));
        return { success: true, data: { customers } };
      }

      default:
        return { success: false, error: `Unknown customer action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Customers handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
