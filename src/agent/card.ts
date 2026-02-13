import { AgentCard, AgentSkill, DetectedIntegration, ShopifyStoreConfig } from '../types';
import { createAdminClient } from '../shopify/client';
import logger from '../logger';

const BASE_SKILLS: AgentSkill[] = [
  {
    id: 'products',
    name: 'Product Management',
    description: 'Search, create, update, delete products, variants, and collections',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['List all products', 'Create a product called "Widget"', 'Update price for SKU-123'],
  },
  {
    id: 'orders',
    name: 'Order Management',
    description: 'View orders, create draft orders, manage fulfillment and refunds',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Show recent orders', 'Create draft order', 'Fulfill order #1234'],
  },
  {
    id: 'customers',
    name: 'Customer Operations',
    description: 'Search customers, view profiles, purchase history, segments',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Find customer by email', 'Top customers by spend'],
  },
  {
    id: 'inventory',
    name: 'Inventory Management',
    description: 'Check stock levels, adjust inventory, track across locations',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Check stock for SKU-123', 'Adjust inventory by +10'],
  },
  {
    id: 'cart',
    name: 'Cart & Checkout',
    description: 'Create carts, add/remove items, generate checkout links via Storefront API',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Create a cart with 2x Widget', 'Get checkout URL'],
  },
  {
    id: 'discounts',
    name: 'Discount Management',
    description: 'Create and manage discount codes and automatic discounts',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Create 20% off code SAVE20', 'List active discounts'],
  },
  {
    id: 'analytics',
    name: 'Store Analytics',
    description: 'Sales reports, traffic, conversion data',
    inputModes: ['text'],
    outputModes: ['text', 'data'],
    examples: ['Sales this month', 'Top selling products'],
  },
];

function integrationSkills(integrations: DetectedIntegration[]): AgentSkill[] {
  const skills: AgentSkill[] = [];
  for (const int of integrations) {
    if (!int.installed) continue;
    switch (int.id) {
      case 'klaviyo':
        skills.push({ id: 'klaviyo', name: 'Klaviyo Marketing', description: 'Email/SMS campaigns, flows, segments via Klaviyo', inputModes: ['text'], outputModes: ['text', 'data'] });
        break;
      case 'reviews':
        skills.push({ id: 'reviews', name: 'Product Reviews', description: 'Manage product reviews (Judge.me/Loox)', inputModes: ['text'], outputModes: ['text', 'data'] });
        break;
      case 'recharge':
        skills.push({ id: 'subscriptions', name: 'Subscriptions', description: 'Manage subscriptions via ReCharge', inputModes: ['text'], outputModes: ['text', 'data'] });
        break;
      case 'shipping':
        skills.push({ id: 'shipping', name: 'Shipping & Fulfillment', description: 'Create labels, track shipments (ShipStation/Shippo)', inputModes: ['text'], outputModes: ['text', 'data'] });
        break;
    }
  }
  return skills;
}

export async function buildAgentCard(
  store: ShopifyStoreConfig,
  agentUrl: string,
  integrations: DetectedIntegration[] = [],
): Promise<AgentCard> {
  let storeName = store.shop;
  try {
    const client = createAdminClient(store);
    const info = await client.getShopInfo();
    storeName = info.shop?.name || store.shop;
  } catch (err) {
    logger.warn('Could not fetch shop info for card', { error: err });
  }

  const skills = [...BASE_SKILLS, ...integrationSkills(integrations)];
  const hasStorefront = !!store.storefrontToken;
  if (!hasStorefront) {
    // Remove cart skill if no storefront token
    const idx = skills.findIndex(s => s.id === 'cart');
    if (idx >= 0) skills.splice(idx, 1);
  }

  return {
    name: `${storeName} Store Agent`,
    description: `AI agent for ${storeName} Shopify store. Manage products, orders, customers, inventory, discounts, and more.`,
    url: agentUrl,
    version: '1.0.0',
    capabilities: [
      { id: 'streaming', name: 'Streaming', description: 'Supports streaming responses' },
      { id: 'pushNotifications', name: 'Push Notifications', description: 'Sends webhook-triggered notifications' },
    ],
    authentication: { schemes: ['bearer'] },
    defaultInputModes: ['text'],
    defaultOutputModes: ['text', 'data'],
    skills,
  };
}
