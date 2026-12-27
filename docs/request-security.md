# Request admission

Each stage has five independent [Workers rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).
Counts are approximate per Cloudflare location over 60 seconds. Keys combine the stage,
operation and [CF-Connecting-IP](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip)
supplied at the Cloudflare edge. Clients sharing an IP share the operation budget.
Requests without a visitor IP, including internal scheduled calls, use one unattributed
bucket per operation. Credentials, collector IDs and forwarded IP headers never enter keys.

| Operation                                                  | Requests per minute | Maximum body |
| ---------------------------------------------------------- | ------------------: | -----------: |
| Google sign-in at `/auth/google` and direct social sign-in |                  10 |       64 KiB |
| Other Better Auth requests including callbacks             |                  60 |       64 KiB |
| POST to any collector                                      |                  60 |        8 MiB |
| Other browser writes including Solid server functions      |                 120 |        2 MiB |
| GET or HEAD to either page-check alias (`admin` or `desk`) |                   5 |         None |

The Alchemy namespace IDs are 34001–34005 for production, 34011–34015 for staging
and 34021–34025 for local development. Reserve those numbers for this site.
Exhaustion returns 429 with `Retry-After: 60`. Missing or broken limiters return 503.
The body ceiling applies to actual bytes including JSON overhead. Larger requests
return 413 before parsing. Browser writes also need a matching stage Origin or
return 403. OAuth navigations still need valid state at callback time, and every
sign-in checks the address Google verified against `ADMIN_GOOGLE_EMAIL`; any other account goes
back to `/login?error=forbidden`. Collectors and scheduled calls authenticate with
their own bearer tokens. A client still uploading when a rejection is sent may see
its connection reset instead of the status.

## Synthetic Gmail sizing

The Gmail script sends at most 20 threads in a sweep, each as a separate POST.
A synthetic UTF-8 JSON request with one job alert, date, subject, plain job link
and a 100 KiB HTML field used 102,566 bytes. A thread with 50 of these messages
(the schema maximum) used 5,127,614 bytes. At 170 KiB of HTML per message it used
8,711,614 bytes, exceeding the 8,388,608-byte cap. Split oversized threads into
smaller batches before retrying. These are synthetic examples only.
