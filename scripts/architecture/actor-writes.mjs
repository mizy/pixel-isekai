import ts from 'typescript';
import { resolve, relative } from 'node:path';

// The syntax guard cannot identify a Monster reached through a session array,
// a loop or a callback. Resolve its declaration, regardless of the local name.
export function actorWrites(root, program) {
  const checker = program.getTypeChecker();
  const issues = [];
  const local = file => relative(root, file.fileName).replaceAll('\\', '/');
  function owner(type) {
    if (type.isUnionOrIntersection()) return type.types.map(owner).find(Boolean);
    const symbol = type.getSymbol();
    if (!symbol?.declarations?.some(d => local(d.getSourceFile()).startsWith('src/data/'))) return;
    if (symbol.name === 'Monster' || symbol.name === 'Npc') return 'characters';
    if (symbol.name === 'Projectile') return 'combat';
  }
  for (const sf of program.getSourceFiles()) {
    const file = local(sf);
    if (!file.startsWith('src/') || sf.isDeclarationFile) continue;
    const domain = file.split('/')[1];
    function inspect(object) {
      const source = owner(checker.getTypeAtLocation(object));
      if (!source || source === domain) return;
      const line = sf.getLineAndCharacterOfPosition(object.getStart(sf)).line + 1;
      issues.push('ACTOR_WRITE ' + file + ':' + line + ' use ' + source + ' commands');
    }
    function visit(node) {
      let target;
      if (ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)) target = node.left;
      if (ts.isDeleteExpression(node)) target = node.expression;
      if ((ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) &&
          [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) target = node.operand;
      if (target && (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)))
        inspect(target.expression);
      if (ts.isCallExpression(node) && node.arguments.length &&
          /^(Object\.(assign|defineProperty|defineProperties)|Reflect\.(set|deleteProperty)|.*\.moveWithCollision)$/.test(node.expression.getText(sf)))
        inspect(node.arguments[0]);
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }
  return issues;
}

export function checkActorWrites(root) {
  const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw Error(String(config.error.messageText));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  return actorWrites(root, ts.createProgram(parsed.fileNames, parsed.options));
}
