// Enterprise administration: additive, nonposting development records.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeNote } = require('./yaml');
const { BookError } = require('./books');
const FORMS = Object.freeze({
 'ENT-002':'Participating Entity Profile','ADM-001':'Instrument Adoption Record',
 'ADM-002':'Supplemental Schedule Adoption Record','ADM-003':'Administrative Resolution',
 'ADM-006':'Delegation of Authority','SVC-006':'Professional Services Work Order',
 'SVC-002':'Statement of Services Performed','SVC-010':'Professional Service Valuation Statement',
 'RND-001':'Research Project Charter','RND-006':'Experimental Activity Record',
 'EXP-001':'Statement of Business Expenditure','LIA-001':'Statement of Incurred Financial Liability',
 'LIA-004':'Evidence of Economic Performance','LIA-005':'All-Events Test Assessment',
 'ACC-001':'General Journal Entry','CRD-002':'Credit Eligibility Assessment',
 'EVD-001':'Documentary Evidence Registration','EVD-007':'Cryptographic Hash Verification',
 'LEG-020':'Pre-Execution Legal Review','ADV-001':'Red-Team Adversarial Review'
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
const fail = m => { throw new BookError(m); };
class Enterprise {
 constructor(store, books) { this.s=store; this.b=books; }
 catalog() { return FORMS; }
 directory(id) {
  if (!uuid.test(id)) fail('Invalid enterprise record ID');
  const root=this.s.p('Enterprise Administration');
  for (const p of [root,path.join(root,id)]) {
   if (fs.existsSync(p) && (!fs.lstatSync(p).isDirectory() || fs.lstatSync(p).isSymbolicLink())) fail('Invalid enterprise folder');
  }
  return path.join(root,id);
 }
 history(id) {
  const dir=this.directory(id);
  if (!fs.existsSync(dir)) return [];
  const files=fs.readdirSync(dir).filter(f=>/^\d{8}\.md$/.test(f)).sort();
  let prev=null;
  return files.map((f,i)=>{
   const full=path.join(dir,f);
   if (!fs.lstatSync(full).isFile() || fs.lstatSync(full).isSymbolicLink()) fail('Invalid revision file');
   const raw=fs.readFileSync(full,'utf8'), r=this.s.readFile(full);
   const { _file, _body, ...data }=r;
   if (data.record_id!==id || data.revision!==i+1 || f!==String(i+1).padStart(8,'0')+'.md' || data.previous_digest!==(prev||'none')) fail('Revision chain mismatch');
   const { content_digest, ...metadata }=data;
   if (digest(writeNote(metadata,_body))!==content_digest || raw!==writeNote(data,_body)) fail('Revision content mismatch');
   prev=content_digest;
   return {...data, notes:_body};
  });
 }
 list() {
  const root=this.s.p('Enterprise Administration');
  if (!fs.existsSync(root)) return [];
  if (!fs.lstatSync(root).isDirectory() || fs.lstatSync(root).isSymbolicLink()) fail('Invalid enterprise folder');
  return fs.readdirSync(root).filter(x=>uuid.test(x)).map(id=>this.history(id).at(-1)).filter(Boolean);
 }
 save(input,id) {
  if (!input || typeof input!=='object' || Array.isArray(input)) fail('Invalid record');
  const allowed=['form','entity','title','notes','expected_revision'];
  if (Object.keys(input).some(k=>!allowed.includes(k))) fail('Unexpected enterprise field');
  if (!Object.hasOwn(FORMS,input.form)) fail('Unknown foundational form');
  if (typeof input.entity!=='string' || !this.b.entity(input.entity)) fail('Choose an existing entity');
  if (typeof input.title!=='string' || !input.title.trim() || input.title.length>200) fail('Title required (maximum 200 characters)');
  if (typeof input.notes!=='string' || input.notes.length>100000) fail('Notes must be text up to 100000 characters');
  const recordId=id||crypto.randomUUID(), history=this.history(recordId), last=history.at(-1);
  if (id && !last) fail('Record not found');
  if (last && (input.expected_revision!==last.revision || input.entity!==last.entity || input.form!==last.form)) fail('Revision conflict or identity change');
  const metadata={record_id:recordId,revision:history.length+1,form:input.form,entity:input.entity,title:input.title.trim(),record_context:'development',posting:'memorandum',created_at:new Date().toISOString(),previous_digest:last?.content_digest||'none'};
  const content_digest=digest(writeNote(metadata,input.notes));
  const dir=this.directory(recordId);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,String(metadata.revision).padStart(8,'0')+'.md'),writeNote({...metadata,content_digest},input.notes),{flag:'wx'});
  return {...metadata,content_digest,notes:input.notes};
 }
}
function registerEnterpriseRoutes(route, enterprise) {
 route('GET','/api/enterprise/forms',()=>enterprise.catalog());
 route('GET','/api/enterprise/records',()=>enterprise.list());
 route('POST','/api/enterprise/records',b=>enterprise.save(b));
 route('GET','/api/enterprise/records/:id',(_,p)=>enterprise.history(p.id));
 route('POST','/api/enterprise/records/:id',(b,p)=>enterprise.save(b,p.id));
}
module.exports={Enterprise,registerEnterpriseRoutes};
