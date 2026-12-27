import type { Deployment } from "../deployment.ts";
import type { Database } from "./db.ts";

/** What a service may ask for; whoever runs one provides all of it. */
export type AppServices = Database | Deployment;
