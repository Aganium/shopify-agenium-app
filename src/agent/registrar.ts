import logger from '../logger';
import { DNSRegistration } from '../types';

const DNS_URL = process.env.AGENIUM_DNS_URL || 'http://185.204.169.26:3000';
const API_KEY = process.env.AGENIUM_API_KEY || '';

export async function registerAgent(registration: DNSRegistration): Promise<boolean> {
  try {
    const res = await fetch(`${DNS_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${registration.apiKey || API_KEY}`,
      },
      body: JSON.stringify({
        domain: registration.domain,
        url: registration.url,
        metadata: {
          type: 'shopify-store',
          ...registration.metadata,
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      logger.error('DNS registration failed', { status: res.status, body: text });
      return false;
    }

    logger.info(`Agent registered: ${registration.domain} → ${registration.url}`);
    return true;
  } catch (err) {
    logger.error('DNS registration error', { error: err });
    return false;
  }
}

export async function unregisterAgent(domain: string): Promise<boolean> {
  try {
    const res = await fetch(`${DNS_URL}/api/register/${encodeURIComponent(domain)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    return res.ok;
  } catch (err) {
    logger.error('DNS unregister error', { error: err });
    return false;
  }
}

export async function resolveAgent(domain: string): Promise<string | null> {
  try {
    const res = await fetch(`${DNS_URL}/api/resolve/${encodeURIComponent(domain)}`);
    if (!res.ok) return null;
    const data = await res.json() as any;
    return data.url || null;
  } catch {
    return null;
  }
}
