import tempfile,unittest,json
from pathlib import Path
from council import Council
ROOT=Path(__file__).resolve().parents[1]/"PersonnelRegistry"
class TestAI:
    def __init__(self):self.calls=[];self.fail=False
    def ask(self,model,prompt,context,system=None):
        self.calls.append((model,prompt,context,system))
        if self.fail:raise ValueError("Test engine unavailable")
        return {"model":model,"answer":"Fictional test output; not a real model response"}
class TrainingTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/"council.db";self.ai=TestAI();self.c=Council(self.path,ROOT,self.ai)
    def tearDown(self):self.temp.cleanup()
    def call(self,op,entity="church",agent="irene-cho",**d):return self.c.dispatch(entity,"training-"+op,{"agent":agent,**d})
    def mem(self,e,a,body):return self.c.memory(e,a,"Test source","Fictional source",body)["id"]
    def test_curricula(self):
        rows=self.call("overview");self.assertEqual(len(rows),13);self.assertEqual(sum(r["total"] for r in rows),54);self.assertEqual(sum(r["passed"] for r in rows),0)
        for row in rows:
            d=self.call("detail",agent=row["agent"])
            self.assertTrue(all(len(m["rubric"])==4 and m["case"] and m["reference"] for m in d["modules"]))
    def test_sources_scope_and_assessment(self):
        key=self.mem("church","irene-cho","approved reference");other=self.mem("church","orla-mclocklan","private secret");self.mem("church","irene-cho","unlinked secret")
        for k in (key,other):
            with self.assertRaises(ValueError):self.call("link",module="role-01",memory=k,consent=False)
        with self.assertRaises(ValueError):self.call("link",module="role-01",memory=other,consent=True)
        with self.assertRaises(ValueError):self.call("link",entity="order",module="role-01",memory=key,consent=True)
        self.call("link",module="role-01",memory=key,consent=True)
        self.call("link",module="role-01",memory=key,consent=True)
        r=self.call("assess",module="role-01",model="test-model")
        self.assertIn("approved reference",self.ai.calls[-1][2]);self.assertNotIn("secret",self.ai.calls[-1][2]);self.assertEqual(r["passed"],0)
        a=r["modules"][1]["attempts"][0];self.assertIsNone(a["score"]);self.assertTrue(json.loads(a["source_snapshot"])[0]["sha256"])
        self.assertEqual(r["modules"][1]["status"],"Review required")
        with self.assertRaises(ValueError):self.call("review",entity="order",id=r["id"],ratings=[2,2,2,2],review="test")
    def test_review_retry_restart(self):
        r=self.call("assess",module="role-01",model="test")
        for ratings in ([2,2],[2,2,2,3],[True,2,2,2]):
            with self.assertRaises(ValueError):self.call("review",id=r["id"],ratings=ratings,review="test")
        self.assertEqual(self.call("review",id=r["id"],ratings=[2,2,2,0],review="Fictional test fail")["passed"],0)
        with self.assertRaises(ValueError):self.call("review",id=r["id"],ratings=[2,2,2,2],review="test")
        r=self.call("assess",module="role-01",model="test")
        self.assertEqual(self.call("review",id=r["id"],ratings=[2,2,2,1],review="Fictional test review")["passed"],1)
        self.c=Council(self.path,ROOT,self.ai)
        self.assertEqual(self.call("detail")["passed"],1)
        self.assertEqual(len(self.call("detail")["modules"][1]["attempts"]),2)
        self.assertEqual(self.call("detail",entity="order")["passed"],0)
        self.assertEqual(len(self.c.dispatch("church","export",{})["training_attempt"]),2)
    def test_study_and_adoption(self):
        r=self.call("study",module="role-01",model="test")
        self.assertEqual(r["passed"],0);self.assertEqual(len(r["modules"][1]["studies"]),1)
        with self.assertRaises(ValueError):self.call("adopt",id=r["id"],consent=False)
        with self.assertRaises(ValueError):self.call("adopt",agent="clara-holmes",id=r["id"],consent=True)
        key=self.call("adopt",id=r["id"],consent=True)["id"]
        notes=self.c.dispatch("church","memory-read",{"agent":"irene-cho","id":key})
        self.assertIn("not a primary source",notes["body"])
        with self.assertRaises(ValueError):self.call("adopt",id=r["id"],consent=True)
        self.ai.fail=True
        with self.assertRaises(ValueError):self.call("assess",module="role-01",model="test")
        self.assertEqual(self.call("detail")["modules"][1]["attempts"],[])
    def test_deleted_source_snapshot_survives(self):
        k=self.mem("church","irene-cho","Fictional document")
        self.call("link",module="role-01",memory=k,consent=True);r=self.call("assess",module="role-01",model="test")
        self.c.dispatch("church","forget",{"agent":"irene-cho","id":k})
        m=self.call("detail")["modules"][1]
        self.assertEqual(m["sources"],[]);self.assertIn("Fictional document",m["attempts"][0]["source_snapshot"])
