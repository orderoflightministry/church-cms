"""Local owner authentication and entity registry; no network or third-party services."""
import hashlib, hmac, json, os, secrets, time, uuid
from pathlib import Path

ITERATIONS=600_000
class Accounts:
    def __init__(self,path):
        self.path=Path(path);self.record=None;self.sessions={};self.failures=0;self.retry_after=0
        if self.path.exists(): self.record=json.loads(self.path.read_text(encoding="utf-8"))
    @staticmethod
    def field(d,key,required=True,limit=180):
        x=d.get(key,"")
        if not isinstance(x,str) or len(x)>limit or any(ord(c)<32 for c in x): raise ValueError("Invalid "+key)
        x=x.strip()
        if required and not x: raise ValueError("Enter "+key.replace("_"," ")+".")
        return x
    @staticmethod
    def digest(password,salt):
        if not isinstance(password,str) or not 8<=len(password)<=256: raise ValueError("Password must be 8–256 characters.")
        return hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),ITERATIONS).hex()
    def save(self):
        self.path.parent.mkdir(parents=True,exist_ok=True)
        tmp=self.path.with_name("."+self.path.name+"."+uuid.uuid4().hex)
        try:
            fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
            with os.fdopen(fd,"w",encoding="utf-8") as f:
                json.dump(self.record,f,ensure_ascii=False,indent=2);f.flush();os.fsync(f.fileno())
            os.replace(tmp,self.path)
        finally:
            if tmp.exists():tmp.unlink()
    def public(self):
        if not self.record:return None
        return {k:self.record[k] for k in ("username","name","entities","active_entity")}
    def issue(self):
        self.sessions={k:v for k,v in self.sessions.items() if v>time.monotonic()}
        token=secrets.token_urlsafe(32);self.sessions[token]=time.monotonic()+12*3600
        return {"token":token,"account":self.public()}
    def valid(self,token):
        return bool(token and self.sessions.get(token,0)>time.monotonic())
    def setup(self,d):
        if self.record:raise ValueError("Local owner account already exists.")
        username=self.field(d,"username",limit=64);name=self.field(d,"name")
        salt=secrets.token_hex(16);password=self.digest(d.get("password"),salt)
        entity=self.make_entity(d)
        self.record={"username":username,"name":name,"salt":salt,"password_hash":password,"entities":[entity],"active_entity":entity["id"]}
        try:self.save()
        except Exception:self.record=None;raise
        return self.issue()
    def login(self,d):
        if not self.record:raise ValueError("Create your local account first.")
        if time.monotonic()<self.retry_after:raise ValueError("Wait before trying again.")
        username=self.field(d,"username",limit=64)
        try:digest=self.digest(d.get("password"),self.record["salt"])
        except ValueError:digest=""
        if not hmac.compare_digest(username.casefold().encode(),self.record["username"].casefold().encode()) or not hmac.compare_digest(digest,self.record["password_hash"]):
            self.failures+=1;self.retry_after=time.monotonic()+min(30,2**min(self.failures,4));raise ValueError("Incorrect username or password.")
        self.failures=0;self.retry_after=0;return self.issue()
    def logout(self,token):self.sessions.pop(token,None)
    def make_entity(self,d):
        return {"id":uuid.uuid4().hex,"name":self.field(d,"entity_name"),"type":self.field(d,"entity_type",False),"reference":self.field(d,"entity_reference",False),"description":self.field(d,"entity_description",False,500)}
    def add_entity(self,d):
        e=self.make_entity(d)
        if any(x["name"].casefold()==e["name"].casefold() for x in self.record["entities"]):raise ValueError("An entity with that name already exists.")
        self.record["entities"].append(e);self.record["active_entity"]=e["id"];self.save();return self.public()
    def select_entity(self,d):
        id=d.get("id")
        if id and not any(x["id"]==id for x in self.record["entities"]):raise ValueError("Unknown entity.")
        self.record["active_entity"]=id or "";self.save();return self.public()
    def update_profile(self,d):
        self.record["name"]=self.field(d,"name");self.save();return self.public()
