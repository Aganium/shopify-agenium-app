import { HandlerParams, HandlerResult } from '../types';
import logger from '../logger';

const RECHARGE_BASE = 'https://api.rechargeapps.com';

function headers() {
  const token = process.env.RECHARGE_API_TOKEN;
  if (!token) throw new Error('ReCharge API token not configured');
  return { 'X-Recharge-Access-Token': token, 'Content-Type': 'application/json' };
}

async function rechargeRequest(method: string, path: string, body?: unknown): Promise<any> {
  const res = await fetch(`${RECHARGE_BASE}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`ReCharge ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function handleSubscriptions(params: HandlerParams): Promise<HandlerResult> {
  const { action, data } = params;

  try {
    switch (action) {
      case 'subscriptions.list': {
        const result = await rechargeRequest('GET', `/subscriptions?limit=${data.limit || 50}`);
        return { success: true, data: result.subscriptions };
      }

      case 'subscriptions.get': {
        const result = await rechargeRequest('GET', `/subscriptions/${data.id}`);
        return { success: true, data: result.subscription };
      }

      case 'subscriptions.cancel': {
        const result = await rechargeRequest('POST', `/subscriptions/${data.id}/cancel`, {
          cancellation_reason: data.reason || 'Customer request',
        });
        return { success: true, data: result };
      }

      case 'subscriptions.skip': {
        const result = await rechargeRequest('POST', `/charges/${data.chargeId}/skip`);
        return { success: true, data: result };
      }

      case 'subscriptions.customers': {
        const result = await rechargeRequest('GET', `/customers?email=${data.email || ''}`);
        return { success: true, data: result.customers };
      }

      default:
        return { success: false, error: `Unknown subscription action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Subscriptions handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
