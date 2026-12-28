import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const runs = process.argv.slice(2).map(path => JSON.parse(readFileSync(path)))
assert.ok(runs.length)
console.log('| Case | Blood | npm | Rust nix |')
console.log('|---|---:|---:|---:|')
for (const [index,row] of runs[0].cases.entries()) {
  const times = ['blood','npm','rust'].map(lang => {
    if (lang==='rust' && row.name==='description') return '—'
    const values = runs.flatMap(run => {
      const item = run.cases[index]
      assert.equal(item.name,row.name)
      assert.equal(item[lang].length,33)
      return item[lang].map(({ns,n,sum}) => {
        assert.equal(n,row.blood[0].n)
        assert.equal(sum,row.blood[0].sum)
        return ns/n
      })
    }).sort((a,b)=>a-b)
    const mid = Math.floor(values.length/2)
    return ((values[mid]+values[values.length-1-mid])/2).toFixed(2)
  })
  console.log('| '+[row.name,...times].join(' | ')+' |')
}
