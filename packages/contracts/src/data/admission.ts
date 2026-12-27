/** What the site refuses before the API sees it, and what the admin reads then. */
const ADMISSION = {
  ORIGIN_DENIED: { status: 403, message: "This request came from another site." },
  BAD_BODY: { status: 400, message: "The request could not be read." },
  BODY_TOO_LARGE: { status: 413, message: "That is too large to send." },
  RATE_LIMITED: { status: 429, message: "Too many requests. Try again in a minute." },
  RATE_LIMIT_UNAVAILABLE: {
    status: 503,
    message: "The site can't take this right now. Try again later.",
  },
} as const;

type AdmissionCode = keyof typeof ADMISSION;

export { ADMISSION };
export type { AdmissionCode };
