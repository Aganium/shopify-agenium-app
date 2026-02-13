import { HandlerParams, HandlerResult } from '../types';
import logger from '../logger';

// ShipStation
async function shipstationRequest(method: string, path: string, body?: unknown): Promise<any> {
  const key = process.env.SHIPSTATION_API_KEY;
  const secret = process.env.SHIPSTATION_API_SECRET;
  if (!key || !secret) throw new Error('ShipStation API credentials not configured');
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');
  const res = await fetch(`https://ssapi.shipstation.com${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`ShipStation ${res.status}: ${await res.text()}`);
  return res.json();
}

// Shippo
async function shippoRequest(method: string, path: string, body?: unknown): Promise<any> {
  const token = process.env.SHIPPO_API_TOKEN;
  if (!token) throw new Error('Shippo API token not configured');
  const res = await fetch(`https://api.goshippo.com${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `ShippoToken ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Shippo ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function handleShipping(params: HandlerParams): Promise<HandlerResult> {
  const { action, data } = params;
  const provider = (data.provider as string) || (process.env.SHIPSTATION_API_KEY ? 'shipstation' : 'shippo');

  try {
    switch (action) {
      case 'shipping.rates': {
        if (provider === 'shippo') {
          const result = await shippoRequest('POST', '/shipments/', data.shipment);
          return { success: true, data: result.rates };
        }
        // ShipStation rates
        const result = await shipstationRequest('POST', '/shipments/getrates', data.rateRequest);
        return { success: true, data: result };
      }

      case 'shipping.create_label': {
        if (provider === 'shippo') {
          const result = await shippoRequest('POST', '/transactions/', data.transaction);
          return { success: true, data: result };
        }
        const result = await shipstationRequest('POST', '/shipments/createlabel', data.label);
        return { success: true, data: result };
      }

      case 'shipping.track': {
        if (provider === 'shippo') {
          const result = await shippoRequest('GET', `/tracks/${data.carrier}/${data.trackingNumber}`);
          return { success: true, data: result };
        }
        // ShipStation doesn't have direct tracking endpoint, use fulfillment data
        return { success: false, error: 'Use Shopify fulfillment tracking for ShipStation' };
      }

      case 'shipping.orders': {
        if (provider === 'shipstation') {
          const result = await shipstationRequest('GET', `/orders?orderStatus=${data.status || 'awaiting_shipment'}`);
          return { success: true, data: result.orders };
        }
        return { success: false, error: 'Order listing only for ShipStation' };
      }

      default:
        return { success: false, error: `Unknown shipping action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Shipping handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
