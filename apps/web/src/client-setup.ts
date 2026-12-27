// Runs in the browser before the app hydrates (`start.clientSetup` in vite.config.ts).
import { configureServerFunctionsClient } from "@solidjs/web/server-functions/client";
import { sendServerFunction } from "./lib/send-server-function";

configureServerFunctionsClient({ fetch: sendServerFunction });
