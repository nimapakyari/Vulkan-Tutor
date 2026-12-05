import AppKit
import WebKit

final class VulkanApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let defaults = UserDefaults.standard
    private let files = FileManager.default
    private let environment = ProcessInfo.processInfo.environment
    private var window: NSWindow!
    private var web: WKWebView!
    private var server: Process?
    private var origin: URL?
    private var relaunch = false
    private var quitting = false

    private var workspace: URL {
        if let override = environment["ANY_STATE_DIR"], !override.isEmpty {
            return URL(filePath: override, directoryHint: .isDirectory)
        }
        if let selected = defaults.string(forKey: "WorkspacePath") {
            return URL(filePath: selected, directoryHint: .isDirectory)
        }
        return files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appending(path: "Vulkan Tutor", directoryHint: .isDirectory)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.preferredContentMode = .desktop
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 880),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Vulkan Tutor"
        window.contentMinSize = NSSize(width: 360, height: 480)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("VulkanWindow")
        buildMenu()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        start()
    }

    private func start(retryWithAvailablePort: Bool = true) {
        showStatus("Starting Vulkan…")
        let process = Process()
        let resource = Bundle.main.resourceURL!
        let app = resource.appending(path: "vulkan")
        let data = workspace
        do {
            try files.createDirectory(at: data, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        } catch {
            showStatus("Vulkan couldn’t open the data folder. Choose a folder from the File menu.")
            return
        }
        let port = retryWithAvailablePort ? defaults.integer(forKey: "LoopbackPort") : 0
        var env = environment
        let paths = ["\(NSHomeDirectory())/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", environment["PATH"] ?? "/usr/bin:/bin"]
        env["PATH"] = paths.joined(separator: ":")
        env["ANY_STATE_DIR"] = data.path
        env["PORT"] = String(port)
        env["VULKAN_DESKTOP_PARENT"] = String(ProcessInfo.processInfo.processIdentifier)
        process.executableURL = resource.appending(path: "bin/node")
        process.currentDirectoryURL = app
        let envFile = data.appending(path: ".env").path
        process.arguments = (files.fileExists(atPath: envFile) ? ["--env-file=\(envFile)"] : []) + ["server/start.mjs"]
        process.environment = env
        let output = Pipe()
        process.standardOutput = output
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            guard let text = String(data: data, encoding: .utf8) else { return }
            for line in text.split(separator: "\n") where line.hasPrefix("Vulkan · ") {
                let address = String(line.dropFirst("Vulkan · ".count))
                DispatchQueue.main.async { [weak self] in self?.load(address, from: process) }
            }
        }
        process.terminationHandler = { [weak self] child in
            output.fileHandleForReading.readabilityHandler = nil
            DispatchQueue.main.async { [weak self] in
                self?.stopped(child, shouldRetryPort: port != 0 && child.terminationStatus == 98)
            }
        }
        server = process
        do {
            try process.run()
        } catch {
            output.fileHandleForReading.readabilityHandler = nil
            server = nil
            showStatus("Vulkan’s local server could not start. Reinstall the app and try again.")
        }
    }

    private func load(_ address: String, from child: Process) {
        guard child === server, !relaunch, !quitting,
              let url = URL(string: address), url.scheme == "http", url.host == "127.0.0.1", let port = url.port else { return }
        defaults.set(port, forKey: "LoopbackPort")
        origin = url
        web.load(URLRequest(url: url))
    }

    private func stopped(_ child: Process, shouldRetryPort: Bool) {
        guard child === server else { return }
        server = nil
        origin = nil
        if quitting {
            NSApp.reply(toApplicationShouldTerminate: true)
        } else if relaunch || shouldRetryPort {
            relaunch = false
            start(retryWithAvailablePort: !shouldRetryPort)
        } else {
            showStatus("Vulkan’s local server stopped. Use File → Restart Workspace to try again.")
        }
    }

    private func showStatus(_ message: String) {
        web.loadHTMLString("""
          <!doctype html><html lang="en"><meta charset="utf-8"><title>Vulkan Tutor</title>
          <style>body{background:#f5f3ee;color:#263547;display:grid;min-height:100vh;place-items:center;margin:0;font:500 16px system-ui}main{padding:2rem;max-width:28rem}</style>
          <main role="status">\(message)</main></html>
          """, baseURL: nil)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let server, server.isRunning else { return .terminateNow }
        quitting = true
        server.terminate()
        return .terminateLater
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    @objc private func openDataFolder() { NSWorkspace.shared.open(workspace) }

    @objc private func chooseDataFolder() {
        let picker = NSOpenPanel()
        picker.title = "Choose Vulkan Data Folder"
        picker.message = "Select the folder containing your Vulkan database and voice settings, or choose an empty folder."
        picker.canChooseFiles = false
        picker.canChooseDirectories = true
        picker.canCreateDirectories = true
        picker.showsHiddenFiles = true
        picker.directoryURL = workspace
        picker.beginSheetModal(for: window) { [weak self] result in
            guard result == .OK, let self, let folder = picker.url else { return }
            self.defaults.set(folder.path, forKey: "WorkspacePath")
            self.restart()
        }
    }

    @objc private func restart() {
        origin = nil
        showStatus("Restarting Vulkan…")
        if let server, server.isRunning {
            relaunch = true
            server.terminate()
        } else {
            start()
        }
    }

    private func buildMenu() {
        let menu = NSMenu()
        let app = NSMenuItem()
        app.submenu = NSMenu()
        app.submenu?.addItem(withTitle: "About Vulkan Tutor", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.submenu?.addItem(.separator())
        app.submenu?.addItem(withTitle: "Quit Vulkan Tutor", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(app)

        let file = NSMenuItem()
        file.submenu = NSMenu(title: "File")
        for (title, action) in [("Open Data Folder", #selector(openDataFolder)),
                                ("Choose Data Folder…", #selector(chooseDataFolder)),
                                ("Restart Workspace", #selector(restart))] {
            let item = file.submenu!.addItem(withTitle: title, action: action, keyEquivalent: "")
            item.target = self
            if action == #selector(chooseDataFolder) && environment["ANY_STATE_DIR"] != nil { item.isHidden = true }
        }
        menu.addItem(file)

        let edit = NSMenuItem()
        edit.submenu = NSMenu(title: "Edit")
        edit.submenu?.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        for (title, action, key) in [("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            edit.submenu?.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        menu.addItem(edit)
        NSApp.mainMenu = menu
    }

    private func isLocal(_ url: URL) -> Bool {
        guard let origin else { return false }
        return url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if isLocal(url) {
            if action.shouldPerformDownload { decisionHandler(.download) }
            else if action.targetFrame == nil { webView.load(action.request); decisionHandler(.cancel) }
            else { decisionHandler(.allow) }
        } else if url.scheme == "about" && (origin == nil || action.targetFrame?.isMainFrame == false) {
            decisionHandler(.allow)
        } else if url.scheme == "blob" && action.shouldPerformDownload && action.sourceFrame.isMainFrame {
            decisionHandler(.download)
        } else {
            if action.navigationType == .linkActivated && action.sourceFrame.isMainFrame && ["https", "http"].contains(url.scheme) {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard let url = response.response.url else { decisionHandler(.cancel); return }
        if isLocal(url) {
            decisionHandler(response.canShowMIMEType ? .allow : .download)
        } else {
            decisionHandler(url.scheme == "about" ? .allow : .cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let save = NSSavePanel()
        save.nameFieldStringValue = suggestedFilename
        save.beginSheetModal(for: window) { result in completionHandler(result == .OK ? save.url : nil) }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor securityOrigin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let local = origin?.host == securityOrigin.host && origin?.port == securityOrigin.port && securityOrigin.protocol == "http"
        decisionHandler(local && frame.isMainFrame && type == .microphone ? .prompt : .deny)
    }
}

let app = NSApplication.shared
let delegate = VulkanApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
