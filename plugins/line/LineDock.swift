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
// Project the official client's accessible controls into the host. No screen,
// keyboard or clipboard monitoring. Only the signed window is traversed.
struct Contact {
    let node: AXUIElement
    let name: String
    let top: CGFloat
    let selected: Bool
    var key: String { String(CFHash(node)) }
}
struct Chat {
    var contacts:[Contact] = []
    var headings:[String] = []
    var messages:[(CGFloat,String,Bool)] = []
    var inputs:[AXUIElement] = []
    var sends:[AXUIElement] = []
    var selected: Contact? {
        let matches = contacts.filter { $0.selected }
        guard matches.count == 1, let c=matches.first,
              headings.contains(c.name), contacts.filter({$0.name == c.name}).count == 1 else {return nil}
        return c
    }
    var editable: Bool {selected != nil && inputs.count == 1 && sends.count == 1}
    func payload() -> [String:Any] {
        let peers:[[String:Any]] = contacts.sorted{$0.top<$1.top}.map {["key":$0.key,"name":$0.name,"selected":$0.selected]}
        let rows:[[String:Any]] = messages.sorted{$0.0<$1.0}.suffix(40).map {["text":$0.1,"out":$0.2]}
        return ["contacts":peers,"rows":rows,"peer":selected?.key ?? "",
                "title":selected?.name ?? headings.first ?? "", "canSend":editable]
    }
}
func exportedText(_ node:AXUIElement, _ attribute:String)->String {
    return (value(node,attribute) as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
}
func snapshot(_ window:AXUIElement,_ pid:pid_t)->Chat? {
    guard let bounds=frame(window),bounds.width>300,bounds.height>240 else {return nil}
    var chat=Chat()
    var queue:[(AXUIElement,Bool,AXUIElement?)]=[(window,false,nil)]
    var seen=Set<String>()
    let until=ProcessInfo.processInfo.systemUptime+1.2
    var count=0
    while let (node,inside,parentRow)=queue.popLast() {
        count+=1
        if count>950 || ProcessInfo.processInfo.systemUptime>until {return nil}
        var owner:pid_t=0
        guard AXUIElementGetPid(node,&owner) == .success,owner==pid,
              let role=value(node,"AXRole") as? String else {continue}
        if ["AXStaticText","AXTextArea","AXButton"].contains(role) {
            guard let rect=frame(node),bounds.contains(rect),rect.width>3,rect.height>3 else {continue}
            let x=(rect.minX-bounds.minX)/bounds.width
            let y=(rect.midY-bounds.minY)/bounds.height
            if role=="AXTextArea" && x>0.23 && y>0.78 && value(node,"AXEnabled") as? Bool == true {
                chat.inputs.append(node)
            } else if role=="AXButton" && x>0.65 && y>0.78 {
                let label=exportedText(node,"AXTitle")
                let name=label.isEmpty ? exportedText(node,"AXDescription") : label
                if ["Send","发送","傳送","送信","보내기"].contains(name) {chat.sends.append(node)}
            } else if role=="AXStaticText" {
                let text=exportedText(node,"AXValue")
                guard !text.isEmpty,text.count<=2000 else {continue}
                if let row=parentRow,x<0.35,rect.maxX<bounds.minX+bounds.width*0.42,text.count<=100 {
                    let c=Contact(node:row,name:text,top:rect.minY,selected:value(row,"AXSelected") as? Bool == true)
                    if seen.insert(c.key).inserted {chat.contacts.append(c)}
                } else if x>0.26 && y<0.14 && text.count<=100 {chat.headings.append(text)}
                else if inside && x>0.26 && y>0.14 && y<0.82 {
                    if incoming(rect,bounds) {chat.messages.append((rect.minY,text,false))}
                    else if rect.maxX>bounds.maxX-bounds.width*0.08 && x>0.45 {chat.messages.append((rect.minY,text,true))}
                }
            }
            continue
        }
        guard ["AXWindow","AXGroup","AXSplitGroup","AXScrollArea","AXList","AXTable","AXRow","AXCell","AXLayoutArea","AXOutline"].contains(role) else {continue}
        let row=role=="AXRow" ? node : parentRow
        let inList=inside || ["AXScrollArea","AXList","AXTable"].contains(role)
        var children=value(node,"AXVisibleChildren") as? [AXUIElement] ?? []
        if children.isEmpty {children=value(node,"AXChildren") as? [AXUIElement] ?? []}
        for child in children.prefix(120).reversed(){queue.append((child,inList,row))}
    }
    return chat
}
func decode(_ base:String)->[String:String]? {
    guard base.count<40000,let data=Data(base64Encoded:base) else {return nil}
    return try? JSONDecoder().decode([String:String].self,from:data)
}
func work(_ req:[String:String],_ w:AXUIElement,_ pid:pid_t)->[String:Any] {
    guard let chat=snapshot(w,pid) else {return ["error":"unavailable"]}
    if req["op"]=="view" {return chat.payload()}
    guard let key=req["peer"],let name=req["title"],!name.isEmpty,
          let row=chat.contacts.first(where:{$0.key==key && $0.name==name}) else {return ["error":"changed"]}
    if req["op"]=="choose" {
        return ["ok":set(row.node,"AXSelected",kCFBooleanTrue)]
    }
    guard req["op"]=="send",chat.editable,chat.selected?.key==key,
          let text=req["text"],!text.isEmpty,text.utf16.count<=4000,
          value(chat.inputs[0],"AXValue") as? String == "" else {return ["error":"draft"]}
    guard set(chat.inputs[0],"AXValue",text as CFString) else {return ["error":"draft"]}
    // Never overwrite, clear or retry a draft if the conversation changed.
    guard let live=snapshot(w,pid),live.editable,live.selected?.key==key,live.selected?.name==name,
          CFEqual(live.inputs[0],chat.inputs[0]),CFEqual(live.sends[0],chat.sends[0]),
          value(live.inputs[0],"AXValue") as? String == text,
          value(live.sends[0],"AXEnabled") as? Bool == true else {return ["error":"review"]}
    return ["ok":AXUIElementPerformAction(live.sends[0],"AXPress" as CFString) == .success]
}
func integrated(_ target:AXUIElement,_ window:AXUIElement,_ pid:pid_t)->Int32 {
    guard let first=snapshot(window,pid),!first.messages.isEmpty || !first.contacts.isEmpty else {return 6}
    guard set(target,"AXHidden",kCFBooleanTrue) else {return 6}
    defer {_ = set(target,"AXHidden",kCFBooleanFalse)}
    guard value(target,"AXHidden") as? Bool == true,let probe=snapshot(window,pid),!probe.messages.isEmpty || !probe.contacts.isEmpty else {return 6}
    say("attached")
    var visible=false
    while let line=readLine(),line != "close" {
        guard value(target,"AXHidden") as? Bool == true,value(window,"AXRole") != nil else {break}
        if line=="ping" || line=="raise" {continue}
        let parts=line.split(separator:" ")
        if parts.count==5 {visible=parts[4]=="1";continue}
        guard parts.count==3,parts[0]=="workspace",let ticket=Int(parts[1]) else {continue}
        let result:[String:Any]=autoreleasepool {
            guard visible,let req=decode(String(parts[2])) else {return ["error":"hidden"]}
            return work(req,window,pid)
        }
        if let data=try? JSONSerialization.data(withJSONObject:result) {
            say("workspace "+String(ticket)+" "+data.base64EncodedString())
        }
    }
    return 0
}
func run() -> Int32 {
    if CommandLine.arguments.contains("--self-test") {
        let w = CGRect(x:-1200,y:40,width:1000,height:700)
        precondition(incoming(CGRect(x:-800,y:300,width:150,height:30),w))
        for p in [CGPoint(x:-1150,y:280),CGPoint(x:-325,y:300),CGPoint(x:-800,y:700),CGPoint(x:-800,y:55)] {
            precondition(!incoming(CGRect(origin:p,size:CGSize(width:90,height:24)),w))
        }
        precondition(!signedLine(getpid()))
        var test=Chat()
        let node=AXUIElementCreateApplication(getpid())
        test.contacts=[Contact(node:node,name:"Alice",top:0,selected:true)]
        test.headings=["Bob"]
        precondition(test.selected == nil)
        test.headings=["Alice"]
        precondition(test.selected?.name=="Alice" && !test.editable)
        test.messages=[(30,"hello",false),(20,"hi",true)]
        let data=try! JSONSerialization.data(withJSONObject:test.payload())
        precondition(!data.isEmpty)
        precondition(decode("bad") == nil)
        say("PASS single-window transcript, ambiguous recipient and missing composer checks")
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
    if CommandLine.arguments.contains("--integrated") {return integrated(target,window,pid)}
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
