/** The content security policy; a nonce authorizes that response's inline and module scripts. */
export function buildCsp(scriptNonce: string | undefined): string {
  const scriptSrc =
    scriptNonce === undefined
      ? "script-src 'self'"
      : `script-src 'self' 'nonce-${scriptNonce}' 'strict-dynamic'`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://avatars.githubusercontent.com",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}
