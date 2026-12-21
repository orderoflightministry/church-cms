import sys, tempfile, unittest, threading, json, urllib.request, urllib.error
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import Vault, Handler, ThreadingHTTPServer, TOKEN, MANAGED
from accounts import Accounts
class TestVault(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.base=Path(self.tmp.name); self.root=self.base/"Fictional"; self.root.mkdir(); (self.root/".obsidian").mkdir()
        self.source=self.root/"Existing.md"; self.source.write_text('---\ntype: project\ntitle: Fictional project\norganization: Demo\nstatus: active\n---\n- [ ] Existing task 📅 2027-01-01\n- [x] Prior task\n```md\n- [ ] Example not task\n```\n',encoding="utf8")
        self.v=Vault(self.base/"settings.json"); self.v.connect(str(self.root))
    def tearDown(self): self.tmp.cleanup()
    def test_scan(self):
        d=self.v.scan(); self.assertEqual(len(d["projects"]),1); self.assertEqual(len(d["tasks"]),2); self.assertEqual(d["tasks"][0]["due"],"2027-01-01"); self.assertFalse(d["tasks"][0]["editable"])
    def test_read_only(self):
        before=self.source.read_bytes()
        with self.assertRaises(ValueError): self.v.create({"type":"task","title":"test"})
        self.v.write=True; t=self.v.scan()["tasks"][0]
        with self.assertRaises(ValueError): self.v.toggle({**t,"done":True})
        with self.assertRaises(ValueError): self.v.edit({**t,"text":"changed"})
        self.assertEqual(self.source.read_bytes(),before)
    def test_create_complete_undo_and_conflict(self):
        self.v.write=True; r=self.v.create({"type":"task","title":"Fictional test","due":"2027-01-10"})
        t=next(t for t in self.v.scan()["tasks"] if t["path"]==r["path"])
        self.v.toggle({**t,"done":True})
        with self.assertRaises(ValueError): self.v.toggle({**t,"done":False})
        t=next(t for t in self.v.scan()["tasks"] if t["path"]==r["path"]); self.assertTrue(t["done"])
        self.v.toggle({**t,"done":False})
        self.assertFalse(next(t for t in self.v.scan()["tasks"] if t["path"]==r["path"])["done"])
    def test_money_and_invalid(self):
        self.v.write=True
        for kind,amount in [("income","100.10"),("expense","20.35")]: self.v.create({"type":"transaction","title":"Fictional","kind":kind,"amount":amount,"date":"2027-01-01"})
        self.assertEqual(sorted(t["amount"] for t in self.v.scan()["transactions"]),["100.10","20.35"])
        for amt in ["NaN","-5","0","Infinity"]:
            with self.assertRaises(ValueError): self.v.create({"type":"transaction","title":"Bad","kind":"income","amount":amt,"date":"2027-01-01"})
    def test_record_types(self):
        self.v.write=True
        self.v.create({"type":"goal","title":"Fictional goal","current":"2","target":"10","unit":"units"}); self.v.create({"type":"event","title":"Fictional event","date":"2027-01-02"})
        self.assertEqual(len(self.v.scan()["goals"]),1); self.assertEqual(len(self.v.scan()["events"]),1)
    def test_mapping(self):
        folder=self.root/"Portfolio"; folder.mkdir(); (folder/"P.md").write_text("# P")
        self.v.connect(str(self.root),project_folder="Portfolio")
        self.assertEqual(len(self.v.scan()["projects"]),2)
    def test_path_traversal(self):
        for path in ["../outside.md",".obsidian/private.md","/tmp/other.md"]:
            with self.assertRaises(ValueError): self.v.resolve(path)
    def test_symlink(self):
        outside=self.base/"outside.md"; outside.write_text("private")
        try: (self.root/"link.md").symlink_to(outside)
        except OSError: self.skipTest("Symlinks not available")
        with self.assertRaises(ValueError): self.v.read("link.md")
        self.assertFalse(any(x["path"]=="link.md" for x in self.v.scan()["notes"]))
    def test_restart_permission(self):
        self.v.connect(str(self.root),write=True); v=Vault(self.v.config); v.load(); self.assertFalse(v.write); self.assertEqual(v.root,self.root)
    def test_recurring(self):
        self.v.write=True; r=self.v.create({"type":"task","title":"Recurring 🔁 every day"})
        t=next(t for t in self.v.scan()["tasks"] if t["path"]==r["path"])
        self.assertTrue(t["recurring"]); self.assertFalse(t["editable"])
        with self.assertRaises(ValueError): self.v.toggle({**t,"done":True})
    def test_http(self):
        server=ThreadingHTTPServer(("127.0.0.1",0),Handler); server.vault=self.v; server.accounts=Accounts(self.base/"account.json"); login=server.accounts.setup({"username":"test","name":"Fictional owner","password":"test-passphrase","entity_name":"Fictional entity"}); auth=login["token"]; th=threading.Thread(target=server.serve_forever,daemon=True); th.start()
        base=f"http://127.0.0.1:{server.server_port}"
        try:
            def req(path,body=None,headers=None):
                return urllib.request.urlopen(urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers or {}))
            with req("/") as r: self.assertIn(b"OrdoDesk",r.read()); self.assertIn("connect-src 'self'",r.headers["Content-Security-Policy"])
            with self.assertRaises(urllib.error.HTTPError) as e: req("/api/scan")
            self.assertEqual(e.exception.code,403)
            with req("/api/scan",headers={"X-Ordo-Token":auth}) as r: self.assertEqual(len(json.load(r)["projects"]),1)
            with self.assertRaises(urllib.error.HTTPError) as e: req("/api/connect",{"folder":str(self.root)},{"X-Ordo-Token":auth,"Origin":"https://other.example"})
            self.assertEqual(e.exception.code,403)
            with self.assertRaises(urllib.error.HTTPError) as e: req("/api/scan",headers={"Host":"example.org","X-Ordo-Token":auth})
            self.assertEqual(e.exception.code,403)
        finally: server.shutdown(); server.server_close(); th.join()
if __name__=="__main__": unittest.main(verbosity=2)
