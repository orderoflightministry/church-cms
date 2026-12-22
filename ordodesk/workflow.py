"""Local schedule register and one-occurrence-at-a-time draft queue."""
from datetime import datetime,timedelta
import calendar,json,threading
from council import field,now,uid

def localtime():return datetime.now().replace(second=0,microsecond=0)
def parse(s):
    try:
        d=datetime.fromisoformat(s)
        if d.tzinfo or len(s)!=16 or not 2000<=d.year<=2100:raise ValueError()
        return d
    except Exception:raise ValueError("Enter local date and time.")
def advance(d,f,anchor):
    if f=="daily":return d+timedelta(days=1)
    if f=="weekly":return d+timedelta(days=7)
    months={"monthly":1,"quarterly":3,"annual":12}[f]
    m=d.year*12+d.month-1+months;y,m=divmod(m,12);m+=1
    return d.replace(year=y,month=m,day=min(anchor,calendar.monthrange(y,m)[1]))
class Workflow:
    def __init__(self,c):
        self.c=c;self.worker_lock=threading.Lock();self.tick_lock=threading.Lock()
        with c.db() as db:db.executescript("""
        CREATE TABLE IF NOT EXISTS duty(id TEXT PRIMARY KEY,entity TEXT,agent TEXT,title TEXT,details TEXT,frequency TEXT,next_at TEXT,anchor INTEGER,model TEXT,auto INTEGER,active INTEGER,created TEXT);
        CREATE TABLE IF NOT EXISTS duty_revision(id TEXT PRIMARY KEY,entity TEXT,duty TEXT,body TEXT,created TEXT);
        CREATE TABLE IF NOT EXISTS duty_run(id TEXT PRIMARY KEY,entity TEXT,duty TEXT,scheduled TEXT,task TEXT,auto INTEGER,error TEXT,created TEXT,UNIQUE(duty,scheduled));
        """)
    def state(self,e):
        with self.c.db() as db:return {"duties":self.c.rows(db,"SELECT * FROM duty WHERE entity=? ORDER BY next_at",(e,)),"runs":self.c.rows(db,"SELECT r.*,t.title,t.recipient,t.status,t.result FROM duty_run r JOIN task t ON t.id=r.task AND t.entity=r.entity WHERE r.entity=? ORDER BY r.created DESC",(e,))}
    def tick(self,entities,at=None):
        at=at or localtime()
        with self.tick_lock,self.c.db() as db:
            for e in entities:
                for d in self.c.rows(db,"SELECT * FROM duty WHERE entity=? AND active=1 AND next_at<=?",(e,at.isoformat(timespec="minutes"))):
                    due=parse(d["next_at"]);nxt=advance(due,d["frequency"],d["anchor"])
                    # Coalesce downtime to one latest occurrence, do not flood queue.
                    if d["frequency"] in ("daily","weekly"):
                        interval=1 if d["frequency"]=="daily" else 7
                        steps=(at-due)//timedelta(days=interval);due+=timedelta(days=steps*interval);nxt=advance(due,d["frequency"],d["anchor"])
                    else:
                        while nxt<=at:due=nxt;nxt=advance(nxt,d["frequency"],d["anchor"])
                    key=uid();stamp=now();when=due.isoformat(timespec="minutes")
                    if not db.execute("SELECT 1 FROM duty_run WHERE duty=? AND scheduled=?",(d["id"],when)).fetchone():
                        db.execute("INSERT INTO task VALUES(?,?,?,?,?,?,?,?,?,?)",(key,e,"","owner",d["agent"],d["title"],d["details"]+"\nScheduled occurrence (local): "+when,"approved","",stamp))
                        db.execute("INSERT INTO duty_run VALUES(?,?,?,?,?,?,?,?)",(uid(),e,d["id"],when,key,d["auto"],"",stamp))
                    db.execute("UPDATE duty SET next_at=? WHERE id=?",(nxt.isoformat(timespec="minutes"),d["id"]))
    def worker(self,entities):
        # Single background worker. Drafts only; no network, writes or publication.
        if not self.c.ai.running() or not self.worker_lock.acquire(blocking=False):return
        def run():
            try:
                with self.c.db() as db:
                    rows=[]
                    for e in entities:rows+=self.c.rows(db,"SELECT r.*,d.model FROM duty_run r JOIN duty d ON d.id=r.duty JOIN task t ON t.id=r.task AND t.entity=r.entity WHERE r.entity=? AND r.auto=1 AND r.error='' AND d.active=1 AND d.auto=1 AND t.status='approved' ORDER BY r.created LIMIT 1",(e,))
                for r in rows[:1]:
                    try:self.c.dispatch(r["entity"],"task-run",{"id":r["task"],"model":r["model"]})
                    except Exception as ex:
                        with self.c.db() as db:db.execute("UPDATE duty_run SET error=? WHERE id=?",(str(ex)[:500],r["id"]))
            finally:self.worker_lock.release()
        threading.Thread(target=run,daemon=True).start()
    def dispatch(self,e,op,d):
        if op=="workflow-state":return self.state(e)
        if op=="workflow-tick":self.tick([e]);return self.state(e)
        if op in ("workflow-create","workflow-edit"):
            a=d.get("agent");self.c.person(a)
            f=field(d,"frequency",20)
            if f not in ("daily","weekly","monthly","quarterly","annual"):raise ValueError("Select frequency.")
            start=parse(field(d,"next_at",16));auto=d.get("auto") is True;model=field(d,"model",120,False)
            if d.get("consent") is not True:raise ValueError("Authorize recurring draft tasks.")
            if auto and not model:raise ValueError("Select local model for automatic drafts.")
            title=field(d,"title",180);details=field(d,"details",5000)
            with self.tick_lock,self.c.db() as db:
                if op=="workflow-edit":
                    old=db.execute("SELECT * FROM duty WHERE id=? AND entity=?",(d.get("id"),e)).fetchone()
                    if not old:raise ValueError("Unknown duty.")
                    if old["agent"]!=a:raise ValueError("Create a new duty for a different agent.")
                    db.execute("INSERT INTO duty_revision VALUES(?,?,?,?,?)",(uid(),e,old["id"],json.dumps(dict(old)),now()))
                    anchor=old["anchor"] if old["next_at"]==start.isoformat(timespec="minutes") and old["frequency"]==f else start.day
                    db.execute("UPDATE duty SET title=?,details=?,frequency=?,next_at=?,anchor=?,model=?,auto=? WHERE id=? AND entity=?",(title,details,f,start.isoformat(timespec="minutes"),anchor,model,int(auto),old["id"],e))
                else:db.execute("INSERT INTO duty VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",(uid(),e,a,title,details,f,start.isoformat(timespec="minutes"),start.day,model,int(auto),1,now()))
            return self.state(e)
        if op in ("workflow-pause","workflow-resume"):
            with self.c.db() as db:
                n=db.execute("UPDATE duty SET active=? WHERE entity=? AND id=?",(int(op=="workflow-resume"),e,d.get("id"))).rowcount
                if not n:raise ValueError("Unknown duty.")
            return self.state(e)
        raise ValueError("Unknown workflow action.")
    def export(self,e,db):return {t:self.c.rows(db,f"SELECT * FROM {t} WHERE entity=?",(e,)) for t in ("duty","duty_run","duty_revision")}
