import { Schema } from "effect";

const ReferenceSchema = Schema.Struct({ "@id": Schema.String });

const GraphSchema = Schema.fromJsonString(
  Schema.Struct({
    "@context": Schema.Literal("https://schema.org"),
    "@graph": Schema.Tuple([
      Schema.Struct({
        "@type": Schema.Literal("WebSite"),
        "@id": Schema.String,
        url: Schema.String,
        name: Schema.String,
        publisher: ReferenceSchema,
      }),
      Schema.Struct({
        "@type": Schema.Literal("Person"),
        "@id": Schema.String,
        url: Schema.String,
        name: Schema.String,
        jobTitle: Schema.String,
        image: Schema.String,
      }),
      Schema.Struct({
        "@type": Schema.Literals(["WebPage", "ProfilePage"]),
        "@id": Schema.String,
        url: Schema.String,
        name: Schema.String,
        description: Schema.String,
        inLanguage: Schema.String,
        isPartOf: ReferenceSchema,
        mainEntity: Schema.optionalKey(ReferenceSchema),
      }),
    ]),
  }),
);

const decodeGraph = Schema.decodeUnknownSync(GraphSchema);

/** The site, owner and page of a JSON-LD script's text; throws when one is missing. */
export function readGraph(text: string | null | undefined) {
  const [site, person, page] = decodeGraph(text)["@graph"];
  return { site, person, page };
}
