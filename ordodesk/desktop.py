"""OrdoDesk desktop shell with its own Qt WebEngine browser."""
import os,sys,threading,queue,ipaddress
from pathlib import Path
from urllib.parse import urlsplit

# Disable Chromium background services; no external URL is loaded on startup.
flags="--disable-background-networking --disable-component-update --disable-sync --disable-domain-reliability --disable-features=Translate,MediaRouter,OptimizationHints,AutofillServerCommunication"
os.environ["QTWEBENGINE_CHROMIUM_FLAGS"]=(os.environ.get("QTWEBENGINE_CHROMIUM_FLAGS","")+" "+flags).strip()
try:
    from PySide6.QtCore import QUrl,QTimer,Qt
    from PySide6.QtGui import QKeySequence,QShortcut
    from PySide6.QtWidgets import QApplication,QMainWindow,QWidget,QVBoxLayout,QHBoxLayout,QLineEdit,QPushButton,QLabel,QTabWidget,QTabBar,QToolBar,QFileDialog,QMessageBox,QProgressBar
    from PySide6.QtWebEngineCore import QWebEngineProfile,QWebEnginePage,QWebEngineUrlRequestInterceptor,QWebEngineSettings
    from PySide6.QtWebEngineWidgets import QWebEngineView
except ImportError:
    print("Qt WebEngine is not installed. Run Install-Browser-Windows.cmd or install PySide6 from offline wheels.")
    sys.exit(1)
from server import make_server

class DashboardPolicy(QWebEngineUrlRequestInterceptor):
    def __init__(self,port,parent=None):super().__init__(parent);self.port=port
    def interceptRequest(self,info):
        u=info.requestUrl()
        if u.scheme() in ("blob","data","about"):return
        if u.scheme()!="http" or u.host()!="127.0.0.1" or u.port()!=self.port:info.block(True)

class BrowserPolicy(QWebEngineUrlRequestInterceptor):
    def interceptRequest(self,info):
        u=info.requestUrl();host=u.host().lower().rstrip(".")
        if u.scheme() in ("about","blob","data"):return
        if u.scheme() not in ("http","https") or not host or host=="localhost" or host.endswith(".localhost"):info.block(True);return
        try:
            addr=ipaddress.ip_address(host)
            if not addr.is_global:info.block(True)
        except ValueError:pass

class BrowserView(QWebEngineView):
    def __init__(self,owner):
        super().__init__();self.owner=owner
        self.setPage(QWebEnginePage(owner.web_profile,self))
        self.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls,False)
        self.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls,False)
    def createWindow(self,kind):
        return self.owner.add_browser("")

class Desktop(QMainWindow):
    def __init__(self,server):
        super().__init__();self.server=server;self.resize(1460,940);self.setWindowTitle("OrdoDesk")
        self.home=QUrl(f"http://127.0.0.1:{server.server_port}/")
        self.dashboard_profile=QWebEngineProfile(self)
        self.dashboard_policy=DashboardPolicy(server.server_port,self.dashboard_profile)
        self.dashboard_profile.setUrlRequestInterceptor(self.dashboard_policy)
        self.web_profile=QWebEngineProfile(self)
        self.web_policy=BrowserPolicy(self.web_profile);self.web_profile.setUrlRequestInterceptor(self.web_policy)
        self.dashboard_profile.downloadRequested.connect(self.download)
        self.web_profile.downloadRequested.connect(self.download)
        self.tabs=QTabWidget();self.tabs.setDocumentMode(True);self.tabs.setTabsClosable(True)
        self.tabs.tabCloseRequested.connect(self.close_tab);self.tabs.currentChanged.connect(self.sync_toolbar)
        self.setCentralWidget(self.tabs)
        self.toolbar=QToolBar("Navigation");self.toolbar.setMovable(False);self.addToolBar(self.toolbar)
        self.brand=QLabel("  OrdoDesk  ");self.brand.setObjectName("brand");self.toolbar.addWidget(self.brand)
        self.back=self.toolbar.addAction("←");self.back.setToolTip("Back");self.back.triggered.connect(lambda:self.call_browser("back"))
        self.forward=self.toolbar.addAction("→");self.forward.setToolTip("Forward");self.forward.triggered.connect(lambda:self.call_browser("forward"))
        self.reload=self.toolbar.addAction("↻");self.reload.setToolTip("Reload");self.reload.triggered.connect(lambda:self.call_browser("reload"))
        self.stop=self.toolbar.addAction("×");self.stop.setToolTip("Stop");self.stop.triggered.connect(lambda:self.call_browser("stop"))
        self.address=QLineEdit();self.address.setPlaceholderText("Enter website address");self.address.setClearButtonEnabled(True);self.address.returnPressed.connect(self.go)
        self.toolbar.addWidget(self.address)
        self.go_action=self.toolbar.addAction("Go");self.go_action.triggered.connect(self.go)
        self.toolbar.addSeparator()
        self.toolbar.addAction("+ Browser tab",lambda:self.add_browser(""))
        self.toolbar.addAction("Dashboard",lambda:self.tabs.setCurrentIndex(0))
        self.toolbar.addAction("Settings",self.open_settings)
        self.progress=QProgressBar();self.progress.setTextVisible(False);self.progress.setMaximumHeight(3);self.progress.setRange(0,100);self.statusBar().addPermanentWidget(self.progress,1);self.progress.hide()
        self.dashboard=QWebEngineView();self.dashboard.setPage(QWebEnginePage(self.dashboard_profile,self.dashboard))
        self.dashboard.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls,False)
        self.dashboard.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls,False)
        self.tabs.addTab(self.dashboard,"Executive workspace");self.tabs.tabBar().setTabButton(0,QTabBar.ButtonPosition.RightSide,None)
        self.dashboard.load(self.home)
        self.setStyleSheet("""
        QMainWindow{background:#f4f6fa} QToolBar{background:#14223b;color:white;border:0;padding:7px;spacing:6px}
        QToolButton{color:#e8eef8;background:#263754;border:0;padding:8px 11px;border-radius:5px}
        QToolButton:hover{background:#3657d5} QToolButton:disabled{color:#7a859a}
        QLineEdit{background:#f6f8fc;color:#17243b;border:1px solid #c9d4e9;border-radius:6px;padding:7px;min-width:280px}
        QLabel#brand{color:white;font-size:16px;font-weight:700}
        QTabBar::tab{background:#e7ecf5;padding:9px 17px;color:#46566e;min-width:110px}
        QTabBar::tab:selected{background:white;color:#203754;border-bottom:2px solid #3657d5}
        QStatusBar{background:#f4f6fa;color:#35465c} QProgressBar::chunk{background:#3657d5}
        """)
        self.shortcuts=[]
        for keys,callback in [("Ctrl+L",self.focus_address),("Ctrl+T",lambda:self.add_browser("")),("Ctrl+W",lambda:self.close_tab(self.tabs.currentIndex())),("Alt+Left",lambda:self.call_browser("back")),("Alt+Right",lambda:self.call_browser("forward"))]:
            shortcut=QShortcut(QKeySequence(keys),self);shortcut.activated.connect(callback);self.shortcuts.append(shortcut)
        self.timer=QTimer(self);self.timer.timeout.connect(self.poll_requests);self.timer.start(150)
        self.sync_toolbar()
    def open_settings(self):
        self.tabs.setCurrentIndex(0);self.dashboard.page().runJavaScript("if(typeof navigate==='function')navigate('settings')")
    def current_browser(self):
        w=self.tabs.currentWidget();return w if isinstance(w,BrowserView) else None
    def call_browser(self,method):
        if self.current_browser():getattr(self.current_browser(),method)()
    def focus_address(self):
        if not self.current_browser():self.add_browser("")
        self.address.setFocus();self.address.selectAll()
    def sync_toolbar(self,*args):
        view=self.current_browser()
        for action in (self.back,self.forward,self.reload,self.stop,self.go_action):action.setEnabled(bool(view))
        self.address.setEnabled(bool(view));self.address.setText(view.url().toString() if view and view.url().scheme()!="about" else "")
        self.progress.hide()
    def go(self):
        view=self.current_browser()
        if not view:return
        text=self.address.text().strip()
        if not text:return
        u=QUrl.fromUserInput(text)
        if u.scheme() not in ("http","https") or not u.host() or u.userName() or u.password():
            self.statusBar().showMessage("Enter an HTTP or HTTPS address.",4000);return
        view.load(u)
    def add_browser(self,url=""):
        view=BrowserView(self);index=self.tabs.addTab(view,"New tab")
        self.tabs.setCurrentIndex(index)
        view.urlChanged.connect(lambda u,v=view:self.address.setText(u.toString()) if self.current_browser() is v else None)
        view.titleChanged.connect(lambda title,v=view:self.tabs.setTabText(self.tabs.indexOf(v),title[:35] or "Web"))
        view.loadStarted.connect(lambda v=view:self.progress.show() if self.current_browser() is v else None)
        view.loadProgress.connect(lambda n,v=view:self.progress.setValue(n) if self.current_browser() is v else None)
        view.loadFinished.connect(lambda ok,v=view:self.loaded(v,ok))
        if url:view.load(QUrl(url))
        else:view.setHtml('<!doctype html><html><head><meta charset="utf-8"></head><body style="background:#f4f6fa"></body></html>',QUrl("about:blank"));self.address.setFocus()
        return view
    def loaded(self,view,ok):
        if self.current_browser() is view:
            self.progress.hide()
            if not ok:self.statusBar().showMessage("Page could not be loaded.",5000)
    def close_tab(self,index):
        if index<=0:return
        w=self.tabs.widget(index);self.tabs.removeTab(index);w.deleteLater()
    def poll_requests(self):
        while True:
            try:url=self.server.browser_requests.get_nowait()
            except queue.Empty:break
            self.add_browser(url)
    def download(self,item):
        original=Path(item.downloadFileName()).name
        path,_=QFileDialog.getSaveFileName(self,"Save file",str(Path.home()/original))
        if not path:item.cancel();return
        p=Path(path);item.setDownloadDirectory(str(p.parent));item.setDownloadFileName(p.name);item.accept()
    def closeEvent(self,event):
        self.timer.stop()
        event.accept()

def main():
    app=QApplication(sys.argv)
    try:server=make_server(0,desktop=True)
    except Exception as e:QMessageBox.critical(None,"OrdoDesk",str(e));return 1
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    window=Desktop(server);window.show()
    try:return app.exec()
    finally:server.ai.stop();server.shutdown();server.server_close();thread.join()
if __name__=="__main__":sys.exit(main())
