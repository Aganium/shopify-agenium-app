import { Router, Request, Response } from 'express';
import { v4 as uuid } from 'uuid';
import { AgentTask, TaskSendParams, AgentMessage, ShopifyStoreConfig, HandlerResult } from '../types';
import { buildAgentCard } from './card';
import { getStoreConfig } from '../shopify/auth';
import { detectIntegrations } from '../integrations/loader';
import { handleProducts } from './handlers/products';
import { handleOrders } from './handlers/orders';
import { handleCustomers } from './handlers/customers';
import { handleCart } from './handlers/cart';
import { handleDiscounts } from './handlers/discounts';
import { handleAnalytics } from './handlers/analytics';
import { handleInventory } from './handlers/inventory';
import { handleKlaviyo } from '../integrations/klaviyo';
import { handleReviews } from '../integrations/reviews';
import { handleSubscriptions } from '../integrations/subscriptions';
import { handleShipping } from '../integrations/shipping';
import logger from '../logger';

// In-memory task store
const tasks = new Map<string, AgentTask>();

// Route action string to handler
const HANDLER_MAP: Record<string, (params: any) => Promise<HandlerResult>> = {
  products: handleProducts,
  orders: handleOrders,
  customers: handleCustomers,
  cart: handleCart,
  discounts: handleDiscounts,
  analytics: handleAnalytics,
  inventory: handleInventory,
  metafields: handleInventory, // metafields handled in inventory module
  klaviyo: handleKlaviyo,
  reviews: handleReviews,
  subscriptions: handleSubscriptions,
  shipping: handleShipping,
};

function resolveHandler(action: string) {
  const prefix = action.split('.')[0];
  return HANDLER_MAP[prefix];
}

function getDefaultStore(): ShopifyStoreConfig | undefined {
  // In single-store mode, use env vars
  if (process.env.SHOPIFY_STORE && process.env.SHOPIFY_ACCESS_TOKEN) {
    return {
      shop: process.env.SHOPIFY_STORE,
      accessToken: process.env.SHOPIFY_ACCESS_TOKEN,
      storefrontToken: process.env.STOREFRONT_ACCESS_TOKEN,
      apiVersion: '2024-10',
      scopes: (process.env.SHOPIFY_SCOPES || '').split(','),
    };
  }
  return undefined;
}

function parseAction(text: string): { action: string; data: Record<string, unknown> } | null {
  // Try JSON parse first
  try {
    const parsed = JSON.parse(text);
    if (parsed.action) return parsed;
  } catch {}

  // Natural language → action mapping (simple keyword matching)
  const t = text.toLowerCase();
  if (t.includes('product')) {
    if (t.includes('create') || t.includes('add')) return { action: 'products.create', data: { raw: text } };
    if (t.includes('delete') || t.includes('remove')) return { action: 'products.delete', data: { raw: text } };
    if (t.includes('update') || t.includes('edit')) return { action: 'products.update', data: { raw: text } };
    return { action: 'products.list', data: { query: text, raw: text } };
  }
  if (t.includes('order')) {
    if (t.includes('create') || t.includes('draft')) return { action: 'orders.draft.create', data: { raw: text } };
    if (t.includes('fulfill')) return { action: 'orders.fulfill', data: { raw: text } };
    if (t.includes('cancel')) return { action: 'orders.cancel', data: { raw: text } };
    if (t.includes('refund')) return { action: 'orders.refund', data: { raw: text } };
    return { action: 'orders.list', data: { query: text, raw: text } };
  }
  if (t.includes('customer')) {
    if (t.includes('top') || t.includes('best')) return { action: 'customers.top_spenders', data: { raw: text } };
    return { action: 'customers.list', data: { query: text, raw: text } };
  }
  if (t.includes('cart') || t.includes('checkout')) return { action: 'cart.create', data: { raw: text } };
  if (t.includes('discount') || t.includes('coupon')) return { action: 'discounts.list', data: { raw: text } };
  if (t.includes('inventor') || t.includes('stock')) return { action: 'inventory.locations', data: { raw: text } };
  if (t.includes('sales') || t.includes('analytics') || t.includes('report')) return { action: 'analytics.sales_summary', data: { raw: text } };
  if (t.includes('review')) return { action: 'reviews.list', data: { raw: text } };
  if (t.includes('subscri')) return { action: 'subscriptions.list', data: { raw: text } };
  if (t.includes('ship') || t.includes('track')) return { action: 'shipping.track', data: { raw: text } };
  if (t.includes('klaviyo') || t.includes('email campaign')) return { action: 'klaviyo.campaigns', data: { raw: text } };

  return null;
}

export function createAgentRouter(): Router {
  const router = Router();

  // Agent Card (/.well-known/agent.json)
  router.get('/.well-known/agent.json', async (req: Request, res: Response) => {
    const shop = (req.query.shop as string) || process.env.SHOPIFY_STORE || '';
    const store = getStoreConfig(shop) || getDefaultStore();
    if (!store) {
      res.status(404).json({ error: 'Store not configured' });
      return;
    }

    const host = process.env.SHOPIFY_HOST || `${req.protocol}://${req.get('host')}`;
    const integrations = await detectIntegrations(store);
    const card = await buildAgentCard(store, host, integrations);
    res.json(card);
  });

  // Send task (A2A protocol)
  router.post('/tasks/send', async (req: Request, res: Response) => {
    const body = req.body as TaskSendParams;
    const taskId = body.id || uuid();

    const shop = (req.query.shop as string) || process.env.SHOPIFY_STORE || '';
    const store = getStoreConfig(shop) || getDefaultStore();
    if (!store) {
      res.status(400).json({ error: 'Store not configured' });
      return;
    }

    const task: AgentTask = {
      id: taskId,
      status: 'working',
      messages: [body.message],
      artifacts: [],
    };
    tasks.set(taskId, task);

    try {
      const text = body.message.parts.find(p => p.type === 'text')?.text || '';
      const datapart = body.message.parts.find(p => p.type === 'data')?.data;

      let action: string;
      let data: Record<string, unknown>;

      if (datapart?.action) {
        action = datapart.action as string;
        data = datapart as Record<string, unknown>;
      } else {
        const parsed = parseAction(text);
        if (!parsed) {
          task.status = 'failed';
          task.messages.push({
            role: 'agent',
            parts: [{ type: 'text', text: `Could not understand request: ${text}. Please specify an action like products.list, orders.search, etc.` }],
          });
          res.json(task);
          return;
        }
        action = parsed.action;
        data = { ...parsed.data, ...datapart };
      }

      const handler = resolveHandler(action);
      if (!handler) {
        task.status = 'failed';
        task.messages.push({
          role: 'agent',
          parts: [{ type: 'text', text: `Unknown action domain: ${action}` }],
        });
        res.json(task);
        return;
      }

      const result = await handler({ action, data, store });

      task.status = result.success ? 'completed' : 'failed';
      const responseParts: any[] = [];

      if (result.data) {
        responseParts.push({ type: 'data', data: result.data });
        responseParts.push({
          type: 'text',
          text: result.success
            ? `Action ${action} completed successfully.`
            : `Action ${action} failed: ${result.error}`,
        });
      }
      if (result.error && !result.success) {
        responseParts.push({ type: 'text', text: `Error: ${result.error}` });
      }
      if (result.artifacts) {
        task.artifacts = result.artifacts;
      }

      task.messages.push({ role: 'agent', parts: responseParts });
      res.json(task);
    } catch (err: any) {
      logger.error('Task execution error', { taskId, error: err.message });
      task.status = 'failed';
      task.messages.push({ role: 'agent', parts: [{ type: 'text', text: `Internal error: ${err.message}` }] });
      res.json(task);
    }
  });

  // Get task status
  router.get('/tasks/:taskId', (req: Request, res: Response) => {
    const task = tasks.get(req.params.taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  });

  // Cancel task
  router.post('/tasks/:taskId/cancel', (req: Request, res: Response) => {
    const task = tasks.get(req.params.taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    task.status = 'canceled';
    res.json(task);
  });

  return router;
}
