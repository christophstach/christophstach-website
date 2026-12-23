import { Schema } from "effect";

/** The GitHub account signed into the admin, as the session keeps it. */
const AdminUserSchema = Schema.Struct({
  githubId: Schema.Int,
  login: Schema.String,
  avatarUrl: Schema.String,
});

type AdminUser = typeof AdminUserSchema.Type;

export type { AdminUser };
export { AdminUserSchema };
