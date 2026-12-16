import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("server/db/migrations/0000_baseline.sql", "utf8"));
  db.exec(`insert into cvs(id,label,role,is_primary,is_website) values ('first','First','',1,1), ('second','Second','',0,0);
    insert into cv_entries(id,section,title,organization,"from") values ('job','experience','Job','Company','2020-01');
    insert into cv_entry_picks values ('first','experience',0,'job','[]');`);
  return db;
}

void test("D1 baseline enforces exclusive roles and rolls back failed edits", () => {
  const db = fixture();
  for (const role of ["is_primary", "is_website"]) {
    assert.throws(() => db.exec(`update cvs set ${role}=1 where id='second'`), /UNIQUE/);
  }
  assert.throws(
    () =>
      db.exec(`begin; delete from cv_entry_picks;
    insert into cv_entry_picks values ('first','education',0,'job','[]'); commit;`),
    /FOREIGN KEY/,
  );
  db.exec("rollback");
  assert.equal(db.prepare("select count(*) as n from cv_entry_picks").get()?.n, 1);
  db.exec("delete from cv_entries");
  assert.equal(db.prepare("select count(*) as n from cv_entry_picks").get()?.n, 0);
  assert.throws(() => db.exec("update cvs set skills='{}'"), /CHECK/);
  db.close();
});
