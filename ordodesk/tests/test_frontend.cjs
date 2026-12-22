// Render-function smoke checks without browser dependencies. Run: node tests/test_frontend.cjs
const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs"), path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"../static/app.js"),"utf8");
const elements=new Map();
const make=()=>({innerHTML:"",textContent:"",value:"",disabled:false,addEventListener(){},classList:{toggle(){}}});
const doc={querySelector(s){if(!elements.has(s))elements.set(s,make());return elements.get(s)},querySelectorAll(){return []},addEventListener(){}};
const ctx=vm.createContext({document:doc,Intl,Date,Math,console,URL,fetch:async()=>({ok:true,json:async()=>({token:"test"})})});
const source=code.slice(0,code.lastIndexOf("(async()=>"));
vm.runInContext(source,ctx);
vm.runInContext(`account={name:"Fictional owner",username:"owner",entities:[{id:"demo",name:"Demo",type:"Test",reference:""}],active_entity:"demo"}; settings={folder:"Fictional",write:false};
data={notes:[{title:"<script>alert(1)</script>",path:"Demo.md",organization:"Demo",type:"project"}],projects:[{title:"Fictional project",path:"Demo.md",organization:"Demo",status:"active",due:"2027-01-01"}],tasks:[{title:"Fictional task",path:"Demo.md",organization:"Demo",done:false,due:"2027-01-01",line:3,editable:false}],transactions:[{title:"Fictional receipt",path:"Receipt.md",organization:"Demo",kind:"income",amount:"125.25",date:"2027-01-01"}],events:[{title:"Fictional event",path:"Event.md",organization:"Demo",date:"2027-01-01"}],goals:[{title:"Fictional goal",path:"Goal.md",organization:"Demo",current:"2",target:"10"}],warnings:[]};`,ctx);
for(const name of ["overview","projects","tasks","finance","calendar","goals","records","reports","settingsView","agent","web","accountView"]){
 const html=vm.runInContext(name+"()",ctx);assert(html.includes("<h1>"),name);assert(!html.includes("<script>alert(1)</script>"),name); console.log("PASS render "+name);
}
assert(vm.runInContext("finance()",ctx).includes("$125.25"));
assert(vm.runInContext('query="script";records()',ctx).includes("&lt;script&gt;"));
assert(vm.runInContext('markdownPreview("<script>alert(1)</script>")',ctx).includes("&lt;script&gt;"));
assert(vm.runInContext('webURL("example.com")',ctx)==="https://example.com/");
assert(vm.runInContext('query="";tasks()',ctx).includes("disabled"));
assert(vm.runInContext("goals()",ctx).includes("20% of target"));
console.log("PASS actual input math, escaping, and read-only indicator");

assert(vm.runInContext('settings.folder="DemoVault";query="";overview()',ctx).includes("FICTIONAL DEMO"));
console.log("PASS demo provenance, vault preview escaping, web URL validation");

assert(vm.runInContext("authView()",ctx).includes("Create local account"));
assert(vm.runInContext("accountView()",ctx).includes("Create entity"));
assert(vm.runInContext("settingsView()",ctx).includes("Account & entities"));
assert(!code.includes("window.open("));
console.log("PASS account setup, entity registry, settings controls; no default browser launcher");

// Enterprise UI: exercise every view using backend schema and fictional fixture data.
const cp=require("node:child_process");
const fixture=cp.execFileSync(process.env.PYTHON||"python3",["-c","import tempfile,json; from pathlib import Path; from enterprise import ERP; from server import seed_demo,DEMO_ENTITIES; t=tempfile.TemporaryDirectory(); e=ERP(Path(t.name)/'demo.db');seed_demo(e);d=e.list([x['id'] for x in DEMO_ENTITIES]);d['entities']=DEMO_ENTITIES;print(json.dumps(d))"],{cwd:path.join(__dirname,".."),encoding:"utf8"});
ctx.fixture=JSON.parse(fixture);
vm.runInContext('erp=fixture;org="";settings.folder="DemoVault";query=""',ctx);
for(const name of ["enterpriseOverview","strategy","erpFinance","erpProjects","operations","personnel","governance","recordsRegister","inventory","communications","erpCalendar","intelligence","rewardView"]){
 const html=vm.runInContext(name+"()",ctx);
 assert(html.includes("<h1>"),name);assert(!html.includes("undefined"),name);
 console.log("PASS ERP render "+name)
}
assert(vm.runInContext('erpFinance()',ctx).includes("$1,250.00"));
assert(vm.runInContext('enterpriseOverview()',ctx).includes("FICTIONAL DEMO"));
assert(vm.runInContext('org="Unregistered source organization";scope("accounts").length',ctx)===0);
assert(vm.runInContext('org="FICTIONAL DEMO - Birch Studio";scope("accounts").length',ctx)===2);
assert(vm.runInContext('org="";scope("accounts").length',ctx)===5);
console.log("PASS entity filtering, financial arithmetic and fictional provenance");
vm.runInContext(fs.readFileSync(path.join(__dirname,"../static/icc.js"),"utf8"),ctx);
ctx.councilFixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../PersonnelRegistry/Agent Registry.json"),"utf8"));
vm.runInContext('iccState={agents:councilFixture.agents,config:[],meetings:[],tasks:[]};iccEntity=erp.entities[0].id;iccAgent="irene-cho";iccDetail={profile:"<script>bad()</script>",training:{},memory:[],chat:[]};aiModels=["test-model"];aiRunning=true',ctx);
assert(vm.runInContext("councilView()",ctx).includes("Irene Cho"));
assert(vm.runInContext("councilView()",ctx).includes("&lt;script&gt;"));
assert(vm.runInContext("councilView()",ctx).includes("Individual memory"));
vm.runInContext('iccMeeting={meeting:{id:"test",title:"FICTIONAL ICC test",agenda:"Review",people:JSON.stringify(["irene-cho","orla-mclocklan"]),closed:0},turns:[],tasks:[]}',ctx);
const board=vm.runInContext("iccView()",ctx);
assert(board.includes("Next: Irene Cho"));assert(board.includes("Run round"));assert(board.includes("Export minutes"));
console.log("PASS ICC personnel, safe profile rendering, memory controls, meeting participants, round and export controls");
const trainingFixture=cp.execFileSync(process.env.PYTHON||"python3",["-c","import tempfile,json; from pathlib import Path; from council import Council; from local_ai import LocalAI; t=tempfile.TemporaryDirectory(); c=Council(Path(t.name)/'icc.db',Path('PersonnelRegistry'),LocalAI()); print(json.dumps({'overview': c.training.overview('demo'), 'detail': c.training.records('demo','irene-cho')}))"],{cwd:path.join(__dirname,".."),encoding:"utf8"});
ctx.trainingFixture=JSON.parse(trainingFixture);
vm.runInContext('trainingOverview=trainingFixture.overview;trainingDetail=trainingFixture.detail;trainingEntity=iccEntity;trainingModule="role-01";iccAgent="irene-cho";iccDetail.memory=[{id:"abc",title:"<script>bad()</script>"}]',ctx);
const train=vm.runInContext("trainingView()",ctx);assert(train.includes("Agent training"));assert(train.includes("Herbarium and identification"));assert(train.includes("Run assessment"));assert(train.includes("Generate study notes"));assert(train.includes("Attach memory"));assert(train.includes("&lt;script&gt;bad()&lt;/script&gt;"));assert(!train.includes("<script>bad()</script>"));assert(train.includes("54"));console.log("PASS training register, curriculum, source linking UI and safe rendering");
vm.runInContext('extrasEntity=iccEntity;extrasAgent=iccAgent;siloRows=[{id:"g",path:"Herbs/fictional",kind:"folder",board:0,revoked:null,items:[{path:"Herbs/test.md"}]}];dutyState={duties:[{id:"d",agent:"irene-cho",title:"Fictional daily brief",frequency:"daily",next_at:"2027-01-01T09:00",active:1,auto:0,details:"Test"}],runs:[]}',ctx);
const silo=vm.runInContext("siloView()",ctx),duties=vm.runInContext("dutiesView()",ctx);
assert(silo.includes("Library silos"));assert(silo.includes("Herbs/fictional"));assert(silo.includes("Review source updates"));assert(silo.includes("Private"));assert(duties.includes("Fictional daily brief"));assert(duties.includes("New duty"));assert(duties.includes("Queue only"));console.log("PASS library silo grant controls, private label, recurring duty register and performance display");
const studioFixture=cp.execFileSync(process.env.PYTHON||"python3",["-c","import tempfile,json; from pathlib import Path; from council import Council; from local_ai import LocalAI; t=tempfile.TemporaryDirectory(); c=Council(Path(t.name)/'icc.db',Path('PersonnelRegistry'),LocalAI()); print(json.dumps(c.studio.detail('demo','irene-cho')))"],{cwd:path.join(__dirname,".."),encoding:"utf8"});
ctx.studioFixture=JSON.parse(studioFixture);
vm.runInContext('studioEntity=iccEntity;studioAgent=iccAgent="irene-cho";studioData=studioFixture;studioTab="persona"',ctx);
const studio=vm.runInContext("studioView()",ctx);assert(studio.includes("Agent development studio"));assert(studio.includes("Bubbly"));assert(studio.includes("Flirtatiousness"));assert(studio.includes("Save profile revision"));assert(studio.includes("Recall strategy"));
vm.runInContext('studioTab="review"',ctx);assert(vm.runInContext("studioView()",ctx).includes("Record review"));
vm.runInContext('studioTab="memory"',ctx);assert(vm.runInContext("studioView()",ctx).includes("New memory"));
console.log("PASS development studio identity, trait sliders, memory controls, human reviews and profile revision UI");
