import sys,tempfile,unittest,json
from pathlib import Path
from unittest.mock import Mock,patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import Vault
from local_ai import LocalAI

class BrowserAgentTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        base=Path(self.temp.name);self.root=base/"Vault";self.root.mkdir();(self.root/".obsidian").mkdir();(self.root/"Folder").mkdir()
        (self.root/"Folder"/"Note.md").write_text("# Fictional note\nSample contents")
        (self.root/"Folder"/"Attachment.pdf").write_bytes(b"%PDF-fixture")
        (self.root/".obsidian"/"private.md").write_text("secret")
        self.v=Vault(base/"config.json");self.v.connect(str(self.root))
    def tearDown(self):self.temp.cleanup()
    def test_folder_browser(self):
        self.assertEqual([x["name"] for x in self.v.browse()["entries"]],["Folder"])
        self.assertEqual(len(self.v.browse("Folder")["entries"]),2)
        self.assertEqual(self.v.read("Folder/Note.md")["text"],"# Fictional note\nSample contents")
        self.assertEqual(self.v.download_file("Folder/Attachment.pdf"),b"%PDF-fixture")
        for path in ("../", ".obsidian"):
            with self.assertRaises(ValueError): self.v.browse(path)
        with self.assertRaises(ValueError): self.v.download_file(".obsidian/private.md")
    def test_agent_consent_and_scope(self):
        with self.assertRaises(ValueError):self.v.agent_context({"prompt":"brief","paths":["Folder/Note.md"]})
        prompt,context,sources=self.v.agent_context({"prompt":"brief","paths":["Folder/Note.md"],"consent":True})
        self.assertIn("Sample contents",context);self.assertEqual(sources,["Folder/Note.md"]);self.assertNotIn("secret",context)
        with self.assertRaises(ValueError):self.v.agent_context({"prompt":"brief","paths":[".obsidian/private.md"],"consent":True})
    def test_summary(self):
        p,c,s=self.v.agent_context({"prompt":"brief","include_summary":True,"consent":True})
        self.assertIn('"project_count": 0',c);self.assertEqual(s,["Computed executive summary"])
    def test_no_implicit_context(self):
        p,c,s=self.v.agent_context({"prompt":"hi","consent":True});self.assertEqual(c,"");self.assertEqual(s,[])
    def test_demo(self):
        v=Vault(Path(self.temp.name)/"demo.json");v.connect(str(Path(__file__).resolve().parents[1]/"DemoVault"))
        d=v.scan()
        self.assertEqual([len(d[k]) for k in ("projects","tasks","transactions","events","goals")],[5,8,12,3,3])
        self.assertFalse(d["warnings"])
        self.assertIn("FICTIONAL DEMONSTRATION",v.agent_context({"prompt":"brief","include_summary":True,"consent":True})[1])
    def test_remote_models_blocked_and_payload(self):
        ai=LocalAI()
        ai.process=Mock();ai.process.poll.return_value=None
        calls=[]
        def request(path,payload=None,timeout=8):
            calls.append((path,payload))
            if path=="/api/tags":return {"models":[{"name":"demo:local"},{"name":"remote:cloud"},{"name":"remote-custom","remote_host":"remote"}]}
            if path=="/api/show":return {}
            if path=="/api/chat":return {"message":{"content":"SIMULATED test response"}}
            raise AssertionError(path)
        ai.request=request
        self.assertEqual(ai.models()["models"],["demo:local"])
        with self.assertRaises(ValueError):ai.ask("remote:cloud","prompt","context")
        self.assertEqual(ai.ask("demo:local","prompt","context")["answer"],"SIMULATED test response")
        payload=calls[-1][1];self.assertFalse(payload["stream"]);self.assertIn("context",payload["messages"][1]["content"])
        self.assertNotIn("tools",payload)
    def test_show_remote_metadata_blocked(self):
        ai=LocalAI();ai.models=lambda:{"models":["demo"]}
        ai.request=lambda path,payload:{"remote_model":"remote"}
        with self.assertRaises(ValueError):ai.ask("demo","prompt","context")
    def test_no_ollama_connection_until_started(self):
        ai=LocalAI()
        self.assertEqual(ai.models(),{"running":False,"models":[]})
        with self.assertRaises(ValueError):ai.request("/api/tags")
    def test_engine_launch_flags(self):
        ai=LocalAI()
        with patch("local_ai.shutil.which",return_value="/fictional/ollama"),patch("local_ai.socket.socket") as sock,patch("local_ai.subprocess.Popen") as popen:
            ai.start()
            args,kwargs=popen.call_args
            self.assertEqual(args[0],["/fictional/ollama","serve"])
            self.assertEqual(kwargs["env"]["OLLAMA_NO_CLOUD"],"1")
            self.assertEqual(kwargs["env"]["OLLAMA_HOST"],"127.0.0.1:11435")
            self.assertFalse(kwargs["shell"])
if __name__=="__main__":unittest.main()
