import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("server/db/migrations/0000_baseline.sql", "utf8"));
  db.exec(readFileSync("server/db/migrations/0002_better_auth.sql", "utf8"));
  db.exec(`insert into cvs(id,label,role,is_primary,is_website) values ('first','First','',1,1), ('second','Second','',0,0);
    insert into cv_entries(id,section,title,organization,"from") values ('job','experience','Job','Company','2020-01');
    insert into cv_entry_picks values ('first','experience',0,'job','[]');`);
  return db;
}

describe("D1 migrations", () => {
  it("enforces exclusive roles, foreign keys, checks, and Better Auth schema", () => {
    const db = fixture();
    for (const role of ["is_primary", "is_website"]) {
      expect(() => {
        db.exec(`update cvs set ${role}=1 where id='second'`);
      }).toThrow(/UNIQUE/u);
    }
    expect(() => {
      db.exec(`begin; delete from cv_entry_picks;
      insert into cv_entry_picks values ('first','education',0,'job','[]'); commit;`);
    }).toThrow(/FOREIGN KEY/u);
    db.exec("rollback");
    expect(db.prepare("select count(*) as n from cv_entry_picks").get()?.n).toBe(1);
    db.exec("delete from cv_entries");
    expect(db.prepare("select count(*) as n from cv_entry_picks").get()?.n).toBe(0);
    expect(() => {
      db.exec("update cvs set skills='{}'");
    }).toThrow(/CHECK/u);

    // Better Auth tables exist and enforce foreign keys + unique constraints.
    db.exec(
      `insert into user(id,name,email,github_id,github_login) values ('u1','Christoph','c@example.com',42,'christophstach');
       insert into session(id,expires_at,token,user_id) values ('s1',9999999999999,'tok-1','u1');`,
    );
    expect(db.prepare("select count(*) as n from session").get()?.n).toBe(1);
    db.exec("delete from user where id='u1'");
    expect(db.prepare("select count(*) as n from session").get()?.n).toBe(0);

    db.close();
  });
});
