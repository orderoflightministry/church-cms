"""Entity-scoped agent development, versioned profile and reviewed memory."""
import json,copy
from council import field,uid,now
TRAITS=("sociability","warmth","playfulness","flirtatiousness","formality","analytical","creativity","curiosity","assertiveness","discretion","precision","concision")
CATEGORIES=("core","semantic","episodic","procedural","corrective","working","shared")
STRINGS={"display_name":120,"role":180,"department":120,"biography":3500,"style":2500,"values":1800,"interests":1800,"habits":1800,"boundaries":1800,"reporting":1500,"duties":4500,"authority":2000,"approval":2000,"kpis":2000,"development":2000}
class Studio:
    def __init__(self,c):
        self.c=c;self.defaults=json.loads((c.root/"Development Defaults.json").read_text(encoding="utf-8"))
        with c.db() as db:db.executescript("""
        CREATE TABLE IF NOT EXISTS persona(entity TEXT,agent TEXT,version INTEGER,body TEXT,updated TEXT,PRIMARY KEY(entity,agent));
        CREATE TABLE IF NOT EXISTS persona_revision(id TEXT PRIMARY KEY,entity TEXT,agent TEXT,version INTEGER,body TEXT,reason TEXT,created TEXT);
        CREATE TABLE IF NOT EXISTS memory_meta(entity TEXT,agent TEXT,memory TEXT,category TEXT,priority INTEGER,pinned INTEGER,archived INTEGER,board INTEGER,version INTEGER,PRIMARY KEY(entity,agent,memory));
        CREATE TABLE IF NOT EXISTS memory_revision(id TEXT PRIMARY KEY,entity TEXT,agent TEXT,memory TEXT,body TEXT,reason TEXT,created TEXT);
        CREATE TABLE IF NOT EXISTS development_review(id TEXT PRIMARY KEY,entity TEXT,agent TEXT,title TEXT,observation TEXT,action TEXT,created TEXT);
        """)
    def profile(self,e,a,db=None):
        self.c.person(a)
        if db is None:
            with self.c.db() as con:return self.profile(e,a,con)
        r=db.execute("SELECT * FROM persona WHERE entity=? AND agent=?",(e,a)).fetchone()
        return {"version":r["version"],"profile":json.loads(r["body"]),"updated":r["updated"]} if r else {"version":0,"profile":copy.deepcopy(self.defaults[a]),"updated":""}
    def people(self,e,db):
        return [{**p,"name":x["display_name"],"role":x["role"],"department":x["department"]} for a,p in self.c.people.items() for x in [self.profile(e,a,db)["profile"]]]
    def validate(self,d):
        if not isinstance(d,dict):raise ValueError("Provide profile fields.")
        p={k:field(d,k,limit,k in ("display_name","role","department","style")) for k,limit in STRINGS.items()}
        t=d.get("traits")
        if not isinstance(t,dict) or set(t)!=set(TRAITS) or any(type(x)!=int or not 0<=x<=100 for x in t.values()):raise ValueError("All trait settings must be integers 0–100.")
        if d.get("recall") not in ("balanced","exact"):raise ValueError("Choose recall mode.")
        p.update(traits=t,recall=d["recall"])
        if sum(len(p[k]) for k in STRINGS)>7600:raise ValueError("Keep total profile text under 7,600 characters.")
        return p
    def save_profile(self,e,a,d):
        p=self.validate(d.get("profile"));reason=field(d,"reason",300)
        with self.c.lock,self.c.db() as db:
            old=self.profile(e,a,db)
            if type(d.get("version"))!=int or d["version"]!=old["version"]:raise ValueError("Profile changed; reload before saving.")
            v=old["version"]+1;stamp=now()
            if not old["version"]:db.execute("INSERT INTO persona_revision VALUES(?,?,?,?,?,?,?)",(uid(),e,a,0,json.dumps(old["profile"],ensure_ascii=False),"Original defaults",stamp))
            raw=json.dumps(p,ensure_ascii=False)
            db.execute("INSERT OR REPLACE INTO persona VALUES(?,?,?,?,?)",(e,a,v,raw,stamp))
            db.execute("INSERT INTO persona_revision VALUES(?,?,?,?,?,?,?)",(uid(),e,a,v,raw,reason,stamp))
        return self.profile(e,a)
    def memories(self,e,a,db):
        return self.c.rows(db,"""SELECT m.id,m.title,m.source,m.created,length(m.body) AS size,
        COALESCE(x.category,'semantic') AS category,COALESCE(x.priority,50) AS priority,COALESCE(x.pinned,0) AS pinned,COALESCE(x.archived,0) AS archived,COALESCE(x.board,0) AS board,COALESCE(x.version,0) AS version
        FROM memory m LEFT JOIN memory_meta x ON x.entity=m.entity AND x.agent=m.agent AND x.memory=m.id
        WHERE m.entity=? AND m.agent=? ORDER BY archived,pinned DESC,priority DESC,m.created DESC""",(e,a))
    def detail(self,e,a):
        with self.c.db() as db:return {**self.profile(e,a,db),"memory":self.memories(e,a,db),"revisions":self.c.rows(db,"SELECT id,version,reason,created FROM persona_revision WHERE entity=? AND agent=? ORDER BY version DESC",(e,a)),"reviews":self.c.rows(db,"SELECT * FROM development_review WHERE entity=? AND agent=? ORDER BY created DESC",(e,a))}
    def memory_row(self,db,e,a,k):
        row=db.execute("SELECT m.*,COALESCE(x.category,'semantic') AS category,COALESCE(x.priority,50) AS priority,COALESCE(x.pinned,0) AS pinned,COALESCE(x.archived,0) AS archived,COALESCE(x.board,0) AS board,COALESCE(x.version,0) AS version FROM memory m LEFT JOIN memory_meta x ON x.entity=m.entity AND x.agent=m.agent AND x.memory=m.id WHERE m.entity=? AND m.agent=? AND m.id=?",(e,a,k)).fetchone()
        if not row:raise ValueError("Unknown memory.")
        return dict(row)
    def meta(self,d,source):
        category=d.get("category","semantic");priority=d.get("priority",50)
        if category not in CATEGORIES or type(priority)!=int or not 0<=priority<=100:raise ValueError("Invalid category or priority.")
        board=d.get("board") is True
        if source!="Owner input" and board:raise ValueError("Use Library silos for document sharing.")
        if board and (category!="shared" or d.get("share_consent") is not True):raise ValueError("Authorize shared memory explicitly.")
        if category=="corrective" and source!="Owner input":raise ValueError("Corrections must be entered by the owner.")
        return category,priority,int(d.get("pinned") is True),int(d.get("archived") is True),int(board)
    def save_memory(self,e,a,d):
        reason=field(d,"reason",300);key=d.get("id")
        with self.c.lock,self.c.db() as db:
            if key:
                row=self.memory_row(db,e,a,key)
                if type(d.get("version"))!=int or d["version"]!=row["version"]:raise ValueError("Memory changed; reload before saving.")
                source=row["source"]
                if source!="Owner input":
                    if d.get("title")!=row["title"] or d.get("body")!=row["body"]:raise ValueError("Source snapshots are immutable. Refresh their library assignment.")
                    title=row["title"];body=row["body"]
                else:title=field(d,"title",180);body=field(d,"body",1000000)
                version=row["version"]+1
                db.execute("INSERT INTO memory_revision VALUES(?,?,?,?,?,?,?)",(uid(),e,a,key,json.dumps(row,ensure_ascii=False),reason,now()))
                if body!=row["body"] or d.get("archived") is True or (row["board"] and d.get("board") is not True):self.c.silos.invalidate(db,e,a,{key})
                db.execute("UPDATE memory SET title=?,body=? WHERE id=? AND entity=? AND agent=?",(title,body,key,e,a))
            else:
                source="Owner input";key=uid();version=1;title=field(d,"title",180);body=field(d,"body",1000000)
                db.execute("INSERT INTO memory VALUES(?,?,?,?,?,?,?)",(key,e,a,title,source,body,now()))
            category,priority,pinned,archived,board=self.meta(d,source)
            db.execute("INSERT OR REPLACE INTO memory_meta VALUES(?,?,?,?,?,?,?,?,?)",(e,a,key,category,priority,pinned,archived,board,version))
            new=self.memory_row(db,e,a,key)
            # Current memory metadata and content stored in audit trail; never silently replace historical versions.
            db.execute("INSERT INTO memory_revision VALUES(?,?,?,?,?,?,?)",(uid(),e,a,key,json.dumps(new,ensure_ascii=False),"Saved: "+reason,now()))
        return {"id":key,"version":version}
    def forget(self,e,a,k):
        with self.c.lock,self.c.db() as db:
            row=self.memory_row(db,e,a,k)
            if db.execute("SELECT 1 FROM silo_item i JOIN silo s ON s.id=i.grant_id WHERE i.entity=? AND i.agent=? AND i.memory=? AND s.revoked IS NULL",(e,a,k)).fetchone():raise ValueError("Remove this source through Library silos.")
            db.execute("INSERT INTO memory_revision VALUES(?,?,?,?,?,?,?)",(uid(),e,a,k,json.dumps(row,ensure_ascii=False),"Owner removed from active memory",now()))
            db.execute("DELETE FROM memory WHERE entity=? AND agent=? AND id=?",(e,a,k))
            db.execute("DELETE FROM memory_meta WHERE entity=? AND agent=? AND memory=?",(e,a,k))
            db.execute("DELETE FROM training_source WHERE entity=? AND agent=? AND memory=?",(e,a,k))
            self.c.silos.invalidate(db,e,a,{k})
        return {"ok":True}
    def instructions(self,p,board=False):
        # Traits are authoring controls, not measured psychometric data. No secret or private data in persona.
        return ("Character style: "+p["style"]+"\nPersonality settings (0–100 design preferences, not psychological scores): "+json.dumps(p["traits"])+"\nBiography (fictional): "+p["biography"]+"\nValues: "+p["values"]+"\nInterests: "+p["interests"]+"\nHabits: "+p["habits"]+"\nProfessional boundaries: "+p["boundaries"]+"\nReporting: "+p["reporting"]+"\nDuties: "+p["duties"]+"\nAuthority: "+p["authority"]+"\nApproval: "+p["approval"]+"\nPerformance goals: "+p["kpis"]+"\nDevelopment: "+p["development"]+"\nRecall mode: "+p["recall"]+(". Locate exact evidence and quote brief excerpts with source locators; do not claim flawless recall." if p["recall"]=="exact" else ".") + ("\nUse a professional tone in the ICC." if board else ""))[:8500]
    def dispatch(self,e,op,d):
        a=d.get("agent");self.c.person(a)
        if op=="studio-detail":return self.detail(e,a)
        if op=="studio-save":return self.save_profile(e,a,d)
        if op=="studio-restore":
            with self.c.db() as db:
                r=db.execute("SELECT * FROM persona_revision WHERE id=? AND entity=? AND agent=?",(d.get("id"),e,a)).fetchone()
                if not r:raise ValueError("Unknown profile revision.")
            return self.save_profile(e,a,{"profile":json.loads(r["body"]),"reason":"Restore revision "+str(r["version"]),"version":d.get("version")})
        if op=="studio-memory-save":return self.save_memory(e,a,d)
        if op=="studio-memory-read":
            with self.c.db() as db:
                r=self.memory_row(db,e,a,d.get("id"));r["history"]=self.c.rows(db,"SELECT * FROM memory_revision WHERE entity=? AND agent=? AND memory=? ORDER BY rowid DESC",(e,a,r["id"]))
                return r
        if op=="studio-memory-remove":return self.forget(e,a,d.get("id"))
        if op=="studio-review":
            title=field(d,"title",180);obs=field(d,"observation",5000);action=field(d,"action",5000,False)
            with self.c.db() as db:db.execute("INSERT INTO development_review VALUES(?,?,?,?,?,?,?)",(uid(),e,a,title,obs,action,now()))
            return {"ok":True}
        raise ValueError("Unknown development action.")
    def export(self,e,db):return {t:self.c.rows(db,f"SELECT * FROM {t} WHERE entity=?",(e,)) for t in ("persona","persona_revision","memory_meta","memory_revision","development_review")}
