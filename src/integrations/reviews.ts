import { HandlerParams, HandlerResult } from '../types';
import logger from '../logger';

// Judge.me API
async function judgemeRequest(method: string, path: string, body?: unknown): Promise<any> {
  const token = process.env.JUDGEME_API_TOKEN;
  if (!token) throw new Error('Judge.me API token not configured');
  const res = await fetch(`https://judge.me/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Judge.me ${res.status}: ${await res.text()}`);
  return res.json();
}

// Loox API
async function looxRequest(method: string, path: string, body?: unknown): Promise<any> {
  const key = process.env.LOOX_API_KEY;
  if (!key) throw new Error('Loox API key not configured');
  const res = await fetch(`https://api.loox.io/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Loox ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function handleReviews(params: HandlerParams): Promise<HandlerResult> {
  const { action, data } = params;
  const provider = (data.provider as string) || 'judgeme';

  try {
    switch (action) {
      case 'reviews.list': {
        if (provider === 'loox') {
          const result = await looxRequest('GET', `/reviews?product_id=${data.productId || ''}`);
          return { success: true, data: result };
        }
        const result = await judgemeRequest('GET', `/reviews?product_id=${data.productId || ''}&per_page=${data.limit || 20}`);
        return { success: true, data: result };
      }

      case 'reviews.summary': {
        if (provider === 'loox') {
          const result = await looxRequest('GET', `/reviews/summary?product_id=${data.productId}`);
          return { success: true, data: result };
        }
        const result = await judgemeRequest('GET', `/reviews?product_id=${data.productId}`);
        const reviews = (result.reviews || []);
        const avg = reviews.length ? reviews.reduce((s: number, r: any) => s + r.rating, 0) / reviews.length : 0;
        return { success: true, data: { count: reviews.length, averageRating: avg.toFixed(1) } };
      }

      case 'reviews.reply': {
        const result = await judgemeRequest('POST', `/reviews/${data.reviewId}/reply`, { body: data.reply });
        return { success: true, data: result };
      }

      default:
        return { success: false, error: `Unknown reviews action: ${action}` };
    }
  } catch (err: any) {
    logger.error('Reviews handler error', { action, error: err.message });
    return { success: false, error: err.message };
  }
}
