# Design

## Context

The TypeScript oxlint configuration extends the Effect preset and excludes generated routes. The stack adds two JS rules and an assertion ban. The sole handwritten non-const cast is in seo.tsx.

## Goals / Non-Goals

Preserve current lint categories, test exceptions, staged hooks and generated-file exclusions. No edits to generated code.

## Decisions

Copy the skill lint directory with its relative JS plugin path. Use the root .oxlintrc.json for the required extends entry and compose it with the existing TypeScript preset through a single effective config. Resolve the JSON config using oxlint's supported config loader and explicitly select the composed config in CLI and hooks if discovery differs. Replacing the TypeScript preset wholesale would lose Effect diagnostics.

Use contextual typing for the readonly SEO data. Narrow or split the draft exceptions by rule with a reason for each. Check the effective config against app, infra and test files because category settings alone cannot prove plugin activation.

## Risks / Trade-offs

- Conflicting config discovery → compare printed rules in the root command and staged hook and run failing fixtures for each missing rule.

## Migration Plan

Independent. Land config, plugin and source cleanups together. Revert together if the actual installed lint engine cannot load the plugin.
