import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { readSentCopy } from "@christophstach/contracts/data/sent-copy";

const directory = "server/db/migrations";
const migrations = readdirSync(directory)
  .toSorted()
  .map((file) => {
    if (!file.endsWith(".sql")) throw new Error("D1 requires a flat SQL-only migration directory.");
    return readFileSync(`${directory}/${file}`, "utf8");
  });

const historical = [
  "7f88c15cad356cf2ede3f41551a11a7c57513ad06e6393e4d3f934ef47c83347",
  "53799836dd04228c920d3c89d65ced03ab374adba47d3ecbf7e9e658c1fe8363",
  "2282c5fdc148de9fd5958798f5407fbb3675867cd90a4399803b346ffff54730",
];

/** 0005 puts the lost CV content back, so it changes the picks on purpose. */
const contentRestore = 5;

function fixture(count = migrations.length) {
  const db = new DatabaseSync(":memory:");
  for (const migration of migrations.slice(0, count)) db.exec(migration);
  return db;
}

function selections(db: DatabaseSync) {
  return db
    .prepare(
      "select entry_id, bullets from cv_entry_picks where cv_id='general' and section='experience' order by position",
    )
    .all();
}

describe("D1 migrations", () => {
  it("preserves historical SQL, roles, sessions, frozen copies and pick order across upgrades", () => {
    expect(
      migrations
        .slice(0, historical.length)
        .map((sql) => createHash("sha256").update(sql).digest("hex")),
    ).toEqual(historical);
    const db = fixture(historical.length);
    db.exec(`insert into user(id,name,email,github_id) values ('u1','Test','c@example.com',42);
      insert into session(id,expires_at,token,user_id) values ('s1',9999999999999,'tok-1','u1');
      insert into applications(id,company,cv_id,sent) values ('one','Test','general','{"sentAt":"2026-01-01T00:00:00Z","cv":null,"letters":[]}');`);
    const before = selections(db);
    expect(before.map((row) => row.entry_id)).toEqual(["mbition", "dericon", "slh"]);
    for (const migration of migrations.slice(historical.length, contentRestore)) db.exec(migration);
    expect(selections(db)).toEqual(before);
    db.exec(`insert into cvs(id,label,role) values ('own','Own','Engineer');
      insert into cv_entry_picks values ('own','experience',0,'mbition','["type-safety","monorepo","agent-platform"]');
      delete from cvs where id='frontend';`);
    for (const migration of migrations.slice(contentRestore)) db.exec(migration);
    expect(selections(db).map((row) => row.entry_id)).toEqual([
      "mbition",
      "mbition-speech",
      "dericon",
      "slh",
    ]);
    expect(db.prepare("select bullets from cv_entry_picks where cv_id='own'").get()?.bullets).toBe(
      '["type-safety","agent-platform"]',
    );
    expect(db.prepare("select id from cvs where id='frontend'").get()).toBeUndefined();
    expect(db.prepare("select id from cvs where is_primary").get()?.id).toBe("general");
    expect(db.prepare("select id from cvs where is_website").get()?.id).toBe("website");
    expect(db.prepare("select user_id from session where id='s1'").get()?.user_id).toBe("u1");
    const sent = db.prepare("select sent from applications where cv_id='general'").get()?.sent;
    expect(typeof sent === "string" && readSentCopy(JSON.parse(sent))?.sentAt).toBe(
      "2026-01-01T00:00:00Z",
    );
    db.exec("delete from user where id='u1'");
    expect(db.prepare("select count(*) as n from session").get()?.n).toBe(0);
    db.close();
  });

  it("enforces exclusive roles, atomic replacement, constraints and cascades on a fresh install", () => {
    const db = fixture();
    for (const role of ["is_primary", "is_website"]) {
      expect(() => {
        db.exec(`update cvs set ${role}=1 where id='frontend'`);
      }).toThrow(/UNIQUE/u);
    }
    const before = selections(db);
    expect(() => {
      db.exec(`begin; update cvs set label='Replacement' where id='general';
      delete from cv_entry_picks where cv_id='general';
      insert into cv_entry_picks values ('general','education',0,'mbition','[]'); commit;`);
    }).toThrow(/FOREIGN KEY/u);
    db.exec("rollback");
    expect(selections(db)).toEqual(before);
    expect(db.prepare("select label from cvs where id='general'").get()?.label).toBe("General");
    db.exec("delete from cv_entries");
    expect(db.prepare("select count(*) as n from cv_entry_picks").get()?.n).toBe(0);
    expect(() => {
      db.exec("update cvs set skills='{}'");
    }).toThrow(/CHECK/u);
    db.close();
  });
});
