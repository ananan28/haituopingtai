// Source helper. Only deal with one signed, already running LINE window.
import AppKit
import ApplicationServices
import Security

func say(_ text: String) {
    FileHandle.standardOutput.write(Data((text + "\n").utf8))
}
func value(_ item: AXUIElement, _ attr: String) -> CFTypeRef? {
    var result: CFTypeRef?
    guard AXUIElementCopyAttributeValue(item, attr as CFString, &result) == .success else { return nil }
    return result
}
func frame(_ item: AXUIElement) -> CGRect? {
    var p = CGPoint.zero
    var s = CGSize.zero
    guard let a = value(item,"AXPosition"), let b = value(item,"AXSize"),
          CFGetTypeID(a) == AXValueGetTypeID(), CFGetTypeID(b) == AXValueGetTypeID(),
          AXValueGetValue(a as! AXValue,.cgPoint,&p), AXValueGetValue(b as! AXValue,.cgSize,&s) else { return nil }
    return CGRect(origin:p,size:s)
}
func set(_ item: AXUIElement,_ name: String,_ v: CFTypeRef) -> Bool {
    return AXUIElementSetAttributeValue(item,name as CFString,v) == .success
}
func place(_ item: AXUIElement,_ rect: CGRect) -> Bool {
    var p = rect.origin
    var s = rect.size
    guard let size = AXValueCreate(.cgSize,&s), let pos = AXValueCreate(.cgPoint,&p) else { return false }
    _ = set(item,"AXPosition",pos)
    return set(item,"AXSize",size) && set(item,"AXPosition",pos)
}
func signedLine(_ pid: pid_t) -> Bool {
    var code: SecCode?
    var rule: SecRequirement?
    let query = [kSecGuestAttributePid as String: NSNumber(value:pid)] as CFDictionary
    let req = "anchor apple generic and identifier \"jp.naver.line.mac\""
    guard SecCodeCopyGuestWithAttributes(nil,query,[],&code) == errSecSuccess, let guest = code,
          SecRequirementCreateWithString(req as CFString,[],&rule) == errSecSuccess, let requirement = rule else { return false }
    return SecCodeCheckValidity(guest,[],requirement) == errSecSuccess
}
func incoming(_ r: CGRect,_ w: CGRect) -> Bool {
    let x = (r.minX-w.minX)/w.width
    return w.contains(r) && r.width>4 && r.height>4 && x>0.26 && x<0.62 &&
        r.maxX<w.maxX-w.width*0.08 && r.minY>w.minY+w.height*0.14 && r.maxY<w.maxY-w.height*0.18
}
// Only visible static text in a scrollable message area. Do not inspect editors.
func latest(_ window: AXUIElement, _ bounds: CGRect, _ pid: pid_t) -> String {
    var queue: [(AXUIElement,Bool)] = [(window,false)]
    var best = -CGFloat.greatestFiniteMagnitude
    var answer = ""
    let until = ProcessInfo.processInfo.systemUptime + 0.55
    var n = 0
    while let (node,inside) = queue.popLast() {
        n += 1
        if n>450 || ProcessInfo.processInfo.systemUptime>until {break}
        var owner: pid_t = 0
        guard AXUIElementGetPid(node,&owner) == .success, owner == pid,
              let role = value(node,"AXRole") as? String else {continue}
        if role == "AXStaticText" {
            guard inside, let r = frame(node), r.maxY>best, incoming(r,bounds),
                  let text = value(node,"AXValue") as? String, !text.isEmpty, text.count<=2000 else {continue}
            best = r.maxY
            answer = text
            continue
        }
        if !["AXWindow","AXGroup","AXSplitGroup","AXScrollArea","AXList","AXTable","AXRow","AXCell","AXLayoutArea","AXOutline"].contains(role) {continue}
        let inList = inside || ["AXScrollArea","AXList","AXTable"].contains(role)
        if let children = (value(node,"AXVisibleChildren") ?? value(node,"AXChildren")) as? [AXUIElement] {
            for child in children.suffix(100) {queue.append((child,inList))}
        }
    }
    return answer
}
func run() -> Int32 {
    if CommandLine.arguments.contains("--self-test") {
        let w = CGRect(x:-1200,y:40,width:1000,height:700)
        precondition(incoming(CGRect(x:-800,y:300,width:150,height:30),w))
        for p in [CGPoint(x:-1150,y:280),CGPoint(x:-325,y:300),CGPoint(x:-800,y:700),CGPoint(x:-800,y:55)] {
            precondition(!incoming(CGRect(origin:p,size:CGSize(width:90,height:24)),w))
        }
        precondition(!signedLine(getpid()))
        say("PASS LINE geometry, excluded areas and foreign process rejection")
        return 0
    }
    guard AXIsProcessTrusted() else {return 4}
    let clients = NSRunningApplication.runningApplications(withBundleIdentifier:"jp.naver.line.mac")
    guard clients.count == 1, let app = clients.first, !app.isHidden else {return 2}
    let pid = app.processIdentifier
    guard signedLine(pid) else {return 3}
    let target = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(target,0.4)
    let windows = (value(target,"AXWindows") as? [AXUIElement] ?? []).filter {
        value($0,"AXSubrole") as? String == "AXStandardWindow" && value($0,"AXMinimized") as? Bool == false
    }
    guard windows.count == 1, let window = windows.first, let original = frame(window),
          value(window,"AXFullScreen") as? Bool != true else {return 2}
    say("ready")
    guard readLine()=="attach" else {return 0}
    var shown = false
    var minimized = false
    defer {
        if minimized {_ = set(window,"AXMinimized",kCFBooleanFalse)}
        _ = place(window,original)
    }
    say("attached")
    while let line = readLine(), line != "close" {
        if app.isTerminated {break}
        if line=="ping" {if value(window,"AXRole") == nil {break};continue}
        if line=="raise" {
            if shown {_ = AXUIElementPerformAction(window,"AXRaise" as CFString)}
            continue
        }
        if line.hasPrefix("read ") {
            let ticket = String(line.dropFirst(5))
            let text = autoreleasepool { () -> String in
                guard shown, !app.isHidden, value(window,"AXMinimized") as? Bool == false,
                      let rect = frame(window) else {return ""}
                return latest(window,rect,pid)
            }
            say("text " + ticket + " " + Data(text.utf8).base64EncodedString())
            continue
        }
        let a = line.split(separator:" ").compactMap {Int($0)}
        guard a.count==5 else {break}
        if a[4]==0 {
            if !minimized {minimized = set(window,"AXMinimized",kCFBooleanTrue)}
            shown = false
            if !minimized {return 5}
            continue
        }
        if minimized {
            guard set(window,"AXMinimized",kCFBooleanFalse) else {return 5}
            minimized = false
        }
        let rect = CGRect(x:a[0],y:a[1],width:a[2],height:a[3])
        guard place(window,rect) else {return 5}
        if !shown {_ = AXUIElementPerformAction(window,"AXRaise" as CFString)}
        shown = true
    }
    return 0
}
exit(run())
