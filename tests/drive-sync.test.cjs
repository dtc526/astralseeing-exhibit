const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../scripts/google-drive-sync.gs'), 'utf8');
const sha1 = bytes => crypto.createHash('sha1').update(bytes).digest('hex');
const gitSha = bytes => sha1(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), Buffer.from(bytes)]));
const image = id => Buffer.from([255,216,255,224,id,255,217]);
const signed = b => Array.from(b, v => v > 127 ? v-256 : v);
const photo = (name, value, id=name, modified=1) => {
  const bytes = image(value);
  return {
    isTrashed: () => false, getName: () => name, getId: () => id,
    getSize: () => bytes.length, getLastUpdated: () => new Date(modified),
    getBlob: () => ({getBytes: () => signed(bytes)}),
  };
};
function setup(files, existing) {
  const store = { DRIVE_FOLDER_ID:'folder', GITHUB_TOKEN:'test-token' };
  const log = [], requests = [], triggers = [];
  const state = { files, existing: new Map(existing), head: 'a'.repeat(40), tree: 'b'.repeat(40), updates:0, beforeUpdate:null };
  let pendingTree, pendingCommit;
  const props = {
    getProperty:k=>store[k]??null, setProperty:(k,v)=>{store[k]=v;}, deleteProperty:k=>{delete store[k];},
    setProperties:values=>Object.assign(store,values)
  };
  function result(data, status=200) {return {getResponseCode:()=>status,getContentText:()=>JSON.stringify(data)};}
  const ctx = vm.createContext({
    console:{log:x=>log.push(x)}, PropertiesService:{getScriptProperties:()=>props},
    DriveApp:{getFolderById:id=>{
      assert.equal(id,'folder');
      return {getFiles:()=>{let i=0;const arr=[...state.files];return {hasNext:()=>i<arr.length,next:()=>arr[i++]};}};
    }},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    ScriptApp:{
      getProjectTriggers:()=>triggers,
      newTrigger:name=>({timeBased:()=>({everyMinutes:n=>({create:()=>triggers.push({getHandlerFunction:()=>name, interval:n})})})}),
      deleteTrigger:t=>triggers.splice(triggers.indexOf(t),1)
    },
    Utilities:{
      Charset:{UTF_8:'utf8'}, DigestAlgorithm:{SHA_1:'sha1', SHA_256:'sha256'},
      newBlob:s=>({getBytes:()=>signed(Buffer.from(s,'utf8'))}),
      computeDigest:(algo,value)=>signed(crypto.createHash(algo).update(typeof value==='string'?value:Buffer.from(value)).digest()),
      base64Encode:bytes=>Buffer.from(bytes).toString('base64'),
    },
    UrlFetchApp:{fetch:(url,opts)=>{
      assert.ok(url.startsWith('https://api.github.com/repos/dtc526/astralseeing-exhibit/'));
      assert.equal(opts.headers.Authorization,'Bearer test-token');
      const endpoint=url.split('astralseeing-exhibit')[1], method=opts.method, payload=opts.payload && JSON.parse(opts.payload);
      requests.push([method,endpoint,payload]);
      if (method==='get' && endpoint==='/git/ref/heads/main') { if(state.onHeadRead) state.onHeadRead(); return result({object:{sha:state.head}}); }
      if (method==='get' && endpoint.startsWith('/git/commits/')) return result({tree:{sha:state.tree}});
      if (method==='get' && endpoint.startsWith('/git/trees/')) return result({truncated:false,tree:[...state.existing].map(([p,sha])=>({path:p,sha,mode:'100644',type:'blob'}))});
      if (method==='post' && endpoint==='/git/blobs') {
        assert.equal(payload.encoding,'base64');
        return result({sha:gitSha(Buffer.from(payload.content,'base64'))},201);
      }
      if (method==='post' && endpoint==='/git/trees') {
        assert.equal(payload.base_tree,state.tree); pendingTree=payload.tree; return result({sha:'c'.repeat(40)},201);
      }
      if(method==='post'&&endpoint==='/git/commits') {
        assert.deepEqual(payload.parents,[state.head]); pendingCommit='d'.repeat(40); return result({sha:pendingCommit},201);
      }
      if(method==='patch'&&endpoint==='/git/refs/heads/main') {
        assert.equal(payload.force,false);
        if(state.beforeUpdate)state.beforeUpdate();
        for(const e of pendingTree) { if(e.sha===null)state.existing.delete(e.path);else state.existing.set(e.path,e.sha); }
        state.updates++;state.head=pendingCommit;state.tree='c'.repeat(40);
        return result({object:{sha:state.head}});
      }
      throw Error('unexpected request '+method+' '+endpoint);
    }}
  });
  vm.runInContext(code,ctx);
  return {state,store,requests,log,triggers,run:name=>vm.runInContext(name+'()',ctx)};
}
const prefix='assets/photographs/';
const entries = [[prefix+'old.jpg',gitSha(image(9))],[prefix+'unavailable.webp','f'.repeat(40)],['index.html','e'.repeat(40)]];
test('preview makes no writes; manual sync mirrors images in one non-forced commit; unchanged skips redeploy', () => {
  const x=setup([photo('new 2.JPG',2),photo('new 10.jpg',10)],entries);
  x.run('previewSync');
  assert.ok(x.requests.every(r=>r[0]==='get')); assert.equal(x.state.updates,0);
  assert.match(x.log.join('\n'),/REMOVE: old.jpg/);
  x.run('syncNow');
  assert.equal(x.state.updates,1);
  assert.equal(x.state.existing.get(prefix+'new 2.JPG'),gitSha(image(2)));
  assert.equal(x.state.existing.get(prefix+'new 10.jpg'),gitSha(image(10)));
  assert.ok(!x.state.existing.has(prefix+'old.jpg'));
  assert.equal(x.state.existing.get(prefix+'unavailable.webp'),'f'.repeat(40));
  assert.equal(x.state.existing.get('index.html'),'e'.repeat(40));
  x.run('syncNow');
  assert.equal(x.state.updates,1);
  x.run('installSyncTrigger');x.run('installSyncTrigger');
  assert.equal(x.triggers.length,1);assert.equal(x.triggers[0].interval,15);
  x.run('removeSyncTrigger');assert.equal(x.triggers.length,0);
});
test('scheduled sync waits for stable snapshot; replacing bytes with same filename updates it', () => {
  const x=setup([photo('a.jpg',1,'a',1)],[]);
  x.run('syncNow');x.state.files=[photo('a.jpg',2,'a',2)];
  x.run('scheduledSync');assert.equal(x.state.updates,1);
  x.run('scheduledSync');assert.equal(x.state.updates,2);
  assert.equal(x.state.existing.get(prefix+'a.jpg'),gitSha(image(2)));
});
test('12 cap, fallback excluded, no folder wipe, duplicate name and invalid photos refused', () => {
  const x=setup(Array.from({length:13},(_,i)=>photo('photo-'+(i+1)+'.JPG',i)).concat(photo('unavailable.webp',8)),entries);
  x.run('syncNow');
  assert.equal([...x.state.existing.keys()].filter(k=>k.startsWith(prefix)&&!k.endsWith('unavailable.webp')).length,12);
  assert.ok(!x.state.existing.has(prefix+'photo-13.JPG'));
  x.state.files=[];x.run('syncNow');assert.equal(x.state.updates,1);
  x.state.files=[photo('same.JPG',1,'a'),photo('same.jpg',2,'b')];
  assert.throws(()=>x.run('syncNow'),/Duplicate photo filename/);assert.equal(x.state.updates,1);
  x.state.files=[photo('misnamed.png',3)];
  assert.throws(()=>x.run('syncNow'),/does not appear to match/);assert.equal(x.state.updates,1);
});
test('changed Drive snapshot prevents committing', () => {
  const x=setup([photo('a.jpg',1)],entries);
  let count=0;
  const f=photo('a.jpg',1);const reader=f.getBlob;
  f.getBlob=()=>{if(++count===2)x.state.files=[photo('b.jpg',2)];return reader();};
  x.state.files=[f];x.run('syncNow');
  assert.equal(x.state.updates,0);assert.match(x.log.join('\n'),/Drive changed during sync/);
});

test('concurrent GitHub branch change prevents a commit', () => {
  const x=setup([photo('a.jpg',1)],entries);
  let count=0;
  x.state.onHeadRead=()=>{if(++count===2)x.state.head='f'.repeat(40);};
  x.run('syncNow');
  assert.equal(x.state.updates,0);assert.match(x.log.join('\n'),/GitHub main changed during sync/);
});
