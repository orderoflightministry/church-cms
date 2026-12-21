"""OrdoDesk: offline, single-user, loopback-only vault dashboard."""
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit
from datetime import date
from decimal import Decimal, InvalidOperation
import argparse, json, os, re, secrets, hashlib, threading, uuid, csv, io
from local_ai import LocalAI
from accounts import Accounts
import queue,time,sqlite3,email,email.policy,email.utils
from enterprise import ERP
from council import Council

HOME=Path(__file__).resolve().parent
MANAGED="OrdoDesk Records"
TYPES={"project","task","transaction","event","goal"}
MAX_FILE=2_000_000
MAX_NOTES=30000
LOCK=threading.RLock()
TOKEN=secrets.token_hex(32)
DATE=re.compile(r"\d{4}-\d{2}-\d{2}")
CHECK=re.compile(r"^(\s*[-*+]\s+\[)([ xX])\]\s+(.*)$")
FIELDS={"type","title","organization","status","due","date","start","end","amount","kind","account","category","target","current","unit","project","priority","owner","description"}
def scalar(value):
    value=value.strip()
    if value.startswith('"'):
        try: return json.loads(value)
        except ValueError: pass
    if len(value)>1 and value[0]==value[-1]=="'": return value[1:-1].replace("''","'")
    return value
def parse(text):
    lines=text.splitlines()
    props={}
    end=0
    if lines and lines[0].strip()=="---":
        for i,line in enumerate(lines[1:],1):
            if line.strip() in ("---","..."):
                end=i+1; break
            m=re.match(r"^([\w-]+):\s*(.*)$",line)
            if m: props[m[1].lower()]=scalar(m[2])
        if not end: props={}
    return props, lines, end
def iso(value):
    if not isinstance(value,str) or not DATE.fullmatch(value): return ""
    try: return date.fromisoformat(value).isoformat()
    except ValueError: return ""
def money(s):
    try:
        v=Decimal(str(s))
        if not v.is_finite() or abs(v)>Decimal("1000000000"): return None
        return v.quantize(Decimal(".01"))
    except (InvalidOperation, ValueError, TypeError): return None
def fingerprint(raw): return hashlib.sha256(raw).hexdigest()
def textfield(d,k,limit=500):
    v=d.get(k,"")
    if not isinstance(v,str) or len(v)>limit or "\x00" in v: raise ValueError("Invalid "+k)
    return v.strip()
def atomic(path,data):
    temp=path.with_name("."+path.name+"."+uuid.uuid4().hex+".tmp")
    try:
        with temp.open("xb") as f: f.write(data); f.flush(); os.fsync(f.fileno())
        os.replace(temp,path)
    finally:
        if temp.exists(): temp.unlink()
class Vault:
    def __init__(self,config): self.config=Path(config); self.root=None; self.write=False; self.project_folder=""; self.transaction_folder=""
    def connect(self, folder, write=False, project_folder="", transaction_folder="", save=True):
        if not isinstance(folder,str) or not folder.strip(): raise ValueError("Enter your vault folder path.")
        root=Path(folder).expanduser().resolve(strict=True)
        if not root.is_dir() or not (root/".obsidian").is_dir(): raise ValueError("Select an existing Obsidian vault root containing .obsidian.")
        for f in (project_folder,transaction_folder):
            if f and (Path(f).is_absolute() or ".." in Path(f).parts): raise ValueError("Folder mappings must be vault-relative.")
        self.root=root; self.write=write is True; self.project_folder=project_folder.strip("/\\"); self.transaction_folder=transaction_folder.strip("/\\")
        if save:
            self.config.parent.mkdir(parents=True,exist_ok=True)
            # Persist path/mappings only; opt in to writes on each restart.
            atomic(self.config,json.dumps({"folder":str(root),"project_folder":self.project_folder,"transaction_folder":self.transaction_folder}).encode())
    def load(self):
        if self.config.exists():
            try: self.connect(**json.loads(self.config.read_text()),save=False)
            except (OSError,ValueError,TypeError): pass
    def disconnect(self):
        self.root=None; self.write=False; self.project_folder=""; self.transaction_folder=""
        if self.config.exists(): self.config.unlink()
    def settings(self): return {"folder":str(self.root or ""),"write":self.write,"project_folder":self.project_folder,"transaction_folder":self.transaction_folder}
    def resolve(self, rel, any_file=False):
        if not self.root: raise ValueError("Connect a vault first.")
        if not isinstance(rel,str) or Path(rel).is_absolute() or ".." in Path(rel).parts: raise ValueError("Invalid path.")
        p=self.root/rel
        if any(x.startswith(".") for x in Path(rel).parts): raise ValueError("Hidden files are excluded.")
        for q in [p,*p.parents]:
            if q==self.root: break
            if q.is_symlink(): raise ValueError("Symbolic links are excluded.")
        if not p.resolve().is_relative_to(self.root) or (not any_file and p.suffix.lower()!=".md"): raise ValueError("Invalid note path.")
        return p
    def browse(self,rel=""):
        if not self.root: return {"path":"","entries":[]}
        folder=self.resolve(rel,any_file=True) if rel else self.root
        if not folder.is_dir(): raise ValueError("Select a vault folder.")
        entries=[]
        for p in sorted(folder.iterdir(),key=lambda p:(not p.is_dir(),p.name.casefold())):
            if p.name.startswith(".") or p.is_symlink() or not p.resolve().is_relative_to(self.root): continue
            if p.is_dir() or p.is_file():
                entries.append({"name":p.name,"path":p.relative_to(self.root).as_posix(),"directory":p.is_dir(),"size":p.stat().st_size if p.is_file() else None})
            if len(entries)>=5000: break
        return {"path":rel,"entries":entries}
    def download_file(self,rel):
        p=self.resolve(rel,any_file=True)
        if not p.is_file() or p.stat().st_size>20_000_000: raise ValueError("File is not available or exceeds 20 MB.")
        return p.read_bytes()
    def agent_context(self,d):
        if d.get("consent") is not True: raise ValueError("Approve sending the selected context to the local model.")
        prompt=textfield(d,"prompt",5000)
        if not prompt: raise ValueError("Enter a request.")
        paths=d.get("paths",[])
        if not isinstance(paths,list) or len(paths)>5 or any(not isinstance(x,str) for x in paths): raise ValueError("Choose up to five Markdown notes.")
        org=textfield(d,"organization",180)
        parts=[]; sources=[]
        if d.get("include_summary") is True:
            scan=self.scan()
            get=lambda k: [r for r in scan[k] if not org or r["organization"]==org]
            tasks=get("tasks"); projects=get("projects"); tx=get("transactions")
            financial={k:str(sum((Decimal(r["amount"]) for r in tx if r["kind"]==k),Decimal(0))) for k in ("income","expense")}
            summary={"date":date.today().isoformat(),"organization":org or "All organizations","project_count":len(projects),"open_tasks":sum(not x["done"] for x in tasks),"completed_tasks":sum(x["done"] for x in tasks),"recorded_financial_activity_usd":financial,"projects":[{k:x.get(k) for k in ("title","status","due","path")} for x in projects[:15]],"open_task_list":[{k:x.get(k) for k in ("title","due","path")} for x in sorted((t for t in tasks if not t["done"]),key=lambda x:x.get("due") or "9999")[:20]],"upcoming_events":[{k:x.get(k) for k in ("title","date","path")} for x in sorted(get("events"),key=lambda x:x.get("date") or "9999") if x.get("date","")>=date.today().isoformat()][:12],"notes":"Counts are computed from recognized records; detail lists are capped. Not a bank balance."}
            if self.root and (self.root.name=="DemoVault" or "FICTIONAL_Test_Vault" in self.root.name): summary["data_status"]="FICTIONAL DEMONSTRATION; not real business data"
            parts.append("Executive summary:\n"+json.dumps(summary,ensure_ascii=False));sources.append("Computed executive summary")
        for path in dict.fromkeys(paths):
            note=self.read(path)
            parts.append("Source: "+path+"\n"+note["text"][:2500]);sources.append(path)
        return prompt,"\n\n".join(parts)[:20000],sources
    def scan(self):
        results={"notes":[],"projects":[],"tasks":[],"transactions":[],"events":[],"goals":[],"warnings":[]}
        if not self.root: return results
        seen=0; skipped=0; truncated=False
        for directory, dirs, files in os.walk(self.root,followlinks=False):
            dirs[:]=sorted(d for d in dirs if not d.startswith(".") and not (Path(directory)/d).is_symlink())
            for name in sorted(files):
                p=Path(directory)/name
                if not name.lower().endswith(".md") or name.startswith(".") or p.is_symlink(): continue
                if seen>=MAX_NOTES: truncated=True; break
                seen+=1
                try:
                    if not p.resolve().is_relative_to(self.root) or p.stat().st_size>MAX_FILE: skipped+=1; continue
                    raw=p.read_bytes(); t=raw.decode("utf-8-sig")
                except (OSError,UnicodeError): skipped+=1; continue
                rel=p.relative_to(self.root).as_posix()
                props,lines,start=parse(t)
                title=str(props.get("title") or p.stem)
                org=str(props.get("organization") or props.get("entity") or "Unassigned")
                kind=str(props.get("type","")).lower()
                if not kind and self.project_folder and rel.startswith(self.project_folder.replace("\\","/")+"/"): kind="project"
                if not kind and self.transaction_folder and rel.startswith(self.transaction_folder.replace("\\","/")+"/"): kind="transaction"
                managed=rel.startswith(MANAGED+"/") and props.get("ordodesk")=="1"
                rev=fingerprint(raw)
                rec={"path":rel,"title":title,"organization":org,"type":kind,"managed":managed,"revision":rev}
                for key in FIELDS-{"title","type","organization"}:
                    if key in props: rec[key]=str(props[key])
                rec["due"]=iso(rec.get("due")); rec["date"]=iso(rec.get("date")); rec["status"]=str(rec.get("status") or "unspecified").lower()
                results["notes"].append({**rec,"excerpt":" ".join(lines[start:])[:220]})
                if kind=="project": results["projects"].append(rec)
                if kind=="event": results["events"].append(rec)
                if kind=="goal": results["goals"].append(rec)
                if kind=="transaction":
                    amt=money(rec.get("amount"))
                    if amt is not None and amt>0 and rec["date"] and rec.get("kind") in ("income","expense"):
                        results["transactions"].append({**rec,"amount":str(amt)})
                    else: results["warnings"].append("Skipped invalid transaction: "+rel)
                in_fence=False
                for i,line in enumerate(lines[start:],start):
                    if re.match(r"^\s*(```|~~~)",line): in_fence=not in_fence; continue
                    if in_fence: continue
                    m=CHECK.match(line)
                    if not m: continue
                    body=m[3]; due=re.search(r"(?:📅\s*|\[due::\s*)(\d{4}-\d{2}-\d{2})",body)
                    if not due: due=re.search(r"\bdue::\s*(\d{4}-\d{2}-\d{2})",body)
                    recurring="🔁" in body or "[repeat::" in body or "[recurrence::" in body
                    results["tasks"].append({**rec,"title":body,"line":i,"done":m[2].lower()=="x","due":iso(due[1]) if due else rec["due"] if kind=="task" else "","editable":managed and not recurring,"recurring":recurring})
            if truncated: break
        if skipped: results["warnings"].append(f"{skipped} unreadable or oversized notes skipped.")
        if truncated: results["warnings"].append(f"Scan limited to {MAX_NOTES} notes.")
        return results
    def read(self,rel):
        p=self.resolve(rel)
        if p.stat().st_size>MAX_FILE: raise ValueError("Note exceeds size limit.")
        return {"path":rel,"text":p.read_text(encoding="utf-8-sig")}
    def create(self,d):
        if not self.root or not self.write: raise ValueError("Enable managed writes in Settings.")
        kind=textfield(d,"type"); title=textfield(d,"title",160)
        if kind not in TYPES or not title: raise ValueError("Choose a record type and title.")
        props={"ordodesk":"1","type":kind,"title":title,"organization":textfield(d,"organization",120) or "Unassigned"}
        for k in FIELDS-{"type","title","organization","description"}:
            v=textfield(d,k)
            if v:
                if k in ("date","due","start","end") and not iso(v): raise ValueError("Invalid "+k)
                props[k]=v
        if kind=="transaction":
            amt=money(props.get("amount"))
            if amt is None or amt<=0 or not props.get("date") or props.get("kind") not in ("income","expense"): raise ValueError("Transaction requires positive amount, date and income/expense.")
            props["amount"]=str(amt)
        if kind=="event" and not props.get("date"): raise ValueError("Event requires a date.")
        if kind=="goal":
            target=money(props.get("target")); current=money(props.get("current"))
            if target is None or target<=0 or current is None or current<0: raise ValueError("Goal requires a positive target and nonnegative current value.")
        body=textfield(d,"description",20000)
        if kind=="task":
            if "\n" in title or "\r" in title: raise ValueError("Task title must be one line.")
            body="- [ ] "+title+(" 📅 "+props["due"] if props.get("due") else "")+"\n\n"+body
        data="---\n"+"\n".join(k+": "+json.dumps(v,ensure_ascii=False) for k,v in props.items())+"\n---\n\n# "+title+"\n\n"+body+"\n"
        slug=re.sub(r"[^\w-]+","-",title,flags=re.UNICODE).strip("-")[:60] or kind
        rel=f"{MANAGED}/{kind}s/{slug}-{uuid.uuid4().hex[:10]}.md"
        p=self.resolve(rel); p.parent.mkdir(parents=True,exist_ok=True)
        with p.open("xb") as f: f.write(data.encode())
        return {"path":rel}
    def toggle(self,d):
        if not self.write: raise ValueError("Managed writes are disabled.")
        rel=d.get("path"); p=self.resolve(rel)
        if not rel.startswith(MANAGED+"/"): raise ValueError("Existing vault notes are read-only.")
        raw=p.read_bytes()
        if fingerprint(raw)!=d.get("revision"): raise ValueError("Note changed. Refresh and retry.")
        text=raw.decode("utf-8-sig"); props,lines,start=parse(text)
        if props.get("ordodesk")!="1": raise ValueError("Not an OrdoDesk record.")
        idx=d.get("line")
        if type(idx) is not int or not start<=idx<len(lines) or type(d.get("done")) is not bool: raise ValueError("Invalid task.")
        m=CHECK.match(lines[idx])
        if not m or any(s in m[3] for s in ("🔁","[repeat::","[recurrence::")): raise ValueError("Recurring or invalid task; edit in Obsidian.")
        preserved=text.splitlines(keepends=True)
        # Preserve all bytes outside checkbox character including CRLF and BOM.
        line=preserved[idx]; offset=len(m[1]); preserved[idx]=line[:offset]+("x" if d["done"] else " ")+line[offset+1:]
        updated="".join(preserved).encode("utf-8")
        if raw.startswith(b"\xef\xbb\xbf"): updated=b"\xef\xbb\xbf"+updated
        if p.read_bytes()!=raw: raise ValueError("Note changed. Refresh and retry.")
        atomic(p,updated); return {"ok":True}
    def edit(self,d):
        if not self.write: raise ValueError("Managed writes are disabled.")
        rel=d.get("path"); p=self.resolve(rel); raw=p.read_bytes()
        if not rel.startswith(MANAGED+"/") or parse(raw.decode("utf-8-sig"))[0].get("ordodesk")!="1": raise ValueError("Existing vault notes are read-only.")
        if fingerprint(raw)!=d.get("revision"): raise ValueError("Note changed. Refresh and retry.")
        content=d.get("text")
        if not isinstance(content,str) or len(content.encode())>MAX_FILE or parse(content)[0].get("ordodesk")!="1": raise ValueError("Preserve ordodesk: 1 and size limit.")
        if p.read_bytes()!=raw: raise ValueError("Note changed. Refresh and retry.")
        atomic(p,content.encode()); return {"ok":True}

DEMO_ENTITIES=[{"id":"demo-alder","name":"FICTIONAL DEMO - Alder Workshop","type":"Fictional","reference":""},{"id":"demo-birch","name":"FICTIONAL DEMO - Birch Studio","type":"Fictional","reference":""}]
def erp_scope(server):
    if server.vault.root and server.vault.root== (HOME/"DemoVault").resolve():
        return server.demo_erp,DEMO_ENTITIES
    return server.erp,(server.accounts.public() or {}).get("entities",[])
def seed_demo(erp):
    entity=DEMO_ENTITIES[0]["id"]
    if erp.list([entity])["records"]:return
    def c(kind,title,**data):return erp.create(entity,kind,"DEMO - "+title,data)["id"]
    obj=c("objective","Workshop development",status="active");c("key_result","Training",objective=obj,current="12",target="20",unit="records")
    person=c("person","Fictional manager",role="Manager",status="active");p=c("project","Renovation",owner=person,status="active",start="2026-12-01",due="2026-12-23");c("milestone","Inspection",project=p,due="2026-12-20",status="planned")
    c("task","Review checklist",project=p,owner=person,due="2026-12-20",status="active");c("sop","Inventory procedure",description="1. Count stock. 2. Record variance.",status="active")
    c("workflow","Purchase review",description="Draft → Review → Approve",status="planned");c("appointment","Manager appointment",person=person,office="Manager",date="2026-12-01",status="active")
    r=c("resolution","Fictional resolution",date="2026-12-01",status="pending");c("approval","Review resolution",resolution=r,person=person,date="2026-12-02",status="pending")
    c("minutes","Fictional minutes",date="2026-12-02",description="Sample meeting record",status="draft");c("document","Sample register",reference="DEMO-001",status="active")
    stock=c("stock","Sample boxes",sku="DEMO-BOX",unit="each",reorder="5");c("movement","Receive sample boxes",stock=stock,direction="receive",quantity="25",date="2026-12-05");c("purchase","Sample order",supplier="Fictional supplier",stock=stock,quantity="10",unit_cost="4.50",status="planned")
    c("asset","Sample equipment",value="500",status="active");c("email","Fictional email",direction="outgoing",address="fictional@example.invalid",date="2026-12-10",status="draft",description="Fictional correspondence.")
    c("meeting","Planning meeting",date="2026-12-20");c("event","Seed planning",date="2026-12-22",calendar="agricultural")
    cash=erp.create_account(entity,{"code":"1000","name":"DEMO cash","type":"asset"})["id"];income=erp.create_account(entity,{"code":"4000","name":"DEMO income","type":"income"})["id"];expense=erp.create_account(entity,{"code":"5000","name":"DEMO expenses","type":"expense"})["id"]
    erp.post(entity,{"date":"2026-12-03","memo":"FICTIONAL receipt","lines":[{"account":cash,"debit":"1250","credit":"0"},{"account":income,"credit":"1250","debit":"0"}]})
    erp.post(entity,{"date":"2026-12-04","memo":"FICTIONAL purchase","lines":[{"account":expense,"debit":"250","credit":"0"},{"account":cash,"credit":"250","debit":"0"}]})
    c("budget","Expense budget",account=expense,period="2026-12",amount="500")
    erp.generate_report(entity)
    other=DEMO_ENTITIES[1]["id"]
    project=erp.create(other,"project","DEMO - Studio archive",{"status":"active","start":"2026-12-10","due":"2026-12-30"})["id"]
    erp.create(other,"task","DEMO - Studio review",{"project":project,"due":"2026-12-27","status":"planned"})
    a=erp.create_account(other,{"code":"1000","name":"DEMO studio cash","type":"asset"})["id"]
    b=erp.create_account(other,{"code":"4000","name":"DEMO studio income","type":"income"})["id"]
    erp.post(other,{"date":"2026-12-10","memo":"FICTIONAL studio receipt","lines":[{"account":a,"debit":"350","credit":"0"},{"account":b,"debit":"0","credit":"350"}]})
class OrdoHTTPServer(ThreadingHTTPServer):
    last_tick=0
    def service_actions(self):
        if time.monotonic()-self.last_tick>30:
            self.last_tick=time.monotonic()
            try:
                with LOCK:
                    erp,entities=erp_scope(self);ids=[e["id"] for e in entities];erp.tick(ids)
                    council=self.demo_council if erp is self.demo_erp else self.council
                    council.workflow.tick(ids);council.workflow.worker(ids)
            except (OSError,ValueError,KeyError,sqlite3.Error):pass
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def respond(self,data,code=200,mime="application/json; charset=utf-8"):
        if not isinstance(data,bytes): data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type",mime)
        self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        self.send_header("Content-Length",str(len(data))); self.end_headers(); self.wfile.write(data)
    def valid(self):
        return self.headers.get("Host")==f"127.0.0.1:{self.server.server_port}"
    def do_GET(self):
        if not self.valid(): return self.respond({"error":"Invalid host"},403)
        path=urlsplit(self.path).path
        static={"/":("index.html","text/html; charset=utf-8"),"/style.css":("style.css","text/css"),"/app.js":("app.js","application/javascript"),"/icc.js":("icc.js","application/javascript")}
        if path in static:
            filename,mime=static[path]; return self.respond((HOME/"static"/filename).read_bytes(),mime=mime)
        if path.startswith("/portrait/"):
            person=self.server.council.people.get(path.rsplit("/",1)[1])
            if person:
                portrait=HOME/"PersonnelRegistry"/person["portrait"]
                if portrait.is_file():return self.respond(portrait.read_bytes(),mime="image/png")
        if path=="/api/session":
            a=self.server.accounts; authorized=a.valid(self.headers.get("X-Ordo-Token"))
            return self.respond({"bootstrap":TOKEN,"needs_setup":a.record is None,"account":a.public() if authorized else None,"desktop":getattr(self.server,"desktop",False)})
        if not self.server.accounts.valid(self.headers.get("X-Ordo-Token")): return self.respond({"error":"Sign in required"},403)
        with LOCK:
            if path=="/api/settings": return self.respond(self.server.vault.settings())
            if path=="/api/erp/state":
                erp,entities=erp_scope(self.server);out=erp.list([e["id"] for e in entities]);out["entities"]=entities;return self.respond(out)
            if path=="/api/scan": return self.respond(self.server.vault.scan())
        if path=="/api/ai/models":
            try: return self.respond(self.server.ai.models())
            except (ValueError,OSError) as e: return self.respond({"error":str(e)},400)
        self.respond({"error":"Not found"},404)
    def do_POST(self):
        if not self.valid() or self.headers.get("Origin")!=f"http://127.0.0.1:{self.server.server_port}": return self.respond({"error":"Unauthorized"},403)
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=MAX_FILE+10000: raise ValueError("Invalid request size.")
            d=json.loads(self.rfile.read(n))
            if not isinstance(d,dict): raise ValueError("Invalid request.")
            path=urlsplit(self.path).path; v=self.server.vault; a=self.server.accounts; token=self.headers.get("X-Ordo-Token")
            if path in ("/api/account/setup","/api/account/login"):
                if token!=TOKEN:return self.respond({"error":"Unauthorized"},403)
                with LOCK:out=a.setup(d) if path.endswith("setup") else a.login(d)
                return self.respond(out)
            if not a.valid(token):return self.respond({"error":"Sign in required"},403)
            if path=="/api/account/logout":
                with LOCK:a.logout(token);v.write=False
                return self.respond({"ok":True})
            if path=="/api/account/entity":
                with LOCK:return self.respond(a.add_entity(d))
            if path=="/api/account/select":
                with LOCK:return self.respond(a.select_entity(d))
            if path=="/api/account/profile":
                with LOCK:return self.respond(a.update_profile(d))
            if path.startswith("/api/icc/"):
                with LOCK:
                    erp,entities=erp_scope(self.server);entity=d.get("entity")
                    if entity not in [x["id"] for x in entities]:raise ValueError("Select a registered entity for ICC.")
                    council=self.server.demo_council if erp is self.server.demo_erp else self.server.council
                    if path.endswith("/import") or path.rsplit("/",1)[-1] in ("silo-preview","silo-grant","silo-refresh"):
                        return self.respond(council.dispatch(entity,path.rsplit("/",1)[-1],d,v))
                return self.respond(council.dispatch(entity,path.rsplit("/",1)[1],d))
            if path.startswith("/api/erp/"):
                with LOCK:
                    erp,entities=erp_scope(self.server);entity=d.get("entity")
                    if entity not in [e["id"] for e in entities]:raise ValueError("Select a registered entity.")
                    op=path.rsplit("/",1)[1]
                    if op=="create":out=erp.create(entity,d.get("kind"),d.get("title"),d.get("data"))
                    elif op=="update":out=erp.update(entity,d.get("id"),d.get("version"),d.get("title"),d.get("data"))
                    elif op=="restore":out=erp.restore(entity,d.get("audit_id"))
                    elif op=="account":out=erp.create_account(entity,d)
                    elif op=="journal":out=erp.post(entity,d)
                    elif op=="reverse":out=erp.reverse(entity,d.get("id"),d.get("date"))
                    elif op=="rewards":out=erp.initialize_rewards(entity,d)
                    elif op=="report":out=erp.generate_report(entity)
                    elif op=="tick":erp.tick([entity]);out={"ok":True}
                    elif op=="import-email":
                        raw=textfield(d,"raw",1000000);msg=email.message_from_string(raw,policy=email.policy.default)
                        subject=str(msg.get("Subject","Untitled email"))[:180]
                        fromaddr=str(msg.get("From",""))[:500]
                        try:when=email.utils.parsedate_to_datetime(str(msg.get("Date"))).date().isoformat()
                        except (ValueError,TypeError,OverflowError):when=date.today().isoformat()
                        body=msg.get_body(preferencelist=("plain",))
                        text=body.get_content() if body else ""
                        out=erp.create(entity,"email",subject,{"direction":"incoming","address":fromaddr,"date":when,"status":"received","description":str(text)[:20000]})
                    else: return self.respond({"error":"Not found"},404)
                    return self.respond(out)
            if path=="/api/browser/open":
                if not getattr(self.server,"desktop",False):raise ValueError("Start OrdoDesk Desktop to use its browser.")
                url=textfield(d,"url",2048)
                if url and (urlsplit(url).scheme not in ("http","https") or not urlsplit(url).hostname or urlsplit(url).username or urlsplit(url).password):raise ValueError("Enter an HTTP or HTTPS address.")
                self.server.browser_requests.put(url)
                return self.respond({"queued":True})
            if path=="/api/ai/start": return self.respond(self.server.ai.start())
            if path=="/api/ai/stop": self.server.ai.stop(); return self.respond({"running":False})
            if path=="/api/ai/ask":
                with LOCK:
                    prompt,context,sources=v.agent_context(d)
                    if d.get("include_summary") is True:
                        erp,entities=erp_scope(self.server);name=d.get("organization","")
                        ids=[e["id"] for e in entities if not name or e["name"]==name]
                        with erp.db() as c:
                            briefs=[e["name"]+"\n"+erp.brief(c,e["id"]) for e in entities if e["id"] in ids]
                        context=(context[:12000]+"\nEntity ERP summaries:\n"+"\n\n".join(briefs)[:8000]);sources.extend("ERP: "+e["name"] for e in entities if e["id"] in ids)
                out=self.server.ai.ask(d.get("model"),prompt,context); out["sources"]=sources
                return self.respond(out)
            with LOCK:
                if path=="/api/connect":
                    v.connect(**d); out=v.settings()
                elif path=="/api/disconnect": v.disconnect(); out=v.settings()
                elif path=="/api/read": out=v.read(d.get("path"))
                elif path=="/api/browse": out=v.browse(d.get("path",""))
                elif path=="/api/download": return self.respond(v.download_file(d.get("path")),mime="application/octet-stream")
                elif path=="/api/demo":
                    v.connect(str(HOME/"DemoVault"),write=d.get("write") is True); seed_demo(self.server.demo_erp); out=v.settings()
                elif path in ("/api/create","/api/toggle","/api/edit"):
                    old=v.read(d["path"]) if path!="/api/create" else None
                    out=v.create(d) if path=="/api/create" else v.toggle(d) if path=="/api/toggle" else v.edit(d)
                    rel=out.get("path") or d.get("path");new=v.read(rel)
                    erp,entities=erp_scope(self.server);org=str(parse(new["text"])[0].get("organization",""))
                    entity=next((e["id"] for e in entities if e["name"]==org),None)
                    if entity:
                        with erp.db() as c:erp.audit(c,entity,"vault_"+path.rsplit("/",1)[1],rel,old,new)
                else: return self.respond({"error":"Not found"},404)
            self.respond(out)
        except (ValueError,OSError,TypeError,KeyError,sqlite3.Error) as e: self.respond({"error":str(e)},400)

def make_server(port=8765,config=None,desktop=False):
    config=Path(config or Path.home()/".ordodesk"/"settings.json")
    vault=Vault(config);vault.load()
    server=OrdoHTTPServer(("127.0.0.1",port),Handler)
    server.vault=vault;server.ai=LocalAI();server.accounts=Accounts(config.parent/"account.json")
    server.desktop=desktop;server.browser_requests=queue.Queue();server.erp=ERP(config.parent/"enterprise.sqlite3");server.demo_erp=ERP(config.parent/"fictional-demo.sqlite3")
    server.council=Council(config.parent/"icc.sqlite3",HOME/"PersonnelRegistry",server.ai);server.demo_council=Council(config.parent/"icc-demo.sqlite3",HOME/"PersonnelRegistry",server.ai)
    return server

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--port",type=int,default=8765);ap.add_argument("--no-browser",action="store_true");ap.add_argument("--config",default=str(Path.home()/".ordodesk"/"settings.json"));args=ap.parse_args()
    with make_server(args.port,args.config) as server:
        print(f"OrdoDesk server: http://127.0.0.1:{server.server_port}",flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass
        finally:server.ai.stop()
if __name__=="__main__":main()
