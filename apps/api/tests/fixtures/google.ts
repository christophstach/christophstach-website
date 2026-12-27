function part(value: object): string {
  return btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Plays Google: an ID token for this account, unsigned, as it comes from Google's own server. */
export function playGoogle(email: string, verified = true) {
  const claims = {
    sub: `google-${email}`,
    email,
    email_verified: verified,
    name: "Someone",
    picture: "https://lh3.googleusercontent.com/a/picture",
  };

  return async (input: RequestInfo | URL) => {
    const { href } = new URL(input instanceof Request ? input.url : input);

    if (href !== "https://oauth2.googleapis.com/token") {
      throw new Error("Unexpected provider endpoint.");
    }

    return Response.json({
      access_token: "mock-token",
      token_type: "Bearer",
      id_token: `${part({ alg: "RS256" })}.${part(claims)}.signature`,
    });
  };
}
