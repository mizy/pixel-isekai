import ts from 'typescript';

const exported = (n) => n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const emitter = /^(?:fire|emit|publish|dispatchEvent)(?:[A-Z].*)?$/;
const mutator = /^(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin|set|add|delete|clear)$/;
const mutable =
  /^(?:Map|Set|WeakMap|WeakSet|Array|ArrayBuffer|SharedArrayBuffer|(?:Uint|Int|Float)\d+(?:Clamped)?Array)$/;
const root = (n) => {
  while (
    n &&
    (ts.isPropertyAccessExpression(n) ||
      ts.isElementAccessExpression(n) ||
      ts.isNonNullExpression(n) ||
      ts.isParenthesizedExpression(n) ||
      ts.isAsExpression(n))
  )
    n = n.expression;
  return n && ts.isIdentifier(n) ? n.text : '';
};
function method(n) {
  if (ts.isPropertyAccessExpression(n)) return n.name.text;
  if (ts.isElementAccessExpression(n)) return n.argumentExpression?.text;
}
// A spell named fire, a fire damage scalar and a subscription source are data,
// not callable publishers. A function-valued field still fails this check.
function publishes(n) {
  if (!emitter.test(n.name?.text)) return false;
  if (ts.isPropertySignature(n) && n.type) {
    if (
      [ts.SyntaxKind.NumberKeyword, ts.SyntaxKind.BooleanKeyword, ts.SyntaxKind.StringKeyword].includes(
        n.type.kind,
      )
    )
      return false;
  }
  if (ts.isPropertyAssignment(n)) {
    const v = n.initializer;
    if (
      ts.isSatisfiesExpression(v) &&
      [ts.SyntaxKind.NumberKeyword, ts.SyntaxKind.BooleanKeyword, ts.SyntaxKind.StringKeyword].includes(
        v.type.kind,
      )
    )
      return false;
    if (ts.isLiteralExpression(v) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(v.kind))
      return false;
  }
  return true;
}
function publicShape(n, report) {
  if (!n) return;
  if (
    ts.isPropertyAssignment(n) ||
    ts.isShorthandPropertyAssignment(n) ||
    ts.isMethodDeclaration(n) ||
    ts.isMethodSignature(n) ||
    ts.isPropertySignature(n)
  ) {
    if (publishes(n)) report('EMITTER', n);
  }
  if (ts.isTypeReferenceNode(n) && mutable.test(n.typeName.getText())) report('WRITABLE', n);
  if (ts.isArrayTypeNode(n) && !ts.isTypeOperatorNode(n.parent)) report('WRITABLE', n);
  ts.forEachChild(n, (child) => publicShape(child, report));
}

// Structural checks supplement type checking and lifecycle contract tests.
export function checkProtocol(sf, own, external, report) {
  const foreign = new Set();
  const importedTypes = new Set();
  const names = (binding) => {
    if (ts.isIdentifier(binding)) foreign.add(binding.text);
    else for (const e of binding.elements) if (e.name) names(e.name);
  };
  for (const n of external) {
    const clause = n.importClause;
    if (clause?.name) names(clause.name);
    const b = clause?.namedBindings;
    if (b?.name) names(b.name);
    for (const e of b?.elements ?? []) {
      names(e.name);
      importedTypes.add(e.name.text);
    }
    if (ts.isImportEqualsDeclaration(n)) names(n.name);
    if (ts.isCallExpression(n)) {
      const parent = ts.isAwaitExpression(n.parent) ? n.parent.parent : n.parent;
      if (ts.isVariableDeclaration(parent)) names(parent.name);
    }
  }
  const imports = new Set(foreign);
  function walk(n) {
    // Track lexical scope. A loop variable or a new callback parameter can
    // shadow a name bound to foreign state in another function.
    if (ts.isFunctionDeclaration(n) && exported(n) && emitter.test(n.name?.text)) report('EMITTER', n);
    if (ts.isBlock(n) || ts.isForStatement(n) || ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
      const previous = new Set(foreign);
      for (const param of n.parameters ?? [])
        if (ts.isIdentifier(param.name)) foreign.delete(param.name.text);
      ts.forEachChild(n, walk);
      foreign.clear();
      for (const name of previous) foreign.add(name);
      return;
    }
    if (ts.isClassDeclaration(n) || ts.isClassExpression(n)) {
      const ctor = n.members.find(ts.isConstructorDeclaration);
      const singleton =
        own === 'application' &&
        !exported(n) &&
        !n.heritageClauses &&
        ctor?.modifiers?.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword) &&
        n.members.some(
          (m) =>
            ts.isPropertyDeclaration(m) &&
            m.modifiers?.some((x) => x.kind === ts.SyntaxKind.StaticKeyword) &&
            m.modifiers?.some((x) => x.kind === ts.SyntaxKind.ReadonlyKeyword) &&
            m.initializer &&
            ts.isNewExpression(m.initializer) &&
            m.initializer.expression.getText() === n.name?.text,
        );
      if (!singleton) report('CLASS', n);
    }
    if (!own) return ts.forEachChild(n, walk);
    if (ts.isVariableStatement(n) && ts.isSourceFile(n.parent)) {
      if (!(n.declarationList.flags & ts.NodeFlags.Const)) report('GLOBAL', n);
      for (const d of n.declarationList.declarations) {
        const v = d.initializer;
        if (
          v &&
          ((ts.isNewExpression(v) && mutable.test(v.expression.getText())) ||
            (ts.isCallExpression(v) &&
              /^(createEventBus|createEmitter|createEvents)$/.test(v.expression.getText())))
        )
          report('GLOBAL', d);
        if (
          exported(n) &&
          (emitter.test(d.name.getText()) || (v && ts.isIdentifier(v) && emitter.test(v.text)))
        )
          report('EMITTER', d);
        if (v && (ts.isObjectLiteralExpression(v) || ts.isArrayLiteralExpression(v)))
          report('GLOBAL', d, 'use a factory or immutable definition');
        if (exported(n) && v && ts.isObjectLiteralExpression(v)) publicShape(v, report);
      }
    }
    if (
      ts.isParameter(n) &&
      n.type &&
      ts.isTypeReferenceNode(n.type) &&
      importedTypes.has(n.type.typeName.getText())
    )
      names(n.name);
    if (ts.isVariableDeclaration(n)) {
      if (n.initializer && foreign.has(root(n.initializer))) names(n.name);
      else if (ts.isIdentifier(n.name) && !imports.has(n.name.text)) foreign.delete(n.name.text);
    }
    if (ts.isExportSpecifier(n) && (emitter.test(n.name.text) || emitter.test(n.propertyName?.text)))
      report('EMITTER', n);
    if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        if (
          publishes(p) ||
          (ts.isPropertyAssignment(p) && ts.isIdentifier(p.initializer) && emitter.test(p.initializer.text))
        )
          report('EMITTER', p);
      }
    }
    if (exported(n) && (ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n))) {
      publicShape(n, report);
      if (/Event$/.test(n.name.text)) {
        function checkFields(t) {
          if (ts.isTypeLiteralNode(t) || ts.isInterfaceDeclaration(t)) {
            const parent = t.parent;
            const wrapped = ts.isTypeReferenceNode(parent) && parent.typeName.getText() === 'Readonly';
            if (
              !wrapped &&
              t.members.some((m) => !m.modifiers?.some((x) => x.kind === ts.SyntaxKind.ReadonlyKeyword))
            )
              report('PAYLOAD', t);
          }
          ts.forEachChild(t, checkFields);
        }
        checkFields(n);
      }
    }
    const write =
      ts.isBinaryExpression(n) && ts.isAssignmentOperator(n.operatorToken.kind)
        ? n.left
        : ts.isDeleteExpression(n)
          ? n.expression
          : (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) &&
              [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(n.operator)
            ? n.operand
            : null;
    if (write && foreign.has(root(write)) && (!ts.isIdentifier(write) || imports.has(write.text)))
      report('FOREIGN_WRITE', n);
    if (ts.isCallExpression(n) && foreign.has(root(n.expression))) {
      if (mutator.test(method(n.expression))) report('FOREIGN_WRITE', n);
      if (emitter.test(method(n.expression))) report('EMITTER', n);
    }
    if (
      ts.isCallExpression(n) &&
      ['Object.assign', 'Reflect.set'].includes(n.expression.getText()) &&
      foreign.has(root(n.arguments[0]))
    )
      report('FOREIGN_WRITE', n);
    ts.forEachChild(n, walk);
  }
  walk(sf);
}
