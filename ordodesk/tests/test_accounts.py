import sys,tempfile,unittest,json,threading,urllib.request,urllib.error
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from accounts import Accounts
from server import make_server
class AccountTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name);self.a=Accounts(self.base/"account.json")
        self.d={"username":"fictional","password":"fictional-passphrase","name":"Fictional owner","entity_name":"Fictional entity","entity_type":"Test"}
    def tearDown(self):self.tmp.cleanup()
    def test_setup_login_persistence(self):
        token=self.a.setup(self.d)["token"];self.assertTrue(self.a.valid(token));self.assertNotIn(self.d["password"],self.a.path.read_text())
        self.assertNotIn("password_hash",self.a.public())
        other=Accounts(self.a.path);self.assertFalse(other.valid(token));self.assertTrue(other.valid(other.login(self.d)["token"]))
    def test_one_account_and_duplicate_organization(self):
        self.a.setup(self.d)
        with self.assertRaises(ValueError):self.a.setup(self.d)
        with self.assertRaises(ValueError):self.a.add_entity(self.d)
        self.a.add_entity({"entity_name":"Fictional entity 2","entity_type":"Test"})
        self.assertEqual(len(Accounts(self.a.path).public()["entities"]),2)
        self.a.select_entity({"id":""});self.assertEqual(Accounts(self.a.path).public()["active_entity"],"")
    def test_invalid_credentials(self):
        self.a.setup(self.d)
        with self.assertRaises(ValueError):self.a.login({**self.d,"password":"wrong-password"})
    def test_logout(self):
        token=self.a.setup(self.d)["token"];self.a.logout(token);self.assertFalse(self.a.valid(token))
    def test_http_account_and_browser_queue(self):
        with make_server(0,self.base/"settings.json",desktop=True) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            origin=f"http://127.0.0.1:{server.server_port}"
            def request(path,body=None,token=""):
                return json.load(urllib.request.urlopen(urllib.request.Request(origin+path,data=json.dumps(body).encode() if body is not None else None,headers={"X-Ordo-Token":token,"Origin":origin,"Content-Type":"application/json"})))
            try:
                session=request("/api/session")
                self.assertTrue(session["needs_setup"]);self.assertIsNone(session["account"])
                with self.assertRaises(urllib.error.HTTPError):request("/api/settings",token=session["bootstrap"])
                result=request("/api/account/setup",self.d,session["bootstrap"]);token=result["token"]
                self.assertTrue(request("/api/session",token=token)["desktop"])
                self.assertEqual(request("/api/settings",token=token)["folder"],"")
                self.assertTrue(request("/api/browser/open",{"url":"https://example.com"},token)["queued"])
                self.assertEqual(server.browser_requests.get_nowait(),"https://example.com")
                with self.assertRaises(urllib.error.HTTPError):request("/api/browser/open",{"url":"file:///private.txt"},token)
                self.assertEqual(request("/api/account/entity",{"entity_name":"Second fictional entity"},token)["entities"][-1]["name"],"Second fictional entity")
                state=request("/api/erp/state",token=token)
                entity=state["entities"][0]["id"]
                record=request("/api/erp/create",{"entity":entity,"kind":"project","title":"FICTIONAL test project","data":{"status":"active"}},token)
                self.assertEqual(request("/api/erp/state",token=token)["records"][0]["id"],record["id"])
                mail=request("/api/erp/import-email",{"entity":entity,"raw":"From: test@example.invalid\nSubject: Fictional message\n\nTest body"},token)
                self.assertEqual(mail["title"],"Fictional message")
                request("/api/demo",{"write":False},token)
                demo=request("/api/erp/state",token=token)
                self.assertTrue(all(e["id"].startswith("demo-") for e in demo["entities"]))
                self.assertFalse(any(r["id"]==record["id"] for r in demo["records"]))
                request("/api/disconnect",{},token)
                self.assertTrue(any(r["id"]==record["id"] for r in request("/api/erp/state",token=token)["records"]))
                request("/api/account/logout",{},token)
                with self.assertRaises(urllib.error.HTTPError):request("/api/settings",token=token)
            finally:server.shutdown();thread.join()
if __name__=="__main__":unittest.main()
