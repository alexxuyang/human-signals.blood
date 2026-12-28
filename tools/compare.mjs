// Run the actual npm lookup code against host constants and two other OS fixtures.
import assert from 'node:assert/strict'
import { constants, tmpdir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = resolve(process.argv[2] ?? 'node_modules/human-signals')
const pkg = JSON.parse(readFileSync(join(dir,'package.json')))
assert.equal(pkg.name,'human-signals')
assert.equal(pkg.version,'8.0.1')
const profiles = {
  Windows: 'HUP INT QUIT ILL - - - FPE KILL - SEGV - - - TERM - - - - - BREAK ABRT - - - - - WINCH',
  Linux: 'HUP INT QUIT ILL TRAP ABRT BUS FPE KILL USR1 SEGV USR2 PIPE ALRM TERM STKFLT CHLD CONT STOP TSTP TTIN TTOU URG XCPU XFSZ VTALRM PROF WINCH IO PWR SYS',
  MacOs: 'HUP INT QUIT ILL TRAP ABRT - FPE KILL BUS SEGV SYS PIPE ALRM TERM URG STOP TSTP CONT CHLD TTIN TTOU IO XCPU XFSZ VTALRM PROF WINCH INFO USR1 USR2',
}
const host = {win32:'Windows',linux:'Linux',darwin:'MacOs'}[process.platform]
const original = constants.signals
const probe = ['namespace probe',`
fn emit(value: Option<human_signals.Signal>) needs { std.sys.Stdio } {
    if value is .Some(s) {
        std.sys.Stdio.eprintln("\${s.name}|\${s.number}|\${s.description}|\${s.action}|\${s.standard}|\${s.supported}|\${s.forced}")
    } else { std.sys.Stdio.eprintln("-") }
}

pub fn main() -> u8 {
    provide { std.sys.SystemStdio } {`]
const expected = []
for (const [os,names] of Object.entries(profiles)) {
  const map = os==='Windows' ? {} : {SIGIOT:6}
  names.split(' ').forEach((name,i)=>{if(name!=='-')map['SIG'+name]=i+1})
  if(os==='Linux')map.SIGPOLL=29
  let ref
  try {
    if (host !== os) constants.signals = map
    const url = pathToFileURL(join(dir,'build/src/main.js'))
    url.searchParams.set('profile',os)
    ref = await import(url)
  } finally { constants.signals = original }
  for (const [method,values] of [['name',ref.signalsByName],['number',ref.signalsByNumber]]) {
    for (const [key,s] of Object.entries(values)) {
      probe.push('        emit(human_signals.by_'+method+'_for(.'+os+', '+(method==='name'?JSON.stringify(key):key)+'))')
      expected.push([s.name,s.number,s.description,s.action,s.standard,s.supported,s.forced].join('|'))
    }
  }
  console.log(os,host===os?'native constants':'fixture')
}
probe.push('        0u8','    }','}')
const parent = mkdtempSync(join(tmpdir(),'human-signals-'))
try {
  const cwd = join(parent,'workspace')
  mkdirSync(join(cwd,'probe'),{recursive:true})
  for (const f of ['package.blood','src']) cpSync(new URL('../'+f,import.meta.url),join(cwd,'lib',f),{recursive:true})
  writeFileSync(join(cwd,'workspace.blood'),'Workspace { members: ["lib","probe"] }')
  writeFileSync(join(cwd,'probe/package.blood'),'Package { name: "probe", src: ".", deps: [Dep { name: "human_signals" }] }')
  writeFileSync(join(cwd,'probe/main.blood'),probe.join('\n')+'\n')
  const bin = join(parent,process.platform==='win32'?'probe.exe':'probe')
  execFileSync('blood',['build','probe.main','--release','-o',bin],{cwd,env:{...process.env,BLOOD_DB:join(parent,'store')}})
  const run=spawnSync(bin,[],{encoding:'utf8'})
  assert.equal(run.status,0,run.stderr)
  const lines=run.stderr.trimEnd().split(/\r?\n/)
  assert.equal(lines.length,expected.length)
  for(const [i,line] of lines.entries())assert.equal(line,expected[i])
  console.log(lines.length+' entries matched across seven npm fields')
} finally { rmSync(parent,{recursive:true,force:true}) }
