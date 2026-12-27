// jsdom ships no types; this is the part the tests use.
declare module "jsdom" {
  interface SourceRange {
    readonly startOffset: number;
    readonly endOffset: number;
  }

  export class JSDOM {
    constructor(html: string, options?: { contentType?: string; includeNodeLocations?: boolean });
    readonly window: { readonly document: Document };
    nodeLocation(
      node: Node,
    ): { readonly attrs?: Readonly<Record<string, SourceRange>> } | null | undefined;
  }
}
