import { Option, Schema } from "effect";

// Where spans are sent, if anywhere. Without an endpoint nothing leaves the Worker but its
// own log. The names are OpenTelemetry's; docs/observability.md has the rest.

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isEndpoint(value: string): boolean {
  const url = URL.parse(value);

  return (
    url !== null &&
    (url.protocol === "https:" || (url.protocol === "http:" && LOOPBACK.has(url.hostname))) &&
    url.username === "" &&
    url.password === "" &&
    url.search === "" &&
    url.hash === ""
  );
}

/** `name=value,other=value`, values percent-encoded where they hold a comma. */
const HEADERS =
  /^[\w-]+=[\u{21}-\u{2B}\u{2D}-\u{7E} ]+(?:,\s*[\w-]+=[\u{21}-\u{2B}\u{2D}-\u{7E} ]+)*$/u;

const ExportSettingsSchema = Schema.Struct({
  /** The collector's base address; spans go to `<endpoint>/v1/traces`. */
  OTEL_EXPORTER_OTLP_ENDPOINT: Schema.String.check(
    Schema.makeFilter((value) => isEndpoint(value) || "Expected an https address"),
  ),
  /** What the collector wants to see, usually a token: a secret. */
  OTEL_EXPORTER_OTLP_HEADERS: Schema.optional(Schema.String.check(Schema.isPattern(HEADERS))),
});

interface ExportSettings {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
}

function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};

  for (const pair of text.split(",")) {
    const at = pair.indexOf("=");
    headers[pair.slice(0, at).trim()] = decodeURIComponent(pair.slice(at + 1).trim());
  }

  return headers;
}

/** From a Worker's bindings: the settings, undefined for none, or "invalid". */
function readExportSettings(bindings: unknown): ExportSettings | undefined | "invalid" {
  const given: Record<string, unknown> = {};

  for (const name of ["OTEL_EXPORTER_OTLP_ENDPOINT", "OTEL_EXPORTER_OTLP_HEADERS"]) {
    const value: unknown =
      typeof bindings === "object" && bindings !== null ? Reflect.get(bindings, name) : undefined;

    if (value !== undefined && value !== "") {
      given[name] = value;
    }
  }

  if (given["OTEL_EXPORTER_OTLP_ENDPOINT"] === undefined) {
    return undefined;
  }

  const settings = Option.getOrUndefined(Schema.decodeUnknownOption(ExportSettingsSchema)(given));

  if (settings === undefined) {
    return "invalid";
  }

  try {
    return {
      url: `${settings.OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/+$/u, "")}/v1/traces`,
      headers: parseHeaders(settings.OTEL_EXPORTER_OTLP_HEADERS ?? ""),
    };
  } catch {
    // A value that isn't percent-encoded right.
    return "invalid";
  }
}

export { ExportSettingsSchema, readExportSettings };
export type { ExportSettings };
