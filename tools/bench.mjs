import assert from 'node:assert/strict'
import {execFileSync, spawnSync} from 'node:child_process'
import {mkdtempSync, cpSync, writeFileSync, rmSync, readFileSync, mkdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {tmpdir, cpus, release} from 'node:os'
import {pathToFileURL} from 'node:url'
const pkg = resolve(process.argv[2])
const meta = JSON.parse(readFileSync(join(pkg,'package.json')))
assert.equal(meta.name,'human-signals')
assert.equal(meta.version,'8.0.1')
const {signalsByName: byName, signalsByNumber: byNumber} = await import(pathToFileURL(join(pkg,'build/src/main.js')))
const cases = ['name','number','normalized','unknown name','unknown number','description','number_of','name_of']
const nums = [15,2,9,1,11,13,6,3]
const keys = ['SIGTERM','SIGINT','SIGKILL','SIGHUP','SIGSEGV','SIGPIPE','SIGABRT','SIGQUIT']
const messy = [' term ','int','KILL',' hup','sIgSeGv','Pipe',' abrt','quit ']
const bad = ['SIGBAD','SIGXYZ','SIGUNKN','SIGZZ','SIGOTHER','SIGTEST','SIGNOPE','SIGNA']
const invalid = [0,65,90,127,128,137,255,999]
const n = 262144
const total = values => values.reduce((a,b)=>a+b,0)*n/8
const expected = [total(nums),total(keys.map(x=>x.length)),total(nums),n,n,total(nums.map(x=>Buffer.byteLength(byNumber[x].description)))]

expected.push(expected[0], expected[1])

function batch(id) {
  let sum = 0
  const t = process.hrtime.bigint()
  for(let i=0;i<n;i++) {
    const k = i%8
    if(id===0) sum += byName[keys[k]].number
    else if(id===1) sum += byNumber[nums[k]].name.length
    else if(id===2) {
      const key = messy[k].trim().toUpperCase()
      sum += byName[key.startsWith('SIG')?key:'SIG'+key].number
    } else if(id===3) sum += byName[bad[k]]===undefined
    else if(id===4) sum += byNumber[invalid[k]]===undefined
    else sum += byNumber[nums[k]].description.length
  }
  return [Number(process.hrtime.bigint()-t),sum]
}
if (process.argv[3] === 'worker') {
  for(let id=0;id<6;id++) for(let j=0;j<17;j++) {
    const [ns,sum] = batch(id)
    if(j>=6) console.error(id,n,ns,sum)
  }
} else {
  const dir = mkdtempSync(join(tmpdir(),'signals-bench-'))
  const cwd = join(dir,'workspace')
  const version = cmd => execFileSync(cmd,['--version'],{encoding:'utf8'}).trim()
  const data = {cpu:cpus()[0]?.model,arch:process.arch,kernel:release(),node:process.version,
    blood:version('blood'),rust:version('rustc'),npm:meta.version,crate:'nix 0.31.4',
    cases:cases.map(name => ({name}))}
  try {
    mkdirSync(join(cwd,'probe'),{recursive:true})
    for (const p of ['src','package.blood']) cpSync(new URL('../'+p,import.meta.url),join(cwd,'lib',p),{recursive:true})
    writeFileSync(join(cwd,'workspace.blood'),'Workspace { members: ["lib","probe"] }')
    writeFileSync(join(cwd,'probe/package.blood'),'Package { name: "probe", src: ".", deps: [Dep { name: "human_signals" }] }')
    cpSync(new URL('./bench.blood.in',import.meta.url),join(cwd,'probe/main.blood'))
    const blood = join(dir,'bench')
    execFileSync('blood',['build','probe.main','--release','-o',blood],{cwd,env:{...process.env,BLOOD_DB:join(dir,'db')}})
    const rust = join(dir,'rust')
    for (const p of ['Cargo.toml','Cargo.lock','src']) cpSync(new URL('./bench-rust/'+p,import.meta.url),join(rust,p),{recursive:true})
    execFileSync('cargo',['build','--release','--locked','--target-dir',join(dir,'target')],{cwd:rust})
    const commands = {blood:[blood],npm:[process.execPath,process.argv[1],pkg,'worker'],rust:[join(dir,'target/release/signals-bench')]}
    const names = Object.keys(commands)
    for (let round=0; round<3; round++) for (let i=0; i<3; i++) {
      const name = names[(i+round)%3]
      const [cmd,...args] = commands[name]
      const r = spawnSync(cmd,args,{encoding:'utf8'})
      assert.equal(r.status,0,r.stderr)
      for (const line of r.stderr.trim().split('\n')) {
        const [id,n,ns,sum] = line.split(' ').map(Number)
        assert.equal(sum,expected[id],name+' '+line)
        assert.equal(n,262144)
        assert.ok(ns>0)
        ;(data.cases[id][name] ??= []).push({round,n,ns,sum})
      }
    }
    // These narrower APIs compute the same two results. Reuse the same competitor samples.
    for (const id of [6,7]) for (const side of ['npm','rust']) {
      data.cases[id][side] = data.cases[id-6][side]
    }
    for (const [id,row] of data.cases.entries()) {
      console.error(row.name,...names.map(name => {
        if (id===5 && name==='rust') return '-'
        const samples = row[name]
        assert.equal(samples.length,33)
        return samples.map(x=>x.ns/x.n).sort((a,b)=>a-b)[16].toFixed(2)
      }))
    }
    console.log(JSON.stringify(data,null,2))
  } finally { rmSync(dir,{recursive:true,force:true}) }
}
