import AppKit

struct ManuscriptStyle: Codable, Equatable {
    var fontName = "CourierNewPSMT"
    var titleFontName:String?
    var dialogueFontName:String?
    var paperTone = "Ivory"
    var textScale = 1.0
    var customRGB:[Double]?
    var paperColor:NSColor {
        if paperTone == "Custom",let rgb=customRGB,rgb.count==3 {return NSColor(srgbRed:rgb[0],green:rgb[1],blue:rgb[2],alpha:1)}
        switch paperTone {
        case "White": return .white
        case "Mist": return NSColor(srgbRed:0.95,green:0.97,blue:0.98,alpha:1)
        case "Sand": return NSColor(srgbRed:0.977,green:0.947,blue:0.887,alpha:1)
        default: return NSColor(srgbRed:0.998,green:0.995,blue:0.982,alpha:1)
        }
    }
}

final class DocumentStylePanel:NSViewController {
    var style = ManuscriptStyle() { didSet { if isViewLoaded { synchronize() } } }
    var onChange:((ManuscriptStyle)->Void)?
    var onInsertPicture:(()->Void)?
    var onDuplicate:(()->Void)?
    private let fonts = NSPopUpButton(), titles = NSPopUpButton(), dialogues = NSPopUpButton(), sizes = NSComboBox()
    private let customPaper=NSColorWell()
    private let papers = NSSegmentedControl(labels:["Ivory","White","Mist","Sand"],trackingMode:.selectOne,target:nil,action:nil)
    private let tones=["Ivory","White","Mist","Sand"]
    private let choices=[("Courier New","CourierNewPSMT"),("Courier","Courier"),("Menlo","Menlo-Regular"),("Baskerville","Baskerville"),("Helvetica Neue","HelveticaNeue")]
    private let scales=[0.75,0.875,1,1.125,1.25,1.5]
    override func loadView(){
        let root=NSView(frame:NSRect(x:0,y:0,width:330,height:320))
        view=root
        let stack=NSStackView();stack.orientation = .vertical;stack.alignment = .leading;stack.spacing=9
        root.addSubview(stack);stack.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([stack.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:20),stack.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-20),stack.topAnchor.constraint(equalTo:root.topAnchor,constant:20)])
        func caption(_ text:String)->NSTextField{
            let l=NSTextField(labelWithString:text);l.font = .systemFont(ofSize:12,weight:.medium);return l
        }
        let title=caption("Manuscript");title.font=NSFont(name:"Baskerville-Italic",size:27) ?? .systemFont(ofSize:24);stack.addArrangedSubview(title)
        func row(_ name:String,_ control:NSControl){
            let l=caption(name), r=NSStackView(views:[l,NSView(),control]);r.orientation = .horizontal;r.alignment = .centerY;r.spacing=8
            stack.addArrangedSubview(r);r.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true
            control.setAccessibilityLabel(name)
        }
        let systemFaces=NSFontManager.shared.availableFontFamilies.sorted(by:{$0.localizedCaseInsensitiveCompare($1) == .orderedAscending}).compactMap{ family -> (String,String)? in
            guard let font=NSFontManager.shared.font(withFamily:family,traits:[],weight:5,size:14) else{return nil}
            return (family,font.fontName)
        }
        func populate(_ popup:NSPopUpButton,_ tag:Int,_ featured:[(String,String)]){
            popup.tag=tag;popup.target=self;popup.action=#selector(updateFont(_:))
            popup.widthAnchor.constraint(equalToConstant:177).isActive=true
            for (title,name) in featured where name.isEmpty || NSFont(name:name,size:14) != nil {
                popup.addItem(withTitle:title);popup.lastItem?.representedObject=name
            }
            let all=NSMenu(),more=NSMenuItem(title:"All Typefaces",action:nil,keyEquivalent:"")
            for (family,name) in systemFaces{
                let option=all.addItem(withTitle:family,action:#selector(chooseSystemFont(_:)),keyEquivalent:"")
                option.target=self;option.representedObject=name;option.tag=tag
            }
            more.submenu=all;popup.menu?.addItem(.separator());popup.menu?.addItem(more)
        }
        populate(titles,1,[("Baskerville","Baskerville"),("Baskerville Italic","Baskerville-Italic"),("Didot Italic","Didot-Italic"),("Palatino Italic","Palatino-Italic"),("Hoefler Text","HoeflerText-Regular")]+choices)
        populate(fonts,0,choices)
        populate(dialogues,2,[("Match body","")]+choices)
        sizes.addItems(withObjectValues:scales.map{String(format:"%g%%",$0*100)})
        sizes.widthAnchor.constraint(equalToConstant:85).isActive=true
        (sizes.cell as? NSTextFieldCell)?.sendsActionOnEndEditing=true
        sizes.toolTip="Enter a percentage from 60 to 200"
        sizes.target=self;sizes.action=#selector(updateSize)
        row("Title",titles);row("Body",fonts);row("Dialogue",dialogues);row("Text size",sizes)
        stack.addArrangedSubview(caption("Paper"))
        papers.target=self;papers.action=#selector(updatePaper);papers.setAccessibilityLabel("Paper color")
        customPaper.colorWellStyle = .minimal
        customPaper.setAccessibilityLabel("Custom paper color");customPaper.toolTip="Custom paper color"
        customPaper.target=self;customPaper.action=#selector(updateCustomColor)
        let colors=NSStackView(views:[papers,customPaper]);colors.spacing=4
        stack.addArrangedSubview(colors);colors.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true
        customPaper.widthAnchor.constraint(equalToConstant:26).isActive=true
        for (i,tone) in tones.enumerated(){
            var sample=ManuscriptStyle();sample.paperTone=tone
            let icon=NSImage(size:NSSize(width:12,height:12),flipped:false){ rect in
                let ring=NSBezierPath(ovalIn:rect.insetBy(dx:1,dy:1));sample.paperColor.setFill();ring.fill();NSColor.gray.setStroke();ring.lineWidth=0.7;ring.stroke();return true
            }
            papers.setImage(icon,forSegment:i);papers.setToolTip(tone,forSegment:i)
        }
        let rule=NSBox();rule.boxType = .separator;stack.addArrangedSubview(rule);rule.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true
        func command(_ title:String,_ icon:String,_ selector:Selector) {
            let b=NSButton(title:title,target:self,action:selector);b.isBordered=false;b.image=NSImage(systemSymbolName:icon,accessibilityDescription:nil);b.imagePosition = .imageLeading;b.font = .systemFont(ofSize:13);stack.addArrangedSubview(b)
        }
        command("Insert picture…","photo",#selector(insert));command("Duplicate draft","plus.square.on.square",#selector(duplicate))
        synchronize();preferredContentSize=NSSize(width:330,height:stack.fittingSize.height+40)
    }
    private func synchronize(){
        func select(_ popup:NSPopUpButton,_ name:String){
            if let item=popup.itemArray.first(where:{$0.representedObject as? String == name}){popup.select(item);return}
            let item=NSMenuItem(title:NSFont(name:name,size:14)?.displayName ?? name,action:nil,keyEquivalent:"")
            item.representedObject=name;popup.menu?.insertItem(item,at:0);popup.select(item)
        }
        select(fonts,style.fontName);select(titles,style.titleFontName ?? "Baskerville");select(dialogues,style.dialogueFontName ?? "")
        for (popup,name) in [(titles,style.titleFontName ?? "Baskerville"),(fonts,style.fontName),(dialogues,style.dialogueFontName ?? style.fontName)]{
            popup.font=NSFont(name:name,size:14) ?? .systemFont(ofSize:14)
        }
        sizes.stringValue=String(format:"%g%%",style.textScale*100)
        customPaper.color=style.paperColor
        papers.selectedSegment=tones.firstIndex(of:style.paperTone) ?? -1
    }
    private func applyFont(_ name:String,_ tag:Int){
        var updated=style
        switch tag{case 1:updated.titleFontName=name
        case 2:updated.dialogueFontName=name.isEmpty ? nil:name
        default:updated.fontName=name}
        guard updated != style else{return};style=updated;onChange?(style)
    }
    @objc private func updateFont(_ sender:NSPopUpButton){guard let name=sender.selectedItem?.representedObject as? String else{return};applyFont(name,sender.tag)}
    @objc private func updateSize(){let input=sizes.stringValue.replacingOccurrences(of:"%",with:"").trimmingCharacters(in:.whitespacesAndNewlines)
        guard let percent=Double(input),percent.isFinite else{synchronize();return}
        let scale=min(200,max(60,percent))/100;guard scale != style.textScale else{synchronize();return};style.textScale=scale;onChange?(style)
    }
    @objc private func chooseSystemFont(_ item:NSMenuItem){guard let face=item.representedObject as? String else{return};applyFont(face,item.tag)}
    @objc private func updateCustomColor(){guard let color=customPaper.color.usingColorSpace(.sRGB) else{return}
        var updated=style;updated.customRGB=[color.redComponent,color.greenComponent,color.blueComponent];updated.paperTone="Custom";style=updated;onChange?(style)
    }
    @objc private func updatePaper(){guard tones.indices.contains(papers.selectedSegment) else{return};style.paperTone=tones[papers.selectedSegment];onChange?(style)}
    @objc private func insert(){onInsertPicture?()}
    @objc private func duplicate(){onDuplicate?()}
}
