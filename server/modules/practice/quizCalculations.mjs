import { compileExpression } from "./sceneExpressions.mjs";
import { evaluateExpression } from "../../../shared/practice/composedMath.mjs";

const nonArithmetic = new Set(["if", "&&", "||", "!", "<", "<=", ">", ">=", "===", "!=="]);

function evaluateCalculation(expression, values, used) {
  if (!Array.isArray(expression)) return expression;
  const [operation, ...operands] = expression;
  if (nonArithmetic.has(operation)) throw new Error("Use arithmetic and math functions for the answer.");
  if (operation === "read") used.add(operands[0]);
  const resolved = operation === "read" ? operands : operands.map(operand => evaluateCalculation(operand, values, used));
  const result = evaluateExpression([operation, ...resolved], values);
  if (!Number.isFinite(result)) throw new Error("Every calculation step must give a finite value.");
  return result;
}

function roundDecimal(number, places) {
  if (places === undefined || number === 0) return number;
  // Shift through decimal notation to avoid multiplication turning 1.005 into 100.49999999999999.
  const [mantissa, exponent = "0"] = Math.abs(number).toString().split("e");
  const scaled = Number(mantissa + "e" + (Number(exponent) + places));
  if (scaled >= Number.MAX_SAFE_INTEGER) return number;
  const whole = Math.floor(scaled);
  const roundoff = Math.min(1e-8, Number.EPSILON * scaled * 4);
  const rounded = scaled - whole >= .5 - roundoff ? whole + 1 : whole;
  return Math.sign(number) * Number(rounded + "e-" + places);
}

export function resolveQuizCalculations(questions) {
  return questions.map((question, index) => {
    if (question.type !== "numeric") return question;
    const { calculation, ...data } = question;
    try {
      const { inputs, expression, decimals } = calculation;
      const names = new Set(inputs.map(([name]) => name));
      // Unlike scene readings, the quiz key is calculated just once on the server.
      const formula = compileExpression(expression, names, { maxNodes: 64, maxDepth: 14 });
      const used = new Set();
      const result = evaluateCalculation(formula, Object.fromEntries(inputs), used);
      if (used.size !== names.size) throw new Error("Use every named input from the question.");
      const answer = roundDecimal(result, decimals);
      return { ...data, answer: answer === 0 ? 0 : answer, decimals };
    } catch (error) {
      throw new Error(`Question ${index + 1} has an invalid calculation. ${error.message}`, { cause: error });
    }
  });
}
