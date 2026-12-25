PRAGMA foreign_keys = ON;

ALTER TABLE providers ADD COLUMN default_base_url TEXT;
ALTER TABLE providers ADD COLUMN auth_scheme TEXT NOT NULL DEFAULT 'bearer';
ALTER TABLE providers ADD COLUMN requires_api_key INTEGER NOT NULL DEFAULT 1 CHECK(requires_api_key IN (0,1));
ALTER TABLE providers ADD COLUMN supports_model_listing INTEGER NOT NULL DEFAULT 0 CHECK(supports_model_listing IN (0,1));
ALTER TABLE providers ADD COLUMN requires_custom_endpoint INTEGER NOT NULL DEFAULT 0 CHECK(requires_custom_endpoint IN (0,1));
ALTER TABLE providers ADD COLUMN free_first INTEGER NOT NULL DEFAULT 0 CHECK(free_first IN (0,1));
ALTER TABLE providers ADD COLUMN docs_url TEXT;

CREATE TABLE provider_credentials (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
  label TEXT NOT NULL,
  encrypted_secret TEXT NOT NULL,
  secret_iv TEXT NOT NULL,
  secret_hint TEXT NOT NULL,
  api_base_url TEXT,
  key_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'stored'
    CHECK(status IN ('stored','verified','invalid','disabled')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(organization_id, provider_id, label)
);

CREATE INDEX idx_provider_credentials_org ON provider_credentials(organization_id, provider_id, status);
CREATE INDEX idx_provider_credentials_created ON provider_credentials(created_at);

INSERT OR IGNORE INTO providers
  (id, name, status, adapter_key, default_base_url, auth_scheme, requires_api_key, supports_model_listing, requires_custom_endpoint, free_first, docs_url)
VALUES
  ('openai', 'OpenAI', 'available', 'openai', 'https://api.openai.com/v1', 'bearer', 1, 1, 0, 0, 'https://platform.openai.com/docs'),
  ('anthropic', 'Anthropic', 'available', 'anthropic', 'https://api.anthropic.com/v1', 'x-api-key', 1, 1, 0, 0, 'https://docs.anthropic.com'),
  ('google_gemini', 'Google Gemini', 'available', 'google_gemini', 'https://generativelanguage.googleapis.com/v1beta', 'google-api-key', 1, 1, 0, 0, 'https://ai.google.dev/gemini-api/docs'),
  ('deepseek', 'DeepSeek', 'available', 'deepseek', 'https://api.deepseek.com', 'bearer', 1, 1, 0, 0, 'https://api-docs.deepseek.com'),
  ('xai', 'xAI (Grok)', 'available', 'xai', 'https://api.x.ai/v1', 'bearer', 1, 1, 0, 0, 'https://docs.x.ai'),
  ('qwen', 'Alibaba Cloud (Qwen)', 'available', 'qwen', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', 'bearer', 1, 1, 0, 0, 'https://www.alibabacloud.com/help/en/model-studio'),
  ('mistral', 'Mistral AI', 'available', 'mistral', 'https://api.mistral.ai/v1', 'bearer', 1, 1, 0, 0, 'https://docs.mistral.ai'),
  ('perplexity', 'Perplexity', 'available', 'perplexity', 'https://api.perplexity.ai', 'bearer', 1, 0, 0, 0, 'https://docs.perplexity.ai'),
  ('meta_llama', 'Meta Llama API', 'available', 'meta_llama', 'https://api.llama.com/compat/v1', 'bearer', 1, 1, 0, 0, 'https://llama.developer.meta.com'),
  ('microsoft_phi', 'Microsoft Phi (Azure AI)', 'available', 'microsoft_phi', NULL, 'bearer', 1, 0, 1, 0, 'https://ai.azure.com'),
  ('cloudflare_workers_ai', 'Cloudflare Workers AI', 'available', 'cloudflare_workers_ai', NULL, 'binding', 0, 0, 0, 1, 'https://developers.cloudflare.com/workers-ai');
