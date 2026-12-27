import { createRequestEvent, renderToStream } from "@solidjs/web";
import { provideRequestEvent } from "@solidjs/web/storage";
import type { JSX } from "@solidjs/web";
import App from "../../src/App";
import Document from "../../src/Document";
import { SITE_URL } from "../../src/lib/site";
import { SiteMeta, type SiteMetaProps } from "../../src/seo";

async function renderDocument(path: string, scriptNonce: string, page: () => JSX.Element) {
  const nonce = { script: scriptNonce, style: false } as const;
  const event = Object.assign(createRequestEvent(new Request(new URL(path, SITE_URL))), { nonce });
  return provideRequestEvent(event, async () =>
    renderToStream(() => <Document>{page()}</Document>, { nonce, manifest: {} }),
  );
}

/** A page as the Worker renders it: the document shell around the app's own routes. */
export function renderRoute(path: string, scriptNonce: string) {
  return renderDocument(path, scriptNonce, () => <App />);
}

/** SiteMeta alone, for metadata no route has. */
export function renderMeta(props: SiteMetaProps, scriptNonce: string) {
  return renderDocument(props.path, scriptNonce, () => <SiteMeta {...props} />);
}
