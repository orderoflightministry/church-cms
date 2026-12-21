import sys,tempfile,unittest,datetime as dt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from enterprise import ERP,today,advance
from server import seed_demo
class EnterpriseTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.erp=ERP(Path(self.tmp.name)/"erp.sqlite3");self.e="fictional-a";self.other="fictional-b"
    def tearDown(self):self.tmp.cleanup()
    def c(self,kind,title="Fictional",**data):return self.erp.create(self.e,kind,title,data)
    def test_balanced_journal_and_scope(self):
        a=self.erp.create_account(self.e,{"code":"1000","name":"Cash","type":"asset"})["id"];b=self.erp.create_account(self.e,{"code":"4000","name":"Income","type":"income"})["id"];other=self.erp.create_account(self.other,{"code":"1000","name":"Other","type":"asset"})["id"]
        lines=[{"account":a,"debit":"100.25","credit":"0"},{"account":b,"credit":"100.25","debit":"0"}]
        j=self.erp.post(self.e,{"date":today(),"memo":"Fictional sale","lines":lines})
        d=self.erp.list([self.e]);self.assertEqual(sum(x["debit"] for x in d["lines"]),10025);self.assertEqual(sum(x["credit"] for x in d["lines"]),10025);self.assertEqual(len(self.erp.list([self.other])["lines"]),0)
        with self.assertRaises(ValueError):self.erp.post(self.e,{"date":today(),"memo":"Unbalanced","lines":[lines[0],{**lines[1],"credit":"90"}]})
        with self.assertRaises(ValueError):self.erp.post(self.e,{"date":today(),"memo":"Cross entity","lines":[{**lines[0],"account":other},lines[1]]})
        self.erp.reverse(self.e,j["id"],today());d=self.erp.list([self.e]);self.assertEqual(sum(l["debit"]-l["credit"] for l in d["lines"] if l["account"]==a),0)
        with self.assertRaises(ValueError):self.erp.reverse(self.e,j["id"],today())
    def test_records_entity_and_versions(self):
        p=self.c("project",start="2026-12-01",due="2026-12-20",status="active")
        with self.assertRaises(ValueError):self.erp.update(self.other,p["id"],1,p["title"],p["data"])
        new=self.erp.update(self.e,p["id"],1,p["title"],{**p["data"],"status":"completed"});self.assertEqual(new["version"],2)
        with self.assertRaises(ValueError):self.erp.update(self.e,p["id"],1,p["title"],p["data"])
        self.assertEqual(len(self.erp.list([self.e])["audit"]),2)
        audit=self.erp.list([self.e])["audit"][0];restored=self.erp.restore(self.e,audit["id"]);self.assertEqual(restored["data"]["status"],"active");self.assertEqual(restored["version"],3)
    def test_dependencies(self):
        a=self.c("project");b=self.c("project",depends=a["id"])
        with self.assertRaises(ValueError):self.erp.update(self.e,a["id"],1,a["title"],{"depends":b["id"]})
        with self.assertRaises(ValueError):self.erp.create(self.other,"project","Bad",{"depends":a["id"]})
    def test_inventory(self):
        stock=self.c("stock",sku="FICTIONAL",unit="ea")
        self.c("movement",stock=stock["id"],direction="receive",quantity="5",date=today())
        self.c("movement",stock=stock["id"],direction="issue",quantity="3",date=today())
        with self.assertRaises(ValueError):self.c("movement",stock=stock["id"],direction="issue",quantity="3",date=today())
    def test_recurring_idempotent(self):
        r=self.c("recurring",next_date=today(),frequency="daily",status="active");self.erp.tick([self.e]);self.erp.tick([self.e]);rows=self.erp.list([self.e])["records"];self.assertEqual(sum(x["kind"]=="task" for x in rows),1);self.assertEqual(next(x for x in rows if x["id"]==r["id"])["data"]["next_date"],advance(today(),"daily"))
    def test_report_schedule(self):
        self.c("report_schedule",next_date=today(),time="00:00",frequency="daily",status="active");self.erp.tick([self.e]);self.erp.tick([self.e]);self.assertEqual(sum(r["kind"]=="report" for r in self.erp.list([self.e])["records"]),1)
    def test_reward_initialization_early_late_undo_duplicate_cap(self):
        future=(dt.date.today()+dt.timedelta(days=2)).isoformat()
        t=self.c("task",due=future,status="active")
        t=self.erp.update(self.e,t["id"],1,t["title"],{**t["data"],"status":"completed"})
        self.assertEqual(self.erp.list([self.e])["rewards"],[])
        self.erp.initialize_rewards(self.e,{"amount":15,"cap":30})
        with self.assertRaises(ValueError):self.erp.initialize_rewards(self.e,{"amount":15,"cap":30})
        t=self.erp.update(self.e,t["id"],t["version"],t["title"],{**t["data"],"status":"active"})
        t=self.erp.update(self.e,t["id"],t["version"],t["title"],{**t["data"],"status":"completed"})
        self.assertEqual(sum(r["amount"] for r in self.erp.list([self.e])["rewards"]),15)
        t=self.erp.update(self.e,t["id"],t["version"],t["title"],t["data"]);self.assertEqual(len(self.erp.list([self.e])["rewards"]),1)
        t=self.erp.update(self.e,t["id"],t["version"],t["title"],{**t["data"],"status":"active"});self.assertEqual(sum(r["amount"] for r in self.erp.list([self.e])["rewards"]),0)
        t=self.erp.update(self.e,t["id"],t["version"],t["title"],{**t["data"],"status":"completed"});self.assertEqual(sum(r["amount"] for r in self.erp.list([self.e])["rewards"]),15)
        late=self.c("task",due=today(),status="active");self.erp.update(self.e,late["id"],1,late["title"],{**late["data"],"status":"completed"})
        capped=self.c("task",due=future,status="active");self.erp.update(self.e,capped["id"],1,capped["title"],{**capped["data"],"status":"completed"})
        self.assertEqual(sum(r["amount"] for r in self.erp.list([self.e])["rewards"]),15)
    def test_demo_seed(self):
        seed_demo(self.erp);seed_demo(self.erp);d=self.erp.list(["demo-alder"]);self.assertGreater(len(d["records"]),15);self.assertEqual(len(d["journals"]),2);self.assertEqual(d["rules"],[])
if __name__=="__main__":unittest.main()
