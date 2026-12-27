import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { CV_HOME_API_PATH, CV_WEBSITE_API_PATH } from "../data/endpoints.ts";
import { CvHomeSchema, CvWebsiteSchema } from "../data/public-api.ts";
import {
  BadRequestError,
  BadRequestText,
  InternalError,
  InternalText,
  NotFoundError,
  NotFoundText,
} from "../errors.ts";
import { HomeSummarySchema, PrintedCvSchema } from "../schemas/answers.ts";
import { CallerOf, redirect } from "./shared.ts";

/** A stored CV that picks what is no longer there is a 400. */
const CV_FAILURES = [BadRequestError, NotFoundError, InternalError] as const;

/** What anyone may read: the public pages' data and files. */
class PublicData extends HttpApiGroup.make("publicData").add(
  /** What the home page counts and lists. */
  HttpApiEndpoint.get("home", "/api/public/home", {
    success: HomeSummarySchema,
    error: InternalError,
  }).annotate(CallerOf, "site"),
  /** The CV /curriculum shows. */
  HttpApiEndpoint.get("websiteCv", "/api/public/website-cv", {
    success: PrintedCvSchema,
    error: CV_FAILURES,
  }).annotate(CallerOf, "site"),
  /** The CV /cv-print shows, which the public PDF prints. */
  HttpApiEndpoint.get("primaryCv", "/api/public/primary-cv", {
    success: PrintedCvSchema,
    error: CV_FAILURES,
  }).annotate(CallerOf, "site"),
  HttpApiEndpoint.get("cvHome", CV_HOME_API_PATH, {
    success: CvHomeSchema,
    error: InternalText,
  }),
  HttpApiEndpoint.get("cvWebsite", CV_WEBSITE_API_PATH, {
    success: CvWebsiteSchema,
    error: [BadRequestText, NotFoundText, InternalText],
  }),
  HttpApiEndpoint.get("sitemap", "/sitemap.xml", {
    success: Schema.String.pipe(HttpApiSchema.asText({ contentType: "application/xml" })),
    error: InternalText,
  }),
) {}

/** What the site answers itself: it needs neither the database nor a secret. */
class SiteFiles extends HttpApiGroup.make("site").add(
  HttpApiEndpoint.get("robots", "/robots.txt", {
    success: Schema.String.pipe(HttpApiSchema.asText()),
  }),
  /** The old address of the home page. */
  HttpApiEndpoint.get("aboutMe", "/about-me", { success: redirect(301) }),
) {}

export { PublicData, SiteFiles };
