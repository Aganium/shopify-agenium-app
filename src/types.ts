// ─── Agenium Agent Protocol Types ───

export interface AgentCard {
  name: string;
  description: string;
  url: string;
  version: string;
  capabilities: AgentCapability[];
  authentication: { schemes: string[] };
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: AgentSkill[];
}

export interface AgentCapability {
  id: string;
  name: string;
  description: string;
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  inputModes: string[];
  outputModes: string[];
  examples?: string[];
}

export interface AgentMessage {
  role: 'user' | 'agent';
  parts: MessagePart[];
}

export interface MessagePart {
  type: 'text' | 'data' | 'file';
  text?: string;
  data?: Record<string, unknown>;
  mimeType?: string;
}

export interface AgentTask {
  id: string;
  status: TaskStatus;
  messages: AgentMessage[];
  artifacts?: TaskArtifact[];
  metadata?: Record<string, unknown>;
}

export interface TaskArtifact {
  name: string;
  parts: MessagePart[];
}

export type TaskStatus = 'submitted' | 'working' | 'completed' | 'failed' | 'canceled';

export interface TaskSendParams {
  id: string;
  message: AgentMessage;
  sessionId?: string;
}

// ─── Shopify Types ───

export interface ShopifyStoreConfig {
  shop: string;
  accessToken: string;
  storefrontToken?: string;
  apiVersion: string;
  scopes: string[];
}

export interface ShopifySession {
  id: string;
  shop: string;
  state: string;
  isOnline: boolean;
  accessToken?: string;
  scope?: string;
  expires?: Date;
}

export interface WebhookPayload {
  topic: string;
  shop: string;
  body: Record<string, unknown>;
  webhookId: string;
}

// ─── Integration Types ───

export interface IntegrationConfig {
  id: string;
  name: string;
  enabled: boolean;
  apiKey?: string;
  apiSecret?: string;
  apiToken?: string;
  baseUrl?: string;
  extra?: Record<string, string>;
}

export interface DetectedIntegration {
  id: string;
  name: string;
  installed: boolean;
  capabilities: string[];
}

// ─── Handler Types ───

export type HandlerFn = (params: HandlerParams) => Promise<HandlerResult>;

export interface HandlerParams {
  action: string;
  data: Record<string, unknown>;
  store: ShopifyStoreConfig;
  sessionId?: string;
}

export interface HandlerResult {
  success: boolean;
  data?: unknown;
  error?: string;
  artifacts?: TaskArtifact[];
}

// ─── DNS Registration ───

export interface DNSRegistration {
  domain: string;
  url: string;
  apiKey: string;
  metadata?: Record<string, unknown>;
}
