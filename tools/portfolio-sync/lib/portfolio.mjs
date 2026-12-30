// Reads the case studies straight from src/data/work.ts, so there is one source of truth.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export async function readCaseStudies(root) {
  const ts = createRequire(join(root, 'package.json'))('typescript')
  const source = ts.createSourceFile('work.ts', await readFile(join(root, 'src/data/work.ts'), 'utf8'), ts.ScriptTarget.Latest, true)
  const images = {}
  let studies
  const value = (node) => {
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return value(node.expression)
    if (ts.isStringLiteralLike(node)) return node.text
    if (ts.isIdentifier(node)) return images[node.text]
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(value)
    if (ts.isObjectLiteralExpression(node))
      return Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).map((p) => [p.name.text, value(p.initializer)]))
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true
    return undefined
  }
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && statement.importClause?.name)
      images[statement.importClause.name.text] = statement.moduleSpecifier.text.replace(/^@\//, 'src/')
    if (ts.isVariableStatement(statement))
      for (const d of statement.declarationList.declarations)
        if (d.name.getText(source) === 'workCaseStudies') studies = value(d.initializer)
  }
  if (!studies) throw new Error('workCaseStudies not found in src/data/work.ts')
  return studies
}
