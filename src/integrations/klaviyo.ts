import { HandlerParams, HandlerResult } from '../types';
import logger from '../logger';

const KLAVIYO_BASE = 'https://a.klaviyo.com/api';

function headers() {
  const key = process.env.KLAVIYO_PRIVATE_KEY || process.env.KLAVIYO_API_KEY;
  if (!key) throw new Error('Klaviyo API key not configured');
  return {
    Authorization: `Klaviyo-API-Key ${key}`,
    'Content-Type': 'application/json',
    revision: '2024-10-15',
  };
}

async function klaviyoRequest(method: string, path: string, body?: unknown): Promise<any> {
  const res = await fetch(`${KLAVIYO_BASE}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Klaviyo ${res.status}: ${text}`);
  }
  return res.json();
}

export async function handleKlaviyo(params: HandlerParams): Promise<HandlerResult> {
  const { action, data } = params;

  try {
    switch (action) {
      case 'klaviyo.lists': {
        const result = await klaviyoRequest('GET', '/lists/');
        return { success: true, data: result.data };
      }

      case 'klaviyo.segments': {
        const result = await klaviyoRequest('GET', '/segments/');
        return { success: true, data: result.data };
      }

      case 'klaviyo.campaigns': {
        const result = await klaviyoRequest('GET', '/campaigns/');
        return { success: true, data: result.data };
      }

      case 'klaviyo.create_campaign': {
        const result = await klaviyoRequest('POST', '/campaigns/', {
          data: { type: 'campaign', attributes: data.attributes },
        });
        return { success: true, data: result.data };
      }

      case 'klaviyo.track_event': {
        const result = await klaviyoRequest('POST', '/events/', {
          data: {
            type: 'event',
            attributes: {
              metric: { data: { type: 'metric', attributes: { name: data.eventName } } },
              profile: { data: { type: 'profile', attributes: { email: data.email } } },
              properties: data.properties || {},
            },
          },
        });
        return { success: true, data: result };
      }

      case 'klaviyo.add_to_list': {
        const result = await klaviyoRequest('POST', `/lists/${data.listId}/relationships/profiles/`, {
          data: (data.emails as string[]).map(email => ({
            type: 'profile', attributes: { email },
          })),
        });
        return { success: true, data: result };
      }

      case 'klaviyo.flows': {
        const result = await klaviyoRequest('GET', '/flows/');
        return { success: true, data: result.data };
      }

      default:
        return { success: false, error: `Unknown klaviyo action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Klaviyo handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
