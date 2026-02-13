import { Router, Request, Response } from 'express';
import { shopify } from './client';
import { ShopifyStoreConfig } from '../types';
import logger from '../logger';

// In-memory session store (replace with DB in production)
const sessions = new Map<string, ShopifyStoreConfig>();

export function getStoreConfig(shop: string): ShopifyStoreConfig | undefined {
  return sessions.get(shop);
}

export function setStoreConfig(config: ShopifyStoreConfig): void {
  sessions.set(config.shop, config);
}

export function getAllStores(): ShopifyStoreConfig[] {
  return Array.from(sessions.values());
}

export function createAuthRouter(): Router {
  const router = Router();

  // Start OAuth
  router.get('/auth', async (req: Request, res: Response) => {
    const shop = req.query.shop as string;
    if (!shop) {
      res.status(400).json({ error: 'Missing shop parameter' });
      return;
    }

    try {
      await shopify.auth.begin({
        shop,
        callbackPath: '/auth/callback',
        isOnline: false,
        rawRequest: req,
        rawResponse: res,
      });
    } catch (err) {
      logger.error('Auth begin error', { error: err });
      res.status(500).json({ error: 'Auth failed' });
    }
  });

  // OAuth callback
  router.get('/auth/callback', async (req: Request, res: Response) => {
    try {
      const callback = await shopify.auth.callback({
        rawRequest: req,
        rawResponse: res,
      });

      const { session } = callback;
      if (!session.accessToken) {
        res.status(400).json({ error: 'No access token received' });
        return;
      }

      const config: ShopifyStoreConfig = {
        shop: session.shop,
        accessToken: session.accessToken,
        apiVersion: shopify.config.apiVersion,
        scopes: (session.scope || '').split(','),
      };

      setStoreConfig(config);
      logger.info(`Store authenticated: ${session.shop}`);

      res.redirect(`/?shop=${session.shop}&setup=complete`);
    } catch (err) {
      logger.error('Auth callback error', { error: err });
      res.status(500).json({ error: 'Auth callback failed' });
    }
  });

  return router;
}
