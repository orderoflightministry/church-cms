const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {readNote}=require('../lib/yaml');
const {Enterprise}=require('../lib/enterprise');
function fixture(t) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'drma-enterprise-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const store={p:(...p)=>path.join(root,...p),readFile:f=>{const {data,body}=readNote(fs.readFileSync(f,'utf8'));return {...data,_file:f,_body:body};}};
 const e=new Enterprise(store,{entity:id=>id==='demo'?{id}:undefined});
 const input={form:'ADM-001',entity:'demo',title:'Synthetic record',notes:'Example only\n'};
 return {e,input,root};
}
test('catalog and append-only revisions',t=>{
 const {e,input}=fixture(t); assert.equal(Object.keys(e.catalog()).length,20);
 const a=e.save(input), b=e.save({...input,notes:'Revision two',expected_revision:1},a.record_id);
 assert.equal(b.revision,2);assert.equal(b.previous_digest,a.content_digest);
 assert.equal(e.history(a.record_id)[0].notes,input.notes);assert.equal(e.list().length,1);
 assert.equal(b.posting,'memorandum');
 assert.throws(()=>e.save({...input,expected_revision:1},a.record_id),/conflict/);
});
test('reject invalid entity, form and production fields',t=>{
 const {e,input}=fixture(t);
 for(const change of [{entity:'unknown'},{form:'__proto__'},{posting:'posted'},{title:''}])assert.throws(()=>e.save({...input,...change}));
 assert.throws(()=>e.history('../outside'),/Invalid/);
});
test('detect altered revision content',t=>{
 const {e,input}=fixture(t);const a=e.save(input);
 fs.appendFileSync(path.join(e.directory(a.record_id),'00000001.md'),'altered');
 assert.throws(()=>e.history(a.record_id),/mismatch/);
});
