import { z } from "zod";

export const PROJECT_ROLES = ["OWNER", "EDITOR", "VIEWER"] as const;
export const projectRoleSchema = z.enum(PROJECT_ROLES);
export type ProjectRole = z.infer<typeof projectRoleSchema>;

export const DATA_SOURCE_KINDS = [
  "FILE",
  "SNOWFLAKE",
  "FABRIC_SQL",
  "DATABRICKS_SQL",
  "POSTGRES",
] as const;
export const dataSourceKindSchema = z.enum(DATA_SOURCE_KINDS);
export type DataSourceKind = z.infer<typeof dataSourceKindSchema>;

export const DATASET_KINDS = [
  "TABLE",
  "VIEW",
  "CSV_FILE",
  "WORKSHEET",
] as const;
export const datasetKindSchema = z.enum(DATASET_KINDS);
export type DatasetKind = z.infer<typeof datasetKindSchema>;

export const PROFILE_STATUSES = [
  "PENDING",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;
export const profileStatusSchema = z.enum(PROFILE_STATUSES);
export type ProfileStatus = z.infer<typeof profileStatusSchema>;

export const JOB_STATUSES = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;
export const jobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const ATTEMPT_STATUSES = [
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "ABANDONED",
] as const;
export const attemptStatusSchema = z.enum(ATTEMPT_STATUSES);
export type AttemptStatus = z.infer<typeof attemptStatusSchema>;

export const JOB_TYPES = [
  "DISCOVER_DATASETS",
  "PROFILE_DATASET",
  "DISCOVER_OPPORTUNITIES",
  "RUN_STAGE",
  "EXPORT_REPORT",
  "MAINTENANCE",
] as const;
export const jobTypeSchema = z.enum(JOB_TYPES);
export type JobType = z.infer<typeof jobTypeSchema>;

export const STAGE_CODES = [
  "OPPORTUNITY_DISCOVERY",
  "TARGET_GRAIN",
  "JOIN",
  "HYPOTHESES",
  "EDA",
  "FEATURES",
  "MODELS",
  "IMPROVEMENTS",
] as const;
export const stageCodeSchema = z.enum(STAGE_CODES);
export type StageCode = z.infer<typeof stageCodeSchema>;

export const ARTIFACT_STATUSES = [
  "CURRENT",
  "STALE",
  "SUPERSEDED",
  "INVALID",
] as const;
export const artifactStatusSchema = z.enum(ARTIFACT_STATUSES);
export type ArtifactStatus = z.infer<typeof artifactStatusSchema>;

export const ANALYSIS_FAMILIES = [
  "CLASSIFICATION",
  "REGRESSION",
  "FORECASTING",
  "SEGMENTATION",
  "ANOMALY",
  "OTHER",
] as const;
export const analysisFamilySchema = z.enum(ANALYSIS_FAMILIES);
export type AnalysisFamily = z.infer<typeof analysisFamilySchema>;

export const EXACTNESS_VALUES = [
  "EXACT",
  "APPROXIMATE",
  "INFERRED",
  "SUPPRESSED",
  "UNAVAILABLE",
] as const;
export const exactnessSchema = z.enum(EXACTNESS_VALUES);
export type Exactness = z.infer<typeof exactnessSchema>;

export const SCAN_MODES = [
  "EXACT_FULL_SCAN",
  "BOUNDED_SAMPLE",
  "SCHEMA_ONLY",
] as const;
export const scanModeSchema = z.enum(SCAN_MODES);
export type ScanMode = z.infer<typeof scanModeSchema>;

export const PROFILE_ENGINES = [
  "DUCKDB",
  "SNOWFLAKE_SQL",
  "FABRIC_TSQL",
  "DATABRICKS_SQL",
  "POSTGRES_SQL",
] as const;
export const profileEngineSchema = z.enum(PROFILE_ENGINES);
export type ProfileEngine = z.infer<typeof profileEngineSchema>;

export const CLASSIFICATIONS = [
  "PUBLIC",
  "INTERNAL",
  "CONFIDENTIAL",
  "PII",
  "SECRET",
] as const;
export const classificationSchema = z.enum(CLASSIFICATIONS);
export type Classification = z.infer<typeof classificationSchema>;

export const DEPENDENCY_TYPES = [
  "REQUIRED",
  "OPTIONAL_CONTEXT",
  "SUPERSEDES",
] as const;
export const dependencyTypeSchema = z.enum(DEPENDENCY_TYPES);
export type DependencyType = z.infer<typeof dependencyTypeSchema>;
