import Cocoa
import WebKit
import Darwin

// The shared file is selected explicitly by the writer. File coordination serializes
// updates on supported shared volumes; revisions detect stale local proposals.
struct RoomRecord: Codable {
    var revision: String
    var document: String
}
enum RoomStore {
    static func load(_ url:URL) throws -> RoomRecord {
        var err:NSError?, result:Result<RoomRecord,Error>?
        NSFileCoordinator().coordinate(readingItemAt:url, options:[], error:&err){ path in
            result=Result { try JSONDecoder().decode(RoomRecord.self,from:Data(contentsOf:path)) }
        }
        if let err {throw err}; return try result!.get()
    }
    static func write(_ url:URL, base:String?, document:String) throws -> (RoomRecord,Bool) {
        var err:NSError?, result:Result<(RoomRecord,Bool),Error>?
        NSFileCoordinator().coordinate(writingItemAt:url,options:.forReplacing,error:&err){path in
            result=Result {
                // A stable sibling inode survives atomic replacement of the document.
                // Network volumes used for co-writing must support advisory file locks.
                let lockPath=path.deletingLastPathComponent().appendingPathComponent("."+path.lastPathComponent+".lock")
                let descriptor=open(lockPath.path,O_CREAT|O_RDWR|O_NOFOLLOW,0o666)
                guard descriptor>=0 else {throw POSIXError(POSIXErrorCode(rawValue:errno) ?? .EIO)}
                defer {close(descriptor)}
                guard flock(descriptor,LOCK_EX)==0 else {throw POSIXError(POSIXErrorCode(rawValue:errno) ?? .EIO)}
                defer {_ = flock(descriptor,LOCK_UN)}
                if FileManager.default.fileExists(atPath:path.path) {
                    let old=try JSONDecoder().decode(RoomRecord.self,from:Data(contentsOf:path))
                    if old.revision != base { return (old,false) }
                } else if base != nil {throw CocoaError(.fileNoSuchFile)}
                let record=RoomRecord(revision:UUID().uuidString,document:document)
                try JSONEncoder().encode(record).write(to:path,options:.atomic)
                return (record,true)
            }
        }
        if let err {throw err}; return try result!.get()
    }
}

final class Collaboration {
    private let queue=DispatchQueue(label:"MovieWriter.shared-document")
    private var url:URL?
    private var revision=""
    private var timer:DispatchSourceTimer?
    private var nearby:NearbyWriting?
    weak var owner:AppDelegate?
    func event(_ kind:String,_ record:RoomRecord?=nil,_ message:String=""){
        DispatchQueue.main.async { [weak self] in
            self?.owner?.web.callAsyncJavaScript("MW.coWrite.receive(kind,revision,document,message)",arguments:["kind":kind,"revision":record?.revision ?? "","document":record?.document ?? "","message":message],in:nil,in:.page,completionHandler:nil)
        }
    }
    func stop(){ timer?.cancel();timer=nil;url=nil }
    func handle(_ body:[String:Any], owner:AppDelegate){
        self.owner=owner
        let op=body["op"] as? String ?? ""
        let doc=body["document"] as? String ?? ""
        if op=="nearbyHost" || op=="nearbyJoin" {
            nearby?.stop()
            nearby=NearbyWriting(window:owner.window,host:op=="nearbyHost",document:doc){[weak self] kind,record,message in
                self?.event(kind,record,message)
            }
            nearby?.start();return
        }
        if op=="stop"{nearby?.stop();nearby=nil}
        if op=="write",let nearby{nearby.propose(base:body["base"] as? String ?? "",document:doc);return}
        if op=="host" || op=="join" {
            let panel:NSSavePanel
            if op=="join" {panel=NSOpenPanel()} else {panel=NSSavePanel();panel.nameFieldStringValue="Writing Session.mwroom"}
            panel.message=op=="join" ? "Open your partner’s .mwroom file on the same mounted network volume." : "Save on the same writable network volume mounted by both writers, such as an SMB share. Cloud-sync replicas can diverge."
            panel.beginSheetModal(for:owner.window){ answer in
                guard answer == .OK,let file=panel.url else {self.event("cancel");return}
                self.queue.async {
                    do {
                        let record:RoomRecord
                        if op=="join"{record=try RoomStore.load(file)}
                        else { let saved=try RoomStore.write(file,base:nil,document:doc);guard saved.1 else{throw CocoaError(.fileWriteFileExists)};record=saved.0 }
                        self.stop();self.url=file;self.revision=record.revision;self.event(op,record)
                        let t=DispatchSource.makeTimerSource(queue:self.queue);self.timer=t
                        t.schedule(deadline:.now()+1,repeating:1)
                        t.setEventHandler{[weak self] in
                            guard let self,let url=self.url else{return}
                            do {let next=try RoomStore.load(url);if next.revision != self.revision {self.revision=next.revision;self.event("remote",next)}}
                            catch {self.stop();self.event("error",nil,error.localizedDescription)}
                        };t.resume()
                    } catch {self.event("error",nil,error.localizedDescription)}
                }
            };return
        }
        queue.async {
            if op=="stop"{self.stop();return}
            guard op=="write",let url=self.url,let base=body["base"] as? String else{return}
            do {let (record,ok)=try RoomStore.write(url,base:base,document:doc);self.revision=record.revision;self.event(ok ? "ack":"conflict",record)}
            catch {self.stop();self.event("error",nil,error.localizedDescription)}
        }
    }
}
