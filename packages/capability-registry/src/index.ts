/**
 * @parmana/capability-registry
 *
 * Canonical public API.
 */

export {
  CANONICAL_CAPABILITY_POLICY_BINDINGS,
  CapabilityPolicyBinder,
} from "./CapabilityPolicyBinding.js";
export type {
  CapabilityPolicyBindingViolation,
  CurrentPolicyVersionSource,
  ExternalPolicyBindingSource,
  PolicyInEffect,
} from "./CapabilityPolicyBinding.js";

export { findUnboundCapabilities } from "./UnboundCapabilities.js";

export { validateParameters } from "./ParameterSchema.js";
export type {
  ParameterSchema,
  ParameterSpec,
  ParameterType,
  ParameterValidation,
  ParameterViolation,
} from "./ParameterSchema.js";
