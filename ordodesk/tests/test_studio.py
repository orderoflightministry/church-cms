import tempfile,unittest,json
from pathlib import Path
from council import Council
from server import Vault
ROOT=Path(__file__).resolve().parents[1]/"PersonnelRegistry"
class AI:
    def ask(self,model,prompt,context,system=None):return {"model":model,"answer":"Fictional test response"}
    def running(self):return False
class StudioTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.path=Path(self.t.name)/"icc.db";self.c=Council(self.path,ROOT,AI())
    def tearDown(self):self.t.cleanup()
    def call(self,op,e="church",a="irene-cho",**kw):return self.c.dispatch(e,"studio-"+op,{"agent":a,**kw})
    def test_defaults_and_persistence(self):
        irene=self.call("detail");orla=self.call("detail",a="orla-mclocklan")
        self.assertIn("Bubbly",irene["profile"]["style"]);self.assertEqual(irene["profile"]["traits"]["flirtatiousness"],80)
        self.assertEqual(orla["profile"]["recall"],"exact");self.assertEqual(orla["profile"]["traits"]["sociability"],20)
        p=irene["profile"];p["display_name"]="Irene C.";p["style"]="Fictional expressive voice";p["duties"]="Fictional herbarium review";p["traits"]["warmth"]=88
        self.call("save",profile=p,version=0,reason="Fictional edit")
        with self.assertRaises(ValueError):self.call("save",profile=p,version=0,reason="Stale edit")
        state=self.c.state("church");self.assertEqual(next(a for a in state["agents"] if a["agent_id"]=="irene-cho")["name"],"Irene C.")
        self.assertIn("Fictional herbarium review",self.c.context("church","irene-cho","review")[2])
        self.assertNotIn("Fictional expressive voice",self.c.context("order","irene-cho","review")[2])
        self.c=Council(self.path,ROOT,AI());d=self.call("detail");self.assertEqual(d["version"],1);self.assertEqual(d["profile"]["traits"]["warmth"],88)
        original=d["revisions"][-1]["id"];self.call("restore",id=original,version=1);self.assertEqual(self.call("detail")["version"],2);self.assertEqual(self.call("detail")["profile"]["display_name"],"Irene Cho")
        with self.assertRaises(ValueError):self.call("restore",e="order",id=original,version=0)
    def test_memory_pin_archive_scope(self):
        d=dict(title="Correction",body="Fictional corrective rule: cite version 4",category="corrective",priority=95,pinned=True,reason="Test")
        r=self.call("memory-save",**d);k=r["id"]
        for i in range(7):self.c.memory("church","irene-cho","Other data","Owner input","other query")
        ctx=self.c.context("church","irene-cho","other query")[0];self.assertIn("Fictional corrective rule",ctx)
        self.assertNotIn("Fictional corrective rule",self.c.context("church","irene-cho","other",board=True)[0])
        with self.assertRaises(ValueError):self.call("memory-read",a="orla-mclocklan",id=k)
        self.call("memory-save",**{**d,"id":k,"version":1,"archived":True,"reason":"Archive"})
        self.assertNotIn("Fictional corrective rule",self.c.context("church","irene-cho","other query")[0])
        with self.assertRaises(ValueError):self.c.dispatch("church","training-link",{"agent":"irene-cho","module":"role-01","memory":k,"consent":True})
        self.assertGreaterEqual(len(self.call("memory-read",id=k)["history"]),3)
        self.call("memory-save",**{**d,"id":k,"version":2,"archived":False,"reason":"Restore"})
        self.assertIn("Fictional corrective rule",self.c.context("church","irene-cho","other query")[0])
    def test_explicit_share(self):
        d=dict(title="Shared",body="Fictional shared fact",category="shared",priority=80,board=True,reason="Test")
        with self.assertRaises(ValueError):self.call("memory-save",**d)
        self.call("memory-save",**d,share_consent=True)
        self.assertIn("Fictional shared fact",self.c.context("church","irene-cho","shared",board=True)[0])
        self.assertNotIn("Fictional shared fact",self.c.context("church","orla-mclocklan","shared",board=True)[0])
    def test_immutable_snapshot(self):
        k=self.c.memory("church","irene-cho","Snapshot","Library note.md","Sample\n")["id"]
        with self.assertRaises(ValueError):self.call("memory-save",id=k,version=0,title="Snapshot",body="Changed",category="semantic",priority=80,reason="Test")
        self.call("memory-save",id=k,version=0,title="Snapshot",body="Sample\n",category="semantic",priority=80,reason="Test")
        self.assertEqual(self.call("memory-read",id=k)["body"],"Sample\n")
    def test_review_and_duty_edit(self):
        self.call("review",title="Fictional monthly review",observation="Observed example",action="Clarify source citation")
        self.assertEqual(len(self.call("detail")["reviews"]),1);self.assertEqual(len(self.call("detail",a="orla-mclocklan")["reviews"]),0)
        d=dict(agent="irene-cho",title="Fictional duty",details="Example",frequency="daily",next_at="2027-01-01T09:00",consent=True)
        r=self.c.dispatch("church","workflow-create",d)["duties"][0];self.c.dispatch("church","workflow-edit",{**d,"id":r["id"],"title":"Refined fictional duty"})
        self.assertEqual(self.c.dispatch("church","workflow-state",{})["duties"][0]["title"],"Refined fictional duty")
        ex=self.c.dispatch("church","export",{});self.assertEqual(len(ex["duty_revision"]),1);self.assertEqual(len(ex["development_review"]),1)
    def test_archived_silo_refresh_remains_archived(self):
        root=Path(self.t.name)/"vault";root.mkdir();(root/".obsidian").mkdir();p=root/"note.md";p.write_text("Old fictional text\n")
        v=Vault(Path(self.t.name)/"settings");v.connect(str(root))
        preview=self.c.silos.preview(v,"note.md","file")
        g=self.c.silos.grant("church","irene-cho",v,{**preview,"consent":True})
        r=self.call("memory-read",id=g["memory"])
        self.call("memory-save",id=r["id"],version=0,title=r["title"],body=r["body"],category="semantic",priority=80,archived=True,reason="Archive")
        p.write_text("New fictional text\n");preview=self.c.silos.preview(v,"note.md","file")
        self.c.silos.grant("church","irene-cho",v,{**preview,"consent":True},g["id"])
        self.assertNotIn("New fictional text",self.c.context("church","irene-cho","fictional")[0])
        self.assertEqual(self.call("detail")["memory"][0]["archived"],1)
