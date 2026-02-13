import { webhookTopicToEventType } from '../src/shopify/webhooks';

describe('Webhook Topic Mapping', () => {
  it('maps order topics', () => {
    expect(webhookTopicToEventType('orders/create')).toBe('order.created');
    expect(webhookTopicToEventType('orders/updated')).toBe('order.updated');
    expect(webhookTopicToEventType('orders/fulfilled')).toBe('order.fulfilled');
  });

  it('maps product topics', () => {
    expect(webhookTopicToEventType('products/create')).toBe('product.created');
    expect(webhookTopicToEventType('products/update')).toBe('product.updated');
    expect(webhookTopicToEventType('products/delete')).toBe('product.deleted');
  });

  it('maps customer topics', () => {
    expect(webhookTopicToEventType('customers/create')).toBe('customer.created');
    expect(webhookTopicToEventType('customers/update')).toBe('customer.updated');
  });

  it('maps inventory topics', () => {
    expect(webhookTopicToEventType('inventory_levels/update')).toBe('inventory.updated');
  });

  it('maps app topics', () => {
    expect(webhookTopicToEventType('app/uninstalled')).toBe('app.uninstalled');
  });

  it('falls back for unknown topics', () => {
    expect(webhookTopicToEventType('carts/create')).toBe('shopify.carts.create');
  });
});
