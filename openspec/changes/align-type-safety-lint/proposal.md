# Proposal

## Why

The current type-aware lint configuration omits the stack plugin and permits some assertions. One suppression names two rules.

## What Changes

- Install the default-stack lint rules without dropping Effect presets or existing protections.
- Remove the remaining handwritten assertion and split the draft suppression into individually justified exceptions where required.

## Capabilities

### New Capabilities

None. This change affects development tooling only.

### Modified Capabilities

None.

## Impact

Root oxlint configuration, lint plugin, seo.tsx and lib/admin/draft.ts. Tooling only.
