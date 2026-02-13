import 'dotenv/config';
import express from 'express';
import { reportBug } from './lib/bug-reporter';
import { createAuthRouter } from './shopify/auth';
import { createWebhookRouter, onWebhook, webhookTopicToEventType } from './shopify/webhooks';
import { createAgentRouter } from './agent/server';
import { registerAgent } from './agent/registrar';
import logger from './logger';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Raw body for webhook verification
app.use('/webhooks', express.raw({ type: 'application/json' }), (req, _res, next) => {
  (req as any).rawBody = req.body;
  req.body = JSON.parse(req.body.toString());
  next();
});

// JSON for everything else
app.use(express.json());

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// Shopify OAuth
app.use(createAuthRouter());

// Webhook handlers
app.use(createWebhookRouter());

// Agent protocol endpoints
app.use(createAgentRouter());

// Webhook → log events (extensible: push to other agents)
onWebhook(async (payload) => {
  const eventType = webhookTopicToEventType(payload.topic);
  logger.info(`Event: ${eventType}`, { shop: payload.shop, webhookId: payload.webhookId });
  // TODO: Push notifications to subscribed agents
});

// Start server
app.listen(PORT, async () => {
  logger.info(`Shopify Agenium App running on port ${PORT}`);

  // Register with Agenium DNS if configured
  const domain = process.env.AGENT_DOMAIN;
  const host = process.env.SHOPIFY_HOST;
  const apiKey = process.env.AGENIUM_API_KEY;

  if (domain && host && apiKey) {
    const ok = await registerAgent({ domain, url: host, apiKey });
    if (ok) logger.info(`Registered agent: ${domain}`);
    else { logger.warn('DNS registration failed — will retry on next restart'); reportBug({ severity: 'high', errorType: 'dns', errorCode: 'DNS_REGISTER_FAIL', message: 'Registration failed' }, 'shopify-agenium-app'); }
  }
});

export default app;
