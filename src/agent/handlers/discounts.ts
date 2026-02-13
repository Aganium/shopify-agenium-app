import { createAdminClient } from '../../shopify/client';
import { HandlerParams, HandlerResult } from '../../types';
import logger from '../../logger';

export async function handleDiscounts(params: HandlerParams): Promise<HandlerResult> {
  const client = createAdminClient(params.store);
  const { action, data } = params;

  try {
    switch (action) {
      case 'discounts.list': {
        const result = await client.getDiscounts((data.limit as number) || 50);
        return { success: true, data: result.codeDiscountNodes.edges.map((e: any) => e.node) };
      }

      case 'discounts.create_code': {
        const result = await client.createDiscountCode(data.input as Record<string, unknown>);
        if (result.discountCodeBasicCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.discountCodeBasicCreate.userErrors) };
        }
        return { success: true, data: result.discountCodeBasicCreate.codeDiscountNode };
      }

      case 'discounts.create_automatic': {
        const result = await client.query(`mutation($input: DiscountAutomaticBasicInput!) {
          discountAutomaticBasicCreate(automaticBasicDiscount: $input) {
            automaticDiscountNode { id automaticDiscount { ... on DiscountAutomaticBasic { title startsAt endsAt } } }
            userErrors { field message }
          }
        }`, { input: data.input });
        if (result.discountAutomaticBasicCreate.userErrors?.length) {
          return { success: false, error: JSON.stringify(result.discountAutomaticBasicCreate.userErrors) };
        }
        return { success: true, data: result.discountAutomaticBasicCreate.automaticDiscountNode };
      }

      case 'discounts.delete': {
        const result = await client.query(`mutation($id: ID!) {
          discountCodeDelete(id: $id) {
            deletedCodeDiscountId
            userErrors { field message }
          }
        }`, { id: data.id });
        return { success: true, data: result.discountCodeDelete };
      }

      default:
        return { success: false, error: `Unknown discount action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Discounts handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
