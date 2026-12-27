# Design

## Context

The current D1 driver uses snake_case mapping and a Better Auth schema map. The generator separates snapshots from SQL because Alchemy consumes only migrations. Tests currently load 0000 and 0002 selectively.

## Goals / Non-Goals

Preserve data, domain checks, batch atomicity and applied SQL byte-for-byte. Avoid coupling dependency upgrades to a schema redesign.

## Decisions

Select compatible stable or numbered RC versions of both v1 packages, verifying the adapter and Effect v4 peer graph before changing the lockfile. Use drizzle-orm/effect-schema for row derivation and explicit domain schemas for nested arrays, layouts, contacts, boards, scores and sent copies. Reject malformed data through typed repository errors without logging raw values. Type-only column annotations cannot enforce nested constraints.

Retain Drizzle queries and batch writes. Convert hardcoded identifiers and conditional selects to builder expressions or schema references. Decode computed projections via mapWith or Effect. Rehearse snapshot conversion on disposable copies and compare generated schema with a migrated database. Keep existing SQL names, order and history stable. A dependency-only upgrade should generate no destructive SQL.

## Risks / Trade-offs

- Kit metadata changes can suggest a fresh baseline → verify an empty diff or review additive corrections separately. Existing invalid rows → inventory counts without values and repair through an explicit forward migration before strict reads.

## Migration Plan

Prefer after lint and before extraction. Replay full migrations and upgrade populated fixtures, then stage first. Apply additive changes before new code. Defer removals to later releases and record a D1 Time Travel restore point before destructive production changes. Roll back the application against the compatible schema.
