import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { WebhookPayload } from '../types';
import logger from '../logger';

type WebhookListener = (payload: WebhookPayload) => Promise<void>;
const listeners: WebhookListener[] = [];

export function onWebhook(listener: WebhookListener): void {
  listeners.push(listener);
}

function verifyWebhook(body: Buffer, hmac: string): boolean {
  const secret = process.env.SHOPIFY_API_SECRET;
  if (!secret) {
    throw new Error('SHOPIFY_API_SECRET environment variable is required for webhook verification');
  }
  const computed = crypto.createHmac('sha256', secret).update(body).digest('base64');
  const computedBuf = Buffer.from(computed);
  const hmacBuf = Buffer.from(hmac);
  if (computedBuf.length !== hmacBuf.length) return false;
  return crypto.timingSafeEqual(computedBuf, hmacBuf);
}

export function createWebhookRouter(): Router {
  const router = Router();

  router.post('/webhooks', async (req: Request, res: Response) => {
    const hmac = req.headers['x-shopify-hmac-sha256'] as string;
    const topic = req.headers['x-shopify-topic'] as string;
    const shop = req.headers['x-shopify-shop-domain'] as string;
    const webhookId = req.headers['x-shopify-webhook-id'] as string;

    // Raw body should be available via express.raw middleware on this route
    const rawBody = (req as any).rawBody as Buffer;
    if (!rawBody || !hmac || !verifyWebhook(rawBody, hmac)) {
      logger.warn('Webhook verification failed', { shop, topic });
      res.status(401).send('Unauthorized');
      return;
    }

    const payload: WebhookPayload = {
      topic,
      shop,
      body: req.body,
      webhookId,
    };

    logger.info(`Webhook received: ${topic}`, { shop, webhookId });
    res.status(200).send('OK');

    // Process async
    for (const listener of listeners) {
      try {
        await listener(payload);
      } catch (err) {
        logger.error('Webhook listener error', { error: err, topic });
      }
    }
  });

  return router;
}

// Map webhook topics to agent event types
export function webhookTopicToEventType(topic: string): string {
  const map: Record<string, string> = {
    'orders/create': 'order.created',
    'orders/updated': 'order.updated',
    'orders/fulfilled': 'order.fulfilled',
    'orders/cancelled': 'order.cancelled',
    'products/create': 'product.created',
    'products/update': 'product.updated',
    'products/delete': 'product.deleted',
    'customers/create': 'customer.created',
    'customers/update': 'customer.updated',
    'inventory_levels/update': 'inventory.updated',
    'app/uninstalled': 'app.uninstalled',
    'refunds/create': 'refund.created',
    'fulfillments/create': 'fulfillment.created',
  };
  return map[topic] || `shopify.${topic.replace('/', '.')}`;
}
