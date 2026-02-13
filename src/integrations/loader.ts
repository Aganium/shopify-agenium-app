import { DetectedIntegration, ShopifyStoreConfig } from '../types';
import { createAdminClient } from '../shopify/client';
import logger from '../logger';

const KNOWN_APPS: Record<string, { name: string; detectKey: string; capabilities: string[] }> = {
  klaviyo: { name: 'Klaviyo', detectKey: 'klaviyo', capabilities: ['email_campaigns', 'sms_campaigns', 'segments', 'flows'] },
  'judge-me': { name: 'Judge.me', detectKey: 'judgeme', capabilities: ['product_reviews', 'review_moderation'] },
  loox: { name: 'Loox', detectKey: 'loox', capabilities: ['photo_reviews', 'review_widgets'] },
  recharge: { name: 'ReCharge', detectKey: 'recharge', capabilities: ['subscriptions', 'recurring_billing'] },
  shipstation: { name: 'ShipStation', detectKey: 'shipstation', capabilities: ['shipping_labels', 'tracking', 'rates'] },
  shippo: { name: 'Shippo', detectKey: 'shippo', capabilities: ['shipping_labels', 'tracking', 'rates'] },
  oberlo: { name: 'Oberlo/DSers', detectKey: 'oberlo', capabilities: ['dropshipping', 'product_import'] },
  pagefly: { name: 'PageFly', detectKey: 'pagefly', capabilities: ['page_builder', 'landing_pages'] },
};

export async function detectIntegrations(store: ShopifyStoreConfig): Promise<DetectedIntegration[]> {
  const results: DetectedIntegration[] = [];

  try {
    // Check for known app script tags and metafield namespaces as indicators
    const client = createAdminClient(store);
    const scriptTags = await client.restGet<any>('script_tags.json');
    const scripts = scriptTags?.script_tags || [];
    const scriptSrcs = scripts.map((s: any) => (s.src || '').toLowerCase()).join(' ');

    // Check metafield namespaces for app fingerprints
    const shopMeta = await client.query(`{
      shop { metafields(first: 50) { edges { node { namespace } } } }
    }`);
    const namespaces = (shopMeta.shop?.metafields?.edges || []).map((e: any) => e.node.namespace).join(' ');
    const combined = `${scriptSrcs} ${namespaces}`;

    for (const [id, app] of Object.entries(KNOWN_APPS)) {
      const installed = combined.includes(app.detectKey);
      results.push({ id, name: app.name, installed, capabilities: app.capabilities });
    }

    // Also check env vars for API keys as fallback
    if (process.env.KLAVIYO_API_KEY) {
      const k = results.find(r => r.id === 'klaviyo');
      if (k) k.installed = true;
    }
    if (process.env.RECHARGE_API_TOKEN) {
      const r = results.find(r => r.id === 'recharge');
      if (r) r.installed = true;
    }
    if (process.env.SHIPSTATION_API_KEY) {
      const s = results.find(r => r.id === 'shipstation');
      if (s) s.installed = true;
    }
    if (process.env.SHIPPO_API_TOKEN) {
      const s = results.find(r => r.id === 'shippo');
      if (s) s.installed = true;
    }
  } catch (err) {
    logger.warn('Integration detection failed, using env-only', { error: err });
    // Fallback: just check env
    for (const [id, app] of Object.entries(KNOWN_APPS)) {
      results.push({ id, name: app.name, installed: false, capabilities: app.capabilities });
    }
  }

  logger.info('Detected integrations', { installed: results.filter(r => r.installed).map(r => r.name) });
  return results;
}
