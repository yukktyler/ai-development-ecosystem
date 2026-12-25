UPDATE providers
SET name = 'Meta Model API (Muse)',
    adapter_key = 'meta_model_api',
    default_base_url = NULL,
    auth_scheme = 'bearer',
    requires_custom_endpoint = 1,
    supports_model_listing = 0,
    docs_url = 'https://developer.meta.com/ai/'
WHERE id = 'meta_llama';

INSERT OR IGNORE INTO providers
  (id, name, status, adapter_key, default_base_url, auth_scheme, requires_api_key, supports_model_listing, requires_custom_endpoint, free_first, docs_url)
VALUES
  ('groq', 'Groq (Llama & open models)', 'available', 'groq', 'https://api.groq.com/openai/v1', 'bearer', 1, 1, 0, 0, 'https://console.groq.com/docs');

INSERT INTO d1_migrations(name) VALUES ('0004_refresh_provider_catalog.sql');
