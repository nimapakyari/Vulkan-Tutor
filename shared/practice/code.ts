import { parse, type Expression } from "acorn";

type Value = string | number | boolean | null;
const maxText = 500;
const explanation = "Try a const or let declaration, arithmetic, or console.log(...).";

function evaluate(expression: Expression, variables: Map<string, Value>, depth = 0): Value {
  if (depth > 40) throw new Error("Simplify the expression and try again.");
  switch (expression.type) {
    case "Literal": {
      const { value } = expression;
      if (value === null || typeof value === "number" || typeof value === "boolean") return value;
      if (typeof value === "string" && value.length <= maxText) return value;
      break;
    }
    case "Identifier": {
      const value = variables.get(expression.name);
      if (value === undefined) throw new Error(`${expression.name} hasn’t been defined yet.`);
      return value;
    }
    case "UnaryExpression": {
      const value = evaluate(expression.argument, variables, depth + 1);
      if (expression.operator === "+") return Number(value);
      if (expression.operator === "-") return -Number(value);
      if (expression.operator === "!") return !value;
      break;
    }
    case "BinaryExpression": {
      if (expression.left.type === "PrivateIdentifier") break;
      const left = evaluate(expression.left, variables, depth + 1);
      const right = evaluate(expression.right, variables, depth + 1);
      if (expression.operator === "===") return left === right;
      if (expression.operator === "!==") return left !== right;
      if (expression.operator === "+" && (typeof left === "string" || typeof right === "string")) {
        const joined = String(left) + String(right);
        if (joined.length > maxText) throw new Error("Keep each string within 500 characters.");
        return joined;
      }
      const a = Number(left);
      const b = Number(right);
      if (expression.operator === "+") return a + b;
      if (expression.operator === "-") return a - b;
      if (expression.operator === "*") return a * b;
      if (expression.operator === "/") return a / b;
      if (expression.operator === "%") return a % b;
      if (expression.operator === "**") return a ** b;
      break;
    }
  }
  throw new Error(explanation);
}

export function run(source: string): { output: string[]; error: string | null } {
  const output: string[] = [];
  if (typeof source !== "string" || source.length > 4000) {
    return { output, error: "Keep the code within 4,000 characters." };
  }
  try {
    const variables = new Map<string, Value>();
    const program = parse(source, { ecmaVersion: 2022 });
    if (program.body.length > 30) throw new Error("Keep the example within 30 statements.");
    for (const statement of program.body) {
      if (statement.type === "EmptyStatement") continue;
      if (statement.type === "VariableDeclaration" && (statement.kind === "let" || statement.kind === "const")) {
        for (const { id, init } of statement.declarations) {
          if (id.type !== "Identifier" || !init) throw new Error(explanation);
          variables.set(id.name, evaluate(init, variables));
        }
        continue;
      }
      if (statement.type !== "ExpressionStatement" || statement.expression.type !== "CallExpression") {
        throw new Error(explanation);
      }
      const { callee, arguments: args, optional } = statement.expression;
      if (optional || callee.type !== "MemberExpression" || callee.computed || callee.optional ||
          callee.object.type !== "Identifier" || callee.object.name !== "console" || variables.has("console") ||
          callee.property.type !== "Identifier" || callee.property.name !== "log" || args.length > 8) {
        throw new Error(explanation);
      }
      const line = args.map((argument) => {
        if (argument.type === "SpreadElement") throw new Error(explanation);
        return String(evaluate(argument, variables));
      }).join(" ");
      if (line.length > 1000) throw new Error("Keep each line of output within 1,000 characters.");
      output.push(line);
    }
    return { output, error: null };
  } catch (error) {
    return { output, error: error instanceof Error ? error.message : explanation };
  }
}
