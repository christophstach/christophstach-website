import { Schema } from "effect";

/** The Google account signed into the admin, as the session keeps it. */
const AdminUserSchema = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
  avatarUrl: Schema.String,
});

type AdminUser = typeof AdminUserSchema.Type;

export type { AdminUser };
export { AdminUserSchema };
