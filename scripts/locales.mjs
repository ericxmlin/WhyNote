// Extract English message ids, including lookups through arrays and field metadata.
// Imported samples and learner-entered text never pass through this generator.
import ts from 'typescript'
import { readFile, readdir, writeFile } from 'node:fs/promises'
const messages = new Set()
const files = (await readdir('src', { recursive: true })).sort()
for (const file of files) {
  if (!/\.tsx?$/.test(file) || /samples|locales|services[\\/](image|cloud)/.test(file)) continue
  const ast = ts.createSourceFile(file, await readFile('src/' + file, 'utf8'), ts.ScriptTarget.Latest, true)
  function visit(n) {
    if (ts.isStringLiteralLike(n)) {
      const parent = n.parent
      const direct =
        ts.isCallExpression(parent) && ['t', "translate('en')"].includes(parent.expression.getText(ast))
      const possiblyDisplayed =
        ts.isPropertyAssignment(parent) ||
        ts.isArrayLiteralExpression(parent) ||
        ts.isVariableDeclaration(parent) ||
        ts.isConditionalExpression(parent) ||
        ts.isBinaryExpression(parent) ||
        ts.isCallExpression(parent)
      if (
        direct ||
        (possiblyDisplayed &&
          /[A-Z]/.test(n.text) &&
          /\b[A-Z][a-z]+|\b[A-Z]{2,}\b/.test(n.text) &&
          !/^([./#]|data:|http|[A-Z]+$)/.test(n.text))
      )
        messages.add(n.text)
    }
    ts.forEachChild(n, visit)
  }
  visit(ast)
}
const old = JSON.parse(await readFile('src/locales/en-US.json', 'utf8'))
const strings = Object.fromEntries([...messages].sort().map((s) => [s, Object.hasOwn(old, s) ? old[s] : s]))
await writeFile('src/locales/en-US.json', JSON.stringify(strings, null, 2) + '\n')
console.log(messages.size, 'English messages')
