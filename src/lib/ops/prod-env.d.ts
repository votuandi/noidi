export interface ProdEnvCheckResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateProductionEnv(env?: Record<string, string | undefined>): ProdEnvCheckResult;
