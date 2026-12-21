"""Entity-scoped local ERP. SQLite only; no vault or network writes."""
import sqlite3,json,uuid,datetime as dt,calendar,decimal,re
from pathlib import Path
from contextlib import contextmanager

SCHEMAS={
"objective":("executive","Strategic objective",[("owner","Owner","text"),("start","Start","date"),("due","Due","date"),("status","Status","status"),("description","Description","textarea")]),
"key_result":("executive","Key result",[("objective","Objective","ref:objective"),("current","Current","number"),("target","Target","positive"),("unit","Unit","text"),("due","Due","date")]),
"project":("projects","Project",[("owner","Owner","ref:person"),("status","Status","status"),("start","Start","date"),("due","Due","date"),("depends","Dependency","ref:project"),("description","Description","textarea")]),
"milestone":("projects","Milestone",[("project","Project","ref:project"),("due","Due","date"),("status","Status","status"),("depends","Dependency","ref:milestone")]),
"sop":("operations","SOP",[("owner","Owner","ref:person"),("status","Status","status"),("description","Procedure","textarea")]),
"workflow":("operations","Workflow",[("owner","Owner","ref:person"),("status","Status","status"),("description","Steps","textarea")]),
"task":("operations","Task",[("owner","Owner","ref:person"),("project","Project","ref:project"),("workflow","Workflow","ref:workflow"),("step","Step","number"),("due","Due","date"),("status","Status","status"),("description","Description","textarea")]),
"recurring":("operations","Recurring task",[("owner","Owner","ref:person"),("project","Project","ref:project"),("next_date","Next occurrence","date"),("frequency","Frequency","frequency"),("status","Status","status"),("description","Description","textarea")]),
"person":("personnel","Person / officer",[("role","Office / position","text"),("employee_type","Capacity","text"),("email","Email","text"),("manager","Reports to","ref:person"),("status","Status","status")]),
"assignment":("personnel","Assignment",[("person","Person","ref:person"),("project","Project","ref:project"),("due","Due","date"),("status","Status","status"),("description","Assignment","textarea")]),
"appointment":("personnel","Appointment",[("person","Person","ref:person"),("office","Office","text"),("date","Effective date","date"),("status","Status","status"),("description","Instrument","textarea")]),
"resolution":("governance","Resolution",[("reference","Reference","text"),("date","Date","date"),("status","Status","approval"),("description","Text","textarea")]),
"minutes":("governance","Minutes",[("date","Date","date"),("owner","Recorder","ref:person"),("status","Status","approval"),("description","Minutes","textarea")]),
"approval":("governance","Approval",[("resolution","Resolution","ref:resolution"),("person","Approver","ref:person"),("date","Date","date"),("status","Decision","approval"),("description","Notes","textarea")]),
"document":("records","Document register entry",[("reference","Reference","text"),("path","Vault path","text"),("date","Date","date"),("category","Category","text"),("status","Status","record_status"),("description","Description","textarea")]),
"asset":("inventory","Asset",[("reference","Asset ID","text"),("location","Location","text"),("date","Acquired","date"),("value","Recorded value (USD)","number"),("status","Status","status")]),
"stock":("inventory","Stock item",[("sku","SKU","text"),("unit","Unit","text"),("location","Location","text"),("reorder","Reorder level","number")]),
"movement":("inventory","Stock movement",[("stock","Stock item","ref:stock"),("direction","Movement","movement"),("quantity","Quantity","positive"),("date","Date","date"),("reference","Reference","text")]),
"purchase":("inventory","Purchase order",[("supplier","Supplier","text"),("stock","Stock item","ref:stock"),("quantity","Quantity","positive"),("unit_cost","Unit price (USD)","number"),("due","Due","date"),("status","Status","status")]),
"email":("communications","Email / draft",[("direction","Direction","direction"),("address","Correspondent","text"),("date","Date","date"),("status","Status","message_status"),("description","Message","textarea")]),
"correspondence":("communications","Correspondence",[("address","Correspondent","text"),("date","Date","date"),("reference","Reference","text"),("status","Status","message_status"),("description","Message","textarea")]),
"meeting":("communications","Meeting",[("date","Date","date"),("time","Time","text"),("owner","Organizer","ref:person"),("description","Agenda","textarea")]),
"event":("calendar","Calendar event",[("date","Date","date"),("time","Time","text"),("calendar","Calendar","calendar"),("description","Description","textarea")]),
"budget":("finance","Budget",[("account","Ledger account","ref:account"),("period","Month","month"),("amount","Budget (USD)","positive")]),
"report_schedule":("intelligence","Report schedule",[("frequency","Frequency","frequency"),("next_date","Next date","date"),("time","Time (local)","time"),("status","Status","status")]),
"report":("intelligence","Report",[("date","Date","date"),("description","Report","textarea")]),
}
OPTIONS={"status":["planned","active","on hold","completed"],"approval":["draft","pending","approved","rejected"],"record_status":["active","archived"],"message_status":["draft","received","sent","filed"],"frequency":["daily","weekly","monthly","quarterly","annual"],"movement":["receive","issue"],"direction":["incoming","outgoing"],"calendar":["business","agricultural","ecclesiastical"]}
REQUIRED={"key_result":["objective","current","target"],"milestone":["project","due"],"task":["due"],"recurring":["next_date","frequency"],"approval":["resolution","person","date","status"],"stock":["sku","unit"],"movement":["stock","direction","quantity","date"],"purchase":["supplier","stock","quantity","unit_cost"],"event":["date","calendar"],"meeting":["date"],"budget":["account","period","amount"],"report_schedule":["next_date","frequency","time"]}
ACCOUNT_TYPES=["asset","liability","equity","income","expense"]
def today():return dt.date.today().isoformat()
def stamp():return dt.datetime.now(dt.timezone.utc).isoformat()
def uid():return uuid.uuid4().hex
def clean(x,limit=2000,required=False):
    if not isinstance(x,str) or len(x)>limit or "\x00" in x:raise ValueError("Invalid field.")
    x=x.strip()
    if required and not x:raise ValueError("Required field is missing.")
    return x
def number(x,positive=False):
    try:v=decimal.Decimal(str(x))
    except decimal.InvalidOperation:raise ValueError("Invalid numeric value.")
    if not v.is_finite() or abs(v)>decimal.Decimal("1000000000") or (positive and v<=0) or (not positive and v<0):raise ValueError("Invalid numeric value.")
    return str(v)
def cents(x):
    v=decimal.Decimal(number(x))
    if v!=v.quantize(decimal.Decimal(".01")):raise ValueError("Amounts must have no more than two decimal places.")
    return int(v*100)
def dateval(x):return dt.date.fromisoformat(x).isoformat()
def advance(value,frequency):
    d=dt.date.fromisoformat(value)
    if frequency=="daily":return (d+dt.timedelta(days=1)).isoformat()
    if frequency=="weekly":return (d+dt.timedelta(days=7)).isoformat()
    n={"monthly":1,"quarterly":3,"annual":12}[frequency]
    y,m=divmod(d.year*12+d.month-1+n,12);m+=1
    return dt.date(y,m,min(d.day,calendar.monthrange(y,m)[1])).isoformat()
class ERP:
    def __init__(self,path):
        self.path=Path(path);self.path.parent.mkdir(parents=True,exist_ok=True)
        with self.db() as c:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,entity TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,data TEXT NOT NULL,version INTEGER NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS records_entity ON records(entity,kind);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,entity TEXT NOT NULL,action TEXT NOT NULL,record TEXT NOT NULL,old TEXT,new TEXT,at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,entity TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,UNIQUE(entity,code));
            CREATE TABLE IF NOT EXISTS journals(id TEXT PRIMARY KEY,entity TEXT NOT NULL,date TEXT NOT NULL,memo TEXT NOT NULL,reversal_of TEXT UNIQUE,created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY AUTOINCREMENT,journal TEXT NOT NULL REFERENCES journals(id),account TEXT NOT NULL REFERENCES accounts(id),debit INTEGER NOT NULL,credit INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS reward_rules(entity TEXT PRIMARY KEY,amount INTEGER NOT NULL,cap INTEGER NOT NULL,created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY AUTOINCREMENT,entity TEXT NOT NULL,task TEXT NOT NULL,amount INTEGER NOT NULL,reason TEXT NOT NULL,date TEXT NOT NULL,created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS occurrences(template TEXT NOT NULL,date TEXT NOT NULL,record TEXT NOT NULL,PRIMARY KEY(template,date));
            """)
    @contextmanager
    def db(self):
        c=sqlite3.connect(self.path,timeout=10);c.row_factory=sqlite3.Row;c.execute("PRAGMA foreign_keys=ON")
        try:
            with c:yield c
        finally:c.close()
    def audit(self,c,entity,action,record,old=None,new=None):
        c.execute("INSERT INTO audit(entity,action,record,old,new,at) VALUES(?,?,?,?,?,?)",(entity,action,record,json.dumps(old) if old is not None else None,json.dumps(new) if new is not None else None,stamp()))
    def decode(self,r):
        d=dict(r);d["data"]=json.loads(d["data"]);return d
    def row(self,c,id,entity,kind=None):
        r=c.execute("SELECT * FROM records WHERE id=? AND entity=?",(id,entity)).fetchone()
        if not r or (kind and r["kind"]!=kind):raise ValueError("Record reference not found in this entity.")
        return self.decode(r)
    def list(self,entities):
        if not entities:return {"records":[],"accounts":[],"journals":[],"lines":[],"audit":[],"rules":[],"rewards":[],"schema":SCHEMAS,"options":OPTIONS}
        marks=",".join("?" for _ in entities)
        with self.db() as c:
            result={}
            for name,table in [("records","records"),("accounts","accounts"),("journals","journals"),("audit","audit"),("rules","reward_rules"),("rewards","rewards")]:
                rows=c.execute(f"SELECT * FROM {table} WHERE entity IN ({marks}) ORDER BY "+("id DESC" if name=="audit" else "rowid DESC"),entities).fetchall()
                result[name]=[self.decode(r) if name=="records" else dict(r) for r in rows]
            result["lines"]=[dict(r) for r in c.execute(f"SELECT l.*,j.entity,j.date FROM lines l JOIN journals j ON l.journal=j.id WHERE j.entity IN ({marks})",entities)]
            result["schema"]=SCHEMAS;result["options"]=OPTIONS;return result
    def validate(self,c,entity,kind,title,fields,id=None):
        if kind not in SCHEMAS or not isinstance(fields,dict):raise ValueError("Invalid record type.")
        title=clean(title,180,True);data={}
        for key,label,typ in SCHEMAS[kind][2]:
            x=fields.get(key,"");x=clean(x,20000 if typ=="textarea" else 500,key in REQUIRED.get(kind,[]))
            if not x:
                if key=="status" and typ=="status":x="planned"
                else:continue
            if typ in OPTIONS and x not in OPTIONS[typ]:raise ValueError("Invalid "+label)
            if typ=="date":x=dateval(x)
            if typ=="month":
                if not re.fullmatch(r"\d{4}-\d{2}",x):raise ValueError("Invalid month.")
                dateval(x+"-01")
            if typ=="time":dt.time.fromisoformat(x)
            if typ in ("number","positive"):x=number(x,typ=="positive")
            if typ.startswith("ref:"):
                k=typ[4:]
                if k=="account":
                    if not c.execute("SELECT 1 FROM accounts WHERE id=? AND entity=?",(x,entity)).fetchone():raise ValueError("Ledger account does not belong to entity.")
                else:
                    ref=self.row(c,x,entity,k)
                    if id and k==kind and key in ("depends","manager"):
                        seen={id}
                        while ref:
                            if ref["id"] in seen:raise ValueError("Circular relationship.")
                            seen.add(ref["id"]);n=ref["data"].get(key)
                            ref=self.row(c,n,entity,k) if n else None
            data[key]=x
        if data.get("start") and data.get("due") and data["due"]<data["start"]:raise ValueError("Due date precedes start.")
        if kind=="movement":
            qty=decimal.Decimal(data["quantity"]);balance=self.stock_balance(c,entity,data["stock"])
            if data["direction"]=="issue" and qty>balance:raise ValueError("Insufficient inventory.")
        if kind=="budget":
            data["amount"]=str(decimal.Decimal(cents(data["amount"]))/100)
            for r in c.execute("SELECT * FROM records WHERE entity=? AND kind='budget'",(entity,)):
                r=self.decode(r)
                if r["id"]!=id and r["data"].get("account")==data["account"] and r["data"].get("period")==data["period"]:raise ValueError("A budget already exists for this account and period.")
        return title,data
    def stock_balance(self,c,entity,stock):
        total=decimal.Decimal(0)
        for r in c.execute("SELECT data FROM records WHERE entity=? AND kind='movement'",(entity,)):
            d=json.loads(r[0])
            if d.get("stock")==stock:total+=decimal.Decimal(d["quantity"])*(1 if d["direction"]=="receive" else -1)
        return total
    def insert(self,c,entity,kind,title,data):
        id=uid();now=stamp()
        c.execute("INSERT INTO records VALUES(?,?,?,?,?,?,?,?)",(id,entity,kind,title,json.dumps(data),1,now,now))
        rec=self.row(c,id,entity);self.audit(c,entity,"create",id,new=rec)
        return rec
    def create(self,entity,kind,title,data):
        with self.db() as c:
            title,data=self.validate(c,entity,kind,title,data);return self.insert(c,entity,kind,title,data)
    def update(self,entity,id,version,title,fields):
        with self.db() as c:
            old=self.row(c,id,entity);kind=old["kind"]
            if old["version"]!=version:raise ValueError("Record changed. Refresh and retry.")
            if kind in ("movement","report"):raise ValueError("Posted record is append-only.")
            title,data=self.validate(c,entity,kind,title,fields,id)
            c.execute("UPDATE records SET title=?,data=?,version=version+1,updated=? WHERE id=? AND version=?",(title,json.dumps(data),stamp(),id,version))
            new=self.row(c,id,entity);self.audit(c,entity,"update",id,old,new)
            if kind=="task":self.reward_transition(c,entity,{**new,"data":{**new["data"],"due":old["data"].get("due","")}},old["data"].get("status")=="completed",data.get("status")=="completed")
            return new
    def restore(self,entity,audit_id):
        with self.db() as c:
            audit=c.execute("SELECT * FROM audit WHERE id=? AND entity=?",(audit_id,entity)).fetchone()
            if not audit or audit["action"] not in ("create","update"):raise ValueError("No restorable record version.")
            snapshot=json.loads(audit["old"] or audit["new"])
            current=self.row(c,audit["record"],entity)
        return self.update(entity,current["id"],current["version"],snapshot["title"],snapshot["data"])
    def create_account(self,entity,d):
        code=clean(d.get("code",""),30,True);name=clean(d.get("name",""),150,True);typ=d.get("type")
        if typ not in ACCOUNT_TYPES:raise ValueError("Invalid account type.")
        rec={"id":uid(),"entity":entity,"code":code,"name":name,"type":typ}
        with self.db() as c:
            try:c.execute("INSERT INTO accounts VALUES(?,?,?,?,?)",tuple(rec.values()))
            except sqlite3.IntegrityError:raise ValueError("Account code already exists.")
            self.audit(c,entity,"account_create",rec["id"],new=rec)
        return rec
    def post(self,entity,d,reverse=None):
        date=dateval(d.get("date",""));memo=clean(d.get("memo",""),500,True);lines=d.get("lines")
        if not isinstance(lines,list) or not 2<=len(lines)<=100:raise ValueError("Use 2–100 journal lines.")
        with self.db() as c:
            return self.post_tx(c,entity,date,memo,lines,reverse)
    def post_tx(self,c,entity,date,memo,lines,reverse):
        parsed=[]
        for l in lines:
            account=l.get("account");a=c.execute("SELECT 1 FROM accounts WHERE id=? AND entity=?",(account,entity)).fetchone()
            if not a:raise ValueError("Account does not belong to entity.")
            debit=cents(l.get("debit","0") or "0");credit=cents(l.get("credit","0") or "0")
            if (debit>0)==(credit>0):raise ValueError("Each line must contain exactly one positive debit or credit.")
            parsed.append((account,debit,credit))
        if sum(x[1] for x in parsed)!=sum(x[2] for x in parsed):raise ValueError("Journal is not balanced.")
        id=uid()
        c.execute("INSERT INTO journals VALUES(?,?,?,?,?,?)",(id,entity,date,memo,reverse,stamp()))
        c.executemany("INSERT INTO lines(journal,account,debit,credit) VALUES(?,?,?,?)",[(id,*r) for r in parsed])
        self.audit(c,entity,"journal_post",id,new={"memo":memo,"date":date,"lines":parsed,"reversal_of":reverse})
        return {"id":id}
    def reverse(self,entity,id,date):
        date=dateval(date)
        with self.db() as c:
            j=c.execute("SELECT * FROM journals WHERE id=? AND entity=?",(id,entity)).fetchone()
            if not j or date<j["date"] or j["reversal_of"] or c.execute("SELECT 1 FROM journals WHERE reversal_of=?",(id,)).fetchone():raise ValueError("Journal cannot be reversed.")
            lines=[{"account":r["account"],"debit":str(decimal.Decimal(r["credit"])/100),"credit":str(decimal.Decimal(r["debit"])/100)} for r in c.execute("SELECT * FROM lines WHERE journal=?",(id,))]
            return self.post_tx(c,entity,date,"Reversal: "+j["memo"],lines,id)
    def initialize_rewards(self,entity,d):
        amount=d.get("amount");cap=d.get("cap")
        if type(amount) is not int or type(cap) is not int or not 1<=amount<=100000 or cap<amount or cap>1000000:raise ValueError("Enter valid award amount and daily cap.")
        with self.db() as c:
            if c.execute("SELECT 1 FROM reward_rules WHERE entity=?",(entity,)).fetchone():raise ValueError("Reward rule already initialized.")
            c.execute("INSERT INTO reward_rules VALUES(?,?,?,?)",(entity,amount,cap,stamp()))
            self.audit(c,entity,"reward_rule_initialize",entity,new={"amount":amount,"cap":cap})
        return {"initialized":True}
    def reward_transition(self,c,entity,rec,was,done):
        if was==done:return
        rule=c.execute("SELECT * FROM reward_rules WHERE entity=?",(entity,)).fetchone()
        if not rule:return
        task=rec["id"];net=c.execute("SELECT COALESCE(SUM(amount),0) FROM rewards WHERE entity=? AND task=?",(entity,task)).fetchone()[0]
        if not done and net>0:amount=-net;reason="completion_undone"
        elif done and net==0 and rec["data"].get("due","")>today():
            used=c.execute("SELECT COALESCE(SUM(amount),0) FROM rewards WHERE entity=? AND date=? AND amount>0",(entity,today())).fetchone()[0]
            if used+rule["amount"]>rule["cap"]:
                self.audit(c,entity,"reward_daily_cap",task);return
            amount=rule["amount"];reason="completed_before_due"
        else:
            self.audit(c,entity,"reward_not_eligible",task);return
        c.execute("INSERT INTO rewards(entity,task,amount,reason,date,created) VALUES(?,?,?,?,?,?)",(entity,task,amount,reason,today(),stamp()))
        self.audit(c,entity,reason,task,new={"amount":amount})
    def brief(self,c,entity):
        rows=[self.decode(r) for r in c.execute("SELECT * FROM records WHERE entity=?",(entity,))]
        tasks=[r for r in rows if r["kind"]=="task"];projects=[r for r in rows if r["kind"]=="project"]
        text=[f"# Executive report — {today()}",f"Projects: {len(projects)}",f"Active projects: {sum(r['data'].get('status')=='active' for r in projects)}",f"Open tasks: {sum(r['data'].get('status')!='completed' for r in tasks)}","## Priorities"]
        text += ["- "+r["title"]+" — "+r["data"].get("due","") for r in sorted(tasks,key=lambda x:x["data"].get("due","")) if r["data"].get("status")!="completed" and r["data"].get("due","")<=today()]
        balances={"income":0,"expense":0}
        for r in c.execute("SELECT a.type,l.debit,l.credit FROM lines l JOIN accounts a ON a.id=l.account JOIN journals j ON j.id=l.journal WHERE j.entity=? AND j.date<=?",(entity,today())):
            if r["type"]=="income":balances["income"]+=r["credit"]-r["debit"]
            if r["type"]=="expense":balances["expense"]+=r["debit"]-r["credit"]
        text.extend(["## General ledger (USD)",f"Income: {decimal.Decimal(balances['income'])/100:.2f}",f"Expenses: {decimal.Decimal(balances['expense'])/100:.2f}",f"Net income: {decimal.Decimal(balances['income']-balances['expense'])/100:.2f}"])
        return "\n".join(text)
    def generate_report(self,entity):
        with self.db() as c:return self.insert(c,entity,"report","Executive report "+today(),{"date":today(),"description":self.brief(c,entity)})
    def tick(self,entities):
        if not entities:return
        with self.db() as c:
            for entity in entities:
                schedules=[self.decode(r) for r in c.execute("SELECT * FROM records WHERE entity=? AND kind IN ('recurring','report_schedule')",(entity,))]
                for r in schedules:
                    d=r["data"]
                    if d.get("status")!="active":continue
                    due=d["next_date"]
                    for _ in range(31):
                        if due>today() or (r["kind"]=="report_schedule" and due==today() and d["time"]>dt.datetime.now().strftime("%H:%M")):break
                        if not c.execute("SELECT 1 FROM occurrences WHERE template=? AND date=?",(r["id"],due)).fetchone():
                            if r["kind"]=="recurring":
                                data={k:v for k,v in d.items() if k in ("owner","project","description")};data.update(due=due,status="planned")
                                rec=self.insert(c,entity,"task",r["title"],data)
                            else:rec=self.insert(c,entity,"report",r["title"]+" "+due,{"date":today(),"description":self.brief(c,entity)})
                            c.execute("INSERT INTO occurrences VALUES(?,?,?)",(r["id"],due,rec["id"]))
                        due=advance(due,d["frequency"])
                    if due!=d["next_date"]:
                        prior=r.copy();d={**d,"next_date":due};c.execute("UPDATE records SET data=?,version=version+1,updated=? WHERE id=?",(json.dumps(d),stamp(),r["id"]));self.audit(c,entity,"schedule_advance",r["id"],prior,self.row(c,r["id"],entity))
