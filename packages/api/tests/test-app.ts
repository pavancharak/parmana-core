import { createApplication } from "../src/application.js";
import { createApp } from "../src/app.js";
import { createExecutionSystem } from "../src/bootstrap/createExecutionSystem.js";
import { LOCAL_APPROVAL_KEY_PINS } from "../../../test-support/policy-approval-pins.js";
import { createTrustedFacts } from "./helpers/trusted-facts.js";
const trustedFacts = createTrustedFacts();

const executionSystem = await createExecutionSystem(LOCAL_APPROVAL_KEY_PINS);

const application = createApplication(
  executionSystem,
  undefined,
  undefined,
  undefined,
  trustedFacts.registry,
  LOCAL_APPROVAL_KEY_PINS,
);

const app = createApp(application, { callerAuth: "disabled" });

export default app;
