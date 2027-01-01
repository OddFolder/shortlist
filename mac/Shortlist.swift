import AppKit
import WebKit

@main
@MainActor
final class Shortlist: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    let home = URL(string:"http://127.0.0.1:4317/")!
    var window: NSWindow!
    var web: WKWebView!
    var service: Process?


    static func main() {
        let app = NSApplication.shared
        let delegate = Shortlist()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        func group(_ name: String, _ entries: [(String,String,String)]) {
            let item = menu.addItem(withTitle:name,action:nil,keyEquivalent:"")
            let submenu = NSMenu(title:name)
            item.submenu = submenu
            for (title,action,key) in entries {
                submenu.addItem(withTitle:title,action:NSSelectorFromString(action),keyEquivalent:key)
            }
        }
        group("Shortlist",[("About Shortlist","orderFrontStandardAboutPanel:",""),("Hide Shortlist","hide:","h"),("Quit Shortlist","terminate:","q")])
        group("Edit",[("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")])
        group("Window",[("Minimize","performMiniaturize:","m"),("Zoom","performZoom:",""),("Close","performClose:","w")])
        NSApp.mainMenu = menu
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addUserScript(WKUserScript(source:"document.documentElement.classList.add('mac')",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web = WKWebView(frame:.zero,configuration:config)
        web.uiDelegate = self
        web.navigationDelegate = self
        window = NSWindow(contentRect:NSRect(x:0,y:0,width:1180,height:810),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        window.title = "Shortlist"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width:720,height:520)
        window.backgroundColor = NSColor(calibratedRed:0.85,green:0.91,blue:0.98,alpha:1)
        window.appearance = NSAppearance(named:.aqua)
        // Keep the desktop material behind the window content, including the title bar.
        let glass = NSGlassEffectView(frame:window.contentView!.bounds)
        glass.cornerRadius = 24
        glass.style = .regular
        web.underPageBackgroundColor = .clear
        web.frame = glass.bounds
        web.autoresizingMask = [.width, .height]
        glass.contentView = web
        window.contentView = glass
        window.center()
        window.setFrameAutosaveName("ShortlistMain")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        Task { await connect() }
    }

    func ready() async -> Bool {
        var request = URLRequest(url:home.appendingPathComponent("api/health"))
        request.timeoutInterval = 1
        request.cachePolicy = .reloadIgnoringLocalCacheData
        guard let (body,_) = try? await URLSession.shared.data(for:request) else {return false}
        return String(data:body,encoding:.utf8) == "Shortlist"
    }

    func connect() async {
        if !(await ready()) {
            let resources = Bundle.main.resourceURL!
            let task = Process()
            task.executableURL = resources.appendingPathComponent("node")
            task.currentDirectoryURL = resources.appendingPathComponent("app")
            task.arguments = ["server.js"]
            var env = ProcessInfo.processInfo.environment
            env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS"
            env["PORT"] = "4317"
            task.environment = env
            do { try task.run(); service = task }
            catch { fail("The bundled service could not start."); return }
            for _ in 0..<80 {
                if await ready() { break }
                if !task.isRunning { break }
                try? await Task.sleep(for:.milliseconds(150))
            }
        }
        guard await ready() else {fail("The local service is unavailable. Check whether another app is using port 4317.");return}
        web.load(URLRequest(url:home,cachePolicy:.reloadIgnoringLocalCacheData))
    }

    func fail(_ detail:String) {
        let alert = NSAlert()
        alert.messageText = "Couldn’t open Shortlist"
        alert.informativeText = detail
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        if service?.isRunning == true { service?.terminate() }
    }
    func webView(_ webView:WKWebView, decidePolicyFor action:WKNavigationAction, decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        guard let url = action.request.url else {decisionHandler(.cancel);return}
        if url.scheme=="http" && url.host==home.host && url.port==home.port {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if url.scheme=="https" {NSWorkspace.shared.open(url)}
        }
    }
    func webView(_ webView:WKWebView, createWebViewWith configuration:WKWebViewConfiguration, for action:WKNavigationAction, windowFeatures:WKWindowFeatures)->WKWebView? {
        if let url = action.request.url,url.scheme=="https" {NSWorkspace.shared.open(url)}
        return nil
    }
    func webView(_ webView:WKWebView, runJavaScriptConfirmPanelWithMessage message:String, initiatedByFrame frame:WKFrameInfo, completionHandler:@escaping(Bool)->Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle:"Continue")
        alert.addButton(withTitle:"Cancel")
        alert.beginSheetModal(for:window){ completionHandler($0 == .alertFirstButtonReturn) }
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void){
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for:window){ completionHandler($0 == .OK ? panel.urls : nil) }
    }
}
