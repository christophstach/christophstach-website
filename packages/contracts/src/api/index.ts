import { HttpApi } from "effect/http-api";
import { AdminReads } from "./admin-reads.ts";
import { AdminWrites } from "./admin-writes.ts";
import { Auth } from "./auth.ts";
import { AdminDocuments, PublicDocuments } from "./documents.ts";
import { Collectors, Schedule } from "./machines.ts";
import { PublicData, SiteFiles } from "./public.ts";
import { SchemaFailures } from "./shared.ts";

/** Everything the private API Worker answers. */
class Api extends HttpApi.make("api")
  .add(PublicData)
  .add(PublicDocuments)
  .add(Auth)
  .add(AdminReads)
  .add(AdminWrites)
  .add(AdminDocuments)
  .add(Collectors)
  .add(Schedule)
  .middleware(SchemaFailures) {}

/** The endpoints the site keeps for itself. */
class SiteApi extends HttpApi.make("site").add(SiteFiles) {}

export { Api, SiteApi };
