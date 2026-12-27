import { parseSync } from "vite";

// Just enough of a syntax tree to find operations in the source.

interface Node {
  readonly type: string;
  readonly [key: string]: unknown;
}

function isNode(value: unknown): value is Node {
  return (
    typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
  );
}

/** The nodes right below a node, in source order. */
function childrenOf(node: Node): Node[] {
  return Object.values(node).flatMap((value) =>
    Array.isArray(value) ? value.filter((item) => isNode(item)) : isNode(value) ? [value] : [],
  );
}

/**
 * Visits a node and everything below it, with the nodes above each one, outermost first.
 * That list is only right during the visit: the walk goes on with the same one.
 */
function walk(
  node: Node,
  visit: (node: Node, above: readonly Node[]) => void,
  above: Node[] = [],
): void {
  visit(node, above);
  above.push(node);

  for (const child of childrenOf(node)) {
    walk(child, visit, above);
  }

  above.pop();
}

function parse(path: string, source: string): Node {
  const { program, errors } = parseSync(path, source);
  const [error] = errors;

  if (error !== undefined) {
    throw new Error(`${path}: ${error.message}`);
  }

  if (!isNode(program)) {
    throw new Error(`${path}: no program.`);
  }

  return program;
}

/** The name of an identifier or of a member access, e.g. "fetch" for `window.fetch`. */
function nameOf(node: unknown): string | undefined {
  if (!isNode(node)) {
    return undefined;
  }

  if (node.type === "Identifier" && typeof node["name"] === "string") {
    return node["name"];
  }

  return node.type === "MemberExpression" ? nameOf(node["property"]) : undefined;
}

export { childrenOf, isNode, nameOf, parse, walk };
export type { Node };
