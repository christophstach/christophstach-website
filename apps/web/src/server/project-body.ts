import "server-only";
import { Effect, Schema } from "effect";
import type { ProjectRecord } from "../data/projects";
import { type BadRequestError } from "./effect";
import {
  decodeBodyEffect,
  requireSlugEffect,
  stringListSchema,
  textSchema,
  trimmedSchema,
} from "./input";

const NOT_PROJECT = "Not a project.";

const ProjectBodySchema = Schema.Struct({
  // A tab opened before names existed sends none: it falls back to the title.
  name: Schema.optionalKey(textSchema(NOT_PROJECT)),
  note: Schema.optionalKey(trimmedSchema(NOT_PROJECT)),
  title: textSchema(NOT_PROJECT),
  description: trimmedSchema(NOT_PROJECT),
  tech: stringListSchema(NOT_PROJECT),
  url: trimmedSchema(NOT_PROJECT),
}).annotate({ message: NOT_PROJECT });

/** Checks the shape of a project sent by the admin; the route's id wins. */
function parseProjectBodyEffect(
  id: string,
  body: unknown,
): Effect.Effect<ProjectRecord, BadRequestError> {
  return Effect.gen(function* () {
    yield* requireSlugEffect(id);

    const project = yield* decodeBodyEffect(ProjectBodySchema, body ?? {});

    return {
      id,
      name: project.name ?? project.title,
      note: project.note ?? "",
      title: project.title,
      description: project.description,
      tech: project.tech,
      url: project.url,
    };
  });
}

export { ProjectBodySchema, parseProjectBodyEffect };
