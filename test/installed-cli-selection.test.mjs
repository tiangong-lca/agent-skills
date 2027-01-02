import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildTiangongInvocation, executeTiangongCommand, normalizeCliRuntimeArgs, withCliRuntimeEnv } from '../scripts/lib/cli-launcher.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:TIANGONG_|GIT_)/iu.test(key)));
const fields = (installation, file, digest) => ({
  TIANGONG_LCA_CLI_INSTALLATION: installation,
  TIANGONG_LCA_CLI_RUNTIME_EXPECTATION_FILE: file,
  TIANGONG_LCA_CLI_RUNTIME_EXPECTATION_SHA256: digest,
});
const run = (script, args, env, cwd) => spawnSync(process.execPath, [script, ...args], {
  env, cwd, shell: false, encoding: 'utf8', timeout: 60_000,
});

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'skills-installed-contract-'));
  const installation = path.join(dir, 'installed');
  mkdirSync(installation);
  writeFileSync(path.join(installation, 'package.json'), JSON.stringify({name:'@tiangong-lca/cli',type:'module',exports:{'./runtime':{import:'./public-api.mjs'}}}));
  // Deliberately unlike the source/candidate layout. Only the public API is a contract.
  writeFileSync(path.join(installation, 'business.mjs'), `import fs from 'node:fs';
fs.appendFileSync(process.env.CALL_LOG, 'called\\n');
console.log(JSON.stringify({args:process.argv.slice(2),status:'UNKNOWN',originalAttempt:'keep-me'}));
console.error('owner diagnostic'); process.exitCode=17;`);
  writeFileSync(path.join(installation, 'method-assets.json'), '{"revision":"new-schema-layout"}');
  writeFileSync(path.join(installation, 'public-api.mjs'), `import {createHash} from 'node:crypto';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
export function assertCliRuntimeMatches(expected){
 const root=path.dirname(fileURLToPath(import.meta.url));
 const content=createHash('sha256').update(fs.readFileSync(path.join(root,'method-assets.json'))).digest('hex');
 if(expected.content_sha256!==content)throw new Error('owner: runtime changed');
 return {schema:'tiangong-lca.cli-runtime-descriptor.v1',package:{name:'@tiangong-lca/cli',version:expected.package_version,root},command:{executable:process.execPath,argv:[path.join(root,'business.mjs')]},content_sha256:content};
}`);
  const file = path.join(dir, 'approved.json');
  // A test oracle for a synthetic owner, not production qualification.
  writeFileSync(file, JSON.stringify({schema:'tiangong-lca.cli-runtime-expectation.v1',package_version:'0.1.28',content_sha256:hash(readFileSync(path.join(installation,'method-assets.json')))}));
  const env = {...cleanEnv(), ...fields(installation,file,hash(readFileSync(file))), PATH:'', CALL_LOG:path.join(dir,'calls')};
  return {dir,installation,file,env};
}

test('environment selection survives nested wrappers; explicit source/task selection remains separate', () => {
  const f=fixture();
  try {
    const selected=normalizeCliRuntimeArgs(['qa','process'],{env:f.env});
    assert.equal(selected.cliSelectionSource,'environment');
    assert.deepEqual(normalizeCliRuntimeArgs(['qa','process'],{env:withCliRuntimeEnv(f.env,selected.cliDir,selected)}),selected);
    const explicit=['--cli-installation',f.installation,'--cli-runtime-expectation-file',f.file,'--cli-runtime-expectation-sha256',f.env.TIANGONG_LCA_CLI_RUNTIME_EXPECTATION_SHA256];
    assert.equal(normalizeCliRuntimeArgs(explicit,{env:{}}).cliSelectionSource,'explicit');
    assert.throws(()=>normalizeCliRuntimeArgs(['--cli-candidate-file','--help',...explicit],{env:{}}),/requires a value/);
    assert.equal(normalizeCliRuntimeArgs(['--cli-dir',f.dir,'--cli-candidate-file','old','--cli-candidate-sha256','stale',...explicit],{env:{}}).cliInstallation,f.installation);
    assert.throws(()=>normalizeCliRuntimeArgs([...explicit,'--published-cli'],{env:{}}),/selection has been removed/);
    const legacy=normalizeCliRuntimeArgs(['--cli-dir',f.dir,'original-task','resume'],{env:f.env});
    assert.equal(legacy.cliDir,f.dir);assert.equal(legacy.cliInstallation,undefined);
    const inherited=withCliRuntimeEnv(f.env,legacy.cliDir,legacy);
    assert.equal(inherited.TIANGONG_LCA_CLI_INSTALLATION,undefined);
    assert.throws(()=>normalizeCliRuntimeArgs(['--published-cli'],{env:f.env}),/selection has been removed/);
    assert.throws(()=>normalizeCliRuntimeArgs([],{env:{...f.env,TIANGONG_LCA_CLI_MODE:'published'}}),/selection has been removed/);
    assert.throws(()=>normalizeCliRuntimeArgs([],{env:{...f.env,TIANGONG_LCA_CLI_DIR:f.dir}}),/Both installed and development/);
    assert.throws(()=>normalizeCliRuntimeArgs([],{env:{TIANGONG_LCA_CLI_INSTALLATION:f.installation}}),/together/);
    assert.throws(()=>normalizeCliRuntimeArgs(['--cli-installation',path.join(f.dir,'other')],{env:f.env}),/together/);
  } finally {rmSync(f.dir,{recursive:true,force:true});}
});

test('installed owner runs without Git, pnpm, source or build; stdout/exit/UNKNOWN are unchanged and never replayed', () => {
  const f=fixture();
  try {
    const {args,...runtime}=normalizeCliRuntimeArgs(['task','resume','original-task'],{env:f.env});
    const result=executeTiangongCommand(args,{...runtime,spawnOptions:{env:f.env,cwd:f.dir}});
    assert.equal(result.status,17);assert.equal(result.stderr,'owner diagnostic\n');
    assert.deepEqual(JSON.parse(result.stdout),{args,status:'UNKNOWN',originalAttempt:'keep-me'});
    assert.equal(readFileSync(f.env.CALL_LOG,'utf8'),'called\n');
    assert.equal(result.invocation.runtime.package.version,'0.1.28');
    assert.equal(result.invocation.selectionSource,'environment');
    for(const name of ['.git','src','dist','node_modules','pnpm-lock.yaml'])assert.equal(existsSync(path.join(f.installation,name)),false);
    // A new independently qualified owner asset identity needs no Skills edit.
    writeFileSync(path.join(f.installation,'method-assets.json'),'{"unrelated":"schema-v-next"}');
    const expected=JSON.parse(readFileSync(f.file));expected.package_version='1.2.3';expected.content_sha256=hash(readFileSync(path.join(f.installation,'method-assets.json')));
    writeFileSync(f.file,JSON.stringify(expected));
    const env={...f.env,...fields(f.installation,f.file,hash(readFileSync(f.file)))};
    const next=normalizeCliRuntimeArgs([],{env});
    assert.equal(buildTiangongInvocation([],{...next,spawnOptions:{env}}).runtime.package.version,'1.2.3');
  } finally {rmSync(f.dir,{recursive:true,force:true});}
});

test('changed qualification, owner drift, missing installation and invalid setup fail before business dispatch', () => {
  for(const failure of ['evidence','owner','missing','relative','node']) {
    const f=fixture();
    try {
      const selected=normalizeCliRuntimeArgs([],{env:f.env});
      if(failure==='evidence')writeFileSync(f.file,'{}');
      if(failure==='owner')writeFileSync(path.join(f.installation,'method-assets.json'),'changed');
      if(failure==='missing')selected.cliInstallation=path.join(f.dir,'missing');
      if(failure==='relative')selected.cliInstallation='relative';
      if(failure==='node')selected.runtimeSpawnImpl=()=>({status:1,stderr:'owner: node identity mismatch'});
      assert.throws(()=>executeTiangongCommand(['business'],{...selected,spawnOptions:{env:f.env}}));
      assert.equal(existsSync(f.env.CALL_LOG),false);
    } finally {rmSync(f.dir,{recursive:true,force:true});}
  }
});

test('migrated wrappers forward native atomic arguments once and preserve UNKNOWN', () => {
  const f=fixture();
  try {
    const cases = [
      ['flow-hybrid-search/scripts/run-flow-hybrid-search.mjs', ['--query','water use','--scope','public','--state','100'], ['dataset','flow','search']],
      ['process-hybrid-search/scripts/run-process-hybrid-search.mjs', ['--query','electricity','--scope','public','--state','100'], ['dataset','process','search']],
      ['lifecyclemodel-hybrid-search/scripts/run-lifecyclemodel-hybrid-search.mjs', ['--query','battery'], ['dataset','model','search']],
      ['current-account-dataset-review/scripts/run-current-account-dataset-review.mjs', ['process','get','--id','id','--version','01.00.000'], ['dataset']],
      ['flow-governance-review/scripts/run-flow-governance-review.mjs', ['patch','--input','explicit patch.json'], ['dataset','flow']],
      ['process-automated-builder/scripts/run-process-automated-builder.mjs', ['save','--input','save.json'], ['dataset','process']],
      ['lifecyclemodel-automated-builder/scripts/run-lifecyclemodel-automated-builder.mjs', ['graph','--input','model.json'], ['dataset','model']],
      ['lifecyclemodel-recursive-orchestrator/scripts/run-lifecyclemodel-recursive-orchestrator.mjs', ['validate','--input','model.json'], ['dataset','model']],
      ['lifecyclemodel-resulting-process-builder/scripts/run-lifecyclemodel-resulting-process-builder.mjs', ['--input','projection.json'], ['dataset','model','build-resulting-process']],
      ['process-scope-statistics/scripts/run-process-scope-statistics.mjs', ['--scope','current-user'], ['dataset','process','statistics']],
      ['process-dedup-review/scripts/run-process-dedup-review.mjs', ['--input','comparison.json'], ['dataset','process','diff']],
      ['lifecycleinventory-review/scripts/run-remote-process-review.mjs', ['get','--id','id','--version','01.00.000'], ['dataset','process']],
      ['tiangong-lca-remote-ops/scripts/update-process-references.mjs', ['--input','patch.json'], ['dataset','process','patch']],
      ['tiangong-lca-remote-ops/scripts/verify-process-rows.mjs', ['--input','canonical.json'], ['dataset','process','validate']],
      ['lca-publish-executor/scripts/run-lca-publish-executor.mjs', ['submit','--input','review.json'], ['review']],
    ];
    for(const [relative,args,prefix] of cases) {
      const result=run(path.join(root,relative),args,f.env,f.dir);
      assert.equal(result.status,17,relative+': '+result.stderr);
      assert.deepEqual(JSON.parse(result.stdout),{args:[...prefix,...args],status:'UNKNOWN',originalAttempt:'keep-me'},relative);
      assert.equal(result.stderr,'owner diagnostic\n');
    }
    assert.equal(readFileSync(f.env.CALL_LOG,'utf8'),'called\n'.repeat(cases.length));
    const group=run(path.join(root,'lifecyclemodel-resulting-process-builder/scripts/run-lifecyclemodel-resulting-process-builder.mjs'),['--result-group','--input','original-attempt.json','--json'],f.env,f.dir);
    assert.equal(group.status,17);
    assert.deepEqual(JSON.parse(group.stdout),{args:['dataset','model','result-group','--input','original-attempt.json','--json'],status:'UNKNOWN',originalAttempt:'keep-me'});
    const bad=run(path.join(root,'lifecycleinventory-review/scripts/run-review.mjs'),['--profile','lifecyclemodel','--input','old.json'],f.env,f.dir);
    assert.notEqual(bad.status,0);
    const retired=run(path.join(root,'flow-governance-review/scripts/run-flow-governance-review.mjs'),['rewrite','--input','old.json'],f.env,f.dir);
    assert.notEqual(retired.status,0);
    assert.equal(readFileSync(f.env.CALL_LOG,'utf8'),'called\n'.repeat(cases.length+1));
  } finally {rmSync(f.dir,{recursive:true,force:true});}
});

test('copied skills and direct entry consume real installed CLI 0.2.0 from one environment', {timeout:240_000}, () => {
  const dir=mkdtempSync(path.join(tmpdir(),'skills-public-installed-'));
  try {
    const env=cleanEnv();
    writeFileSync(path.join(dir,'package.json'),'{"private":true}');
    const installed=spawnSync(process.platform==='win32'?'pnpm.exe':'pnpm',['add','--ignore-scripts','--save-exact','@tiangong-lca/cli@0.2.0'],{cwd:dir,env,shell:false,encoding:'utf8',timeout:180_000});
    assert.ifError(installed.error);assert.equal(installed.status,0,installed.stderr);
    const installation=realpathSync(path.join(dir,'node_modules','@tiangong-lca','cli'));
    assert.equal(existsSync(path.join(installation,'.git')),false);assert.equal(existsSync(path.join(installation,'src')),false);
    // Exact published package identity fixed by this regression, separate from the consumer observation.
    // The Node identity is supplied by the test host, not copied from the CLI descriptor.
    const file=path.join(dir,'test-release-expectation.json');
    writeFileSync(file,JSON.stringify({schema:'tiangong-lca.cli-runtime-expectation.v1',package_version:'0.2.0',platform:`${process.platform}-${process.arch}`,content_sha256:'ba9215ad29c6a3737035fbc92a8a074892be3c329f048d30285a88f9938d5188',node_version:process.versions.node,node_sha256:hash(readFileSync(process.execPath))}));
    Object.assign(env,fields(installation,file,hash(readFileSync(file))));
    // Empty PATH proves explicitly locked dispatch cannot install/build or look up Git/pnpm.
    for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key];
    env.PATH='';
    cpSync(path.join(root,'scripts'),path.join(dir,'scripts'),{recursive:true});
    cpSync(path.join(root,'lifecycleinventory-review'),path.join(dir,'lifecycleinventory-review'),{recursive:true});
    const direct=path.join(dir,'scripts','run-cli.mjs');
    const info=run(direct,['--runtime-info'],env,dir);
    assert.equal(info.status,0,info.stderr);const observed=JSON.parse(info.stdout);
    assert.equal(observed.runtime.package.version,'0.2.0');assert.equal(observed.selection.source,'environment');
    const qa=path.join(dir,'lifecycleinventory-review','scripts','run-review.mjs');
    const wrappedHelp=run(qa,['--profile','process','--help'],env,dir);
    const directHelp=run(direct,['dataset','process','validate','--help'],env,dir);
    // Real package-manager entry, no expectation or source environment.
    const commandEnv={...env};
    for(const key of Object.keys(commandEnv)) if(key.startsWith('TIANGONG_LCA_CLI_')) delete commandEnv[key];
    commandEnv.PATH=[path.join(dir,'node_modules','.bin'),path.dirname(process.execPath),...(process.platform==='win32'?[]:['/usr/bin','/bin'])].join(path.delimiter);
    const commandHelp=run(direct,['dataset','process','validate','--help'],commandEnv,dir);
    assert.equal(commandHelp.status,0,commandHelp.stderr);
    assert.equal(commandHelp.stdout,directHelp.stdout);
    assert.equal(commandHelp.stderr,directHelp.stderr);
    assert.equal(wrappedHelp.status,0,wrappedHelp.stderr);assert.equal(wrappedHelp.stdout,directHelp.stdout);assert.equal(wrappedHelp.stderr,directHelp.stderr);
    const input=path.join(dir,'flow.json');
    const frozen=readFileSync(path.join(root,'flow-governance-review/assets/example-flow.json'),'utf8');
    writeFileSync(input,frozen);
    const args=['--input',input,'--json'];
    const wrapped=run(qa,['--profile','flow',...args],env,dir);
    const native=run(direct,['dataset','flow','validate',...args],env,dir);
    assert.equal(wrapped.status,0,wrapped.stderr);assert.equal(wrapped.status,native.status);assert.equal(wrapped.stderr,native.stderr);
    assert.equal(JSON.parse(wrapped.stdout).data.validation.status,'passed');
    const normalized=(text)=>{const value=JSON.parse(text); assert.ok(value.context.observation.time); delete value.context.observation.time; return value;};
    assert.deepEqual(normalized(wrapped.stdout),normalized(native.stdout));
    assert.equal(readFileSync(input,'utf8'),frozen);
    const projectionName='lifecyclemodel-resulting-process-builder';
    cpSync(path.join(root,projectionName),path.join(dir,projectionName),{recursive:true});
    const projection=run(path.join(dir,projectionName,'scripts/run-lifecyclemodel-resulting-process-builder.mjs'),
      ['--input',path.join(dir,projectionName,'assets/example-request.json'),'--json'],env,dir);
    assert.equal(projection.status,0,projection.stderr||projection.stdout);
    const generated=JSON.parse(projection.stdout);
    assert.equal(generated.data.qualification.status,'qualified');
    assert.equal(generated.data.projectedProcessCount,1);
    assert.equal(generated.data.bundle.projected_processes[0].json_ordered.processDataSet.processInformation.dataSetInformation['common:UUID'],'88888888-8888-4888-8888-888888888888');
    const graphRequest=path.join(dir,'graph-request.json');
    writeFileSync(graphRequest,JSON.stringify({content:JSON.parse(readFileSync(path.join(dir,projectionName,'assets/example-model.json')))}));
    const graph=run(direct,['dataset','model','graph','--input',graphRequest,'--json'],env,dir);
    assert.equal(graph.status,0,graph.stderr||graph.stdout);
    assert.equal(JSON.parse(graph.stdout).data.graphs.length,1);
    const translatedSource=JSON.parse(frozen);
    const names=translatedSource.flowDataSet.flowInformation.dataSetInformation.name;
    names.baseName=[names.baseName];
    const translationInput=path.join(dir,'translations.json');
    const common={content:translatedSource,sourceLanguage:'en',targetLanguage:'zh'};
    writeFileSync(translationInput,JSON.stringify(common));
    const extracted=run(direct,['dataset','flow','translations','extract','--input',translationInput,'--json'],env,dir);
    assert.equal(extracted.status,0,extracted.stderr);
    const extraction=JSON.parse(extracted.stdout).data;
    assert.equal(extraction.units.length,1);
    writeFileSync(translationInput,JSON.stringify({...common,sourceDigest:extraction.sourceDigest,translations:[{path:extraction.units[0].path,sourceText:extraction.units[0].sourceText,text:'测试流',basis:'Synthetic English test name translated to Chinese.'}]}));
    const translatedFile=path.join(dir,'applied.json');
    const applied=run(direct,['dataset','flow','translations','apply','--input',translationInput,'--output',translatedFile,'--json'],env,dir);
    assert.equal(applied.status,0,applied.stderr||applied.stdout);
    const translated=JSON.parse(readFileSync(translatedFile));
    assert.equal(translated.content.flowDataSet.flowInformation.dataSetInformation.name.baseName[1]['#text'],'测试流');
    assert.equal(translated.changes.length,1);
    assert.equal(readFileSync(input,'utf8'),frozen);
    for(const entity of ['flow','process','lifecyclemodel']) {
      const name=`${entity}-hybrid-search`;cpSync(path.join(root,name),path.join(dir,name),{recursive:true});
      for(const lib of ['cli-launcher.mjs','cli-command.mjs','cli-development.mjs','cli-installed.mjs'])assert.equal(readFileSync(path.join(dir,name,'scripts','lib',lib),'utf8'),readFileSync(path.join(root,'scripts','lib',lib),'utf8'));
      const wrapper=path.join(dir,name,'scripts',`run-${name}.mjs`);
      const type=entity==='lifecyclemodel'?'model':entity;
      const result=run(wrapper,['--help'],env,dir);
      const nativeHelp=run(direct,['dataset',type,'search','--help'],env,dir);
      assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,nativeHelp.stdout);
      for(const legacy of [['--dry-run'],['--input','old.json'],['--base-url','https://custom.invalid']]) {
        const rejected=run(wrapper,['--query','water',...legacy,'--json'],env,dir);
        assert.notEqual(rejected.status,0);
        assert.match(rejected.stdout+rejected.stderr,/unknown|unexpected|unsupported/i);
      }
      const localInfo=run(path.join(dir,name,'scripts','run-cli.mjs'),['--runtime-info'],env,dir);
      assert.equal(localInfo.status,0,localInfo.stderr);assert.equal(JSON.parse(localInfo.stdout).runtime.package.version,'0.2.0');
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('copied Study package preserves configured owner commands and UNKNOWN without source or fallback', () => {
  const f = fixture();
  try {
    const copied = path.join(f.dir, 'lca-study');
    cpSync(path.join(root, 'lca-study'), copied, { recursive: true });
    const entry = path.join(copied, 'scripts', 'run-cli.mjs');
    for (const relative of ['scripts/run-cli.mjs', 'scripts/lib/cli-launcher.mjs', 'scripts/lib/cli-installed.mjs', 'scripts/lib/cli-development.mjs']) {
      assert.deepEqual(readFileSync(path.join(copied, relative)), readFileSync(path.join(root, relative)));
    }
    const args = ['study', 'request', 'recover', '--intent-file', path.join(f.dir, 'original-intent.json'), '--json'];
    const result = run(entry, args, f.env, f.dir);
    assert.equal(result.status, 17, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { args, status: 'UNKNOWN', originalAttempt: 'keep-me' });
    assert.equal(readFileSync(f.env.CALL_LOG, 'utf8'), 'called\n');
    assert.equal(existsSync(path.join(f.dir, 'scripts')), false);
    const requestFile=path.join(f.dir,'exact-report-request.json');
    const originalRequest=JSON.stringify({reportRevisionId:'issued-report',expectedContentHash:'a'.repeat(64),idempotencyKey:'original-key',delegationId:'issued-one-use-delegation'});
    writeFileSync(requestFile,originalRequest);
    const v4Commands=[
      ['report','render','--input',requestFile,'--output',path.join(f.dir,'report.html'),'--json'],
      ['setup','model-calculation','--check','--json'],
      ['dataset','model','prepare','--input',requestFile,'--output',path.join(f.dir,'input.json'),'--json'],
      ['dataset','model','calculate','--file',requestFile,'--output-dir',path.join(f.dir,'run-1'),'--json'],
      ['calculation','get','--dir',path.join(f.dir,'run-1'),'--json'],
      ['calculation','result','--dir',path.join(f.dir,'run-1'),'--kind','lcia','--json'],
      ['study','capabilities','--api-version','4','--json'],
      ['study','actions','--input',requestFile,'--json'],
      ['study','member','set','--api-version','4','--input',requestFile,'--json'],
      ['study','review','record','--input',requestFile,'--state-dir',path.join(f.dir,'original-state'),'--json'],
      ['study','report','current','--input',requestFile,'--json'],
      ['study','report','finalize','--input',requestFile,'--json'],
      ['study','export','download','--api-version','4','--input',requestFile,'--output-dir',path.join(f.dir,'new-export'),'--anchors','trusted-anchors.json','--expected','selected-export.json','--json'],
      ['study','share','download','--input',requestFile,'--output-dir',path.join(f.dir,'new-share'),'--anchors','trusted-anchors.json','--expected','selected-export.json','--json'],
      ['study','share','revoke','--input',requestFile,'--json'],
    ];
    for(const forwarded of v4Commands){
      const observed=run(entry,forwarded,f.env,f.dir);
      assert.equal(observed.status,17,observed.stderr);
      assert.equal(observed.stderr,'owner diagnostic\n');
      assert.deepEqual(JSON.parse(observed.stdout),{args:forwarded,status:'UNKNOWN',originalAttempt:'keep-me'});
      assert.equal(readFileSync(requestFile,'utf8'),originalRequest);
    }
    const calls='called\n'.repeat(v4Commands.length+1);
    assert.equal(readFileSync(f.env.CALL_LOG,'utf8'),calls);
    writeFileSync(f.file, '{}');
    const changed = run(entry, args, f.env, f.dir);
    assert.notEqual(changed.status, 0);
    assert.equal(readFileSync(f.env.CALL_LOG, 'utf8'), calls);
    const empty = {...cleanEnv(), PATH: ''};
    const missing = run(entry, ['study', 'capabilities', '--json'], empty, f.dir);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /tiangong-lca was not found/);
    const help = run(entry, ['--help'], empty, f.dir);
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /tiangong-lca/);
  } finally { rmSync(f.dir, {recursive:true, force:true}); }
});


test('copied Study delegation denial is returned once without changing authority or original input', () => {
 const f=fixture();
 try {
  const copied=path.join(f.dir,'copied-study');cpSync(path.join(root,'lca-study'),copied,{recursive:true});
  const file=path.join(f.dir,'original-review.json');const original=JSON.stringify({schemaVersion:'lca.study-api.v4',requestId:'original-request',idempotencyKey:'original-key',delegationId:null});writeFileSync(file,original);
  writeFileSync(path.join(f.installation,'business.mjs'),`import fs from 'node:fs';fs.appendFileSync(process.env.CALL_LOG,JSON.stringify(process.argv.slice(2))+'\\n');console.error(JSON.stringify({error:{code:'FORBIDDEN',message:'A bound delegation is unavailable.'}}));process.exitCode=1;`);
  const args=['study','review','record','--input',file,'--json'];const result=run(path.join(copied,'scripts/run-cli.mjs'),args,f.env,f.dir);
  assert.equal(result.status,1);assert.equal(result.stdout,'');assert.deepEqual(JSON.parse(result.stderr),{error:{code:'FORBIDDEN',message:'A bound delegation is unavailable.'}});
  assert.deepEqual(readFileSync(f.env.CALL_LOG,'utf8').trim().split('\n').map(line=>JSON.parse(line)),[args]);
  assert.equal(readFileSync(file,'utf8'),original);
  assert.equal(existsSync(path.join(f.installation,'src')),false);assert.equal(existsSync(path.join(f.dir,'scripts')),false);
 }finally{rmSync(f.dir,{recursive:true,force:true});}
});

test('copied Study forwards V5 argv and preserves canonical input bytes and original UNKNOWN state', () => {
 const f=fixture();
 try {
  const copied=path.join(f.dir,'copied-advanced-study');cpSync(path.join(root,'lca-study'),copied,{recursive:true});
  const file=path.join(f.dir,'advanced-input.json');
  const original=JSON.stringify({schemaVersion:'lca.study-api.v5',requestId:'original-request',idempotencyKey:'original-key',profileId:'lca.study-sensitivity-oat.v1',config:{schemaVersion:'lca.study-analysis-config.v2',kind:'sensitivityOat',baselineRunId:'issued-baseline',parameters:[{path:'/instances/a/exchanges/e/amount',unit:'kg',baselineAmount:'1.0000000000000001e18',low:'1e18',high:'1.1e18'}]}});
  writeFileSync(file,original);const privateState=path.join(f.dir,'original-private-state');
  const commands=[
   ['study','capabilities','--api-version','5','--json'],
   ['study','analysis','parameters','--api-version','5','--input',file,'--json'],
   ['study','analysis','request','--api-version','5','--input',file,'--state-dir',privateState,'--json'],
   ['study','analysis','task','wait','--api-version','5','--input',file,'--json'],
   ['study','report','create','--api-version','5','--input',file,'--state-dir',privateState,'--json'],
   ['study','review','record','--api-version','5','--input',file,'--state-dir',privateState,'--json'],
   ['study','export','download','--api-version','5','--input',file,'--output-dir','new-export','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
   ['study','share','download','--api-version','5','--input',file,'--output-dir','new-share','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
   ['study','export','verify','--api-version','5','--directory','new-export','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
   ['study','request','recover','--intent-file',path.join(privateState,'original-intent.json'),'--json'],
  ];
  for(const args of commands){const observed=run(path.join(copied,'scripts','run-cli.mjs'),args,f.env,f.dir);assert.equal(observed.status,17,observed.stderr);assert.equal(observed.stderr,'owner diagnostic\n');assert.deepEqual(JSON.parse(observed.stdout),{args,status:'UNKNOWN',originalAttempt:'keep-me'});assert.equal(readFileSync(file,'utf8'),original);}
  assert.equal(readFileSync(f.env.CALL_LOG,'utf8'),'called\n'.repeat(commands.length));
  for(const name of ['src','.git','dist','node_modules'])assert.equal(existsSync(path.join(f.installation,name)),false);
  for(const lib of ['cli-launcher.mjs','cli-command.mjs','cli-installed.mjs','cli-development.mjs'])assert.deepEqual(readFileSync(path.join(copied,'scripts','lib',lib)),readFileSync(path.join(root,'scripts','lib',lib)));
 }finally{rmSync(f.dir,{recursive:true,force:true});}
});

test('copied Study V5 denial preserves the exact request and never changes authority or retries', () => {
 const f=fixture();
 try{
  const copied=path.join(f.dir,'copied-advanced-study');cpSync(path.join(root,'lca-study'),copied,{recursive:true});
  const file=path.join(f.dir,'advanced-review.json'),original=JSON.stringify({schemaVersion:'lca.study-api.v5',requestId:'original-request',idempotencyKey:'original-key',delegationId:null});writeFileSync(file,original);
  writeFileSync(path.join(f.installation,'business.mjs'),`import fs from 'node:fs';fs.appendFileSync(process.env.CALL_LOG,JSON.stringify(process.argv.slice(2))+'\\n');console.error(JSON.stringify({error:{code:'FORBIDDEN',message:'Current advanced review authority denied.'}}));process.exitCode=1;`);
  const args=['study','review','record','--api-version','5','--input',file,'--json'];const observed=run(path.join(copied,'scripts','run-cli.mjs'),args,f.env,f.dir);
  assert.equal(observed.status,1);assert.equal(observed.stdout,'');assert.deepEqual(JSON.parse(observed.stderr),{error:{code:'FORBIDDEN',message:'Current advanced review authority denied.'}});assert.deepEqual(readFileSync(f.env.CALL_LOG,'utf8').trim().split('\n').map(line=>JSON.parse(line)),[args]);assert.equal(readFileSync(file,'utf8'),original);
 }finally{rmSync(f.dir,{recursive:true,force:true});}
});

test('copied Study V6 preserves method command selection, exact evidence and UNKNOWN intent without replay', () => {
  const f = fixture();
  try {
    const copied = path.join(f.dir, 'copied-method-study');
    cpSync(path.join(root, 'lca-study'), copied, { recursive: true });
    const file = path.join(f.dir, 'method-input.json');
    const original = JSON.stringify({schemaVersion:'lca.study-api.v6',requestId:'original-method-request',idempotencyKey:'original-method-key',studyId:'same-study',content:{schemaVersion:'lca.study-method-evidence.v1',requirementId:'PEF-01',declaredKind:'sourceRecord',title:'Recorded evidence 🧪',statement:'Unverified original evidence',citations:[]}});
    writeFileSync(file, original);
    const state = path.join(f.dir, 'original-method-state');
    const commands = [
      ['study','capabilities','--api-version','6','--json'],
      ...[['method','evidence','register'],['method','evidence','get'],['method','assessment','request'],['method','assessment','get'],['method','assessment','task','get'],['method','assessment','task','wait'],['method','assessment','task','cancel'],['artifact','download'],['report','create'],['report','save'],['report','freeze'],['report','view'],['report','current'],['review','record'],['report','finalize'],['share','create'],['share','revoke']].map(action => ['study',...action,'--api-version','6','--input',file,'--state-dir',state,'--json']),
      ['study','export','download','--api-version','6','--input',file,'--output-dir','new-export','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
      ['study','share','download','--api-version','6','--input',file,'--output-dir','new-share','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
      ['study','export','verify','--api-version','6','--directory','new-export','--anchors','independent-anchors.json','--expected','selected-export.json','--json'],
      ['study','request','recover','--intent-file',path.join(state,'original-intent.json'),'--json'],
    ];
    const entry = path.join(copied, 'scripts', 'run-cli.mjs');
    for (const args of commands) {
      const result = run(entry, args, f.env, f.dir);
      assert.equal(result.status, 17, result.stderr);
      assert.equal(result.stderr, 'owner diagnostic\n');
      assert.deepEqual(JSON.parse(result.stdout), {args,status:'UNKNOWN',originalAttempt:'keep-me'});
      assert.equal(readFileSync(file, 'utf8'), original);
    }
    assert.equal(readFileSync(f.env.CALL_LOG, 'utf8'), 'called\n'.repeat(commands.length));
    // Refuse changed owner qualification before any additional method dispatch.
    writeFileSync(f.file, '{}');
    const refused = run(entry, commands[3], f.env, f.dir);
    assert.equal(refused.status, 1);
    assert.equal(readFileSync(f.env.CALL_LOG, 'utf8'), 'called\n'.repeat(commands.length));
    for (const lib of ['cli-launcher.mjs','cli-command.mjs','cli-installed.mjs','cli-development.mjs']) {
      assert.deepEqual(readFileSync(path.join(copied,'scripts','lib',lib)),readFileSync(path.join(root,'scripts','lib',lib)));
    }
  } finally { rmSync(f.dir, {recursive:true,force:true}); }
});

test('standalone native CLI binary verifies via runtime describe --json with zero @tiangong-lca/cli/runtime import', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skills-standalone-binary-'));
  try {
    const binName = process.platform === 'win32' ? 'tiangong-lca.exe' : 'tiangong-lca';
    const installDir = path.join(dir, 'standalone-install');
    const binDir = path.join(installDir, 'bin');
    mkdirSync(binDir, { recursive: true });
    const binPath = path.join(binDir, binName);
    const payloadBytes = Buffer.from('synthetic-standalone-rust-binary-v0.5.0');
    writeFileSync(binPath, payloadBytes);
    const realBin = realpathSync(binPath);
    const binSha = hash(payloadBytes);
    const contentSha = hash(JSON.stringify([{ path: binName, bytes: payloadBytes.byteLength, sha256: binSha }]));
    const hostPlatform = `${process.platform}-${process.arch}`;
    const descriptor = {
      schema: 'tiangong-lca.cli-runtime-descriptor.v1',
      scope: 'cli-binary',
      package: { name: '@tiangong-lca/cli', version: '0.5.0', root: path.dirname(realBin), manifest_sha256: binSha },
      platform: hostPlatform,
      binary: { executable: realBin, bytes: payloadBytes.byteLength, sha256: binSha },
      command: { executable: realBin, argv: [] },
      files: [{ path: binName, bytes: payloadBytes.byteLength, sha256: binSha }],
      content_sha256: contentSha,
    };

    const expFile = path.join(dir, 'expectation.json');
    const writeExp = (obj) => {
      writeFileSync(expFile, JSON.stringify(obj));
      return hash(readFileSync(expFile));
    };
    const expSha = writeExp({
      schema: 'tiangong-lca.cli-runtime-expectation.v1',
      package_version: '0.5.0',
      platform: hostPlatform,
      binary_sha256: binSha,
      content_sha256: contentSha,
    });

    assert.equal(existsSync(path.join(installDir, 'package.json')), false);
    assert.equal(existsSync(path.join(installDir, 'node_modules')), false);

    const calls = [];
    const mockDescribe = (cmd, argv) => {
      calls.push([cmd, argv]);
      assert.equal(cmd, realBin);
      assert.deepEqual(argv, ['runtime', 'describe', '--json']);
      return { status: 0, stdout: `${JSON.stringify(descriptor)}\n`, stderr: '' };
    };
    const env = { ...cleanEnv(), ...fields(installDir, expFile, expSha), PATH: '' };
    const selected = normalizeCliRuntimeArgs(['study', 'capabilities', '--json'], { env });
    const inv = buildTiangongInvocation(selected.args, { ...selected, runtimeSpawnImpl: mockDescribe, spawnOptions: { env } });
    assert.equal(inv.mode, 'installed');
    assert.equal(inv.command, realBin);
    assert.deepEqual(inv.args, ['study', 'capabilities', '--json']);
    assert.equal(inv.runtime.scope, 'cli-binary');
    assert.equal(inv.runtime.package.version, '0.5.0');
    assert.equal(calls.length, 1);

    // Direct binary path as cliInstallation also works
    const directEnv = { ...cleanEnv(), ...fields(binPath, expFile, expSha), PATH: '' };
    const directSel = normalizeCliRuntimeArgs(['--version'], { env: directEnv });
    const directInv = buildTiangongInvocation(directSel.args, { ...directSel, runtimeSpawnImpl: mockDescribe, spawnOptions: { env: directEnv } });
    assert.equal(directInv.command, realBin);
    assert.deepEqual(directInv.args, ['--version']);

    // Node-bound expectation MUST fail closed on standalone binary
    const nodeExpSha = writeExp({
      schema: 'tiangong-lca.cli-runtime-expectation.v1',
      package_version: '0.5.0',
      content_sha256: contentSha,
      node_version: process.versions.node,
      node_sha256: 'a'.repeat(64),
    });
    assert.throws(
      () => buildTiangongInvocation([], { cliInstallation: installDir, cliRuntimeExpectationFile: expFile, cliRuntimeExpectationSha256: nodeExpSha, runtimeSpawnImpl: mockDescribe }),
      /Node-bound runtime expectation/,
    );

    // Mismatched descriptor (binary lies about version or digest) MUST fail closed
    const badDesc = { ...descriptor, package: { ...descriptor.package, version: '9.9.9' } };
    const validSha = writeExp({
      schema: 'tiangong-lca.cli-runtime-expectation.v1',
      package_version: '0.5.0',
      platform: hostPlatform,
      binary_sha256: binSha,
      content_sha256: contentSha,
    });
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: installDir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: validSha,
        runtimeSpawnImpl: () => ({ status: 0, stdout: JSON.stringify(badDesc), stderr: '' }),
      }),
      /unsupported or mismatched standalone runtime descriptor/,
    );

    // Tampered on-disk binary bytes MUST fail closed before spawning the binary
    let spawnedAfterTamper = false;
    writeFileSync(binPath, Buffer.from('tampered-binary-bytes'));
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: installDir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: validSha,
        runtimeSpawnImpl: () => {
          spawnedAfterTamper = true;
          return { status: 0, stdout: JSON.stringify(descriptor), stderr: '' };
        },
      }),
      /content digest does not match/,
    );
    assert.equal(spawnedAfterTamper, false);

    // Binary swapped during verification MUST fail closed
    writeFileSync(binPath, payloadBytes);
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: installDir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: validSha,
        runtimeSpawnImpl: () => {
          writeFileSync(binPath, Buffer.from('swapped-mid-flight-payload-bytes!!'));
          return { status: 0, stdout: `${JSON.stringify(descriptor)}\n`, stderr: '' };
        },
      }),
      /changed during verification/,
    );

    // Missing standalone binary MUST NEVER fall through to legacy npm inspection even when a package.json exists
    const missingBinDir = path.join(dir, 'missing-standalone-install');
    mkdirSync(missingBinDir, { recursive: true });
    writeFileSync(
      path.join(missingBinDir, 'package.json'),
      JSON.stringify({ name: '@tiangong-lca/cli', exports: { './runtime': './index.js' } }),
    );
    let legacyFallbackSpawned = false;
    const legacyPoisonSpawn = () => {
      legacyFallbackSpawned = true;
      return {
        status: 0,
        stdout: JSON.stringify({
          schema: 'tiangong-lca.cli-runtime-descriptor.v1',
          package: { name: '@tiangong-lca/cli', version: '0.5.0', root: realpathSync(missingBinDir) },
          command: { executable: '/unverified-example', argv: [] },
        }),
        stderr: '',
      };
    };
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: missingBinDir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: validSha,
        runtimeSpawnImpl: legacyPoisonSpawn,
      }),
      /standalone CLI binary is missing/,
    );
    assert.equal(legacyFallbackSpawned, false);

    // Bare standalone 0.5.0 expectation (without scope/binary_sha256) against a real legacy 0.4.6 npm package MUST fail BEFORE spawning/importing legacy runtime
    const legacy046Dir = path.join(dir, 'legacy-046-pkg');
    mkdirSync(legacy046Dir, { recursive: true });
    writeFileSync(
      path.join(legacy046Dir, 'package.json'),
      JSON.stringify({ name: '@tiangong-lca/cli', version: '0.4.6', type: 'module', exports: { './runtime': './runtime.mjs' } }),
    );
    writeFileSync(
      path.join(legacy046Dir, 'runtime.mjs'),
      'export function assertCliRuntimeMatches() { throw new Error("legacy 0.4.6 runtime must never execute for bare 0.5.0 expectation"); }\n',
    );
    const bareExpSha = writeExp({
      schema: 'tiangong-lca.cli-runtime-expectation.v1',
      package_version: '0.5.0',
      content_sha256: contentSha,
    });
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: legacy046Dir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: bareExpSha,
        runtimeSpawnImpl: legacyPoisonSpawn,
      }),
      /standalone CLI binary is missing/,
    );
    assert.equal(legacyFallbackSpawned, false);

    // Empty installation without package.json or binary MUST fail closed before any spawn even without binary_sha256
    const emptyInstallDir = path.join(dir, 'empty-install');
    mkdirSync(emptyInstallDir, { recursive: true });
    assert.throws(
      () => buildTiangongInvocation([], {
        cliInstallation: emptyInstallDir,
        cliRuntimeExpectationFile: expFile,
        cliRuntimeExpectationSha256: bareExpSha,
        runtimeSpawnImpl: legacyPoisonSpawn,
      }),
      /standalone CLI binary is missing/,
    );
    assert.equal(legacyFallbackSpawned, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
