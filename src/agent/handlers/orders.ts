import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleOrders(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'orders.list':
      case 'orders.search': {
        const result = await client.getOrders(
          (data.limit as number) || 50,
          data.query as string | undefined,
        );
        const orders = result.orders.edges.map((e: any) => e.node);
        return { success: true, data: { orders, count: orders.length } };
      }

      case 'orders.get': {
        const result = await client.query(`query($id: ID!) {
          order(id: $id) {
            id name email phone createdAt closedAt cancelledAt
            displayFinancialStatus displayFulfillmentStatus
            totalPriceSet { shopMoney { amount currencyCode } }
            subtotalPriceSet { shopMoney { amount currencyCode } }
            totalShippingPriceSet { shopMoney { amount currencyCode } }
            totalTaxSet { shopMoney { amount currencyCode } }
            lineItems(first: 100) { edges { node { title quantity sku variant { id title price } } } }
            customer { id firstName lastName email }
            shippingAddress { firstName lastName address1 address2 city province country zip phone }
            fulfillments { id status trackingInfo { number url company } }
            refunds { id createdAt totalRefundedSet { shopMoney { amount currencyCode } } }
            note tags
          }
        }`, { id: data.id });
        return { success: true, data: result.order };
      }

      case 'orders.draft.create': {
        const result = await client.createDraftOrder(data.input as Record<string, unknown>);
        if (result.draftOrderCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.draftOrderCreate.userErrors) };
        }
        return { success: true, data: result.draftOrderCreate.draftOrder };
      }

      case 'orders.fulfill': {
        const result = await client.fulfillOrder(data.input as Record<string, unknown>);
        if (result.fulfillmentCreateV2.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.fulfillmentCreateV2.userErrors) };
        }
        return { success: true, data: result.fulfillmentCreateV2.fulfillment };
      }

      case 'orders.cancel': {
        const result = await client.query(`mutation($id: ID!) {
          orderCancel(orderId: $id, reason: CUSTOMER, notifyCustomer: true, refund: true) {
            job { id done }
            orderCancelUserErrors { field message }
          }
        }`, { id: data.id });
        return { success: true, data: result.orderCancel };
      }

      case 'orders.refund': {
        const result = await client.query(`mutation($input: RefundInput!) {
          refundCreate(input: $input) {
            refund { id }
            userErrors { field message }
          }
        }`, { input: data.input });
        if (result.refundCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.refundCreate.userErrors) };
        }
        return { success: true, data: result.refundCreate.refund };
      }

      default:
        return { success: false, error: `Unknown order action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Orders handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
