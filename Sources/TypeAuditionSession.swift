import AppKit

/// One temporary typeface audition. Preview changes only the editor display until Apply.
final class TypeAuditionSession {
    let controller=FontAudition()
    let surface=NSVisualEffectView()
    weak var previousResponder:NSResponder?
    private var outsideMonitor:Any?
    var cancel:(()->Void)?

    init(role:String,current:String){
        controller.role=role;controller.currentFace=current
    }
    func present(above root:NSView,from anchor:NSView,rect:NSRect){
        guard let window=root.window else{return}
        previousResponder=window.firstResponder
        surface.material = .popover;surface.blendingMode = .withinWindow;surface.state = .active
        surface.wantsLayer=true;surface.layer?.cornerRadius=13;surface.layer?.cornerCurve = .continuous
        surface.layer?.borderColor=NSColor.separatorColor.cgColor;surface.layer?.borderWidth=0.5
        surface.shadow=NSShadow();surface.shadow?.shadowColor=NSColor.black.withAlphaComponent(0.23)
        surface.shadow?.shadowBlurRadius=16;surface.shadow?.shadowOffset=NSSize(width:0,height:-4)
        let content=controller.view,size=controller.preferredContentSize
        let target=root.convert(rect,from:anchor),limits=root.safeAreaRect.insetBy(dx:12,dy:12)
        let left=target.minX-size.width-12
        let x=left>=limits.minX ? left : min(limits.maxX-size.width,target.maxX+12)
        let y=min(limits.maxY-size.height,max(limits.minY,target.midY-size.height*0.6))
        surface.frame=NSRect(origin:NSPoint(x:max(limits.minX,x),y:y),size:size)
        content.frame=surface.bounds;content.autoresizingMask=[.width,.height];surface.addSubview(content)
        root.addSubview(surface,positioned:.above,relativeTo:nil)
        if let table=Self.first(NSTableView.self,in:content){window.makeFirstResponder(table)}
        outsideMonitor=NSEvent.addLocalMonitorForEvents(matching:[.leftMouseDown,.rightMouseDown,.keyDown]){[weak self] event in
            guard let self else{return event}
            if event.type == .keyDown {
                if event.keyCode==53{self.cancel?();return nil}
            }else if event.window === window && !self.surface.bounds.contains(self.surface.convert(event.locationInWindow,from:nil)){
                self.cancel?()
            }
            return event
        }
        NSAccessibility.post(element:content,notification:.layoutChanged)
    }
    static func first<T:NSView>(_ type:T.Type,in root:NSView)->T?{
        if let found=root as? T{return found}
        for child in root.subviews{if let found=first(type,in:child){return found}}
        return nil
    }
    func close(){
        if let monitor=outsideMonitor{NSEvent.removeMonitor(monitor);outsideMonitor=nil}
        let window=surface.window;surface.removeFromSuperview()
        if let previousResponder{window?.makeFirstResponder(previousResponder)}
    }
}
