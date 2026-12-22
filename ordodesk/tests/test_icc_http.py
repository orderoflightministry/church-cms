import tempfile, threading, unittest, json, urllib.request, urllib.error
from pathlib import Path
from server import make_server
class HTTPICC(unittest.TestCase):
    def test_auth_scope_demo(self):
        with tempfile.TemporaryDirectory() as td:
            s=make_server(0,Path(td)/"settings.json");threading.Thread(target=s.serve_forever,daemon=True).start()
            base="http://127.0.0.1:"+str(s.server_port)
            def req(path,d=None,t=""):
                r=urllib.request.Request(base+"/api/"+path,data=json.dumps(d).encode() if d is not None else None,headers={"X-Ordo-Token":t,"Origin":base,"Content-Type":"application/json"})
                with urllib.request.urlopen(r) as response:return json.load(response)
            try:
                with self.assertRaises(urllib.error.HTTPError):req("icc/state",{"entity":"stranger"})
                boot=req("session")["bootstrap"]
                a=req("account/setup",{"name":"Fictional owner","username":"test","password":"test-password","entity_name":"Fictional entity"},boot)
                t=a["token"];e=a["account"]["active_entity"]
                self.assertEqual(len(req("icc/state",{"entity":e},t)["agents"]),13)
                self.assertEqual(sum(r["total"] for r in req("icc/training-overview",{"entity":e},t)),54)
                with self.assertRaises(urllib.error.HTTPError):req("icc/training-overview",{"entity":"stranger"},t)
                with self.assertRaises(urllib.error.HTTPError):req("icc/state",{"entity":"stranger"},t)
                req("icc/remember",{"entity":e,"agent":"irene-cho","title":"Sample","body":"Fictional memory"},t)
                req("demo",{"write":False},t)
                with self.assertRaises(urllib.error.HTTPError):req("icc/state",{"entity":e},t)
                demo=req("erp/state",None,t)["entities"][0]["id"]
                self.assertEqual(req("icc/detail",{"entity":demo,"agent":"irene-cho"},t)["memory"],[])
                req("disconnect",{},t)
                self.assertEqual(len(req("icc/detail",{"entity":e,"agent":"irene-cho"},t)["memory"]),1)
            finally:s.shutdown();s.server_close()
