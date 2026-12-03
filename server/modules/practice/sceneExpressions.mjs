import { parse } from "acorn";

const binary = new Set(["+", "-", "*", "/", "%", "**", "<", "<=", ">", ">=", "===", "!==", "==", "!=", "&&", "||"]);
const arity = new Map([
  ["abs", 1], ["round", 1], ["floor", 1], ["ceil", 1], ["sqrt", 1], ["sin", 1], ["cos", 1],
  ["min", 2], ["max", 2], ["hypot", 2], ["atan2", 2], ["clamp", 3], ["mix", 3],
]);

// Compile just one expression to data. Nothing from this AST is executed as JavaScript.
export function compileExpression(source, names, { maxNodes = 36, maxDepth = 10 } = {}) {
  if (typeof source === "number") return source;
  const program = parse(source, { ecmaVersion: 2022 });
  if (program.body.length !== 1 || program.body[0].type !== "ExpressionStatement") {
    throw new Error("Write one expression such as speed * time.");
  }
  let remaining = maxNodes;
  return compile(program.body[0].expression, 0);

  function compile(node, depth) {
    if (--remaining < 0 || depth > maxDepth) throw new Error("Use a shorter arithmetic expression.");
    const child = expression => compile(expression, depth + 1);
    switch (node.type) {
      case "Literal":
        if (typeof node.value === "number" && Number.isFinite(node.value) && Math.abs(node.value) <= 1e6) return node.value;
        if (typeof node.value === "boolean") return Number(node.value);
        break;
      case "Identifier":
        if (node.name === "pi") return Math.PI;
        if (names.has(node.name)) return ["read", node.name];
        throw new Error("Unknown scene value: " + node.name + ".");
      case "UnaryExpression":
        if (node.operator === "+") return child(node.argument);
        if (node.operator === "-" || node.operator === "!") return [node.operator === "-" ? "neg" : "!", child(node.argument)];
        break;
      case "BinaryExpression":
      case "LogicalExpression":
        if (binary.has(node.operator)) {
          // Scene operands are numeric. Both spellings use the same strict comparison.
          const op = node.operator === "==" ? "===" : node.operator === "!=" ? "!==" : node.operator;
          return [op, child(node.left), child(node.right)];
        }
        break;
      case "ConditionalExpression":
        return ["if", child(node.test), child(node.consequent), child(node.alternate)];
      case "CallExpression":
        if (!node.optional && node.callee.type === "Identifier" && arity.get(node.callee.name) === node.arguments.length) {
          return [node.callee.name, ...node.arguments.map(child)];
        }
        break;
    }
    throw new Error("Use numeric state, arithmetic, comparisons, a conditional or a listed math function.");
  }
}
