import AppKit

private let overrideKey=NSAttributedString.Key("MovieWriterParagraphFace")
private let elementKey = NSAttributedString.Key("Movie WriterElement")
private let pictureScaleKey=NSAttributedString.Key("MovieWriterPictureScale")
private let pictureAlignmentKey=NSAttributedString.Key("MovieWriterPictureAlignment")
private let pictureKey=NSAttributedString.Key("MovieWriterPicture")
private func manuscriptInk(_ color:NSColor)->NSColor{
    let rgb=color.usingColorSpace(.sRGB) ?? .white
    let linear:(CGFloat)->CGFloat = { $0<=0.04045 ? $0/12.92 : pow(($0+0.055)/1.055,2.4) }
    let luminance=0.2126*linear(rgb.redComponent)+0.7152*linear(rgb.greenComponent)+0.0722*linear(rgb.blueComponent)
    return luminance < 0.179 ? NSColor(srgbRed:0.905,green:0.899,blue:0.875,alpha:1) : NSColor(white:0.085,alpha:1)
}
private final class PaperCanvas: NSView {
    override var isFlipped: Bool { true }
    var surface=NSColor.white
    var sheet: NSRect = .zero
    override func draw(_ dirtyRect:NSRect) {
        StudioChrome.workspace.setFill();bounds.intersection(dirtyRect).fill()
        NSGraphicsContext.saveGraphicsState()
        let shadow=NSShadow();shadow.shadowColor=NSColor(srgbRed:0.22,green:0.19,blue:0.15,alpha:0.12);shadow.shadowBlurRadius=9;shadow.shadowOffset=NSSize(width:0,height:-2);shadow.set()
        surface.setFill();NSBezierPath(roundedRect:sheet,xRadius:2,yRadius:2).fill()
        NSGraphicsContext.restoreGraphicsState()
    }
}
private final class PaperInk:NSView {
    weak var text:ManuscriptText?
    var pageStarts:[Int]=[]
    override var isFlipped:Bool {true}
    override func hitTest(_ point:NSPoint)->NSView? {nil}
    override func draw(_ dirtyRect:NSRect) {
        guard let t=text else{return}
        if let manager=t.layoutManager,let container=t.textContainer,!pageStarts.isEmpty{
            let origin=t.textContainerOrigin
            let visible=dirtyRect.offsetBy(dx:-origin.x,dy:-origin.y)
            let glyphs=manager.glyphRange(forBoundingRect:visible,in:container)
            let chars=manager.characterRange(forGlyphRange:glyphs,actualGlyphRange:nil)
            for (index,start) in pageStarts.enumerated() where NSLocationInRange(start,chars){
                let glyph=manager.glyphIndexForCharacter(at:start)
                let line=manager.lineFragmentRect(forGlyphAt:glyph,effectiveRange:nil)
                let attrs:[NSAttributedString.Key:Any]=[.font:NSFont.monospacedDigitSystemFont(ofSize:10,weight:.regular),.foregroundColor:manuscriptInk(t.backgroundColor).withAlphaComponent(0.55)]
                (String(index+1)+"." as NSString).draw(at:NSPoint(x:bounds.width-38,y:origin.y+line.minY),withAttributes:attrs)
            }
        }
        let header=t.headerTypography
        guard header.rect.width>0 else{return}
        let cap=t.textContainerInset.height
        (t.runningTitle as NSString).draw(in:header.rect,withAttributes:header.attributes)
        guard let win=window,t.selectedRange().length==0 else{return}
        let selection=t.selectedRange()
        let rect=convert(win.convertFromScreen(t.firstRect(forCharacterRange:selection,actualRange:nil)),from:nil)
        guard rect.height>0,rect.minY>=cap-4 else{return}
        let value=t.string as NSString
        guard (selection.location==0 || value.character(at:selection.location-1)==10),
              (selection.location==value.length || value.character(at:selection.location)==10) else{return}
        let type=t.typingAttributes[elementKey] as? String ?? "scene"
        let hints=["scene":"INT. LOCATION – DAY","character":"CHARACTER"]
        ((hints[type] ?? "") as NSString).draw(at:NSPoint(x:rect.minX+2,y:rect.minY),withAttributes:[.font:t.typingAttributes[.font] ?? NSFont.monospacedSystemFont(ofSize:16,weight:.regular),.foregroundColor:NSColor(calibratedWhite:0.55,alpha:1)])
    }
}
private final class FontHotspot:NSButton {
    override func resetCursorRects(){super.resetCursorRects();addCursorRect(bounds,cursor:.pointingHand)}
    override var acceptsFirstResponder:Bool {false}
}
private final class ManuscriptText: NSTextView {
    var picking = false
    var pickAt:((Int)->Void)?
    private var pendingPoint:NSPoint?
    override func mouseUp(with event:NSEvent){
        if let down=pendingPoint{
            pendingPoint=nil
            let up=convert(event.locationInWindow,from:nil)
            if hypot(up.x-down.x,up.y-down.y)<5 {pickAt?(characterIndexForInsertion(at:up))}
            return
        }
        super.mouseUp(with:event)
    }
    override func mouseDragged(with event:NSEvent){if pendingPoint == nil {super.mouseDragged(with:event)}}
    var optionType:((Int)->Bool)?
    override func mouseDown(with event:NSEvent){
        if event.modifierFlags.contains(.option),event.clickCount==1,
           optionType?(characterIndexForInsertion(at:convert(event.locationInWindow,from:nil))) == true{return}
        if picking,event.clickCount==1{
            let point=convert(event.locationInWindow,from:nil)
            pendingPoint=point;window?.makeFirstResponder(self)
            setSelectedRange(NSRange(location:characterIndexForInsertion(at:point),length:0))
            return
        }
        super.mouseDown(with:event)
    }
    var titleFace:String?
    var headerTypography:(rect:NSRect,attributes:[NSAttributedString.Key:Any]) {
        let inset=textContainerInset, left=inset.width*1.5
        let width=max(0,bounds.width-left-inset.width)
        let cap=inset.height
        let size=max(1,cap*0.415)
        let face=NSFont(name:titleFace ?? "Baskerville",size:size) ?? .systemFont(ofSize:size)
        let paragraph=NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byTruncatingTail
        var attributes:[NSAttributedString.Key:Any]=[.font:face,.kern:-size*0.024,.paragraphStyle:paragraph,.foregroundColor:manuscriptInk(backgroundColor)]
        let title=runningTitle as NSString
        let natural=title.size(withAttributes:attributes).width
        if natural>width {
            let fitted=max(size*0.72,size*width/max(1,natural))
            attributes[.font]=NSFontManager.shared.convert(face,toSize:fitted)
            attributes[.kern] = -fitted*0.024
        }
        let measured=title.size(withAttributes:attributes)
        let rect=NSRect(x:left,y:cap*0.20,width:min(width,ceil(measured.width)+5),height:ceil(measured.height)+2)
        return (rect,attributes)
    }
    var runningTitle = "Screenplay"
    var pastePicture:((Data)->Void)?
    override func paste(_ sender: Any?) {
        let board=NSPasteboard.general
        if board.string(forType:.string)==nil,let data=board.data(forType:.png) {pastePicture?(data);return}
        if board.string(forType:.string)==nil,let data=board.data(forType:.tiff),let bitmap=NSBitmapImageRep(data:data),let png=bitmap.representation(using:.png,properties:[:]) {pastePicture?(png);return}
        pasteAsPlainText(sender)
    }
}
final class ScriptEditor: NSView, NSTextViewDelegate, NSLayoutManagerDelegate {
    var documentTitle: String = "Screenplay" { didSet { text.runningTitle = documentTitle; overlay.needsDisplay=true } }
    var onChange: (([Block]) -> Void)?
    var onActive: ((Int) -> Void)?
    var typePickingEnabled=false {didSet{text.picking=typePickingEnabled}}
    var onTypeRequest:((String,NSView,NSRect)->Void)?
    private let titleTarget=FontHotspot(frame:.zero),dialogueTarget=FontHotspot(frame:.zero)
    private let overlay=PaperInk()
    private let scroll = NSScrollView()
    private let canvas = PaperCanvas()
    private let text = ManuscriptText(frame: .zero)
    private let kinds = ["scene","action","character","dialogue","parenthetical","transition"]
    private var factor: CGFloat = 1
    private var trailingType = "scene"
    private var loading = false
    private var dialogueFace:String?
    private var trailingFace:String?
    private var fontPreview:(Int,String?)?
    var importedFormat:FadeFormat?
    private var fadeInMetrics:Bool {importedFormat != nil}
    private var fontName="CourierNewPSMT"
    private var textScale:CGFloat=1
    private var paper = NSColor(srgbRed: 0.999, green: 0.994, blue: 0.976, alpha: 1)
    override init(frame: NSRect) {
        super.init(frame: frame)
        clipsToBounds=true
        scroll.drawsBackground = true
        scroll.backgroundColor = NSColor(srgbRed: 0.927, green: 0.929, blue: 0.938, alpha: 1)
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.documentView = canvas
        addSubview(scroll)
        scroll.contentView.postsBoundsChangedNotifications=true
        NotificationCenter.default.addObserver(self,selector:#selector(viewportMoved),name:NSView.boundsDidChangeNotification,object:scroll.contentView)
        canvas.addSubview(text);canvas.addSubview(overlay);overlay.text=text
        for b in [titleTarget,dialogueTarget] {canvas.addSubview(b);b.target=self;b.isBordered=false}
        titleTarget.title="";titleTarget.action=#selector(chooseTitle);titleTarget.toolTip="Change title typeface";titleTarget.setAccessibilityLabel("Change title typeface")
        dialogueTarget.title="Aa";dialogueTarget.action=#selector(chooseDialogue);dialogueTarget.font = NSFont(name:"Baskerville-Italic",size:15)
        dialogueTarget.toolTip="Change dialogue typeface";dialogueTarget.setAccessibilityLabel("Change dialogue typeface");dialogueTarget.isHidden=true
        text.pickAt={ [weak self] location in
            guard let self,location<=self.text.string.utf16.count else{return}
            let range=NSRange(location:location,length:0)
            guard let r=self.ranges().last(where:{$0.location<=location}),self.typeAt(r) != "image" else{return}
            self.text.setSelectedRange(range);self.requestTypeForSelection()
        }
        text.optionType={ [weak self] location in
            guard let self,location<=self.text.string.utf16.count else{return false}
            let rows=self.ranges()
            guard let r=rows.last(where:{$0.location<=location}),["dialogue","parenthetical"].contains(self.typeAt(r)) else{return false}
            self.text.setSelectedRange(NSRange(location:location,length:0));self.updateTypeControls();self.chooseDialogue();return true
        }
        text.textContainer?.lineFragmentPadding = 0
        text.layoutManager?.delegate=self
        text.isRichText = true
        text.allowsUndo = true
        text.usesFindBar = true
        text.isIncrementalSearchingEnabled = true
        text.inlinePredictionType = .no
        text.isAutomaticTextCompletionEnabled = false
        if #available(macOS 15.0, *) {text.writingToolsBehavior = .none}
        text.isVerticallyResizable = false
        text.isHorizontallyResizable = false
        text.textContainer?.widthTracksTextView = false
        text.textContainer?.heightTracksTextView = false
        text.pastePicture={ [weak self] data in self?.insertPicture(data) };text.delegate = self
        text.backgroundColor = paper
        text.insertionPointColor = NSColor(srgbRed:0.12,green:0.40,blue:0.36,alpha:1)
        text.appearance = NSAppearance(named: .aqua)
        text.isAutomaticQuoteSubstitutionEnabled = false
        text.isAutomaticDashSubstitutionEnabled = false
        text.wantsLayer = true
        text.layer?.cornerRadius = 2
        text.layer?.borderWidth = 0.5
        text.layer?.borderColor = NSColor(white: 0.85, alpha: 1).cgColor
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc private func chooseTitle(){onTypeRequest?("title",titleTarget,titleTarget.bounds)}
    @objc private func chooseDialogue(){onTypeRequest?("dialogue",dialogueTarget,dialogueTarget.bounds)}
    func requestTypeForSelection(){
        updateTypeControls()
        if !dialogueTarget.isHidden {chooseDialogue();return}
        let selected=text.selectedRange()
        let r=text.firstRect(forCharacterRange:NSRange(location:selected.location,length:0),actualRange:nil)
        if let w=window {onTypeRequest?("body",text,text.convert(w.convertFromScreen(r),from:nil))}
    }
    private func updateTypeControls(){
        guard let w=window,text.frame.width>0 else{return}
        let x=text.textContainerInset.width*1.5
        titleTarget.frame=text.headerTypography.rect.offsetBy(dx:text.frame.minX,dy:text.frame.minY)
        let kind=typeAt(ranges()[index()])
        dialogueTarget.isHidden = !["dialogue","parenthetical"].contains(kind)
        guard !dialogueTarget.isHidden else{return}
        let r=text.firstRect(forCharacterRange:NSRange(location:text.selectedRange().location,length:0),actualRange:nil)
        let line=canvas.convert(w.convertFromScreen(r),from:nil)
        dialogueTarget.frame=NSRect(x:text.frame.minX+x-37,y:line.midY-12,width:30,height:24)
        dialogueTarget.contentTintColor=manuscriptInk(text.backgroundColor).withAlphaComponent(0.65)
    }
    // Substitute glyphs only. Text storage, caret offsets, undo and saved text retain the author's casing.
    func layoutManager(_ layoutManager:NSLayoutManager,shouldGenerateGlyphs glyphs:UnsafePointer<CGGlyph>,properties props:UnsafePointer<NSLayoutManager.GlyphProperty>,characterIndexes indices:UnsafePointer<Int>,font:NSFont,forGlyphRange range:NSRange)->Int {
        guard let storage=layoutManager.textStorage,range.length>0 else{return 0}
        let source=storage.mutableString
        var replacement:[CGGlyph]?
        var run=NSRange(location:NSNotFound,length:0)
        var caps=false
        for offset in 0..<range.length {
            let index=indices[offset]
            guard index<source.length else{continue}
            if !NSLocationInRange(index,run){
                let kind=storage.attribute(elementKey,at:index,effectiveRange:&run) as? String ?? ""
                caps=ScreenplayMeasure.capitals(kind)
            }
            guard caps else{continue}
            let unit=source.character(at:index)
            guard unit>=97 && unit<=122 else{continue}
            var capital=unit-32,glyph=CGGlyph()
            if CTFontGetGlyphsForCharacters(font,&capital,&glyph,1){
                if replacement==nil{replacement=Array(UnsafeBufferPointer(start:glyphs,count:range.length))}
                replacement![offset]=glyph
            }
        }
        guard let replacement else{return 0}
        layoutManager.setGlyphs(replacement,properties:props,characterIndexes:indices,font:font,forGlyphRange:range)
        return range.length
    }
    private func style(_ type: String,face:String?=nil) -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle()
        // The text container spans the page between the one-inch margins.
        let point = min(784*factor/612,max(1,text.textContainer?.containerSize.width ?? 468)/468)
        let size = 12*point*textScale
        p.lineSpacing = 0
        p.paragraphSpacing = ["character","parenthetical"].contains(type) ? 0 : size
        let measure=importedFormat?.columns(type) ?? ScreenplayMeasure.columns(type)
        p.headIndent=(measure.left-72)*point
        p.tailIndent=(measure.right-540)*point
        if fadeInMetrics{
            p.paragraphSpacing=0;p.paragraphSpacingBefore=(importedFormat?.space(type) ?? 0)*size
        }else{p.paragraphSpacingBefore=type=="scene" ? size*0.5:0}
        if type == "transition" { p.alignment = .right }
        p.firstLineHeadIndent = p.headIndent
        let alternate=face ?? (["dialogue","parenthetical"].contains(type) ? dialogueFace : nil)
        let base=alternate.flatMap{NSFont(name:$0,size:size)} ?? NSFont(name:fontName,size:size) ?? NSFont.monospacedSystemFont(ofSize:size,weight:.regular)
        let font=type == "scene" && !fadeInMetrics ? NSFontManager.shared.convert(base,toHaveTrait:.boldFontMask) : base
        if type != "image"{let pitch=importedFormat.map{$0.pitch*point*textScale} ?? ScreenplayMeasure.pitch(font);p.minimumLineHeight=pitch;p.maximumLineHeight=pitch}
        var attributes:[NSAttributedString.Key:Any]=[.ligature:0,.font:font,.foregroundColor:manuscriptInk(paper),.paragraphStyle:p,elementKey:type == "image" ? "action" : type]
        attributes[overrideKey]=face;return attributes
    }
    private func ranges() -> [NSRange] {
        var pos = 0
        return text.string.components(separatedBy:"\n").map { line in
            let count = (line as NSString).length
            defer { pos += count+1 }
            return NSRange(location:pos,length:count)
        }
    }
    private func typeAt(_ r:NSRange) -> String {
        guard let store=text.textStorage, r.location < store.length else { return trailingType }
        if store.attribute(pictureKey,at:r.location,effectiveRange:nil) != nil {return "image"}
        return store.attribute(elementKey,at:r.location,effectiveRange:nil) as? String ?? "action"
    }
    private func index() -> Int {
        ranges().lastIndex { $0.location <= text.selectedRange().location } ?? 0
    }
    private func committedFace(_ r:NSRange)->String? {
        guard let store=text.textStorage,r.location<store.length else{return trailingFace}
        return store.attribute(overrideKey,at:r.location,effectiveRange:nil) as? String
    }
    private func displayStyle(_ r:NSRange,_ row:Int)->[NSAttributedString.Key:Any] {
        let stored=committedFace(r)
        let displayed=fontPreview?.0==row ? fontPreview?.1 : stored
        var attributes=style(typeAt(r),face:displayed);attributes[overrideKey]=stored;return attributes
    }
    func previewParagraphTypeface(_ row:Int,face:String?){
        let rs=ranges();guard rs.indices.contains(row),typeAt(rs[row]) != "image" else{return}
        let previous=fontPreview?.0
        fontPreview=(row,face)
        if let previous,previous != row,rs.indices.contains(previous){paintParagraph(rs[previous],previous)}
        paintParagraph(rs[row],row);needsLayout=true
    }
    private func paintParagraph(_ r:NSRange,_ row:Int){
        guard let store=text.textStorage else{return}
        let span=NSRange(location:r.location,length:min(store.length-r.location,r.length+1))
        let attributes=displayStyle(r,row)
        if span.length>0 {store.addAttributes(attributes,range:span)}
        if index()==row{text.typingAttributes=attributes}
    }
    func setParagraphTypeface(_ row:Int,face:String?){
        let rs=ranges();guard let store=text.textStorage,rs.indices.contains(row),typeAt(rs[row]) != "image" else{return}
        fontPreview=nil
        let r=rs[row],span=NSRange(location:r.location,length:min(store.length-r.location,r.length+1))
        if span.length>0{
            if let face{store.addAttribute(overrideKey,value:face,range:span)}else{store.removeAttribute(overrideKey,range:span)}
        }
        if row==rs.count-1{trailingFace=face}
        restyle();needsLayout=true;onChange?(model())
    }
    private func model() -> [Block] {
        let s = text.string as NSString
        guard let store=text.textStorage else{return []}
        return ranges().flatMap { r -> [Block] in
            var row=[Block]()
            guard r.length>0 else{return [Block(type:typeAt(r),text:"",fontOverride:committedFace(r))]}
            store.enumerateAttribute(pictureKey,in:r){ value,part,_ in
                if let encoded=value as? String{var b=Block(type:"image",text:encoded);b.pictureScale=store.attribute(pictureScaleKey,at:part.location,effectiveRange:nil) as? Double;b.pictureAlignment=store.attribute(pictureAlignmentKey,at:part.location,effectiveRange:nil) as? String;row.append(b)}
                else{let type=typeAt(part);row.append(Block(type:type=="image" ? "action":type,text:s.substring(with:part),fontOverride:committedFace(r)))}
            }
            return row
        }
    }
    func applyAppearance(_ fontName:String,paper:NSColor,scale:CGFloat,titleFontName:String?=nil,dialogueFontName:String?=nil){
        fontPreview=nil; text.titleFace=titleFontName;dialogueFace=dialogueFontName;overlay.needsDisplay=true
        canvas.surface=paper;canvas.needsDisplay=true
        text.layer?.borderColor=manuscriptInk(paper).withAlphaComponent(0.12).cgColor
        self.fontName=fontName;self.paper=paper;self.textScale=max(0.6,min(2,scale));text.backgroundColor=paper;text.insertionPointColor=manuscriptInk(paper);restyle();needsLayout=true
    }
    private func picture(_ encoded:String,scale:Double?=nil,alignment:String?=nil)->NSAttributedString{
        let attachment=NSTextAttachment()
        if let data=Data(base64Encoded:encoded),let image=NSImage(data:data) {
            let original=image.size
            let width=max(40,min(600*factor,(text.textContainer?.containerSize.width ?? 580)*432/468-2))
            let natural=min(width/max(original.width,1),260*factor/max(original.height,1),1)
            let ratio=min(width/max(original.width,1),natural*max(0.1,min(3,scale ?? 1)))
            image.size=NSSize(width:original.width*ratio,height:original.height*ratio)
            attachment.attachmentCell=NSTextAttachmentCell(imageCell:image)
        }
        var attributes=style("action");attributes[.attachment]=attachment;attributes[pictureKey]=encoded
        attributes[pictureScaleKey]=scale
        attributes[pictureAlignmentKey]=alignment
        let para=(attributes[.paragraphStyle] as? NSParagraphStyle)?.mutableCopy() as? NSMutableParagraphStyle ?? NSMutableParagraphStyle()
        para.alignment=alignment == "center" ? .center : alignment == "right" ? .right : .left
        attributes[.paragraphStyle]=para
        return NSAttributedString(string:"￼",attributes:attributes)
    }
    @discardableResult func formatPicture(scale:Double?,alignment:String?)->Bool{
        let r=ranges()[index()], selection=text.selectedRange()
        guard let store=text.textStorage, selection.location>=r.location, NSMaxRange(selection)<=NSMaxRange(r),
              typeAt(r)=="image",r.length==1 else{return false}
        let previousScale=store.attribute(pictureScaleKey,at:r.location,effectiveRange:nil) as? Double
        let previousAlignment=store.attribute(pictureAlignmentKey,at:r.location,effectiveRange:nil) as? String
        setPictureFormat(at:r.location,scale:scale ?? previousScale,alignment:alignment ?? previousAlignment)
        return true
    }
    private func setPictureFormat(at location:Int,scale:Double?,alignment:String?){
        guard let store=text.textStorage,location<store.length,
              let encoded=store.attribute(pictureKey,at:location,effectiveRange:nil) as? String else{return}
        let oldScale=store.attribute(pictureScaleKey,at:location,effectiveRange:nil) as? Double
        let oldAlignment=store.attribute(pictureAlignmentKey,at:location,effectiveRange:nil) as? String
        text.undoManager?.registerUndo(withTarget:self){$0.setPictureFormat(at:location,scale:oldScale,alignment:oldAlignment)}
        text.undoManager?.setActionName("Format Picture")
        let attributes=picture(encoded,scale:scale,alignment:alignment).attributes(at:0,effectiveRange:nil)
        store.setAttributes(attributes,range:NSRange(location:location,length:1))
        needsLayout=true;onChange?(model())
    }
    func insertPicture(_ data:Data){
        guard NSImage(data:data) != nil else{return}
        let paragraphs=ranges(),i=index(),r=paragraphs[i],at=NSMaxRange(r)
        let hasFollowing=i+1<paragraphs.count
        let followingType=hasFollowing ? typeAt(paragraphs[i+1]) : "action"
        let insertion=NSMutableAttributedString(string:"\n",attributes:style(typeAt(r)))
        insertion.append(picture(data.base64EncodedString()))
        insertion.append(NSAttributedString(string:"\n",attributes:style("action")))
        window?.makeFirstResponder(text)
        text.insertText(insertion,replacementRange:NSRange(location:at,length:hasFollowing ? 1 : 0))
        if !hasFollowing{trailingType="action";trailingFace=nil}
        text.setSelectedRange(NSRange(location:at+insertion.length,length:0))
        text.typingAttributes=style(followingType,face:committedFace(ranges()[index()]));onChange?(model());needsLayout=true
    }
    func load(_ blocks:[Block]) {
        loading = true; fontPreview=nil;trailingFace=blocks.last?.fontOverride
        let rows = blocks.isEmpty ? [Block(type:"scene",text:"")] : blocks
        let a = NSMutableAttributedString(string:"")
        for (i,b) in rows.enumerated() {
            a.append(b.type=="image" ? picture(b.text,scale:b.pictureScale,alignment:b.pictureAlignment) : NSAttributedString(string:b.text,attributes:style(b.type,face:b.fontOverride)))
            if i+1<rows.count{a.append(NSAttributedString(string:"\n",attributes:style(b.type,face:b.fontOverride)))}
        }
        trailingType = rows.last!.type == "image" ? "action" : rows.last!.type
        text.textStorage?.setAttributedString(a)
        text.setSelectedRange(NSRange(location:0,length:0))
        text.typingAttributes = style(rows.first!.type,face:rows.first!.fontOverride)
        text.undoManager?.removeAllActions(withTarget:text)
        text.undoManager?.removeAllActions(withTarget:self)
        loading = false
        scroll.contentView.scroll(to:.zero)
        needsLayout = true
    }
    @objc private func viewportMoved(){needsDisplay=true}
    override func draw(_ dirtyRect:NSRect){
        super.draw(dirtyRect)
        StudioChrome.workspace.setFill();bounds.intersection(dirtyRect).fill()
        // Carry the paper into the reading margin when the viewport is inside the sheet.
        if scroll.contentView.bounds.minY >= canvas.sheet.minY {
            let edge=convert(canvas.sheet,from:canvas)
            paper.setFill()
            NSRect(x:edge.minX,y:scroll.frame.maxY,width:edge.width,height:bounds.maxY-scroll.frame.maxY).fill()
        }
    }
    override func layout() {
        super.layout()
        scroll.frame = NSRect(x:0,y:0,width:bounds.width,height:max(1,bounds.height-28))
        let width = max(120,scroll.contentSize.width)
        let page = min(784*factor,max(100,width-48))
        let inset = page*72/612
        text.textContainerInset = NSSize(width:inset,height:page*85/612)
        let content = max(40,page-inset*2)
        guard let tc=text.textContainer,let lm=text.layoutManager else{return}
        if abs(tc.containerSize.width-content)>0.5 {
            tc.containerSize = NSSize(width:content,height:CGFloat.greatestFiniteMagnitude)
            restyle(resizePictures:true)
        }
        lm.ensureLayout(for:tc)
        let height = max(page*792/612,lm.usedRect(for:tc).height+2*text.textContainerInset.height)
        canvas.frame = NSRect(x:0,y:0,width:width,height:max(bounds.height,height+64))
        text.frame = NSRect(x:(width-page)/2,y:30,width:page,height:height)
        overlay.frame=text.frame;updateTypeControls();canvas.sheet=text.frame;canvas.needsDisplay=true;overlay.needsDisplay=true
    }
    private func restyle(resizePictures:Bool=false) {
        guard let store=text.textStorage else{return}
        let rs=ranges(), types=rs.map(typeAt)
        store.beginEditing()
        for (i,r) in rs.enumerated() {
            let t=types[i]
            let length=min(store.length-r.location,r.length+1)
            if length>0 {
                if t=="image" && !resizePictures {continue}
                let span=NSRange(location:r.location,length:length)
                store.addAttributes(displayStyle(r,i),range:span)
                store.enumerateAttribute(pictureKey,in:span){ value,part,_ in
                    if let encoded=value as? String,part.length==1{store.addAttributes(picture(encoded,scale:store.attribute(pictureScaleKey,at:part.location,effectiveRange:nil) as? Double,alignment:store.attribute(pictureAlignmentKey,at:part.location,effectiveRange:nil) as? String).attributes(at:0,effectiveRange:nil),range:part)}
                }
            }
        }
        store.endEditing()
        let at=min(index(),types.count-1);text.typingAttributes=displayStyle(rs[at],at)
    }
    func zoom(_ factor:CGFloat) { self.factor=max(0.65,min(1.65,factor));restyle(resizePictures:true);needsLayout=true }
    func markPageStarts(_ map:FadePageMap?){
        let paragraphs=ranges()
        overlay.pageStarts=map?.pages.map{page in
            guard let first=page.first(where:{$0.block != nil && $0.length != nil}),let row=first.block,
                  paragraphs.indices.contains(row) else{return NSNotFound}
            return paragraphs[row].location+(first.start ?? 0)
        } ?? []
        overlay.needsDisplay=true
    }
    func jump(_ i:Int) {
        let rs=ranges()
        guard rs.indices.contains(i) else{return}
        window?.makeFirstResponder(text)
        text.setSelectedRange(NSRange(location:rs[i].location,length:0));text.scrollRangeToVisible(rs[i])
    }
    func revealScene(_ index:Int) {
        jump(index)
        layoutSubtreeIfNeeded()
        let paragraphs=ranges()
        guard paragraphs.indices.contains(index), let manager=text.layoutManager, let container=text.textContainer else{return}
        let glyphs=manager.glyphRange(forCharacterRange:paragraphs[index],actualCharacterRange:nil)
        let line=manager.boundingRect(forGlyphRange:glyphs,in:container)
        let top=canvas.convert(NSPoint(x:0,y:line.minY+text.textContainerOrigin.y),from:text)
        let clip=scroll.contentView
        var proposed=clip.bounds
        proposed.origin.y=top.y-4
        clip.scroll(to:clip.constrainBoundsRect(proposed).origin)
        scroll.reflectScrolledClipView(clip)
    }
    func changeType(_ type:String) {
        guard kinds.contains(type),let store=text.textStorage else{return}
        let r=ranges()[index()], old=typeAt(r)
        guard old != "image" else{return}
        if old != type {
            let position=text.selectedRange()
            text.undoManager?.registerUndo(withTarget:self){target in
                target.text.setSelectedRange(position);target.changeType(old)
            }
        }
        let length=min(store.length-r.location,r.length+1)
        if length>0 {store.setAttributes(style(type,face:committedFace(r)),range:NSRange(location:r.location,length:length))}
        if NSMaxRange(r)==store.length {trailingType=type}
        text.typingAttributes=style(type,face:committedFace(r));window?.makeFirstResponder(text);onChange?(model());needsLayout=true
    }
    func textView(_ view:NSTextView,shouldChangeTextIn affected:NSRange,replacementString replacement:String?)->Bool{
        guard let replacement,let storage=view.textStorage,affected.location != NSNotFound,
              NSMaxRange(affected)<=storage.length else{return true}
        let start=affected.location,end=NSMaxRange(affected)
        let imageBefore=start>0 && storage.attribute(pictureKey,at:start-1,effectiveRange:nil) != nil
        let imageAfter=end<storage.length && storage.attribute(pictureKey,at:end,effectiveRange:nil) != nil
        guard imageBefore || imageAfter else{return true}
        let content=view.string as NSString
        if replacement.isEmpty {
            // Removing the attachment is allowed; do not join adjacent prose into a surviving picture.
            if imageBefore && end<content.length && content.character(at:end) != 10{return false}
            if imageAfter && start>0 && content.character(at:start-1) != 10{return false}
            return true
        }
        let lead=imageBefore && !replacement.hasPrefix("\n") ? "\n" : ""
        let tail=imageAfter && !replacement.hasSuffix("\n") ? "\n" : ""
        guard !lead.isEmpty || !tail.isEmpty else{return true}
        view.insertText(NSAttributedString(string:lead+replacement+tail,attributes:style("action")),replacementRange:affected)
        view.setSelectedRange(NSRange(location:start+(lead as NSString).length+(replacement as NSString).length,length:0))
        return false
    }
    func textView(_ view:NSTextView,doCommandBy selector:Selector)->Bool {
        let t=typeAt(ranges()[index()])
        if selector == #selector(NSResponder.insertNewline(_:)) {
            let next=["scene":"action","action":"action","character":"dialogue","dialogue":"character","parenthetical":"dialogue","transition":"scene"][t] ?? "action"
            text.insertText(NSAttributedString(string:"\n",attributes:style(t,face:committedFace(ranges()[index()]))),replacementRange:text.selectedRange())
            let r=ranges()[index()]
            if NSMaxRange(r) == text.textStorage?.length {trailingType=next;trailingFace=nil}
            if let store=text.textStorage{
                let span=NSRange(location:r.location,length:min(store.length-r.location,r.length+1))
                if span.length>0 && typeAt(r) != "image"{store.removeAttribute(overrideKey,range:span);store.addAttributes(style(next),range:span)}
            }
            text.typingAttributes=style(next);onChange?(model());return true
        }
        if selector == #selector(NSResponder.insertTab(_:)) || selector == #selector(NSResponder.insertBacktab(_:)) {
            let direction = selector == #selector(NSResponder.insertTab(_:)) ? 1 : -1
            changeType(kinds[((kinds.firstIndex(of:t) ?? 0)+direction+kinds.count)%kinds.count]);return true
        }
        return false
    }
    func textView(_ view:NSTextView, completions words:[String], forPartialWordRange range:NSRange, indexOfSelectedItem index:UnsafeMutablePointer<Int>?) -> [String] {
        let rows=ranges(), row=self.index()
        guard rows.indices.contains(row) && typeAt(rows[row])=="character" else {return words}
        let line=rows[row], value=view.string as NSString
        let end=NSMaxRange(range)
        guard range.location>=line.location,end<=NSMaxRange(line) else{return []}
        let prefix=value.substring(with:NSRange(location:line.location,length:end-line.location))
        guard !prefix.isEmpty else{return []}
        let existing=Set(rows.enumerated().compactMap { i,r -> String? in
            guard i != row && typeAt(r)=="character" else{return nil}
            let name=value.substring(with:r).trimmingCharacters(in:.whitespaces)
            return name.range(of:prefix,options:[.anchored,.caseInsensitive]) == nil ? nil : name
        })
        let offset=range.location-line.location
        let matches=existing.sorted().compactMap { name -> String? in
            let n=name as NSString
            return n.length>=offset ? n.substring(from:offset) : nil
        }
        index?.pointee=matches.isEmpty ? -1:0
        return matches
    }
    func textDidChange(_ notification:Notification) { guard !loading else{return};needsLayout=true;onChange?(model()) }
    func textViewDidChangeSelection(_ notification:Notification) {guard !loading else{return};overlay.needsDisplay=true;let i=index();text.typingAttributes=displayStyle(ranges()[i],i);onActive?(i);updateTypeControls()}
}
