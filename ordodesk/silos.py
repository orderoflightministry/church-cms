"""Exact, versioned, entity/agent-scoped local library grants."""
import hashlib,json,os
from pathlib import Path
from council import field,now,uid

SUPPORTED={".md",".txt",".pdf"}
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
class Silos:
    def __init__(self,c):
        self.c=c
        with c.db() as db:db.executescript("""
        CREATE TABLE IF NOT EXISTS silo(id TEXT PRIMARY KEY,entity TEXT,agent TEXT,root TEXT,path TEXT,kind TEXT,board INTEGER,created TEXT,updated TEXT,revoked TEXT);
        CREATE TABLE IF NOT EXISTS silo_item(entity TEXT,agent TEXT,grant_id TEXT,path TEXT,memory TEXT,hash TEXT,PRIMARY KEY(grant_id,path));
        CREATE TABLE IF NOT EXISTS history_cutoff(entity TEXT,agent TEXT,created TEXT,PRIMARY KEY(entity,agent));
        """)
    def rows(self,e,a):
        self.c.person(a)
        with self.c.db() as db:
            grants=self.c.rows(db,"SELECT * FROM silo WHERE entity=? AND agent=? ORDER BY created DESC",(e,a))
            for g in grants:g["items"]=self.c.rows(db,"SELECT path,memory,hash FROM silo_item WHERE entity=? AND agent=? AND grant_id=? ORDER BY path",(e,a,g["id"]))
        return grants
    def scan(self,v,path,kind):
        if not v or not v.root:raise ValueError("Connect a vault first.")
        if not path or path in (".","/"):raise ValueError("Choose a specific folder or document, not the entire vault.")
        target=v.resolve(path,any_file=True);root=str(v.root.resolve());canon=target.relative_to(v.root).as_posix()
        if kind=="file":
            if not target.is_file() or target.suffix.lower() not in SUPPORTED:raise ValueError("Choose a Markdown, text or text-based PDF document.")
            paths=[canon]
        elif kind=="folder":
            if not target.is_dir():raise ValueError("Choose an existing folder.")
            paths=[]
            for parent,dirs,files in os.walk(target,followlinks=False):
                dirs[:]=sorted(x for x in dirs if not x.startswith(".") and not (Path(parent)/x).is_symlink())
                for name in sorted(files):
                    p=Path(parent)/name
                    if name.startswith(".") or p.is_symlink() or p.suffix.lower() not in SUPPORTED:continue
                    paths.append(p.relative_to(v.root).as_posix())
                    if len(paths)>200:raise ValueError("Folder contains more than 200 supported documents; choose a smaller folder.")
        else:raise ValueError("Choose folder or file.")
        result=[];size=0
        for rel in sorted(paths):
            p=v.resolve(rel,any_file=True)
            if p.stat().st_size>20_000_000:raise ValueError("Source exceeds 20 MB: "+rel)
            if p.suffix.lower()==".pdf":
                try:from pypdf import PdfReader
                except ImportError:raise ValueError("Install optional pypdf locally to import PDF sources.")
                try:
                    reader=PdfReader(p)
                    if reader.is_encrypted or len(reader.pages)>500:raise ValueError("PDF encrypted or exceeds 500 pages.")
                    pages=[];length=0
                    for i,page in enumerate(reader.pages,1):
                        content=page.extract_text() or ""
                        length+=len(content)
                        if length>1000000:raise ValueError("PDF extracted text exceeds source limit.")
                        if content.strip():pages.append(f"[Page {i}]\n"+content)
                    text="\n\n".join(pages)
                    if not text.strip():raise ValueError("No extractable PDF text; OCR locally first.")
                except Exception as ex:raise ValueError("PDF extraction failed for "+rel+": "+str(ex)) from ex
            else:text=p.read_text(encoding="utf-8-sig")
            if not text.strip():continue
            if len(text)>1000000:raise ValueError("Note exceeds per-source memory limit: "+rel)
            size+=len(text.encode())
            if size>20000000:raise ValueError("Folder exceeds 20 MB; choose a smaller folder.")
            result.append({"path":rel,"hash":sha(text),"bytes":len(text.encode()),"body":text})
        if not result:raise ValueError("No nonempty supported sources found.")
        return root,canon,result
    def manifest(self,root,canon,rows):
        return sha(json.dumps([root,canon,[(r["path"],r["hash"]) for r in rows]],ensure_ascii=False))
    def preview(self,v,path,kind):
        root,canon,rows=self.scan(v,path,kind)
        return {"root":root,"path":canon,"kind":kind,"manifest":self.manifest(root,canon,rows),"items":[{k:r[k] for k in ("path","hash","bytes")} for r in rows]}
    def invalidate(self,db,e,a,removed):
        # Stop reuse of prior chat and remove approved AI study notes from affected source history.
        db.execute("INSERT OR REPLACE INTO history_cutoff VALUES(?,?,?)",(e,a,now()))
        for s in db.execute("SELECT id,source_snapshot FROM training_study WHERE entity=? AND agent=?",(e,a)):
            if any(r["id"] in removed for r in json.loads(s["source_snapshot"])):
                db.execute("DELETE FROM memory WHERE entity=? AND agent=? AND source=?",(e,a,"Owner-approved AI study notes: "+s["id"]))
    def grant(self,e,a,v,d,replace_id=None):
        self.c.person(a)
        if d.get("consent") is not True:raise ValueError("Authorize copying the reviewed sources.")
        root,path,rows=self.scan(v,field(d,"path",2000),field(d,"kind",20))
        if d.get("manifest")!=self.manifest(root,path,rows):raise ValueError("Source contents changed. Preview again before granting.")
        with self.c.lock,self.c.db() as db:
            stamp=now()
            if replace_id:
                g=db.execute("SELECT * FROM silo WHERE id=? AND entity=? AND agent=? AND revoked IS NULL",(replace_id,e,a)).fetchone()
                if not g or (g["root"],g["path"],g["kind"])!=(root,path,d["kind"]):raise ValueError("Grant location differs; make a new assignment.")
                key=g["id"];old={r["path"]:dict(r) for r in db.execute("SELECT * FROM silo_item WHERE grant_id=?",(key,))}
                new={r["path"]:r for r in rows};removed={r["memory"] for p,r in old.items() if p not in new or new[p]["hash"]!=r["hash"]}
                # Preserve module links for changed sources; rotate their memory IDs to preserve assessment provenance.
                links={};meta={}
                for p,r in old.items():
                    if r["memory"] in removed:
                        links[p]=[x["module"] for x in db.execute("SELECT module FROM training_source WHERE entity=? AND agent=? AND memory=?",(e,a,r["memory"]))]
                        prior=db.execute("SELECT category,priority,pinned,archived,board,version FROM memory_meta WHERE entity=? AND agent=? AND memory=?",(e,a,r["memory"])).fetchone()
                        if prior:meta[p]=tuple(prior)
                        db.execute("DELETE FROM memory WHERE id=? AND entity=? AND agent=?",(r["memory"],e,a))
                        db.execute("DELETE FROM training_source WHERE entity=? AND agent=? AND memory=?",(e,a,r["memory"]))
                        db.execute("DELETE FROM silo_item WHERE grant_id=? AND path=?",(key,p))
                if removed:self.invalidate(db,e,a,removed)
                db.execute("UPDATE silo SET board=?,updated=? WHERE id=?",(int(d.get("board") is True),stamp,key))
            else:
                key=uid();old={};links={};meta={};db.execute("INSERT INTO silo VALUES(?,?,?,?,?,?,?,?,?,NULL)",(key,e,a,root,path,d["kind"],int(d.get("board") is True),stamp,stamp))
            for r in rows:
                prev=old.get(r["path"])
                if prev and prev["hash"]==r["hash"] and db.execute("SELECT 1 FROM memory WHERE id=? AND entity=? AND agent=?",(prev["memory"],e,a)).fetchone():continue
                mid=uid();db.execute("INSERT INTO memory VALUES(?,?,?,?,?,?,?)",(mid,e,a,Path(r["path"]).stem,r["path"],r["body"],stamp))
                db.execute("INSERT OR REPLACE INTO silo_item VALUES(?,?,?,?,?,?)",(e,a,key,r["path"],mid,r["hash"]))
                if r["path"] in meta:db.execute("INSERT INTO memory_meta VALUES(?,?,?,?,?,?,?,?,?)",(e,a,mid,*meta[r["path"]]))
                for module in links.get(r["path"],[]):db.execute("INSERT OR IGNORE INTO training_source VALUES(?,?,?,?,?)",(e,a,module,mid,stamp))
            return {"id":key,"count":len(rows),"memory":db.execute("SELECT memory FROM silo_item WHERE grant_id=? ORDER BY path",(key,)).fetchone()["memory"]}
    def revoke(self,e,a,k):
        with self.c.lock,self.c.db() as db:
            g=db.execute("SELECT * FROM silo WHERE id=? AND entity=? AND agent=? AND revoked IS NULL",(k,e,a)).fetchone()
            if not g:raise ValueError("Unknown active library assignment.")
            ids={r["memory"] for r in db.execute("SELECT memory FROM silo_item WHERE grant_id=?",(k,))}
            for mid in ids:
                db.execute("DELETE FROM memory WHERE id=? AND entity=? AND agent=?",(mid,e,a));db.execute("DELETE FROM training_source WHERE entity=? AND agent=? AND memory=?",(e,a,mid))
            self.invalidate(db,e,a,ids);db.execute("UPDATE silo SET revoked=? WHERE id=?",(now(),k))
        return {"ok":True}
    def dispatch(self,e,op,d,v=None):
        a=d.get("agent");self.c.person(a)
        if op=="silo-state":return self.rows(e,a)
        if op=="silo-preview":return self.preview(v,field(d,"path",2000),field(d,"kind",20))
        if op=="silo-grant":return self.grant(e,a,v,d)
        if op=="silo-refresh":return self.grant(e,a,v,d,d.get("id"))
        if op=="silo-revoke":return self.revoke(e,a,d.get("id"))
        raise ValueError("Unknown silo action.")
    def import_one(self,e,a,v,d):
        if d.get("consent") is not True:raise ValueError("Authorize the selected source.")
        p=self.preview(v,field(d,"path",2000),"file")
        result=self.grant(e,a,v,{**p,"consent":True,"board":False})
        return {"id":result["memory"],"grant":result["id"]}
    def export(self,e,db):return {t:self.c.rows(db,f"SELECT * FROM {t} WHERE entity=?",(e,)) for t in ("silo","silo_item","history_cutoff")}
