insert into public.opportunity_types (
  code, display_name, description, analysis_family, config, is_active
) values
  ('CHURN', 'Subscription renewal risk', 'Predict or explain churn within a defined horizon.', 'CLASSIFICATION', '{}'::jsonb, true),
  ('UPSELL_CROSS_SELL', 'Next product opportunity', 'Rank or classify the next relevant product opportunity.', 'CLASSIFICATION', '{}'::jsonb, true),
  ('REVENUE_FORECASTING', 'Revenue forecast', 'Forecast revenue at a defined entity and time grain.', 'FORECASTING', '{}'::jsonb, true),
  ('SEGMENTATION', 'Customer behavioral segments', 'Recommend an unsupervised segmentation use case.', 'SEGMENTATION', '{}'::jsonb, true),
  ('CONVERSION', 'Lead or connection conversion', 'Predict conversion within a defined horizon.', 'CLASSIFICATION', '{}'::jsonb, true),
  ('CUSTOMER_LIFETIME_VALUE', 'Customer lifetime value', 'Estimate future customer value over a defined horizon.', 'REGRESSION', '{}'::jsonb, true),
  ('FRAUD_DETECTION', 'Suspicious transaction risk', 'Detect suspicious transactions using anomaly or classification methods.', 'ANOMALY', '{}'::jsonb, true),
  ('OTHER', 'User-specific opportunity', 'A governed opportunity that must define target and grain explicitly.', 'OTHER', '{}'::jsonb, true)
on conflict (code) do update set
  display_name = excluded.display_name,
  description = excluded.description,
  analysis_family = excluded.analysis_family,
  config = excluded.config,
  is_active = excluded.is_active,
  updated_at = now();
