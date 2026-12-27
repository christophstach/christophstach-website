# D1 migration safety

Keep every applied SQL file immutable. The migration test pins the SHA-256 digests of
0000 through 0002 and replays the full chain both fresh and with an existing session
and application. Before the Drizzle upgrade the median replay of 0000 through 0002
was 2.07 ms across 25 fresh in-memory databases on Node 24.12.0. This measures SQLite
execution only, with files already read and the database open.

ORM and Kit use the same numbered v1 release candidate. RC4 includes both the D1
driver and Effect schema generation. Kit v1 writes a timestamped directory per
migration. The generator reconstructs these directories under .drizzle and keeps
D1's flat numbered SQL history unchanged. The v7 snapshots were converted with
drizzle-kit up on a copy. Kit v1 renders CHECK columns without table qualifiers,
so those qualifiers were removed in snapshot metadata only. Explicit NOT NULL
primary keys and named unique indexes retain the exact D1 definitions.

## Releasing a migration

1. Change `schema.ts`, run `pnpm db:generate` and review the SQL. Migrations run before
   the new Worker serves, so the SQL has to be additive: new tables, new indexes, and new
   columns that are nullable or have a default. The release still running must be able to
   read and write.
2. A new CHECK or a stricter stored schema (`apps/api/src/stored/`) can refuse old rows.
   Count the rows it would refuse first, without printing their values, and repair them
   in a forward migration that ships earlier.
3. Deploy to staging, open the CVs, applications and a sent copy in the admin, and sign in
   with a session from before the deploy. Then deploy the same commit to production.
4. Remove or rename a column only in a later release, once no deployed version reads it.
   That includes the version you would roll back to.

Roll back the application first: redeploy the previous commit against the migrated
schema. Never edit, reorder or delete an applied migration; correct it with a new one.

## Recovering with Time Travel

D1 keeps restore points for 7 days on Workers Free and 30 on Paid. Before a destructive
production change, note the current bookmark (staging is `christophstach-website-db-staging`):

    pnpm dlx wrangler d1 time-travel info christophstach-website-db

If the data itself is damaged, stop writes and restore the bookmark:

    pnpm dlx wrangler d1 time-travel restore christophstach-website-db --bookmark=<bookmark>

A restore overwrites the database in place, cancels running queries and loses every write
since the bookmark, sessions included. It prints the previous bookmark, which undoes it.
It also takes back the schema and the record of applied migrations, so deploy the
commit that matches the restored schema.

## Rehearsal, 2026-12-26

Run on disposable local D1 (Miniflare 5, Node 24.12.0). 0000 and 0001 were applied, an
application with a frozen copy and a letter added, then 0002 applied and a session added.
Drizzle 0.45.4 with the previous schema and the current repositories read the same CVs,
picks, application, frozen copy and session, also after a further additive migration (a
column with a default and a new table). 0.45.4 read a CV written by the current release, and a
failed batch left the CV unchanged.

The machine was busy (load 5 to 10), so compare the pairs, not the absolute times:

| Measurement                                       | Run 1              | Run 2              |
| ------------------------------------------------- | ------------------ | ------------------ |
| Apply 0000 / 0001 / 0002 to D1                    | 759 / 226 / 204 ms | 781 / 152 / 130 ms |
| List CVs, 0.45.4, median (min) of 100             | 57.5 (27.6) ms     | 48.0 (22.2) ms     |
| List CVs, v1 with validation, median (min) of 100 | 65.4 (28.8) ms     | 53.2 (31.4) ms     |

The in-memory replay measured above took a 4.5 ms median at the lowest load (2.07 ms on
the quieter machine before); its SQL is byte-identical, so that difference is load.
