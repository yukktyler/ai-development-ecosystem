-- Seed documented Workers AI models that are available on the Workers Free plan.
-- Keep them disabled until free-only inference is explicitly approved and quota guards are deployed.
INSERT OR IGNORE INTO provider_models (id, provider_id, model_key, capabilities, enabled)
SELECT 'a1120000-0000-4000-8000-000000000001', id,
       '@cf/zai-org/glm-4.7-flash', '["chat"]', 0
FROM providers
WHERE adapter_key = 'cloudflare_workers_ai';

INSERT OR IGNORE INTO provider_models (id, provider_id, model_key, capabilities, enabled)
SELECT 'a1120000-0000-4000-8000-000000000002', id,
       '@cf/google/gemma-4-26b-a4b-it', '["chat"]', 0
FROM providers
WHERE adapter_key = 'cloudflare_workers_ai';
