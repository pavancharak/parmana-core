/**
 * Per-capability parameter schemas (decision ACC-D2, AC-05).
 *
 * A connector declares, for each parameter of a capability, its type and its limits. The check
 * runs before policy evaluation, so a malformed value is refused as invalid, with the field named,
 * rather than as a mismatch between signals. A capability with no schema is not checked here: the
 * caller decides whether that is allowed (opt-in rollout).
 */

export type ParameterType = "integer" | "number" | "string" | "boolean";

export interface ParameterSpec {
  readonly type: ParameterType;
  readonly required?: boolean;
  /** Inclusive lower bound for `integer` and `number`. */
  readonly min?: number;
  /** Inclusive upper bound for `integer` and `number`. */
  readonly max?: number;
  /** Minimum length for `string`. An empty string is refused when this is 1 or more. */
  readonly minLength?: number;
  /** Maximum length for `string`. */
  readonly maxLength?: number;
}

export type ParameterSchema = Readonly<Record<string, ParameterSpec>>;

export interface ParameterViolation {
  readonly field: string;
  readonly message: string;
}

export type ParameterValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly violations: readonly ParameterViolation[] };

function typeMatches(type: ParameterType, value: unknown): boolean {
  switch (type) {
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
  }
}

/**
 * Checks `parameters` against `schema`. Every declared field is checked; a field that is not
 * declared is a violation, so a caller cannot add values the connector did not expect.
 */
export function validateParameters(
  schema: ParameterSchema,
  parameters: Readonly<Record<string, unknown>>,
): ParameterValidation {
  const violations: ParameterViolation[] = [];

  for (const [field, spec] of Object.entries(schema)) {
    const value = parameters[field];

    if (value === undefined) {
      if (spec.required === true) {
        violations.push({ field, message: "is required" });
      }
      continue;
    }

    if (!typeMatches(spec.type, value)) {
      violations.push({ field, message: `must be of type ${spec.type}` });
      continue;
    }

    if (typeof value === "number") {
      if (spec.min !== undefined && value < spec.min) {
        violations.push({ field, message: `must be at least ${spec.min}` });
      }
      if (spec.max !== undefined && value > spec.max) {
        violations.push({ field, message: `must be at most ${spec.max}` });
      }
    }

    if (typeof value === "string") {
      if (spec.minLength !== undefined && value.length < spec.minLength) {
        violations.push({
          field,
          message: `must be at least ${spec.minLength} characters`,
        });
      }
      if (spec.maxLength !== undefined && value.length > spec.maxLength) {
        violations.push({
          field,
          message: `must be at most ${spec.maxLength} characters`,
        });
      }
    }
  }

  for (const field of Object.keys(parameters)) {
    if (!Object.prototype.hasOwnProperty.call(schema, field)) {
      violations.push({ field, message: "is not a declared parameter" });
    }
  }

  return violations.length === 0 ? { ok: true } : { ok: false, violations };
}
