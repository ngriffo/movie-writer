import AppKit

private final class TitlePageSurface:NSView {
    override var isFlipped:Bool { true }
}

final class TitleSheet:NSView,NSTextFieldDelegate,NSTextViewDelegate {
    var onChange:((String,String,CoverInfo)->Void)?
    private let scroll=NSScrollView()
    private let canvas=TitlePageSurface(),sheet=TitlePageSurface()
    private let title=NSTextField(),credit=NSTextField(),author=NSTextField(),source=NSTextField(),contact=NSTextField(),date=NSTextField()
    private var fields:[NSTextField]{[title,credit,author,source,contact,date]}
    private var notifying=false
    private let imported=NSTextView()
    private var lines:[ImportedCoverLine]=[]
    private var importedCover=CoverInfo()
    private var changedRows:ClosedRange<Int>?
    private var ink:NSColor = .textColor
    private var paperScale:CGFloat=1
    private var bodyFont:NSFont = .monospacedSystemFont(ofSize:15,weight:.regular)

    private func formatImported(){
        guard let storage=imported.textStorage else{return}
        storage.beginEditing()
        var at=0
        for (i,line) in lines.enumerated(){
            let length=(line.text as NSString).length+(i+1<lines.count ? 1:0)
            let paragraph=NSMutableParagraphStyle()
            switch line.alignment.lowercased(){
            case "center","centre":paragraph.alignment = .center
            case "right":paragraph.alignment = .right
            case "justify","justified":paragraph.alignment = .justified
            default:paragraph.alignment = .left
            }
            let points=CGFloat(line.pointSize ?? 12)
            let size=(points.isFinite && points>0 ? points : 12)*paperScale
            let name=line.fontName ?? bodyFont.fontName
            let font=NSFont(name:name,size:size)
                ?? NSFontManager.shared.font(withFamily:name,traits:[],weight:5,size:size)
                ?? NSFont(name:name.lowercased().contains("courier") ? "Courier" : bodyFont.fontName,size:size)
                ?? .monospacedSystemFont(ofSize:size,weight:.regular)
            let height=max(12*paperScale,size)
            paragraph.minimumLineHeight=height;paragraph.maximumLineHeight=height
            let attrs:[NSAttributedString.Key:Any]=[.paragraphStyle:paragraph,.font:font,.foregroundColor:ink]
            if length>0 && at+length<=storage.length{storage.setAttributes(attrs,range:NSRange(location:at,length:length))}
            if i+1==lines.count && length==0{imported.typingAttributes=attrs}
            at+=length
        }
        storage.endEditing()
    }

    override init(frame:NSRect){
        super.init(frame:frame)
        scroll.hasVerticalScroller=true;scroll.autohidesScrollers=true
        scroll.backgroundColor=StudioChrome.workspace
        scroll.documentView=canvas;addSubview(scroll)
        canvas.addSubview(sheet);sheet.wantsLayer=true
        sheet.layer?.backgroundColor=NSColor(srgbRed:1,green:0.995,blue:0.979,alpha:1).cgColor
        sheet.layer?.shadowColor=NSColor.black.cgColor;sheet.layer?.shadowRadius=10
        sheet.layer?.shadowOpacity=0.12;sheet.layer?.shadowOffset=NSSize(width:0,height:-2)
        imported.isRichText=false;imported.drawsBackground=false;imported.delegate=self
        imported.isVerticallyResizable=false;imported.isHorizontallyResizable=false
        imported.textContainer?.widthTracksTextView=true;imported.textContainerInset = .zero
        imported.isAutomaticQuoteSubstitutionEnabled=false;imported.isAutomaticDashSubstitutionEnabled=false
        imported.setAccessibilityLabel("Imported title page");imported.isHidden=true
        sheet.addSubview(imported)
        let names=["Screenplay title","Credit","Author","Source material","Contact information","Draft date"]
        for (field,name) in zip(fields,names){
            field.placeholderString=name;field.setAccessibilityLabel(name)
            field.isEditable=true;field.isSelectable=true;field.isBordered=false
            field.drawsBackground=false;field.focusRingType = .none;field.delegate=self
            field.textColor=NSColor(white:0.14,alpha:1)
            field.font=NSFont(name:"CourierNewPSMT",size:15)
            field.alignment=field === contact ? .left : (field === date ? .right : .center)
            field.maximumNumberOfLines=0;field.cell?.wraps=true;field.cell?.isScrollable=false
            sheet.addSubview(field)
        }
        for (i,field) in fields.enumerated(){field.nextKeyView=fields[(i+1)%fields.count]}
        title.font=NSFont(name:"Baskerville",size:34)
    }
    required init?(coder:NSCoder){fatalError()}
    func load(_ script:Script){
        guard !notifying else{return}
        let cover=script.cover ?? CoverInfo()
        importedCover=cover
        imported.isHidden=cover.importedLines == nil
        fields.forEach{$0.isHidden = !imported.isHidden}
        lines=cover.importedLines ?? []
        let content=lines.map(\.text).joined(separator:"\n")
        if imported.string != content{imported.string=content}
        changedRows=nil
        let values=[script.title,cover.credit,script.author,cover.source,cover.contact,cover.date]
        for (field,value) in zip(fields,values) where field.stringValue != value{field.stringValue=value}
        previewStyle(script.style ?? ManuscriptStyle())
        needsLayout=true
    }
    func previewStyle(_ style:ManuscriptStyle){
        let paper=style.paperColor.usingColorSpace(.sRGB) ?? .white
        sheet.layer?.backgroundColor=paper.cgColor
        let intensity=0.21*paper.redComponent+0.72*paper.greenComponent+0.07*paper.blueComponent
        ink=intensity<0.45 ? .white : NSColor(white:0.12,alpha:1)
        bodyFont=NSFont(name:style.fontName,size:15) ?? .monospacedSystemFont(ofSize:15,weight:.regular)
        if !imported.isHidden{imported.insertionPointColor=ink;formatImported()}
        for field in fields{
            field.textColor=intensity<0.45 ? .white : NSColor(white:0.12,alpha:1)
            field.font=NSFont(name:style.fontName,size:15) ?? .monospacedSystemFont(ofSize:15,weight:.regular)
        }
        title.font=NSFont(name:style.titleFontName ?? "Baskerville",size:34) ?? .systemFont(ofSize:34)
        needsLayout=true
    }
    override func layout(){
        super.layout();scroll.frame=bounds
        let width=max(1,scroll.contentSize.width),pageWidth=max(220,min(784,width-44,max(470,(bounds.height-46)*8.5/11)))
        let pageHeight=pageWidth*11/8.5
        canvas.frame=NSRect(x:0,y:0,width:width,height:max(bounds.height,pageHeight+52))
        sheet.frame=NSRect(x:(width-pageWidth)/2,y:24,width:pageWidth,height:pageHeight)
        let margin=pageWidth*0.105,inner=pageWidth-2*margin
        if !imported.isHidden{
            let scale=pageWidth/612
            if abs(scale-paperScale)>0.0001{paperScale=scale;formatImported()}
            let margin=72*scale
            let innerWidth=max(1,pageWidth-2*margin)
            imported.frame=NSRect(x:margin,y:margin,width:innerWidth,height:max(1,pageHeight-margin*2))
            if let container=imported.textContainer,let manager=imported.layoutManager{
                container.containerSize=NSSize(width:innerWidth,height:1000000)
                manager.ensureLayout(for:container)
                let height=max(pageHeight,manager.usedRect(for:container).maxY+2*margin)
                canvas.frame.size.height=max(bounds.height,height+52)
                sheet.frame.size.height=height;imported.frame.size.height=height-margin*2
            }
            return
        }
        var y=pageHeight*0.27
        for (field,gap) in [(title,18.0),(credit,5.0),(author,20.0),(source,0.0)] {
            let height=max(field === title ? 43:23,field.cell?.cellSize(forBounds:NSRect(x:0,y:0,width:inner,height:1000)).height ?? 23)
            field.frame=NSRect(x:margin,y:y,width:inner,height:height);y+=height+gap
        }
        let bottom=pageHeight-margin
        let contactWidth=inner*0.6
        let contactHeight=max(68,contact.cell?.cellSize(forBounds:NSRect(x:0,y:0,width:contactWidth,height:1000)).height ?? 68)
        contact.frame=NSRect(x:margin,y:bottom-contactHeight,width:contactWidth,height:contactHeight)
        date.frame=NSRect(x:margin+contactWidth+6,y:bottom-24,width:inner-contactWidth-6,height:24)
    }
    func textView(_ textView:NSTextView,shouldChangeTextIn range:NSRange,replacementString:String?)->Bool{
        let text=imported.string as NSString
        guard range.location != NSNotFound,NSMaxRange(range)<=text.length else{return false}
        func row(_ position:Int)->Int{text.substring(to:position).components(separatedBy:"\n").count-1}
        changedRows=row(range.location)...row(NSMaxRange(range))
        return true
    }
    func textDidChange(_ notification:Notification){
        guard !notifying,!imported.isHidden else{return}
        let strings=imported.string.components(separatedBy:"\n")
        let old=lines
        var parts:[(owner:Int,text:String)]=[]
        for (i,line) in old.enumerated(){
            parts += line.text.components(separatedBy:"\n").map{(i,$0)}
        }
        let range=changedRows ?? 0...max(0,parts.count-1)
        let delta=strings.count-parts.count
        var leading=0
        while leading<min(parts.count,strings.count),leading<range.lowerBound,
              parts[leading].text==strings[leading]{leading+=1}
        var trailing=0
        while trailing<min(parts.count,strings.count)-leading,
              parts[parts.count-1-trailing].text==strings[strings.count-1-trailing]{trailing+=1}
        var rebuilt:[ImportedCoverLine]=[]
        var lastOwner:Int?
        for (i,text) in strings.enumerated(){
            let source:Int
            if i>=strings.count-trailing || i>range.upperBound+delta{source=i-delta}
            else if i<=range.lowerBound && i<parts.count-trailing{source=i}
            else if range.lowerBound==range.upperBound && range.lowerBound<parts.count-trailing {
                source=range.lowerBound
            }else{source = -1}
            let owner=parts.indices.contains(source) ? parts[source].owner:nil
            if let owner,owner==lastOwner{
                rebuilt[rebuilt.count-1].text += "\n"+text
            }else{
                let base=parts.indices.contains(range.lowerBound) ? old[parts[range.lowerBound].owner]:nil
                var line=owner.map{old[$0]} ?? ImportedCoverLine(text:"",alignment:base?.alignment ?? "Left",bookmark:nil)
                if owner==nil {line.fontName=base?.fontName;line.pointSize=base?.pointSize}
                line.text=text;rebuilt.append(line)
            }
            lastOwner=owner
        }
        lines=rebuilt;changedRows=nil;importedCover.importedLines=lines
        func field(_ line:ImportedCoverLine)->String{
            let raw=(line.bookmark ?? "").trimmingCharacters(in:.whitespacesAndNewlines).lowercased()
            let key=raw.hasPrefix("moviewriter.") ? String(raw.dropFirst("moviewriter.".count)):raw
            switch key{
            case "draft","draft date":return "date"
            case "authors":return "author"
            default:return key
            }
        }
        func marked(_ key:String)->String?{
            guard old.contains(where:{field($0)==key}) || lines.contains(where:{field($0)==key}) else{return nil}
            return lines.filter{field($0)==key}.map(\.text).joined(separator:"\n")
        }
        if let v=marked("title"){title.stringValue=v}
        if let v=marked("author"){author.stringValue=v}
        if let v=marked("credit"){importedCover.credit=v}
        if let v=marked("source"){importedCover.source=v}
        if let v=marked("contact"){importedCover.contact=v}
        if let v=marked("date"){importedCover.date=v}
        formatImported()
        notifying=true;onChange?(title.stringValue,author.stringValue,importedCover);notifying=false;needsLayout=true
    }
    func controlTextDidChange(_ notification:Notification){
        var cover=CoverInfo();cover.credit=credit.stringValue;cover.source=source.stringValue
        cover.contact=contact.stringValue;cover.date=date.stringValue
        notifying=true;onChange?(title.stringValue,author.stringValue,cover);notifying=false;needsLayout=true
    }
    func control(_ control:NSControl,textView:NSTextView,doCommandBy commandSelector:Selector)->Bool {
        if control === contact,commandSelector == #selector(NSResponder.insertNewline(_:)){
            textView.insertNewlineIgnoringFieldEditor(nil);return true
        }
        return false
    }
}
