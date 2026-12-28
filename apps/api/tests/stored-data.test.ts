import { inspect } from "node:util";
import { Effect, Layer } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listApplicationsEffect, saveApplicationEffect } from "../src/applications/applications.ts";
import { listCoverLettersEffect } from "../src/applications/cover-letters.ts";
import { requireSentCopyEffect } from "../src/applications/sent-copies.ts";
import { listCollectorsEffect } from "../src/collectors/collector-store.ts";
import { listCompaniesEffect } from "../src/companies/companies.ts";
import { toContract } from "../src/contract-errors.ts";
import {
  deleteEntryEffect,
  loadCvContentEffect,
  loadCvHomeEffect,
  loadPublicSitemapUpdatedAtEffect,
  saveEntryEffect,
} from "../src/cv/cv-content.ts";
import {
  listCvsEffect,
  markCvEffect,
  requireCvEffect,
  requireMarkedCvEffect,
  saveCvEffect,
} from "../src/cv/cvs.ts";
import { Deployment } from "../src/deployment.ts";
import { DatabaseLive } from "../src/effect/db.ts";
import type { AppError } from "../src/effect/errors.ts";
import type { AppServices } from "../src/effect/services.ts";
import type { FoundPosting } from "../src/postings/found.ts";
import { addPostingsEffect, listPostingsEffect } from "../src/postings/postings.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

const bindings = vi.hoisted((): { DB?: unknown } => ({}));
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => bindings }));
vi.mock("../src/env.ts", () => ({ env: {} }));

const services = Layer.mergeAll(
  DatabaseLive,
  Layer.succeed(Deployment, { dev: false, webBuild: "web-build" }),
);

/** Runs a service; fails with the service's own error. */
function run<A, E extends AppError>(effect: Effect.Effect<A, E, AppServices>): Promise<A> {
  return Effect.runPromise(Effect.provide(effect, services));
}

const PRIVATE = "private-value";
const SENT = JSON.stringify({ sentAt: "2026-01-01T00:00:00Z", cv: null, letters: [] });

let sqlite = migratedDatabase();

beforeEach(() => {
  sqlite = migratedDatabase();
  bindings.DB = new LocalD1(sqlite);
  sqlite.exec(`
    insert into applications(id,company,cv_id) values ('one','Test','general');
    insert into cover_letters(id,application_id,label) values ('one','one','Letter');
    insert into companies(id,name,key) values ('one','Test','test');
    insert into job_postings(id,source,external_id,url) values ('one','web','1','https://example.com');
    insert into collectors(id,type,label,board) values ('one','ats-board','Board',
      '{"provider":"lever","board":"test","company":"Test","titleIncludes":[],"titleExcludes":[],"locations":[]}');`);
});

function dump(table: string) {
  return JSON.stringify(sqlite.prepare(`select * from ${table}`).all());
}

const reads: Record<string, Effect.Effect<unknown, AppError, AppServices>> = {
  cvs: listCvsEffect(),
  cv: requireCvEffect("general"),
  content: loadCvContentEffect(),
  home: loadCvHomeEffect(),
  applications: listApplicationsEffect(),
  sent: requireSentCopyEffect("one"),
  letters: listCoverLettersEffect(),
  companies: listCompaniesEffect(),
  postings: listPostingsEffect(),
  collectors: listCollectorsEffect(),
};

function read(name: string) {
  const effect = reads[name];
  if (effect === undefined) {
    throw new Error(`No read "${name}".`);
  }
  return effect;
}

describe("stored data", () => {
  it("reads every seeded and minimal row", async () => {
    sqlite.prepare("update applications set sent=?").run(SENT);
    for (const effect of Object.values(reads)) {
      // oxlint-disable-next-line no-await-in-loop -- one shared connection, and a failure names its read
      await expect(run(effect)).resolves.toBeDefined();
    }
  });

  it.each([
    ["cvs", "cvs", "projects", [{ id: PRIVATE }]],
    ["cv", "cvs", "skills", [7, PRIVATE]],
    ["cv", "cvs", "core_technologies", [[PRIVATE]]],
    ["cv", "cvs", "layout", { spacing: PRIVATE }],
    ["cvs", "cvs", "page_fills", [PRIVATE]],
    ["cv", "cv_entry_picks", "bullets", [{ id: PRIVATE }]],
    ["content", "cv_entries", "bullets", [{ id: "ok", text: [PRIVATE] }]],
    ["content", "cv_entries", "links", [{ text: PRIVATE }]],
    ["content", "cv_entries", "tech", [{ name: PRIVATE }]],
    ["content", "cv_profile", "links", [{ label: PRIVATE }]],
    ["content", "projects", "tech", [null, PRIVATE]],
    ["home", "skill_groups", "items", [{ name: PRIVATE }]],
    ["applications", "applications", "contacts", [{ id: "a", name: PRIVATE, role: "", email: 5 }]],
    ["applications", "applications", "events", [{ id: "a", date: PRIVATE, text: "Sent" }]],
    ["applications", "applications", "sent", { sentAt: PRIVATE, cv: null }],
    ["sent", "applications", "sent", { sentAt: PRIVATE, cv: {}, letters: [] }],
    ["letters", "cover_letters", "page_fills", [PRIVATE]],
    ["companies", "companies", "sources", [{ kind: PRIVATE, url: "", text: "" }]],
    ["postings", "job_postings", "score_reasons", [{ text: PRIVATE }]],
    ["postings", "job_postings", "score_concerns", ["a", "b", "c", PRIVATE]],
    ["collectors", "collectors", "board", { provider: PRIVATE, board: "test", company: "Test" }],
  ])(
    "%s rejects a malformed %s.%s without showing or changing it",
    async (name, table, column, value) => {
      sqlite.prepare(`update ${table} set ${column}=?`).run(JSON.stringify(value));
      const before = dump(table);
      expect(before).toContain(PRIVATE);

      const error = await run(
        Effect.match(read(name), { onFailure: (failure) => failure, onSuccess: () => undefined }),
      );
      if (error === undefined) {
        throw new Error("The read let it through.");
      }
      expect(error).toMatchObject({ _tag: "DatabaseError", message: "Invalid stored data." });
      expect(inspect(error, { depth: 10 })).not.toContain(PRIVATE);
      expect(toContract(error)).toMatchObject({
        _tag: "InternalError",
        message: "Invalid stored data.",
      });
      expect(dump(table)).toBe(before);
    },
  );

  it("keeps a historical CV's selections and fills only missing layout steps", async () => {
    sqlite.exec(`update cvs set layout='{"margin":"wide"}' where id='general'`);
    const cv = await run(requireCvEffect("general"));
    expect(cv.layout).toEqual({ spacing: "normal", textSize: "normal", margin: "wide" });
    expect(cv.experience.map((pick) => pick.id)).toEqual([
      "mbition",
      "mbition-speech",
      "dericon",
      "slh",
    ]);
    for (const [position, pick] of cv.experience.entries()) {
      const row = sqlite
        .prepare(
          "select bullets from cv_entry_picks where cv_id='general' and section='experience' and position=?",
        )
        .get(position);
      expect(JSON.stringify(pick.bullets)).toBe(row?.bullets);
    }
  });

  it("round-trips optional fields of a frozen copy, contacts and history", async () => {
    const profile = { name: "Test", role: "", location: "", email: "", phone: "", links: [] };
    const sent = {
      sentAt: "2026-01-01T00:00:00Z",
      cv: {
        profile,
        role: "Engineer",
        coreTechnologies: [],
        experience: [
          { id: "job", title: "Job", organization: "Test", from: "2020-01", bullets: ["One"] },
        ],
        education: [],
        projects: [],
        skills: [],
        layout: { spacing: "normal", textSize: "normal", margin: "normal" },
      },
      letters: [],
    };
    sqlite.prepare("update applications set sent=?").run(JSON.stringify(sent));
    expect(await run(requireSentCopyEffect("one"))).toEqual(sent);

    const [record] = await run(listApplicationsEffect());
    if (record === undefined) {
      throw new Error("No application.");
    }
    const { letter: _letter, postingId: _posting, sent: _sent, updatedAt: _at, ...saved } = record;
    const next = {
      ...saved,
      contacts: [{ id: "c", name: "Test", role: "", email: "", phone: "" }],
      events: [{ id: "e", date: "2026-01-02", text: "Called" }],
    };
    await run(saveApplicationEffect(next, { create: false }));
    expect((await run(listApplicationsEffect()))[0]).toMatchObject(next);
    expect(await run(requireSentCopyEffect("one"))).toEqual(sent);
  });
});

describe("repository writes", () => {
  it("keeps the CV and all its picks when one pick of a batch fails", async () => {
    const cv = await run(requireCvEffect("general"));
    const [first] = cv.experience;
    if (first === undefined) {
      throw new Error("No pick.");
    }
    const before = [dump("cvs"), dump("cv_entry_picks")];
    // Fails inside the batch, after the update, the delete and the first pick.
    sqlite.exec(`create trigger lose_pick before insert on cv_entry_picks when new.position = 1
      begin select raise(abort, 'pick refused'); end`);
    await expect(
      run(saveCvEffect({ ...cv, label: "Replacement" }, { create: false })),
    ).rejects.toThrow('Failed to save CV "general".');
    expect([dump("cvs"), dump("cv_entry_picks")]).toEqual(before);

    sqlite.exec("drop trigger lose_pick");
    const replacement = { ...cv, label: "Replacement", experience: [first] };
    await run(saveCvEffect(replacement, { create: false }));
    expect(await run(requireCvEffect("general"))).toEqual(replacement);
    await expect(run(saveCvEffect(cv, { create: true }))).rejects.toThrow("exists");
    expect(await run(requireCvEffect("general"))).toEqual(replacement);
    await expect(run(saveCvEffect({ ...cv, id: "missing" }, { create: false }))).rejects.toThrow(
      'No CV "missing".',
    );
    expect(
      sqlite.prepare("select count(*) as n from cv_entry_picks where cv_id='missing'").get()?.n,
    ).toBe(0);
  });

  it("moves a public role, and keeps it when the target is missing", async () => {
    await expect(run(markCvEffect("missing", "isPrimary"))).rejects.toThrow("missing");
    expect((await run(requireMarkedCvEffect("isPrimary"))).id).toBe("general");
    await run(markCvEffect("frontend", "isPrimary"));
    expect((await run(requireMarkedCvEffect("isPrimary"))).id).toBe("frontend");
    expect((await run(requireMarkedCvEffect("isWebsite"))).id).toBe("website");
  });

  it("drops a removed bullet from picks and cascades a deleted entry", async () => {
    const cv = await run(requireCvEffect("general"));
    const [pick] = cv.experience;
    const [gone] = pick?.bullets ?? [];
    const { profile: _profile, ...content } = await run(loadCvContentEffect());
    const entry = content.experience.find((item) => item.id === pick?.id);
    if (pick === undefined || gone === undefined || entry === undefined) {
      throw new Error("No picked bullet.");
    }
    sqlite.exec("update cvs set page_fills_build='build'");
    await run(
      saveEntryEffect(
        {
          id: entry.id,
          section: "experience",
          name: "Entry",
          note: "",
          title: entry.title,
          organization: entry.organization,
          location: "",
          from: entry.from,
          to: "",
          tech: [],
          bullets: Object.entries(entry.bullets ?? {})
            .filter(([id]) => id !== gone)
            .map(([id, text]) => ({ id, text })),
          links: [],
        },
        { create: false },
      ),
    );
    const changed = await run(requireCvEffect("general"));
    expect(changed.experience[0]?.bullets).toEqual(pick.bullets.filter((id) => id !== gone));
    expect(sqlite.prepare("select distinct page_fills_build as b from cvs").all()).toEqual([
      { b: "" },
    ]);

    await run(deleteEntryEffect(entry.id));
    const rest = await run(requireCvEffect("general"));
    expect(rest.experience).toEqual(changed.experience.slice(1));
  });

  it("fills only what a posting found again lacks", async () => {
    const found: FoundPosting = {
      source: "web",
      externalId: "1",
      url: "https://example.com",
      company: "Test",
      title: "Engineer",
      location: "Berlin",
      description: "",
      postedOn: "2026-02-01",
      workplace: "remote",
      salaryMin: 1,
      salaryMax: 2,
      salaryCurrency: "EUR",
      raw: "new",
    };
    sqlite.exec("update job_postings set title='Edited', posted_on='2026-01-01', raw='old'");
    await run(addPostingsEffect([found], "one"));
    expect((await run(listPostingsEffect()))[0]).toMatchObject({
      title: "Edited",
      company: "Test",
      location: "Berlin",
      postedOn: "2026-01-01",
      workplace: "remote",
      salaryMin: 1,
      salaryMax: 2,
      salaryCurrency: "EUR",
    });
    expect(sqlite.prepare("select raw from job_postings").get()?.raw).toBe("new");
  });

  it("decodes computed counts and dates", async () => {
    sqlite.exec(`update job_postings set collector_id='one';
      update cv_profile set updated_at=1; update cv_entries set updated_at=1;
      update projects set updated_at=1; update cvs set updated_at=1767225600000`);
    expect((await run(listCollectorsEffect()))[0]).toMatchObject({ postings: 1 });
    expect(await run(loadPublicSitemapUpdatedAtEffect())).toBe("2026-01-01T00:00:00.000Z");
  });
});
