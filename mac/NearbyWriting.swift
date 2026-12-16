import AppKit
import MultipeerConnectivity

// Contacts are discovered only while the writer is hosting or joining. The
// browser requires a guest invitation and the host explicitly accepts its peer.
final class NearbyWriting:NSObject,MCSessionDelegate,MCNearbyServiceAdvertiserDelegate,MCBrowserViewControllerDelegate {
    typealias Event=(String,RoomRecord?,String)->Void
    private let channel="mw-cowrite-v1"
    private let session:MCSession
    private weak var window:NSWindow?
    private let event:Event
    private var advertiser:MCNearbyServiceAdvertiser?
    private var browser:MCBrowserViewController?
    private var sheet:NSWindow?
    private var inviteAlert:NSAlert?
    private var peer:MCPeerID?
    private var record:RoomRecord?
    private var pending=Data()
    private var active=true
    private let host:Bool
    init(window:NSWindow,host:Bool,document:String,event:@escaping Event){
        self.window=window;self.host=host;self.event=event
        let display=String((Host.current().localizedName ?? "Movie Writer").prefix(20))+" · "+String(UUID().uuidString.prefix(4))
        session=MCSession(peer:MCPeerID(displayName:display),securityIdentity:nil,encryptionPreference:.required)
        if host{record=RoomRecord(revision:UUID().uuidString,document:document)}
        super.init();session.delegate=self
    }
    func start(){
        if host{
            let ad=MCNearbyServiceAdvertiser(peer:session.myPeerID,discoveryInfo:nil,serviceType:channel)
            advertiser=ad;ad.delegate=self;ad.startAdvertisingPeer()
        }else{
            let picker=MCBrowserViewController(serviceType:channel,session:session)
            picker.delegate=self;picker.minimumNumberOfPeers=2;picker.maximumNumberOfPeers=2
            browser=picker
            let panel=NSPanel(contentViewController:picker);panel.title="Join Nearby Writer";sheet=panel
            window?.beginSheet(panel)
        }
    }
    private func dismissBrowser(){
        if let sheet,let parent=sheet.sheetParent{parent.endSheet(sheet)}
        browser?.browser.stopBrowsingForPeers();browser=nil;sheet=nil
    }
    func stop(){
        active=false;advertiser?.stopAdvertisingPeer();advertiser=nil
        if let panel=inviteAlert?.window,let parent=panel.sheetParent{parent.endSheet(panel,returnCode:.cancel)}
        inviteAlert=nil;dismissBrowser();session.disconnect();pending.removeAll()
    }
    private func fail(_ message:String){guard active else{return};stop();event("error",nil,message)}
    func browserViewControllerDidFinish(_ controller:MCBrowserViewController){DispatchQueue.main.async{self.dismissBrowser()}}
    func browserViewControllerWasCancelled(_ controller:MCBrowserViewController){DispatchQueue.main.async{if self.active {self.fail("Joining cancelled.")}}}
    func advertiser(_ advertiser:MCNearbyServiceAdvertiser,didNotStartAdvertisingPeer error:Error){DispatchQueue.main.async{self.fail(error.localizedDescription)}}
    func advertiser(_ ad:MCNearbyServiceAdvertiser,didReceiveInvitationFromPeer sender:MCPeerID,withContext context:Data?,invitationHandler handler:@escaping(Bool,MCSession?)->Void){
        DispatchQueue.main.async{
            guard self.active,self.peer==nil,self.inviteAlert==nil,let window=self.window else{handler(false,nil);return}
            let alert=NSAlert();alert.messageText="Share this script with "+sender.displayName+"?"
            alert.informativeText="Accepting sends this screenplay, including its notes and draft history, to this nearby writer."
            alert.addButton(withTitle:"Share Script");alert.addButton(withTitle:"Decline");self.inviteAlert=alert
            alert.beginSheetModal(for:window){choice in
                self.inviteAlert=nil
                let allow=self.active && choice == .alertFirstButtonReturn
                if allow{self.peer=sender;ad.stopAdvertisingPeer()}
                handler(allow,allow ? self.session:nil)
            }
        }
    }
    private struct Packet:Codable {let kind:String;let revision:String;let document:String}
    private func send(_ kind:String,_ value:RoomRecord){
        guard active,let peer else{return}
        do{
            let data=try JSONEncoder().encode(Packet(kind:kind,revision:value.revision,document:value.document))
            guard data.count<=64*1024*1024 else{fail("The shared draft exceeds the Nearby size limit.");return}
            for i in stride(from:0,to:data.count,by:48*1024){
                let end=min(i+48*1024,data.count)
                var part=Data([end==data.count ? 1:0]);part.append(data[i..<end])
                try session.send(part,toPeers:[peer],with:.reliable)
            }
        }catch{fail(error.localizedDescription)}
    }
    func propose(base:String,document:String){
        guard active else{return}
        if !host{send("write",RoomRecord(revision:base,document:document));return}
        guard let previous=record else{return}
        guard previous.revision==base else{event("conflict",previous,"");return}
        let next=RoomRecord(revision:UUID().uuidString,document:document);record=next
        event("ack",next,"");send("remote",next)
    }
    func session(_ s:MCSession,peer sender:MCPeerID,didChange state:MCSessionState){
        DispatchQueue.main.async{
            guard self.active else{return}
            if state == .connected{
                if self.host {
                    guard self.peer==sender,let record=self.record else{return}
                    self.event("host",record,"");self.send("join",record)
                }else{self.peer=sender;self.dismissBrowser()}
            }else if state == .notConnected && self.peer==sender{self.fail("The writer disconnected. Your local draft is saved separately.")}
        }
    }
    func session(_ s:MCSession,didReceive data:Data,fromPeer sender:MCPeerID){
        DispatchQueue.main.async{
            guard self.active,sender==self.peer,!data.isEmpty else{return}
            guard self.pending.count+data.count<=64*1024*1024+1 else{self.fail("Received draft is too large.");return}
            self.pending.append(contentsOf:data.dropFirst());guard data.first==1 else{return}
            let raw=self.pending;self.pending=Data()
            guard let p=try? JSONDecoder().decode(Packet.self,from:raw) else{self.fail("Invalid session update.");return}
            let incoming=RoomRecord(revision:p.revision,document:p.document)
            if self.host,let old=self.record,p.kind=="write"{
                if p.revision != old.revision{self.send("conflict",old);return}
                let next=RoomRecord(revision:UUID().uuidString,document:p.document);self.record=next
                self.send("ack",next);self.event("remote",next,"")
            }else if !self.host,["join","ack","conflict","remote"].contains(p.kind){self.event(p.kind,incoming,"")}
        }
    }
    func session(_ s:MCSession,didReceive stream:InputStream,withName name:String,fromPeer peer:MCPeerID){}
    func session(_ s:MCSession,didStartReceivingResourceWithName name:String,fromPeer peer:MCPeerID,with progress:Progress){}
    func session(_ s:MCSession,didFinishReceivingResourceWithName name:String,fromPeer peer:MCPeerID,at localURL:URL?,withError error:Error?){}
}
