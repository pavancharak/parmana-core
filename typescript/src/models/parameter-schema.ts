/**
 * A declared parameter schema for a capability (decisions ACC-D2, ACC-D3). Plain data: it does not
 * depend on @parmana/capability-registry, and its shape matches ParameterSchema there.
 */
export interface ParameterSpec {
  readonly type: "integer" | "number" | "string" | "boolean";
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
}

export type ParameterSchema = Readonly<Record<string, ParameterSpec>>;

/** The Razorpay refund capability, registered by the connector as payments:refund. */
export const PAYMENTS_REFUND_CAPABILITY = "payments:refund";

/**
 * The refund parameter schema for the Razorpay connector. Its only parameter is `amount`, in paise:
 * a positive whole number. `max` is a sanity bound (Rs 10,00,000 in paise), not the refund policy's
 * limit, which the policy enforces.
 */
export const PAYMENTS_REFUND_PARAMETER_SCHEMA = {
  amount: { type: "integer", required: true, min: 1, max: 100000000 },
} as const satisfies ParameterSchema;
