import ts from 'typescript';

// Guard capabilities, not comments or spelling inside docs. Runtime cases exercise
// real callers so a disconnected implementation cannot pass by exporting a symbol.
export function sessionBoundaries(path, text) {
  const session = path.startsWith('src/application/sessions/');
  const display = ['src/application/browser.ts', 'tools/skeleton/studio/preview.mjs',
    'src/graphics/webgpu/host.ts'].includes(path);
  if (!session && !display) return [];
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const issues = [];
  function reject(node, rule) {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    issues.push(rule + ' ' + path + ':' + line);
  }
  function key(node) {
    if (ts.isPropertyAccessExpression(node)) return node.name.text;
    if (ts.isElementAccessExpression(node)) return node.argumentExpression.text;
    if (node.name && ts.isComputedPropertyName(node.name)) return node.name.expression.text;
    return node.name?.text;
  }
  let aliases = new Set();
  const owned = new Set(['pendingSkill', 'shakeT', 'shakeMag', 'cam', 'projectiles', 'strongholds',
    'jBuffered','lockTarget','lockT','hitstopT','comboHits','jump','dash']);
  const mutators = new Set(['push','pop','splice','sort','reverse','shift','unshift','fill','copyWithin','set']);
  function protectedView(node) {
    if (!node) return false;
    if (ts.isIdentifier(node)) return aliases.has(node.text);
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node))
      return owned.has(key(node)) || protectedView(node.expression);
    if (ts.isNonNullExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node))
      return protectedView(node.expression);
    return false;
  }
  function ownership(node) {
    if (ts.isVariableDeclaration(node)) {
      if (ts.isIdentifier(node.name) && protectedView(node.initializer)) aliases.add(node.name.text);
      if (ts.isObjectBindingPattern(node.name)) {
        for (const e of node.name.elements)
          if (owned.has((e.propertyName ?? e.name).text) || protectedView(node.initializer)) aliases.add(e.name.text);
      }
    }
    if (ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)) {
      if (protectedView(node.left)) return true;
      if (ts.isIdentifier(node.left) && protectedView(node.right)) aliases.add(node.left.text);
    }
    if ((ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) &&
        [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator))
      return protectedView(node.operand);
    if (ts.isDeleteExpression(node)) return protectedView(node.expression);
    if (ts.isCallExpression(node)) {
      const fn = node.expression;
      const name = ts.isIdentifier(fn) ? fn.text : key(fn);
      if (mutators.has(name) && protectedView(fn.expression)) return true;
      if (['assign','defineProperty','defineProperties','set','replaceField'].includes(name))
        return protectedView(node.arguments[0]);
    }
    return false;
  }
  let roots = new Set(['session', 'game', 'current']);
  const painters = new Set(['fillRect', 'drawImage', 'fillText', 'strokeRect', 'putImageData']);
  function whole(node) {
    if (!node) return false;
    if (ts.isIdentifier(node)) return roots.has(node.text);
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node))
      return whole(node.expression);
    return false;
  }
  function boundaries(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && whole(node.initializer))
      roots.add(node.name.text);
    if (ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)
        && ts.isIdentifier(node.left) && whole(node.right)) roots.add(node.left.text);
    if (ts.isSpreadAssignment(node) && whole(node.expression)) reject(node, 'SESSION_PORT');
    if (ts.isPropertyAssignment(node) && path.endsWith('/sessions/state.ts') && owned.has(key(node))) {
      const from = node.initializer.getText(source);
      if (!(key(node) === 'cam' && from === 'camera.position') &&
          !(key(node) === 'strongholds' && from === 'occupation.view')) reject(node, 'DOMAIN_OWNER');
    }
    if (!ts.isCallExpression(node)) return;
    const fn = node.expression;
    const name = ts.isIdentifier(fn) ? fn.text : key(fn);
    if (name === 'sessionPort') {
      const writes = node.arguments[1];
      if (!writes || !ts.isArrayLiteralExpression(writes) ||
          writes.elements.some(k => !ts.isStringLiteral(k) || owned.has(k.text))) reject(node, 'PORT_WRITE');
    }
    if (['defineProperty', 'set', 'replaceField'].includes(name) && whole(node.arguments[0])
        && owned.has(node.arguments[1]?.text)) reject(node, 'DOMAIN_OWNER');
    if (painters.has(name)) reject(node, 'SCENE_PAINT');
    if (/^(create\w+Painting|buildGpuScene|buildWorldSceneInput)$/.test(name) && node.arguments.some(whole))
      reject(node, 'SCENE_PORT');
    if (path.endsWith('/sessions/game.ts') && /^create[A-Z]/.test(name) && node.arguments.some(whole))
      reject(node, 'SESSION_PORT');
    if (name === 'assign' && whole(node.arguments[0]) && node.arguments.slice(1).some(a =>
        ts.isObjectLiteralExpression(a) && a.properties.some(prop => owned.has(key(prop)))))
      reject(node, 'DOMAIN_OWNER');
  }
  if (session && path.endsWith('Painting.ts')) reject(source, 'SCENE_PAINT');
  function inspect(node) {
    const outerAliases = aliases, outerRoots = roots;
    if (ts.isFunctionLike(node) || ts.isBlock(node)) {
      aliases = new Set(aliases);
      roots = new Set(roots);
      if (ts.isFunctionLike(node)) {
        for (const param of node.parameters) {
          if (ts.isIdentifier(param.name)) aliases.delete(param.name.text);
        }
      }
    }
    if (session || path === 'src/application/browser.ts') boundaries(node);
    if (session && ownership(node)) reject(node, 'DOMAIN_OWNER');
    if (session && ts.isImportDeclaration(node) && node.moduleSpecifier.text?.includes('random-streams/')
        && !path.endsWith('/session.ts')) reject(node, 'SESSION_SEED');
    if (session && ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)
        && ['side', 'rng'].includes(key(node.left))) reject(node, 'SESSION_OWNER');
    if (session && ts.isCallExpression(node) && key(node.expression) === 'writeSlot'
        && !path.endsWith('/saveSlots.ts')) reject(node, 'SAVE_OWNER');
    if (display && ['forceCanvas', 'fallbackCanvas', 'onFallback', 'enterFallback'].includes(key(node)))
      reject(node, 'WEBGPU_ONLY');
    if (display && ts.isBinaryExpression(node) && ts.isAssignmentOperator(node.operatorToken.kind)
        && key(node.left) === 'renderer' && node.right.text === 'canvas') reject(node, 'WEBGPU_ONLY');
    if (display && ts.isCallExpression(node) && key(node.expression) === 'get'
        && node.arguments[0]?.text === 'renderer') reject(node, 'WEBGPU_ONLY');
    ts.forEachChild(node, inspect);
    aliases = outerAliases;
    roots = outerRoots;
  }
  inspect(source);
  return issues;
}
