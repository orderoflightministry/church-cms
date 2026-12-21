import tempfile, unittest, json
from pathlib import Path
from council import Council
from server import Vault

ROOT=Path(__file__).resolve().parents[1]/"PersonnelRegistry"
class FakeAI:
    def __init__(self):self.calls=[]
    def ask(self,model,prompt,context,system=None):
        self.calls.append((model,prompt,context,system))
        return {"model":model,"answer":"Fictional test output\nDELEGATE | irene-cho | Survey inventory | Draft a fictional inventory survey"}
class ICCTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/"icc.db";self.ai=FakeAI();self.c=Council(self.path,ROOT,self.ai)
    def tearDown(self):self.temp.cleanup()
    def call(self,op,entity="church",**data):return self.c.dispatch(entity,op,data)
    def test_roster_assets(self):
        self.assertEqual(len(self.c.people),13)
        for p in self.c.people.values():self.assertTrue((ROOT/p["portrait"]).is_file());self.assertTrue(self.c.detail("church",p["agent_id"])["profile"])
    def test_memory_scope_and_restart(self):
        key=self.call("remember",agent="irene-cho",title="Herbs",body="secret token lavender")["id"]
        self.call("ask",agent="irene-cho",question="lavender",model="test")
        self.assertIn("secret token lavender",self.ai.calls[-1][2])
        self.call("ask",agent="orla-mclocklan",question="lavender",model="test")
        self.assertNotIn("secret token lavender",self.ai.calls[-1][2])
        self.call("ask",entity="order",agent="irene-cho",question="lavender",model="test")
        self.assertNotIn("secret token lavender",self.ai.calls[-1][2])
        self.c=Council(self.path,ROOT,self.ai);self.assertEqual(len(self.c.detail("church","irene-cho")["chat"]),1)
        self.assertEqual(self.call("memory-read",agent="irene-cho",id=key)["body"],"secret token lavender")
        with self.assertRaises(ValueError):self.call("memory-read",agent="orla-mclocklan",id=key)
        self.call("forget",agent="irene-cho",id=key);self.assertFalse(self.c.detail("church","irene-cho")["memory"])
    def test_configuration(self):
        self.call("configure",agent="irene-cho",model="special",instructions="Use primary references.")
        self.call("ask",agent="irene-cho",question="inventory",model="default")
        self.assertEqual(self.ai.calls[-1][0],"special");self.assertIn("Use primary references.",self.ai.calls[-1][3])
    def test_meeting_and_delegation(self):
        k=self.call("create-meeting",title="Fictional demo",agenda="Review sample",people=["orla-mclocklan","irene-cho"],model="test")["id"]
        self.call("owner-turn",id=k,body="Executive remarks")
        m=self.call("turn",id=k);self.assertEqual(m["turns"][-1]["agent"],"orla-mclocklan")
        m=self.call("turn",id=k);self.assertEqual(m["turns"][-1]["agent"],"irene-cho");self.assertIn("Fictional test output",self.ai.calls[-1][2])
        k2=m["tasks"][0]["id"]
        with self.assertRaises(ValueError):self.call("task-run",id=k2,model="test")
        self.call("task-approve",id=k2);self.call("task-run",id=k2,model="test")
        self.assertEqual(self.call("meeting",id=k)["tasks"][0]["status"],"draft ready")
        with self.assertRaises(ValueError):self.call("meeting",entity="order",id=k)
        self.call("close",id=k)
        with self.assertRaises(ValueError):self.call("turn",id=k)
        self.call("reopen",id=k);self.assertEqual(self.call("turn",id=k)["turns"][-1]["agent"],"orla-mclocklan")
        self.assertEqual(len(self.call("export")["turn"]),4)
    def test_vault_import_consent(self):
        root=Path(self.temp.name)/"vault";root.mkdir();(root/".obsidian").mkdir();(root/"Canons.md").write_text("Fictional sample.")
        vault=Vault(Path(self.temp.name)/"settings");vault.connect(str(root))
        with self.assertRaises(ValueError):self.c.dispatch("church","import",{"agent":"irene-cho","path":"Canons.md"},vault)
        self.c.dispatch("church","import",{"agent":"irene-cho","path":"Canons.md","consent":True},vault)
        self.assertEqual(self.c.detail("church","irene-cho")["memory"][0]["source"],"Canons.md")
        self.assertEqual((root/"Canons.md").read_text(),"Fictional sample.")
