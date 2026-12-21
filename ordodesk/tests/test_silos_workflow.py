import tempfile,unittest,json
from pathlib import Path
from datetime import datetime
from council import Council
from server import Vault
ROOT=Path(__file__).resolve().parents[1]/"PersonnelRegistry"
class AI:
    def __init__(self):self.calls=[]
    def running(self):return False
    def ask(self,model,prompt,context,system=None):
        self.calls.append((model,prompt,context,system));return {"model":model,"answer":"Fictional test draft"}
class Tests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.r=Path(self.t.name);self.ai=AI();self.c=Council(self.r/"icc.db",ROOT,self.ai)
        root=self.r/"vault";root.mkdir();(root/".obsidian").mkdir();(root/"Herbs").mkdir();(root/"Herbs/a.md").write_text("fictional lavender specimen");(root/"Herbs/b.txt").write_text("fictional second source");(root/"secret.md").write_text("private secret");
        self.v=Vault(self.r/"settings");self.v.connect(str(root))
    def tearDown(self):self.t.cleanup()
    def call(self,op,entity="church",agent="irene-cho",**d):return self.c.dispatch(entity,op,{"agent":agent,**d},self.v)
    def grant(self,board=False):
        p=self.call("silo-preview",path="Herbs",kind="folder")
        return self.call("silo-grant",path=p["path"],kind=p["kind"],manifest=p["manifest"],consent=True,board=board)
    def test_exact_manifest_scope_and_refresh(self):
        p=self.call("silo-preview",path="Herbs",kind="folder");self.assertEqual(len(p["items"]),2)
        (self.v.root/"Herbs/a.md").write_text("changed fictional content")
        with self.assertRaises(ValueError):self.call("silo-grant",**p,consent=True)
        with self.assertRaises(ValueError):self.call("silo-preview",path="..",kind="folder")
        with self.assertRaises(ValueError):self.call("silo-preview",path=".",kind="folder")
        g=self.grant();self.assertEqual(g["count"],2)
        ctx=self.c.context("church","irene-cho","changed")[0];self.assertIn("changed fictional content",ctx);self.assertNotIn("private secret",ctx)
        self.assertNotIn("changed fictional content",self.c.context("church","orla-mclocklan","changed")[0])
        self.assertNotIn("changed fictional content",self.c.context("other","irene-cho","changed")[0])
        self.assertNotIn("changed fictional content",self.c.context("church","irene-cho","changed",board=True)[0])
        (self.v.root/"Herbs/new.md").write_text("new source")
        self.assertNotIn("new source",self.c.context("church","irene-cho","new")[0])
        p=self.call("silo-preview",path="Herbs",kind="folder");self.call("silo-refresh",id=g["id"],**p,board=True,consent=True)
        self.assertIn("new source",self.c.context("church","irene-cho","new",board=True)[0])
        self.assertEqual(len(self.call("silo-state")[0]["items"]),3)
        self.call("silo-revoke",id=g["id"]);self.assertNotIn("new source",self.c.context("church","irene-cho","new")[0]);self.assertTrue((self.v.root/"Herbs/new.md").is_file())
    def test_single_import_and_revoke_study(self):
        g=self.grant();m=self.call("silo-state")[0]["items"][0]["memory"]
        self.call("training-link",module="role-01",memory=m,consent=True)
        r=self.call("training-study",module="role-01",model="fake")
        k=self.call("training-adopt",id=r["id"],consent=True)["id"]
        self.call("ask",question="lavender",model="fake")
        self.call("silo-revoke",id=g["id"])
        with self.assertRaises(ValueError):self.call("memory-read",id=k)
        with self.assertRaises(ValueError):self.call("training-adopt",id=r["id"],consent=True)
        self.assertNotIn("Fictional test draft",self.c.context("church","irene-cho","lavender")[0])
        self.assertEqual(len(self.call("training-detail")["modules"][1]["studies"]),1)
    def test_symlink(self):
        (self.v.root/"Herbs/linked.md").symlink_to(self.v.root/"secret.md")
        p=self.call("silo-preview",path="Herbs",kind="folder")
        self.assertEqual(len(p["items"]),2)
        with self.assertRaises(ValueError):self.call("silo-preview",path="Herbs/linked.md",kind="file")
    def test_workflow_dedup_and_pause(self):
        d=self.call("workflow-create",title="Fictional daily brief",details="Draft fictional review",frequency="daily",next_at="2027-01-01T09:00",consent=True)["duties"][0]
        n=datetime(2027,1,3,10)
        self.c.workflow.tick(["church"],n);self.c.workflow.tick(["church"],n)
        state=self.call("workflow-state");self.assertEqual(len(state["runs"]),1);self.assertEqual(state["runs"][0]["scheduled"],"2027-01-03T09:00")
        self.call("task-run",id=state["runs"][0]["task"],model="fake")
        self.assertEqual(self.call("workflow-state")["runs"][0]["status"],"draft ready")
        self.call("workflow-pause",id=d["id"]);self.c.workflow.tick(["church"],datetime(2027,1,4,10));self.assertEqual(len(self.call("workflow-state")["runs"]),1)
        self.call("workflow-resume",id=d["id"]);self.c.workflow.tick(["church"],datetime(2027,1,5,10));self.assertEqual(len(self.call("workflow-state")["runs"]),2)
        self.assertEqual(self.call("workflow-state",entity="other")["runs"],[])
    def test_monthly_anchor(self):
        self.call("workflow-create",title="Monthly",details="Fictional",frequency="monthly",next_at="2027-01-31T09:00",consent=True)
        self.c.workflow.tick(["church"],datetime(2027,2,28,10));self.assertEqual(self.call("workflow-state")["duties"][0]["next_at"],"2027-03-31T09:00")
    def test_grant_requires_consent(self):
        p=self.call("silo-preview",path="Herbs",kind="folder")
        with self.assertRaises(ValueError):self.call("silo-grant",**p,consent=False)
        with self.assertRaises(ValueError):self.call("workflow-create",title="Autonomous",details="Draft",frequency="daily",next_at="2027-01-01T09:00",consent=False)
    def test_pdf_text_extraction(self):
        try:
            from reportlab.pdfgen import canvas
            import pypdf
        except ImportError:self.skipTest("PDF test dependencies unavailable")
        path=self.v.root/"Herbs/book.pdf";pdf=canvas.Canvas(str(path));pdf.drawString(72,720,"Fictional library reference text");pdf.save()
        p=self.call("silo-preview",path="Herbs/book.pdf",kind="file")
        g=self.call("silo-grant",**p,consent=True)
        ctx=self.c.context("church","irene-cho","reference")[0]
        self.assertIn("[Page 1]",ctx);self.assertIn("Fictional library reference text",ctx)
    def test_auto_draft_worker(self):
        import time
        self.ai.running=lambda:True
        self.call("workflow-create",title="Auto draft",details="Fictional brief",frequency="daily",next_at="2027-01-01T09:00",consent=True,model="fake",auto=True)
        self.c.workflow.tick(["church"],datetime(2027,1,1,9))
        self.c.workflow.worker(["church"])
        deadline=time.monotonic()+2
        while time.monotonic()<deadline and self.call("workflow-state")["runs"][0]["status"]!="draft ready":time.sleep(.01)
        self.assertEqual(self.call("workflow-state")["runs"][0]["status"],"draft ready")
        self.assertEqual(len(self.ai.calls),1)
