import Cocoa
import CoreText
import UniformTypeIdentifiers
import PDFKit
import ScreenCaptureKit

struct Block: Codable { var type: String; var text: String; var pictureScale:Double?=nil; var pictureAlignment:String?=nil; var fontOverride:String?=nil }
extension Block {
    var belongsInSceneOutline:Bool {
        guard type=="scene" else{return false}
        // Some Fade In files mark front matter and transitions as scene paragraphs.
        let punctuation=CharacterSet(charactersIn:".:").union(.whitespacesAndNewlines)
        let heading=text.trimmingCharacters(in:punctuation).lowercased()
        return !["title","fade in","fade-in","fade out","fade-out","fade to black","cut to","dissolve to"].contains(heading)
    }
}
struct ImportedCoverLine:Codable,Equatable {var text:String;var alignment:String;var bookmark:String?;var fontName:String?=nil;var pointSize:Double?=nil}
struct CoverInfo:Codable,Equatable {var importedLines:[ImportedCoverLine]?=nil;var credit="Written by";var source="";var date="";var contact=""}
struct Script: Codable { var title: String; var author: String; var blocks: [Block]; var style:ManuscriptStyle?=nil; var cover:CoverInfo?=nil; var fadeFormat:FadeFormat?=nil }
let types = ["scene","action","character","dialogue","parenthetical","transition"]
let labels = ["Scene heading","Action","Character","Dialogue","Parenthetical","Transition"]
func label(_ text:String,_ size:CGFloat,_ weight:NSFont.Weight = .regular)->NSTextField {
    let v=NSTextField(labelWithString:text);v.font = .systemFont(ofSize:size,weight:weight);v.lineBreakMode = .byTruncatingTail;return v
}
private final class EditorWorkspace:NSView {
    let navigator:NSView, manuscript:NSView, inspector:NSView
    let sceneStatus=label("",11),wordStatus=label("",11)
    var showsStatus=true
    var writing=true
    let elementStrip=ElementStrip(frame:.zero)
    let stripSurface=StudioGlassSurface(frame:.zero)
    private let leftDivider=PaneDivider(), rightDivider=PaneDivider()
    private var outlineWidth:CGFloat=292, formatWidth:CGFloat=268

    init(navigator:NSView, manuscript:NSView, inspector:NSView){
        self.navigator=navigator;self.manuscript=manuscript;self.inspector=inspector
        super.init(frame:NSRect(x:0,y:0,width:1240,height:730))
        [navigator,manuscript,inspector].forEach(addSubview)
        for field in [sceneStatus,wordStatus] {
            field.font = .monospacedDigitSystemFont(ofSize:11,weight:.regular)
            field.textColor = .secondaryLabelColor
            addSubview(field)
        }
        for divider in [leftDivider,rightDivider] {addSubview(divider)}
        leftDivider.showsRule=false;rightDivider.showsRule=false
        leftDivider.toolTip="Drag to resize the scene navigator. Double-click to reset."
        rightDivider.toolTip="Drag to resize Format. Double-click to reset."
        leftDivider.onMove={ [weak self] dx in guard let self else{return};outlineWidth=max(175,min(335,outlineWidth+dx));needsLayout=true }
        rightDivider.onMove={ [weak self] dx in guard let self else{return};formatWidth=max(223,min(365,formatWidth-dx));needsLayout=true }
        leftDivider.onRestore={ [weak self] in self?.outlineWidth=292;self?.needsLayout=true }
        rightDivider.onRestore={ [weak self] in self?.formatWidth=268;self?.needsLayout=true }
        wordStatus.alignment = .right
        addSubview(stripSurface);stripSurface.radius=12;stripSurface.host.addSubview(elementStrip)
    }
    required init?(coder:NSCoder){nil}
    override func draw(_ dirtyRect:NSRect){
        super.draw(dirtyRect)
        StudioChrome.workspace.setFill();dirtyRect.fill()
    }
    override func layout(){
        super.layout()
        let usable=safeAreaRect
        let leading:CGFloat=navigator.isHidden ? 0 : min(outlineWidth,usable.width*0.25)
        let trailing:CGFloat=inspector.isHidden ? 0 : min(formatWidth,usable.width*0.30)
        leftDivider.isHidden=navigator.isHidden;rightDivider.isHidden=inspector.isHidden
        leftDivider.frame=NSRect(x:leading-12,y:22,width:6,height:max(1,usable.height-44))
        rightDivider.frame=NSRect(x:usable.width-trailing-3,y:0,width:6,height:usable.height)
        let top=usable.height-16
        let visibleHeight=max(1,top-16)
        navigator.frame=NSRect(x:14,y:top-visibleHeight,width:max(0,leading-23),height:visibleHeight)
        leftDivider.frame=NSRect(x:leading-12,y:top-visibleHeight,width:6,height:visibleHeight)
        let contentWidth=max(1,usable.width-leading-trailing)
        let footer:CGFloat=showsStatus ? (writing ? 42 : 32) : 0
        let topMargin:CGFloat=writing ? 24 : 0
        manuscript.frame=NSRect(x:leading,y:footer,width:contentWidth,height:max(1,usable.height-footer-topMargin))
        stripSurface.isHidden = !showsStatus || !writing
        let elementWidth=max(1,min(156,contentWidth-30))
        stripSurface.frame=NSRect(x:leading+(contentWidth-elementWidth)/2,y:6,width:elementWidth,height:30)
        elementStrip.frame=stripSurface.host.bounds.insetBy(dx:5,dy:1)
        sceneStatus.isHidden = !showsStatus || writing || contentWidth < 250
        wordStatus.isHidden = sceneStatus.isHidden || !navigator.isHidden
        sceneStatus.frame=NSRect(x:leading+16,y:13,width:max(0,contentWidth*0.65-16),height:17)
        wordStatus.frame=NSRect(x:leading+contentWidth*0.65,y:13,width:max(0,contentWidth*0.35-16),height:17)
        let inspectorHeight=min(max(1,top-16),(inspector as? PagesInspector)?.preferredPanelHeight ?? 560)
        inspector.frame=NSRect(x:usable.width-trailing+5,y:top-inspectorHeight,width:max(0,trailing-19),height:inspectorHeight)
        rightDivider.frame=NSRect(x:inspector.frame.minX-3,y:inspector.frame.minY,width:6,height:inspectorHeight)
    }
}
final class Studio: NSObject, NSApplicationDelegate, NSWindowDelegate, NSToolbarDelegate, NSMenuItemValidation {
    var window:NSWindow!
    var startWindow:NSWindow?
    var documentURL:URL?
    let opening=Opening()
    let commandPanel=StudioCommandPanel()
    var graphite=true
    var useDocumentPaper=false
    private weak var appearanceButton:NSButton?
    private var appearanceTitle:String {graphite ? "Switch to Light Mode":"Switch to Dark Mode"}
    private var documentPicker:NSSegmentedControl?
    @objc func toggleAppearance(){setDarkMode(!graphite)}
    @objc func pickDocumentSection(_ sender:NSSegmentedControl){mode.selectedSegment=sender.selectedSegment;switchMode()}
    func setDarkMode(_ enabled:Bool){
        graphite=enabled
        window.appearance=NSAppearance(named:graphite ? .darkAqua:.aqua)
        if !testing{UserDefaults.standard.set(!graphite,forKey:"lightEditorSurround")}
        applyManuscriptStyle();syncWorkspaceToolbar()
        window.contentView?.needsDisplay=true
    }
    @objc func toggleDocumentPaper(){
        useDocumentPaper.toggle()
        if !testing{UserDefaults.standard.set(useDocumentPaper,forKey:"previewDocumentPaper")}
        applyManuscriptStyle()
    }
    @objc func showCommands(){
        var commands:[(title:String,detail:String,run:()->Void)]=[
            ("Edit title page","Document",{[weak self] in self?.showCover()}),
            ("Insert picture…","Manuscript",{[weak self] in self?.insertPicture()}),
            ("Add scene","⇧⌘K",{[weak self] in self?.addScene()}),
            ("Focus mode","Workspace",{[weak self] in self?.focus()}),
            ("Preview manuscript paper","Display",{[weak self] in self?.toggleDocumentPaper()}),
            (appearanceTitle,"Appearance",{[weak self] in self?.toggleAppearance()}),
            ("Show scene board","Document",{[weak self] in self?.mode.selectedSegment=1;self?.switchMode()}),
            ("Show screenplay","Document",{[weak self] in self?.mode.selectedSegment=0;self?.switchMode()}),
            ("Document settings…","Manuscript",{[weak self] in self?.showManuscriptSettings()})
        ]
        for (ordinal,row) in sceneIndices.enumerated(){
            commands.append((draft.blocks[row].text,"Scene "+String(ordinal+1),{[weak self] in self?.go(row)}))
        }
        commandPanel.present(in:window,entries:commands)
    }
    let composition = CompositionBar(frame:.zero)
    let inspector = PagesInspector(frame:.zero)
    var inspectorWidth:NSLayoutConstraint!
    var wantsInspector=false, wantsOutline=true
    let stylePopover=NSPopover()
    let customize=NSButton(image:NSImage(systemSymbolName:"slider.horizontal.3",accessibilityDescription:"Manuscript settings")!,target:nil,action:nil)
    var audition:TypeAuditionSession?
    let typeTool=NSButton(title:"Aa",target:nil,action:nil)
    func applyManuscriptStyle(_ preview:ManuscriptStyle?=nil){
        let style=preview ?? draft.style ?? ManuscriptStyle()
        let previewPaper=graphite && !useDocumentPaper ? NSColor(srgbRed:0.069,green:0.077,blue:0.090,alpha:1) : style.paperColor
        editor.applyAppearance(style.fontName,paper:previewPaper,scale:CGFloat(style.textScale),titleFontName:style.titleFontName,dialogueFontName:style.dialogueFontName);coverPage.previewStyle(style)
    }
    @objc func toggleTypeTool(){
        endAudition()
        if mode.selectedSegment != 0{mode.selectedSegment=0;switchMode()}
        editor.typePickingEnabled=typeTool.state == .on
        if editor.typePickingEnabled{window.makeFirstResponder(editor)}
    }
    @objc func chooseCurrentTypeface(){if mode.selectedSegment==0{editor.requestTypeForSelection()}}
    func endAudition(){
        guard let current=audition else{return}
        audition=nil;current.close();applyManuscriptStyle()
    }
    func beginAudition(_ role:String,_ view:NSView,_ rect:NSRect){
        guard let root=window.contentView else{return}
        endAudition();stylePopover.close();editor.typePickingEnabled=false;typeTool.state = .off
        let original=draft.style ?? ManuscriptStyle()
        let currentFace = role=="title" ? (original.titleFontName ?? "Baskerville") : role=="dialogue" ? (original.dialogueFontName ?? original.fontName) : original.fontName
        let row=active,id=draftID
        let originalLocal=draft.blocks.indices.contains(row) ? draft.blocks[row].fontOverride : nil
        let session=TypeAuditionSession(role:role,current:role=="title" ? currentFace : originalLocal ?? currentFace)
        func styled(_ face:String)->ManuscriptStyle {
            var changed=original
            switch role{case "title":changed.titleFontName=face;case "dialogue":changed.dialogueFontName=face;default:changed.fontName=face}
            return changed
        }
        session.controller.onScopeChanged={ [weak self,weak session] all in
            guard let self,let session,self.audition === session else{return}
            self.applyManuscriptStyle()
            session.controller.setStartingFace(all ? currentFace : originalLocal ?? currentFace)
        }
        session.controller.onPreview={ [weak self,weak session] face in
            guard let self,let session,self.audition === session,self.draftID==id else{return}
            if role=="title" {self.applyManuscriptStyle(styled(face))}
            else if session.controller.allParagraphs {
                self.applyManuscriptStyle(styled(face))
                if originalLocal != nil{self.editor.previewParagraphTypeface(row,face:face)}
            }else{self.editor.previewParagraphTypeface(row,face:face)}
        }
        session.controller.onApply={ [weak self,weak session] face in
            guard let self,let session,self.audition === session,self.draftID==id else{return}
            let shared=role=="title" || session.controller.allParagraphs
            self.endAudition()
            if shared {
                if face != currentFace || (role != "title" && originalLocal != nil) {
                    self.changeTypography(styled(face),in:id,row:role=="title" ? nil:row,local:nil)
                }
            }else if face != (originalLocal ?? currentFace){self.changeTypography(self.draft.style,in:id,row:row,local:face)}
        }
        session.cancel={ [weak self,weak session] in if let self,let session,self.audition === session{self.endAudition()} }
        session.controller.onCancel=session.cancel
        audition=session;session.present(above:root,from:view,rect:rect)
    }
    func changeTypography(_ style:ManuscriptStyle?,in id:String,row:Int?=nil,local:String?=nil){
        guard draftID==id else{return}
        let previous=draft.style,previousLocal=row.flatMap{draft.blocks.indices.contains($0) ? draft.blocks[$0].fontOverride : nil}
        window.undoManager?.registerUndo(withTarget:self){$0.changeTypography(previous,in:id,row:row,local:previousLocal)}
        window.undoManager?.setActionName("Change Typeface")
        draft.style=style;applyManuscriptStyle()
        if let row,draft.blocks.indices.contains(row){editor.setParagraphTypeface(row,face:local)}
        scheduleSave()
    }
    func windowWillStartLiveResize(_ notification:Notification){endAudition()}
    @objc func showManuscriptSettings(){
        endAudition()
        if stylePopover.isShown{stylePopover.close();return}
        let panel=DocumentStylePanel();panel.style=draft.style ?? ManuscriptStyle()
        panel.onChange={ [weak self] style in guard let self else{return};if style.paperColor != (self.draft.style ?? ManuscriptStyle()).paperColor {self.useDocumentPaper=true}
            self.draft.style=style;self.applyManuscriptStyle();self.refreshSelection();self.scheduleSave() }
        panel.onInsertPicture={ [weak self] in self?.stylePopover.close();self?.insertPicture() }
        panel.onDuplicate={ [weak self] in self?.stylePopover.close();self?.duplicateDraft() }
        stylePopover.contentViewController=panel;stylePopover.behavior = .transient
        let anchor:NSView=customize.window != nil ? customize:page
        stylePopover.show(relativeTo:anchor.bounds,of:anchor,preferredEdge:.minY)
    }
    @objc func duplicateDraft(){
        var copy=draft;copy.title += " — Copy"
        setDraft(copy)
    }
    @objc func insertPicture(){
        let picker=NSOpenPanel();picker.prompt="Insert Picture";picker.allowedContentTypes=[.image];picker.allowsMultipleSelection=false
        picker.beginSheetModal(for:window){ response in
            guard response == .OK,let url=picker.url else{return}
            do{let data=try Data(contentsOf:url);guard let image=NSImage(data:data),image.isValid else{self.warn("This picture could not be opened.");return}
                self.mode.selectedSegment=0;self.switchMode();self.editor.insertPicture(data)
            }catch{self.warn(error.localizedDescription)}
        }
    }
    @objc func pictureSize(_ sender:NSMenuItem){_ = editor.formatPicture(scale:Double(sender.tag)/100,alignment:nil)}
    @objc func alignPicture(_ sender:NSMenuItem){_ = editor.formatPicture(scale:nil,alignment:sender.representedObject as? String)}
    func validateMenuItem(_ item:NSMenuItem)->Bool{
        if item.action == #selector(toggleAppearance){item.title=appearanceTitle;return window != nil}
        if item.action == #selector(pictureSize(_:)) || item.action == #selector(alignPicture(_:)){
            return window.isKeyWindow && draft.blocks.indices.contains(active) && draft.blocks[active].type=="image"
        }
        return true
    }
    var pendingSave:DispatchWorkItem?
    var dirty=false
    var sceneIndices:[Int]=[]
    var words=0
    var saveError=false
    func scheduleSave(){
        dirty=true;updateTiming();syncToolbarTitle();pendingSave?.cancel()
        let save=DispatchWorkItem{[weak self] in self?.persist()}
        pendingSave=save;DispatchQueue.main.asyncAfter(deadline:.now()+0.35,execute:save)
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply{
        if dirty && !persist(){warn("Your latest changes could not be saved. Use Save a Copy before quitting.");return .terminateCancel}
        return .terminateNow
    }

    @objc func showOpening(){
        endAudition()
        opening.show(draft,id:draftID,store:store,dark:graphite)
        if startWindow == nil {
            let w=NSWindow(contentRect:NSRect(x:0,y:0,width:870,height:556),styleMask:[.titled,.closable,.fullSizeContentView],backing:.buffered,defer:false)
            w.isReleasedWhenClosed=false;w.title="Movie Writer";w.titleVisibility = .hidden;w.titlebarAppearsTransparent=true;w.isMovableByWindowBackground=true
            w.contentViewController=opening;w.contentMinSize=NSSize(width:830,height:510);w.setContentSize(NSSize(width:870,height:556));w.center();startWindow=w
            opening.onResume={ [weak self] in self?.revealEditor() }
            opening.onDraft={ [weak self] url in
                guard let self else{return}
                do{let document=try ScriptFiles.read(url);self.setDraft(document,id:url.deletingPathExtension().lastPathComponent)}catch{self.warn(error.localizedDescription)}
            }
            opening.onNew={ [weak self] in self?.newScript() }
            opening.onOpen={ [weak self] in self?.openScript() }
        }
        startWindow?.makeKeyAndOrderFront(nil)
        if let list=TypeAuditionSession.first(NSTableView.self,in:opening.view){startWindow?.makeFirstResponder(list)}
    }
    func revealEditor(){
        startWindow?.orderOut(nil);window.makeKeyAndOrderFront(nil);window.contentView?.layoutSubtreeIfNeeded()
        editor.jump(active)
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{if !flag{showOpening()};return true}
    @objc func pickElement(_ sender:NSMenuItem){guard types.indices.contains(sender.tag) else{return};editor.changeType(types[sender.tag])}
    @objc func renameDraft(){
        let a=NSAlert();a.messageText="Screenplay title";let f=NSTextField(frame:NSRect(x:0,y:0,width:280,height:25));f.stringValue=draft.title;a.accessoryView=f;a.addButton(withTitle:"Save");a.addButton(withTitle:"Cancel");a.window.initialFirstResponder=f
        a.beginSheetModal(for:window){ response in let name=f.stringValue.trimmingCharacters(in:.whitespacesAndNewlines);if response == .alertFirstButtonReturn && !name.isEmpty{self.draft.title=name;self.refresh();self.persist()};self.editor.jump(self.active) }
    }
    let editor=ScriptEditor(frame:.zero),rail=SceneRail(frame:.zero), desk=NSView(),sidebar=NSView(),split=NSSplitView(),format=NSPopUpButton(), zoomer=NSPopUpButton()
    let coverPage=TitleSheet(frame:.zero)
    let proof=PDFView()
    var pageMap:FadePageMap?
    private func refreshPageMap(){
        pageMap=FadePageMap.load(draft)
        editor.importedFormat=draft.fadeFormat ?? (pageMap == nil ? nil:FadeFormat.standard)
    }
    private func showProofPage(_ index:Int,nearBottom:Bool=false){
        guard let target=proof.document?.page(at:index) else{return}
        let box=target.bounds(for:.mediaBox)
        let dest=PDFDestination(page:target,at:NSPoint(x:box.minX,y:nearBottom ? 232:box.maxY))
        proof.go(to:dest)
        if let map=pageMap,map.pages.indices.contains(index-1){
            let rows=map.pages[index-1].compactMap{$0.block}
            if let row=nearBottom ? rows.last:rows.first {active=row;refreshSelection()}
        }
        window.makeFirstResponder(proof)
    }
    func presentPageBreak(){
        mode.selectedSegment=3;switchMode()
        guard let map=pageMap,let split=map.pages.firstIndex(where:{$0.contains{$0.cue=="(MORE)"}}) else{return}
        showProofPage(split+1,nearBottom:true)
    }
    let mode=NSSegmentedControl(labels:["Write","Scenes","Title Page","Pages"],trackingMode:.selectOne,target:nil,action:nil)
    var board=NSScrollView(), page=NSView(), active=0, focused=false
    var draft=Script(title:"Untitled",author:"",blocks:[Block(type:"scene",text:"INT. NEW LOCATION - DAY")]),draftID=UUID().uuidString
    let fm=FileManager.default
    var testing:Bool {CommandLine.arguments.contains("--preview")}
    var store:URL { fm.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("Movie Writer/Drafts",isDirectory:true) }
    private var pendingFinderFile:String?
    private var readyForFiles=false
    func applicationDidFinishLaunching(_ notification:Notification){
        for name in ["InstrumentSerif-Italic","MartianMono-Wide-Medium"]{
            if let url=Bundle.main.url(forResource:name,withExtension:"ttf"){CTFontManagerRegisterFontsForURL(url as CFURL,.process,nil)}
        }
        if let url=Bundle.main.url(forResource:"Movie Writer",withExtension:"icns"),let icon=NSImage(contentsOf:url){
            NSApp.applicationIconImage=icon
        }
        NSApp.setActivationPolicy(.regular);NSApp.appearance=NSAppearance(named:.aqua)
        if let sample=Bundle.main.url(forResource:"Opening",withExtension:"moviewriter"),let s=try? ScriptFiles.read(sample){draft=s}
        if !testing,let id=UserDefaults.standard.string(forKey:"lastDraft"),let s=try? ScriptFiles.read(store.appendingPathComponent(id+".moviewriter")){draft=s;draftID=id}
        makeMenu()
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1392,height:844),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        useDocumentPaper = !testing && UserDefaults.standard.bool(forKey:"previewDocumentPaper")
        graphite = !CommandLine.arguments.contains("--open-in-light") && (testing || !UserDefaults.standard.bool(forKey:"lightEditorSurround"))
        window.appearance=NSAppearance(named:graphite ? .darkAqua:.aqua)
        window.titleVisibility = .hidden;window.minSize=NSSize(width:760,height:520);window.title=draft.title;window.toolbarStyle = .unified;window.titlebarAppearsTransparent=true;window.backgroundColor=NSColor.windowBackgroundColor;window.titlebarSeparatorStyle = .line;window.delegate=self
        installCompositionBar();mode.selectedSegment=0;mode.target=self;mode.action=#selector(switchMode)
        let bar=NSToolbar(identifier:"MovieWriterPageToolbar");bar.allowsUserCustomization=true;bar.autosavesConfiguration=true;bar.delegate=self;bar.displayMode = .iconOnly;window.toolbar=bar
        let root=EditorWorkspace(navigator:sidebar,manuscript:desk,inspector:inspector);window.contentView=root
        root.elementStrip.onSelect={ [weak self] kind in self?.editor.changeType(kind) }
        pin(rail,in:sidebar)
        sidebar.isHidden=false;inspector.isHidden = !wantsInspector
        inspector.onElement={ [weak self] in self?.editor.changeType($0) }
        inspector.onTypeface={ [weak self] in self?.chooseCurrentTypeface() }
        inspector.onInsertPicture={ [weak self] in self?.insertPicture() }
        inspector.onPictureScale={ [weak self] in _=self?.editor.formatPicture(scale:$0,alignment:nil) }
        inspector.onPictureAlign={ [weak self] in _=self?.editor.formatPicture(scale:nil,alignment:$0) }
        inspector.onDocument={ [weak self] in self?.showManuscriptSettings() }
        pin(page,in:desk)
        pin(editor,in:page);pin(proof,in:page);proof.isHidden=true
        proof.displayMode = .singlePageContinuous;proof.displayDirection = .vertical;proof.displaysPageBreaks=true;proof.backgroundColor=StudioChrome.workspace
        pin(board,in:page);pin(coverPage,in:page);coverPage.isHidden=true;
        coverPage.onChange={ [weak self] title,author,cover in guard let self else{return};self.draft.title=title;self.draft.author=author;self.draft.cover=cover;self.refresh();self.scheduleSave() };board.hasVerticalScroller=true;board.isHidden=true
        editor.onTypeRequest={ [weak self] in self?.beginAudition($0,$1,$2) };rail.onSelect={ [weak self] i in self?.showScene(i) };rail.onAdd={ [weak self] in self?.addScene() }
        editor.onChange={ [weak self] b in guard let self else{return};if self.pageMap != nil && self.draft.fadeFormat==nil {self.draft.fadeFormat = .standard};self.pageMap=nil;self.editor.markPageStarts(nil);self.draft.blocks=b;self.refresh();self.scheduleSave() }
        editor.onActive={ [weak self] i in self?.active=i;self?.refreshSelection() }
        refreshPageMap();editor.load(draft.blocks);editor.markPageStarts(pageMap);applyManuscriptStyle();refresh();syncWorkspaceToolbar();window.setFrame(NSRect(x:0,y:0,width:min(1392,NSScreen.main?.visibleFrame.width ?? 1392),height:min(844,NSScreen.main?.visibleFrame.height ?? 844)),display:false);window.center();root.layoutSubtreeIfNeeded();if CommandLine.arguments.contains("--manuscript"){revealEditor()}else{showOpening()};NSApp.activate(ignoringOtherApps:true)
        if testing {DispatchQueue.main.asyncAfter(deadline:.now()+1){self.preview()}}
        else if let i=CommandLine.arguments.firstIndex(of:"--audition-script"),CommandLine.arguments.indices.contains(i+1){
            do{try openFile(URL(fileURLWithPath:CommandLine.arguments[i+1]));if CommandLine.arguments.contains("--page-break"){presentPageBreak()}else if CommandLine.arguments.contains("--title-page"){showCover()}else if CommandLine.arguments.contains("--scene-start"){showOpeningScene()}else if let row=draft.blocks.firstIndex(where:{$0.type=="dialogue"}){go(row)}}
            catch{warn(error.localizedDescription)}
        }
        if !testing && CommandLine.arguments.contains("--document-picker"){
            if startWindow?.isVisible != true {showOpening()}
            if let i=CommandLine.arguments.firstIndex(of:"--capture-picker"),CommandLine.arguments.indices.contains(i+1),#available(macOS 14.4,*){
                captureOwnWindow(startWindow!,to:URL(fileURLWithPath:CommandLine.arguments[i+1])){}
            }
        }
        readyForFiles=true
        if let path=pendingFinderFile{pendingFinderFile=nil;application(NSApp,openFiles:[path])}

    }
    func installCompositionBar(){
        func action(_ icon:String,_ label:String,_ command:Selector){let b=NSButton(image:NSImage(systemSymbolName:icon,accessibilityDescription:label)!,target:self,action:command);b.isBordered=false;b.toolTip=label;b.widthAnchor.constraint(equalToConstant:25).isActive=true;composition.row.addArrangedSubview(b)}
        action("arrow.uturn.backward","Undo",#selector(undoEdit));action("arrow.uturn.forward","Redo",#selector(redoEdit));composition.separator()
        format.isBordered=false;format.addItems(withTitles:labels+["Picture"]);format.lastItem?.isHidden=true;format.font = .systemFont(ofSize:12,weight:.medium);format.target=self;format.action=#selector(typeChange);format.toolTip="Screenplay element";composition.row.addArrangedSubview(format);composition.separator()
        zoomer.isBordered=false;zoomer.addItems(withTitles:["85%","100%","115%","130%"]);zoomer.selectItem(at:1);zoomer.font = .monospacedDigitSystemFont(ofSize:12,weight:.regular);zoomer.target=self;zoomer.action=#selector(zoomChange);zoomer.toolTip="Manuscript zoom";composition.row.addArrangedSubview(zoomer)
    }
    @objc func undoEdit(){window.undoManager?.undo()}
    @objc func redoEdit(){window.undoManager?.redo()}
    func pin(_ child:NSView,in container:NSView){container.addSubview(child);child.translatesAutoresizingMaskIntoConstraints=false;NSLayoutConstraint.activate([child.topAnchor.constraint(equalTo:container.topAnchor),child.bottomAnchor.constraint(equalTo:container.bottomAnchor),child.leftAnchor.constraint(equalTo:container.leftAnchor),child.rightAnchor.constraint(equalTo:container.rightAnchor)])}
    private let paginationQueue=DispatchQueue(label:"MovieWriter.pagination",qos:.userInitiated)
    private var queuedPagination:DispatchWorkItem?
    private var paginationRevision=0
    func updateTiming(){
        queuedPagination?.cancel()
        paginationRevision+=1
        let revision=paginationRevision,snapshot=draft
        let pending=DispatchWorkItem{[weak self] in
            let pages=ScreenplayPrint.bodyPageCount(snapshot)
            let populated=snapshot.blocks.contains{$0.text.rangeOfCharacter(from:.whitespacesAndNewlines.inverted) != nil}
            DispatchQueue.main.async{[weak self] in
                guard let self,self.paginationRevision==revision else{return}
                self.rail.showTiming(pages:pages,hasContent:populated)
            }
        }
        queuedPagination=pending
        paginationQueue.asyncAfter(deadline:.now()+0.18,execute:pending)
    }
    func refresh(){
        updateTiming()
        window.title=draft.title;syncToolbarTitle()
        if editor.documentTitle != draft.title{editor.documentTitle=draft.title}
        sceneIndices=draft.blocks.indices.filter{draft.blocks[$0].belongsInSceneOutline}
        words=draft.blocks.lazy.filter{$0.type != "image"}.reduce(0){$0+$1.text.split(whereSeparator:{$0.isWhitespace}).count}
        rail.update(draft,active:active)
        refreshSelection()
    }
    func refreshSelection(){
        let position=sceneIndices.lastIndex(where:{$0<=active})
        rail.highlight(active)
        window.subtitle = saveError ? "Autosave failed · Save a copy" : ""
        if let workspace=window.contentView as? EditorWorkspace {
            workspace.sceneStatus.stringValue=position.map{"Scene "+String($0+1)+" of "+String(sceneIndices.count)} ?? ""
            workspace.wordStatus.stringValue=words.formatted()+" words"
        }
        if draft.blocks.indices.contains(active){
            let kind=draft.blocks[active].type
            (window.contentView as? EditorWorkspace)?.elementStrip.select(kind)
            let style=draft.style ?? ManuscriptStyle()
            inspector.refresh(kind:kind,face:draft.blocks[active].fontOverride ?? (kind=="dialogue" ? style.dialogueFontName : nil) ?? style.fontName)
            format.lastItem?.isHidden = kind != "image";format.selectItem(at:types.firstIndex(of:kind) ?? labels.count)
            format.isEnabled=kind != "image" && mode.selectedSegment==0
        }
    }
    @discardableResult func persist()->Bool {defer{syncToolbarTitle()};pendingSave?.cancel();pendingSave=nil;if testing{dirty=false;return true};do{try fm.createDirectory(at:store,withIntermediateDirectories:true);try ScriptFiles.write(draft,to:store.appendingPathComponent(draftID+".moviewriter"));UserDefaults.standard.set(draftID,forKey:"lastDraft");dirty=false;if saveError{saveError=false;refreshSelection()};return true}catch{saveError=true;refreshSelection();return false}}
    func setDraft(_ s:Script,id:String=UUID().uuidString){endAudition();typeTool.state = .off;editor.typePickingEnabled=false;guard persist() else{warn("Save your current draft before switching.");return};window.undoManager?.removeAllActions(withTarget:self);documentURL=nil;window.representedURL=nil;draft=s;draftID=id;active=0;refreshPageMap();editor.load(s.blocks);editor.markPageStarts(pageMap);applyManuscriptStyle();go(0);refresh();persist();revealEditor()}
    func showScene(_ index:Int){
        if mode.selectedSegment==3,let map=pageMap {
            showProofPage(map.page(for:index));active=index;refreshSelection();return
        }
        mode.selectedSegment=0
        switchMode()
        window.contentView?.layoutSubtreeIfNeeded()
        editor.revealScene(index)
    }
    func showOpeningScene(){
        showScene(sceneIndices.first ?? 0)
    }
    func go(_ i:Int){mode.selectedSegment=0;switchMode();editor.jump(i)}
    @objc func addScene(){var b=draft.blocks;b.append(Block(type:"scene",text:""));draft.blocks=b;editor.load(b);go(b.count-1);refresh();persist()}
    @objc func newScript(){setDraft(Script(title:"Untitled Screenplay",author:"",blocks:[Block(type:"scene",text:"")]))}
    @objc func openScript(){
        let panel=NSOpenPanel();panel.prompt="Open Script";panel.allowedContentTypes=["moviewriter","scenehouse","fadein","osf","fdx","fountain","txt","bak","template"].compactMap{UTType(filenameExtension:$0)}
        panel.beginSheetModal(for:startWindow?.isVisible == true ? startWindow! : window){ response in
            guard response == .OK,let u=panel.url else{return}
            do{try self.openFile(u)}catch{self.warn(error.localizedDescription)}
        }
    }
    func openFile(_ u:URL)throws{
        let script=try ScriptFiles.read(u);let nextID=UUID().uuidString;setDraft(script,id:nextID)
        if draftID==nextID, ScriptFiles.isFadeIn(u), script.cover?.importedLines?.contains(where:{!$0.text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty})==true{showCover()}
        if draftID==nextID && ["moviewriter","scenehouse"].contains(u.pathExtension.lowercased()){
            documentURL=u;window.representedURL=u
        }
    }
    @objc func saveDocument(){
        endAudition()
        var url=documentURL
        if url==nil{
            let panel=NSSavePanel();panel.allowedContentTypes=[UTType(filenameExtension:"moviewriter") ?? .data];panel.nameFieldStringValue=draft.title+".moviewriter"
            guard panel.runModal() == .OK else{return};url=panel.url
        }
        guard let url else{return}
        do{try ScriptFiles.write(draft,to:url);documentURL=url;window.representedURL=url;persist()}catch{warn(error.localizedDescription)}
    }
    @objc func library(){let urls=(try? fm.contentsOfDirectory(at:store,includingPropertiesForKeys:nil)) ?? [];let drafts=urls.compactMap{u -> (URL,Script)? in guard let s=try? ScriptFiles.read(u) else{return nil};return(u,s)}.sorted{$0.1.title<$1.1.title};guard !drafts.isEmpty else{return};let a=NSAlert();a.messageText="Open a local draft";let pop=NSPopUpButton(frame:NSRect(x:0,y:0,width:300,height:26));for (_,s) in drafts{pop.menu?.addItem(withTitle:s.title,action:nil,keyEquivalent:"")};pop.selectItem(at:0);a.accessoryView=pop;a.addButton(withTitle:"Open");a.addButton(withTitle:"Cancel");if a.runModal() == .alertFirstButtonReturn{let (u,s)=drafts[pop.indexOfSelectedItem];setDraft(s,id:u.deletingPathExtension().lastPathComponent)}}
    @objc func saveCopy(_ sender:Any?){let ext=(sender as? NSMenuItem)?.representedObject as? String ?? "moviewriter";let p=NSSavePanel();p.allowedContentTypes=[UTType(filenameExtension:ext) ?? .data];p.nameFieldStringValue=draft.title+"."+ext;if p.runModal() == .OK,let u=p.url{do{if ext=="pdf"{try ScreenplayPrint.pdf(draft,to:u)}else{try ScriptFiles.write(draft,to:u)}}catch{warn(error.localizedDescription)}}}
    func warn(_ msg:String){let a=NSAlert();a.messageText=msg;a.runModal()}
    @objc func typeChange(){let i=format.indexOfSelectedItem;if types.indices.contains(i){editor.changeType(types[i])}}
    @objc func zoomChange(){editor.zoom([0.85,1,1.15,1.3][zoomer.indexOfSelectedItem])}
    func updatePanels(){
        sidebar.isHidden=focused || !wantsOutline
        inspector.isHidden=focused || !wantsInspector || mode.selectedSegment != 0
        (window.contentView as? EditorWorkspace)?.showsStatus = !focused
        (window.contentView as? EditorWorkspace)?.writing = mode.selectedSegment==0
        window.contentView?.needsLayout=true
        window.contentView?.layoutSubtreeIfNeeded();syncWorkspaceToolbar()
    }
    @objc func toggleOutline(){wantsOutline.toggle();updatePanels()}
    @objc func toggleInspector(){if mode.selectedSegment != 0{mode.selectedSegment=0;wantsInspector=true;switchMode()}else{wantsInspector.toggle();updatePanels()}}
    @objc func focus(){focused.toggle();composition.isHidden=focused || mode.selectedSegment != 0;updatePanels()}
    @objc func switchMode(){
        endAudition()
        let writing=mode.selectedSegment==0,scenes=mode.selectedSegment==1
        composition.isHidden = !writing || focused;editor.isHidden = !writing
        let proofing=mode.selectedSegment==3
        board.isHidden = !scenes;coverPage.isHidden=mode.selectedSegment != 2;proof.isHidden = !proofing
        if proofing{refreshPageMap()}
        if proofing,let data=try? ScreenplayPrint.makePDF(draft){
            proof.document=PDFDocument(data:data);proof.scaleFactor=min(1.23,max(0.5,(desk.bounds.width-40)/612))
            showProofPage(pageMap?.page(for:active) ?? 1)
        }
        format.isEnabled=writing;zoomer.isEnabled=writing;typeTool.isEnabled=writing
        updatePanels();if scenes{renderBoard()}else if mode.selectedSegment==2{coverPage.load(draft)}
    }
    @objc func showCover(){revealEditor();mode.selectedSegment=2;switchMode()}
    @objc func printDraft(){endAudition();ScreenplayPrint.printScript(draft)}
    private final class BoardRow:NSButton {
        let number=label("",15),heading=label("",20),excerpt=label("",13)
        let line=NSBox()
        override init(frame:NSRect){
            super.init(frame:frame)
            isBordered=false;title="";focusRingType = .exterior
            number.font = .monospacedDigitSystemFont(ofSize:14,weight:.medium)
            number.textColor = .secondaryLabelColor
            heading.font=NSFont(name:"Baskerville",size:23) ?? .systemFont(ofSize:20)
            excerpt.textColor = .secondaryLabelColor
            line.boxType = .separator
            [number,heading,excerpt,line].forEach(addSubview)
        }
        required init?(coder:NSCoder){nil}
        override func layout(){
            super.layout()
            number.frame=NSRect(x:8,y:44,width:48,height:20)
            heading.frame=NSRect(x:62,y:38,width:max(1,bounds.width-70),height:32)
            excerpt.frame=NSRect(x:62,y:14,width:max(1,bounds.width-70),height:20)
            line.frame=NSRect(x:0,y:0,width:bounds.width,height:1)
        }
        override func hitTest(_ point:NSPoint)->NSView?{super.hitTest(point)==nil ? nil:self}
        override func draw(_ dirtyRect:NSRect){
            if isHighlighted{NSColor.selectedContentBackgroundColor.withAlphaComponent(0.13).setFill();bounds.fill()}
        }
    }
    func renderBoard(){
        let scenes=draft.blocks.enumerated().filter{$0.element.belongsInSceneOutline}
        let width=max(320,board.contentSize.width), rowHeight:CGFloat=82
        let height=max(board.contentSize.height,150+CGFloat(scenes.count)*rowHeight+40)
        let host=NSView(frame:NSRect(x:0,y:0,width:width,height:height))
        host.autoresizingMask = [.width];host.wantsLayer=true
        host.appearance=NSAppearance(named:.aqua);host.layer?.backgroundColor=NSColor(srgbRed:0.973,green:0.971,blue:0.959,alpha:1).cgColor
        let inset=min(70,width*0.075)
        let title=label("Scene board",40)
        title.font=NSFont(name:"Baskerville",size:44) ?? .systemFont(ofSize:40)
        title.frame=NSRect(x:inset,y:height-94,width:width-2*inset,height:59)
        host.addSubview(title)
        let count=label(String(scenes.count)+(scenes.count==1 ? " scene" : " scenes"),13)
        count.textColor = .secondaryLabelColor
        count.frame=NSRect(x:inset+2,y:height-111,width:170,height:20)
        host.addSubview(count)
        for (i,scene) in scenes.enumerated(){
            let row=BoardRow(frame:NSRect(x:inset,y:height-134-CGFloat(i+1)*rowHeight,width:width-2*inset,height:rowHeight))
            let end=i+1<scenes.count ? scenes[i+1].offset : draft.blocks.count
            row.heading.stringValue=scene.element.text.isEmpty ? "Untitled scene" : scene.element.text
            row.number.stringValue=String(format:"%02d",i+1)
            row.excerpt.stringValue=draft.blocks[(scene.offset+1)..<end].first(where:{$0.type != "image" && !$0.text.isEmpty})?.text ?? ""
            row.target=self;row.action=#selector(boardJump(_:));row.tag=scene.offset
            row.autoresizingMask = [.width];row.setAccessibilityLabel("Open scene "+String(i+1)+", "+row.heading.stringValue)
            host.addSubview(row)
        }
        board.documentView=host
        host.scroll(NSPoint(x:0,y:max(0,height-board.contentSize.height)))
    }
    @objc func boardJump(_ s:NSButton){go(s.tag)}
    private let toolbarOrder = ["sections","identity","commands", "view", "zoom", "scene", "picture", "cover", "share", "focus", "format","appearance"]
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        (["wordmark","documentLocation","writingActions","more","editorTools","navigationTools","insertionTools","workspaceTools"] + toolbarOrder).map { NSToolbarItem.Identifier($0) } + [.space, .flexibleSpace]
    }
    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        [.init("wordmark"),.flexibleSpace,.init("documentLocation"),.flexibleSpace,.init("writingActions"),.space,.init("appearance"),.init("more")]
    }
    private let draftSaveState=NSTextField(labelWithString:"")
    private let titlebarScript=NSTextField(labelWithString:"")
    private weak var locationButton:NSButton?
    private weak var sectionLabel:NSTextField?
    func syncToolbarTitle(){
        locationButton?.title=draft.title
        locationButton?.toolTip=draft.title+" · "+(saveError ? "Save failed":dirty ? "Editing":"Saved locally")
        let sections=["Screenplay","Scene Board","Title Page","Page Proof"]
        let section=sections.indices.contains(mode.selectedSegment) ? sections[mode.selectedSegment]:"Screenplay"
        sectionLabel?.stringValue=saveError ? section+" · Save failed":dirty ? section+" · Editing":section
        sectionLabel?.textColor=saveError ? .systemRed:.secondaryLabelColor
        titlebarScript.stringValue=draft.title;titlebarScript.toolTip=draft.title
        draftSaveState.stringValue=saveError ? "SAVE FAILED" : dirty ? "EDITING" : "DRAFT SAVED"
        draftSaveState.textColor=saveError ? .systemRed : .secondaryLabelColor
        draftSaveState.toolTip="Movie Writer saves a working copy of your draft locally."
    }
    private var toolbarButtons:[String:NSButton] = [:]
    func syncWorkspaceToolbar(){
        syncToolbarTitle()
        for (key,enabled) in [("focus",focused),("format",!inspector.isHidden),("cover",mode.selectedSegment==2)] {
            toolbarButtons[key]?.contentTintColor = enabled ? StudioChrome.accent : NSColor.labelColor
            toolbarButtons[key]?.layer?.backgroundColor = (enabled ? StudioChrome.accent.withAlphaComponent(0.15) : .clear).cgColor
            toolbarButtons[key]?.setAccessibilityValue(enabled ? "Selected" : "")
        }
        appearanceButton?.image=NSImage(systemSymbolName:graphite ? "sun.max":"moon",accessibilityDescription:appearanceTitle)
        appearanceButton?.toolTip=appearanceTitle
        appearanceButton?.setAccessibilityLabel(appearanceTitle)
        documentPicker?.selectedSegment=mode.selectedSegment
        toolbarButtons["zoom"]?.title=zoomer.titleOfSelectedItem ?? "100%"
    }
    @objc func toolbarPopup(_ sender:NSButton){
        for entry in sender.menu?.items ?? [] {
            switch entry.action {
            case #selector(toolbarMode(_:)): entry.state = entry.tag == mode.selectedSegment ? .on : .off
            case #selector(toggleDocumentPaper): entry.state = useDocumentPaper ? .on : .off
            case #selector(showCover): entry.state = mode.selectedSegment == 2 ? .on : .off
            case #selector(toggleOutline): entry.state = sidebar.isHidden ? .off : .on
            case #selector(focus): entry.state = focused ? .on : .off
            default: break
            }
        }
        sender.menu?.popUp(positioning:nil,at:NSPoint(x:0,y:sender.bounds.minY-4),in:sender)
    }
    private func documentToolbarGroup(_ toolbar:NSToolbar,_ id:NSToolbarItem.Identifier,_ keys:[String],_ name:String)->NSToolbarItem{
        let group=NSToolbarItem(itemIdentifier:id)
        group.label=name;group.paletteLabel=name
        let row=NSStackView()
        row.orientation = .horizontal;row.spacing=3
        let overflow=NSMenu()
        for key in keys {
            guard let command=self.toolbar(toolbar,itemForItemIdentifier:.init(key),willBeInsertedIntoToolbar:false) else{continue}
            if let picker=command.view as? NSSegmentedControl {
                row.addArrangedSubview(picker)
                picker.widthAnchor.constraint(equalToConstant:picker.fittingSize.width+4).isActive=true
                if let menu=command.menuFormRepresentation?.copy() as? NSMenuItem{overflow.addItem(menu)}
                continue
            }
            let button=NSButton(title:command.label,target:command.target as AnyObject?,action:command.action)
            button.wantsLayer=true
            button.layer?.cornerRadius=5
            button.layer?.cornerCurve = .continuous
            button.image=command.image?.withSymbolConfiguration(.init(pointSize:14,weight:.medium))
            button.imagePosition = .imageOnly;button.imageScaling = .scaleProportionallyDown
            button.bezelStyle = .inline;button.isBordered=false;button.font = .systemFont(ofSize:12,weight:.medium)
            button.toolTip=command.label;button.setAccessibilityLabel(command.label)
            let option=overflow.addItem(withTitle:command.label,action:command.action,keyEquivalent:"");option.target=command.target
            if let popup=command as? NSMenuToolbarItem {
                button.menu=popup.menu;button.target=self;button.action=#selector(toolbarPopup(_:));option.submenu=popup.menu.copy() as? NSMenu
            }
            if key=="zoom" {button.imagePosition = .noImage;button.title=zoomer.titleOfSelectedItem ?? "100%";button.font = .monospacedDigitSystemFont(ofSize:11,weight:.medium)}
            if ["focus","format"].contains(key){button.imagePosition = .imageLeading}
            if key=="commands" {
                button.imagePosition = .noImage;button.title="Commands   ⌘K"
                button.isBordered=false;button.controlSize = .small
            }
            row.addArrangedSubview(button)
            button.widthAnchor.constraint(equalToConstant:key=="commands" ? 112 : key=="zoom" ? 52 : ["focus","format"].contains(key) ? 68 : 33).isActive=true
            button.heightAnchor.constraint(equalToConstant:30).isActive=true
            toolbarButtons[key]=button
        }
        let surface=StudioGlassSurface(frame:NSRect(x:0,y:0,width:row.fittingSize.width+14,height:34))
        surface.radius=17
        let host=surface.host
        host.addSubview(row);row.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([row.centerYAnchor.constraint(equalTo:host.centerYAnchor),row.centerXAnchor.constraint(equalTo:host.centerXAnchor),surface.widthAnchor.constraint(equalToConstant:surface.frame.width),surface.heightAnchor.constraint(equalToConstant:34)])
        group.view=surface
        let menuItem=NSMenuItem(title:name,action:nil,keyEquivalent:"");menuItem.submenu=overflow;group.menuFormRepresentation=menuItem
        return group
    }
    @objc func toolbarMode(_ sender: NSMenuItem) {
        mode.selectedSegment = sender.tag
        switchMode()
    }
    @objc func toolbarZoom(_ sender: NSMenuItem) {
        zoomer.selectItem(at: sender.tag)
        zoomChange();syncWorkspaceToolbar()
        sender.menu?.items.forEach { $0.state = $0 === sender ? .on : .off }
    }
    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier id: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        switch id.rawValue{
        case "appearance":
            let item=NSToolbarItem(itemIdentifier:id)
            let button=NSButton(image:NSImage(systemSymbolName:graphite ? "sun.max":"moon",accessibilityDescription:appearanceTitle)!,target:self,action:#selector(toggleAppearance))
            button.isBordered=false;button.toolTip=appearanceTitle;button.setAccessibilityLabel(appearanceTitle)
            item.label="Appearance";item.view=button;appearanceButton=button
            let menuItem=NSMenuItem(title:appearanceTitle,action:#selector(toggleAppearance),keyEquivalent:"")
            menuItem.target=self;item.menuFormRepresentation=menuItem
            return item
        case "sections":
            let titles=["Script","Scene Board","Title Page","Page Proof"]
            let picker=NSSegmentedControl(labels:titles,trackingMode:.selectOne,target:self,action:#selector(pickDocumentSection(_:)))
            picker.controlSize = .small;picker.segmentStyle = .rounded
            picker.selectedSegment=mode.selectedSegment
            picker.setAccessibilityLabel("Document view")
            let item=NSToolbarItem(itemIdentifier:id);item.view=picker;item.label="Document view";item.paletteLabel=item.label
            let menu=NSMenu()
            for (index,title) in titles.enumerated(){self.item(menu,title,#selector(toolbarMode(_:)),"").tag=index}
            let overflow=NSMenuItem(title:item.label,action:nil,keyEquivalent:"");overflow.submenu=menu;item.menuFormRepresentation=overflow
            documentPicker=picker
            return item
        case "wordmark":
            let mark=NSTextField(labelWithString:"")
            let wordmark=NSMutableAttributedString(string:"MOVIE  ",attributes:[.font:NSFont.monospacedSystemFont(ofSize:10,weight:.medium),.kern:1.8,.foregroundColor:NSColor.secondaryLabelColor])
            wordmark.append(NSAttributedString(string:"Writer",attributes:[.font:NSFont(name:"InstrumentSerif-Italic",size:27) ?? NSFont(name:"Baskerville-Italic",size:26) ?? NSFont.systemFont(ofSize:24),.foregroundColor:NSColor.labelColor]))
            mark.attributedStringValue=wordmark
            let item=NSToolbarItem(itemIdentifier:id);item.label="Movie Writer";item.view=mark
            return item
        case "documentLocation":
            let button=NSButton(title:draft.title,target:self,action:#selector(toolbarPopup(_:)))
            button.isBordered=false;button.font = .systemFont(ofSize:13,weight:.semibold)
            button.image=NSImage(systemSymbolName:"chevron.down",accessibilityDescription:nil)?.withSymbolConfiguration(.init(pointSize:8,weight:.medium))
            button.imagePosition = .imageTrailing
            let menu=NSMenu()
            for (index,name) in ["Screenplay","Scene Board","Title Page","Page Proof"].enumerated(){self.item(menu,name,#selector(toolbarMode(_:)),"").tag=index}
            button.menu=menu;button.setAccessibilityLabel("Document view")
            let subtitle=NSTextField(labelWithString:"Screenplay");subtitle.font = .systemFont(ofSize:10)
            let stack=NSStackView(views:[button,subtitle]);stack.orientation = .vertical;stack.alignment = .centerX;stack.spacing=0
            button.widthAnchor.constraint(lessThanOrEqualToConstant:230).isActive=true
            button.cell?.lineBreakMode = .byTruncatingTail
            locationButton=button;sectionLabel=subtitle;syncToolbarTitle()
            let item=NSToolbarItem(itemIdentifier:id);item.label="Document view";item.view=stack
            let overflow=NSMenuItem(title:"Document view",action:nil,keyEquivalent:"");overflow.submenu=menu.copy() as? NSMenu;item.menuFormRepresentation=overflow
            return item
        case "writingActions":return documentToolbarGroup(toolbar,id,["focus","format"],"Writing tools")
        case "more":
            let item=NSMenuToolbarItem(itemIdentifier:id);item.label="More";item.toolTip="More commands"
            item.image=NSImage(systemSymbolName:"ellipsis.circle",accessibilityDescription:"More")
            let menu=NSMenu()
            self.item(menu,"Commands…",#selector(showCommands),"k")
            menu.addItem(.separator())
            self.item(menu,"Document Settings…",#selector(showManuscriptSettings),"")
            item.menu=menu;return item
        case "identity":
            let item=NSToolbarItem(itemIdentifier:id)
            item.label="Document";item.paletteLabel="Movie Writer and document title"
            let movie=NSTextField(labelWithString:"")
            movie.attributedStringValue=NSAttributedString(string:"MOVIE",attributes:[.font:NSFont.monospacedSystemFont(ofSize:10,weight:.medium),.kern:2,.foregroundColor:NSColor.secondaryLabelColor])
            let writer=NSTextField(labelWithString:"Writer")
            writer.font=NSFont(name:"InstrumentSerif-Italic",size:25) ?? NSFont(name:"Baskerville-Italic",size:24) ?? .systemFont(ofSize:22)
            let divider=NSBox();divider.boxType = .separator
            divider.widthAnchor.constraint(equalToConstant:1).isActive=true;divider.heightAnchor.constraint(equalToConstant:18).isActive=true
            titlebarScript.font = .systemFont(ofSize:12,weight:.medium)
            titlebarScript.lineBreakMode = .byTruncatingTail;titlebarScript.maximumNumberOfLines=1
            draftSaveState.font = .monospacedSystemFont(ofSize:9,weight:.medium)
            syncToolbarTitle()
            let host=NSView(frame:NSRect(x:0,y:0,width:430,height:36))
            movie.frame=NSRect(x:4,y:9,width:48,height:17)
            writer.frame=NSRect(x:53,y:3,width:65,height:30)
            divider.translatesAutoresizingMaskIntoConstraints=false
            titlebarScript.frame=NSRect(x:128,y:8,width:205,height:20)
            draftSaveState.frame=NSRect(x:338,y:10,width:86,height:15)
            for part in [movie,writer,divider,titlebarScript,draftSaveState]{host.addSubview(part)}
            NSLayoutConstraint.activate([divider.leadingAnchor.constraint(equalTo:host.leadingAnchor,constant:115),divider.centerYAnchor.constraint(equalTo:host.centerYAnchor),host.widthAnchor.constraint(equalToConstant:430),host.heightAnchor.constraint(equalToConstant:36)])
            item.view=host
            return item
        case "editorTools":return documentToolbarGroup(toolbar,id,["sections","focus","format","commands"],"Writing controls")
        case "navigationTools":return documentToolbarGroup(toolbar,id,["view","zoom"],"Navigation")
        case "insertionTools":return documentToolbarGroup(toolbar,id,["scene","picture","cover"],"Screenplay")
        case "workspaceTools":return documentToolbarGroup(toolbar,id,["focus","format","commands"],"Workspace")
        default:break
        }
        let title: String, symbol: String, control: NSToolbarItem
        switch id.rawValue {
        case "view", "zoom", "share":
            let popup = NSMenuToolbarItem(itemIdentifier: id)
            let menu = NSMenu()
            control = popup
            if id.rawValue == "view" {
                title = "View"
                symbol = "rectangle.split.2x1"
                item(menu, "Screenplay", #selector(toolbarMode(_:)), "").tag = 0
                item(menu, "Scene Board", #selector(toolbarMode(_:)), "").tag = 1
                item(menu, "Title Page", #selector(showCover), "")
                menu.addItem(.separator())
                item(menu, "Preview Manuscript Paper", #selector(toggleDocumentPaper), "")
                item(menu, "Toggle Scene Navigator", #selector(toggleOutline), "")
                item(menu, "Focus Mode", #selector(focus), "")
            } else if id.rawValue == "zoom" {
                title = "Zoom"
                symbol = "magnifyingglass"
                for (index, level) in ["85%", "100%", "115%", "130%"].enumerated() {
                    let choice = item(menu, level, #selector(toolbarZoom(_:)), "")
                    choice.tag = index
                    choice.state = index == 1 ? .on : .off
                }
            } else {
                title = "Export"
                symbol = "square.and.arrow.up"
                exports(menu)
            }
            popup.menu = menu
        default:
            control = NSToolbarItem(itemIdentifier: id)
            control.target = self
            switch id.rawValue {
            case "commands":title="Commands";symbol="command";control.action = #selector(showCommands)
            case "scene": title = "Add Scene"; symbol = "plus.rectangle.on.rectangle"; control.action = #selector(addScene)
            case "picture": title = "Picture"; symbol = "photo"; control.action = #selector(insertPicture)
            case "cover": title = "Title Page"; symbol = "doc.text"; control.action = #selector(showCover)
            case "focus": title = "Focus"; symbol = "viewfinder"; control.action = #selector(focus)
            case "format": title = "Format"; symbol = "paintbrush"; control.action = #selector(toggleInspector)
            default: return nil
            }
        }
        control.label = title
        control.paletteLabel = title
        control.toolTip = title
        control.image = NSImage(systemSymbolName: symbol, accessibilityDescription: title)
        return control
    }
    @objc func exportMenu(){let m=NSMenu();exports(m);m.popUp(positioning:nil,at:NSEvent.mouseLocation,in:nil)}
    func exports(_ menu:NSMenu){for (name,ext) in [("PDF with title page…","pdf"),("Movie Writer document…","moviewriter"),("Final Draft…","fdx"),("Fountain…","fountain")]{let i=item(menu,name,#selector(saveCopy(_:)),"");i.representedObject=ext}}
    @discardableResult func item(_ m:NSMenu,_ name:String,_ action:Selector,_ key:String,target:AnyObject?=nil)->NSMenuItem{let i=m.addItem(withTitle:name,action:action,keyEquivalent:key);i.target=target ?? self;return i}
    func makeMenu(){let main=NSMenu();func sub(_ t:String)->NSMenu{let i=main.addItem(withTitle:t,action:nil,keyEquivalent:"");let m=NSMenu(title:t);i.submenu=m;return m};let a=sub("Movie Writer");item(a,"Quit Movie Writer",#selector(NSApplication.terminate(_:)),"q",target:NSApp);let f=sub("File");item(f,"Open Studio",#selector(showOpening),"1").keyEquivalentModifierMask=[.command,.option];item(f,"Rename Screenplay…",#selector(renameDraft),"");item(f,"New Screenplay…",#selector(newScript),"n");item(f,"Open…",#selector(openScript),"o");item(f,"Open Local Draft…",#selector(library),"O");item(f,"Save",#selector(saveDocument),"s");item(f,"Save a Copy…",#selector(saveCopy(_:)),"S");let export=NSMenu(title:"Export");exports(export);f.addItem(withTitle:"Export",action:nil,keyEquivalent:"").submenu=export
        item(f,"Duplicate Draft",#selector(duplicateDraft),"D");item(f,"Print…",#selector(printDraft),"p");let e=sub("Edit");for (title,selector,key) in [("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")]{e.addItem(withTitle:title,action:NSSelectorFromString(selector),keyEquivalent:key)}
        let find=e.addItem(withTitle:"Find…",action:#selector(NSTextView.performFindPanelAction(_:)),keyEquivalent:"f");find.tag=NSTextFinder.Action.showFindInterface.rawValue
        let complete=e.addItem(withTitle:"Complete Character Name",action:#selector(NSTextView.complete(_:)),keyEquivalent:"/");complete.keyEquivalentModifierMask=[.command,.option]
        let view=sub("View")
        item(view,appearanceTitle,#selector(toggleAppearance),"")
        for (i,title) in ["Script","Scene Board","Title Page","Page Proof"].enumerated(){item(view,title,#selector(toolbarMode(_:)),"").tag=i}
        view.addItem(.separator());item(view,"Toggle Scene Navigator",#selector(toggleOutline),"")
        item(view,"Toggle Format Inspector",#selector(toggleInspector),"")
        let magnification=NSMenu(title:"Zoom")
        for (i,title) in ["85%","100%","115%","130%"].enumerated(){item(magnification,title,#selector(toolbarZoom(_:)),"").tag=i}
        view.addItem(withTitle:"Zoom",action:nil,keyEquivalent:"").submenu=magnification
        let v=sub("Screenplay");item(v,"Search Commands and Scenes…",#selector(showCommands),"k");item(v,"Edit Title Page",#selector(showCover),"");item(v,"Choose Typeface at Cursor…",#selector(chooseCurrentTypeface),"t");item(v,"Add Scene",#selector(addScene),"K");item(v,"Focus Mode",#selector(focus),"\\");for (i,l) in labels.enumerated(){let e=item(v,l,#selector(pickElement(_:)),String(i+1));e.tag=i};item(v,"Manuscript Settings…",#selector(showManuscriptSettings),"");item(v,"Insert Picture…",#selector(insertPicture),"I")
        let pictures=NSMenu(title:"Picture");v.addItem(withTitle:"Picture",action:nil,keyEquivalent:"").submenu=pictures
        for (title,size) in [("Small",50),("Medium",75),("Large",100)]{let i=item(pictures,title,#selector(pictureSize(_:)),"");i.tag=size}
        pictures.addItem(.separator())
        for a in ["left","center","right"]{item(pictures,"Align "+a.capitalized,#selector(alignPicture(_:)),"").representedObject=a}
        NSApp.mainMenu=main}
    func application(_ sender:NSApplication, openFiles filenames:[String]){
        if testing {sender.reply(toOpenOrPrint:.success);return}
        let args=CommandLine.arguments
        let explicitPaths=["--audition-script","--capture-picker"].compactMap{flag -> String? in
            guard let i=args.firstIndex(of:flag),args.indices.contains(i+1) else{return nil}
            return URL(fileURLWithPath:args[i+1]).standardizedFileURL.path
        }
        guard let path=filenames.first(where:{!explicitPaths.contains(URL(fileURLWithPath:$0).standardizedFileURL.path)}) else{sender.reply(toOpenOrPrint:.success);return}
        guard readyForFiles else{pendingFinderFile=path;return}
        DispatchQueue.main.async{do{try self.openFile(URL(fileURLWithPath:path));sender.reply(toOpenOrPrint:.success)}catch{self.warn(error.localizedDescription);sender.reply(toOpenOrPrint:.failure)}}
    }
    func nativeCheck(){
        func textView(_ v:NSView)->NSTextView?{if let t=v as? NSTextView{return t};return v.subviews.compactMap(textView).first}
        guard let t=textView(editor) else{fatalError("Missing native editor")}
        newScript();editor.jump(0);t.insertText("INT. ROOM - DAY",replacementRange:t.selectedRange());precondition(draft.blocks.first?.text=="INT. ROOM - DAY");t.setSelectedRange(NSRange(location:t.string.utf16.count,length:0));t.doCommand(by:#selector(NSResponder.insertNewline(_:)));t.insertText("A bell rings.",replacementRange:t.selectedRange());precondition(draft.blocks.last?.type=="action" && draft.blocks.last?.text=="A bell rings.")
        editor.changeType("character");t.doCommand(by:#selector(NSResponder.insertNewline(_:)));t.insertText("Hello.",replacementRange:t.selectedRange());precondition(draft.blocks.last?.type=="dialogue")
        precondition(t.inlinePredictionType == .no)
        if #available(macOS 15.0, *){precondition(t.writingToolsBehavior == .none)}
        focus();precondition(composition.isHidden && sidebar.isHidden);focus();precondition(!composition.isHidden)
        mode.selectedSegment=1;switchMode();precondition(!board.isHidden);go(0);precondition(!editor.isHidden)
        print("Native editor: Return, element switching, dialogue, scene board and navigation verified.")
    }
    func capture(_ w:NSWindow,_ file:URL){
        w.makeKeyAndOrderFront(nil);w.contentView?.layoutSubtreeIfNeeded();w.displayIfNeeded()
        guard var root=w.contentView else{fatalError("Missing window content")}
        while let outer=root.superview{root=outer}
        print("Window frame",w.frame,"content",w.contentView!.bounds,"frame view",root.bounds)
        guard let image=root.bitmapImageRepForCachingDisplay(in:root.bounds) else{fatalError("Window capture failed")}
        root.cacheDisplay(in:root.bounds,to:image);try! image.representation(using:.png,properties:[:])!.write(to:file)
    }
    // Capture only a window the operating system already makes available to this process.
    @available(macOS 14.4, *)
    func captureOwnWindow(_ window:NSWindow,to url:URL,finished:@escaping ()->Void) {
        Task { @MainActor in
            defer {finished()}
            do {
                NSApp.activate(ignoringOtherApps:true);window.makeKeyAndOrderFront(nil)
                try await Task.sleep(nanoseconds:1_500_000_000)
                let own=try await SCShareableContent.currentProcess
                guard let target=own.windows.first(where:{Int($0.windowID)==window.windowNumber}) else {
                    print("WindowServer did not list the app's preview window");return
                }
                let filter=SCContentFilter(desktopIndependentWindow:target)
                let config=SCStreamConfiguration()
                config.width=Int(target.frame.width*window.backingScaleFactor)
                config.height=Int(target.frame.height*window.backingScaleFactor)
                config.showsCursor=false;config.ignoreShadowsSingleWindow=true
                let image=try await SCScreenshotManager.captureImage(contentFilter:filter,configuration:config)
                try NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])?.write(to:url)
                print("Captured the running window via WindowServer")
            } catch { print("Own-window capture unavailable:",error.localizedDescription) }
        }
    }
    func checkIllustratedCopy(folder:URL){
        guard let input=ProcessInfo.processInfo.environment["MOVIE_WRITER_TEST_PICTURE"] else{return}
        let data=try! Data(contentsOf:URL(fileURLWithPath:input))
        let original=draft,oldID=draftID
        duplicateDraft();precondition(oldID != draftID);draft.title="The Quiet Hours — Illustrated"
        showManuscriptSettings()
        guard let panel=stylePopover.contentViewController as? DocumentStylePanel else{fatalError("Missing document settings")}
        var custom=ManuscriptStyle();custom.paperTone="Custom";custom.customRGB=[0.988,0.984,0.961]
        custom.titleFontName="Baskerville-Italic";custom.dialogueFontName="Courier";panel.style=custom;panel.onChange?(custom);stylePopover.close()
        go(0);editor.insertPicture(data)
        guard let image=draft.blocks.firstIndex(where:{$0.type=="image"}) else{fatalError("Picture insertion failed")}
        precondition(draft.blocks.filter{$0.type=="scene"}.count == original.blocks.filter{$0.type=="scene"}.count);go(image);precondition(editor.formatPicture(scale:0.95,alignment:"center"))
        let url=folder.appendingPathComponent("The Quiet Hours — Illustrated.moviewriter");try! ScriptFiles.write(draft,to:url)
        let restored=try! ScriptFiles.read(url);precondition(restored.blocks[image].text==data.base64EncodedString() && restored.blocks[image].pictureAlignment=="center" && restored.blocks[image].pictureScale==0.95 && restored.style==custom)
        precondition(!original.blocks.contains{$0.type=="image"} && original.style==nil)
        setDraft(restored);go(draft.blocks.firstIndex(where:{$0.type=="dialogue"}) ?? 0)
        self.capture(window,folder.appendingPathComponent("Movie Writer Illustrated.png"))
        print("Verified independent duplicate, document style, native inline picture, size, alignment and save/reopen.")
    }
    func verifyLiveType(_ path:String,in folder:URL){
        try! openFile(URL(fileURLWithPath:path))
        guard let row=draft.blocks.firstIndex(where:{$0.type=="dialogue"}) else{fatalError("Test script needs dialogue")}
        guard let search=TypeAuditionSession.first(NSSearchField.self,in:rail),let list=TypeAuditionSession.first(NSTableView.self,in:rail),let focusTool=toolbarButtons["focus"] else {fatalError("Missing editor controls")}
        let allScenes=list.numberOfRows
        if allScenes>=2 {
            search.stringValue="02"
            rail.controlTextDidChange(Notification(name:NSControl.textDidChangeNotification,object:search))
            precondition(list.numberOfRows==1)
            list.selectRowIndexes(IndexSet(integer:0),byExtendingSelection:false)
            precondition(active==sceneIndices[1])
            search.stringValue=""
            rail.controlTextDidChange(Notification(name:NSControl.textDidChangeNotification,object:search))
            precondition(list.numberOfRows==allScenes)
        }
        precondition(inspector.isHidden);toggleInspector()
        focusTool.performClick(nil);precondition(sidebar.isHidden && inspector.isHidden)
        focusTool.performClick(nil);precondition(!sidebar.isHidden && !inspector.isHidden)
        go(row);window.contentView?.layoutSubtreeIfNeeded()
        guard let t=TypeAuditionSession.first(NSTextView.self,in:editor) else{fatalError("No manuscript")}
        func buttons(_ v:NSView)->[NSButton]{(v as? NSButton).map{[$0]} ?? v.subviews.flatMap(buttons)}
        guard let tabs=TypeAuditionSession.first(NSSegmentedControl.self,in:rail) else{fatalError("Missing navigator tabs")}
        tabs.selectedSegment=1;tabs.sendAction(tabs.action,to:tabs.target)
        precondition(list.numberOfRows>0);list.deselectAll(nil);list.selectRowIndexes(IndexSet(integer:0),byExtendingSelection:false)
        precondition(draft.blocks[active].type=="character")
        tabs.selectedSegment=0;tabs.sendAction(tabs.action,to:tabs.target);go(row)
        let strip=(window.contentView as! EditorWorkspace).elementStrip
        buttons(strip).first{$0.tag==1 && $0.action != nil && !($0 is NSPopUpButton)}!.performClick(nil);precondition(draft.blocks[row].type=="action")
        buttons(strip).first{$0.tag==3 && $0.action != nil && !($0 is NSPopUpButton)}!.performClick(nil);precondition(draft.blocks[row].type=="dialogue")
        showCommands()
        precondition(commandPanel.numberOfRows(in:list)>=sceneIndices.count+1)
        _=commandPanel.control(search,textView:t,doCommandBy:#selector(NSResponder.insertNewline(_:)))
        precondition(mode.selectedSegment==2)
        go(row);let previousAppearance=graphite;appearanceButton!.performClick(nil);precondition(graphite != previousAppearance);appearanceButton!.performClick(nil);precondition(graphite==previousAppearance)
        print("Verified cast cue jump, element conversion, command execution and workspace appearance.")
        let specimen=buttons(inspector).first{$0.toolTip=="Try typefaces on this paragraph"}!
        specimen.performClick(nil);precondition(audition?.controller.role=="dialogue");endAudition()
        print("Verified toolbar Focus, filtered scene selection and Format type specimen.")
        guard let title=buttons(editor).first(where:{$0.toolTip=="Change title typeface"}) else{fatalError("Missing title control")}
        title.performClick(nil);precondition(audition?.controller.role=="title");endAudition()
        let original=draft.blocks[row].fontOverride
        editor.requestTypeForSelection()
        guard let current=audition,let table=TypeAuditionSession.first(NSTableView.self,in:current.controller.view) else{fatalError("No dialogue panel")}
        precondition(current.controller.role=="dialogue")
        let candidate=(0..<min(15,table.numberOfRows)).first{ index in
            guard let delegate=table.delegate else{return false}
            let cell=delegate.tableView?(table,viewFor:table.tableColumns.first,row:index) as? NSTableCellView
            return cell?.textField?.font?.fontName=="Georgia"
        }!
        table.selectRowIndexes(IndexSet(integer:candidate),byExtendingSelection:false)
        let caret=t.selectedRange().location
        func face()->String?{(t.textStorage?.attribute(.font,at:caret,effectiveRange:nil) as? NSFont)?.fontName}
        precondition(face()=="Georgia" && draft.blocks[row].fontOverride==original)
        capture(window,folder.appendingPathComponent("Movie Writer Live Type.png"))
        current.controller.onCancel?();precondition(audition==nil && face() != "Georgia")
        editor.requestTypeForSelection();audition?.controller.onApply?("Georgia")
        precondition(draft.blocks[row].fontOverride=="Georgia" && face()=="Georgia")
        let roundtrip=folder.appendingPathComponent("test-type.moviewriter")
        documentURL=roundtrip;saveDocument();precondition((try! ScriptFiles.read(roundtrip)).blocks[row].fontOverride=="Georgia")
        try! openFile(URL(fileURLWithPath:path));go(row)
        capture(window,folder.appendingPathComponent("Movie Writer Illustrated.png"))
        mode.selectedSegment=1;switchMode()
        capture(window,folder.appendingPathComponent("Movie Writer Scene Board.png"))
        go(row)
        showCover();precondition(!coverPage.isHidden);window.contentView?.layoutSubtreeIfNeeded()
        capture(window,folder.appendingPathComponent("Movie Writer Title Page.png"))
        let pdf=folder.appendingPathComponent("The Quiet Hours — Illustrated.pdf")
        try! ScreenplayPrint.pdf(draft,to:pdf)
        let doc=PDFDocument(url:pdf)!
        precondition(ScreenplayPrint.bodyPageCount(draft)==doc.pageCount-1)
        var longer=draft;longer.blocks.append(Block(type:"action",text:String(repeating:"A wave rolls in. ",count:1000)))
        precondition(ScreenplayPrint.bodyPageCount(longer)>doc.pageCount-1)
        print("Verified sidebar pagination against exported PDF and longer revision.")
        precondition(doc.pageCount>=2 && (doc.page(at:0)?.string ?? "").contains("The Quiet Hours"))
        precondition((doc.page(at:1)?.string ?? "").contains("LIGHTHOUSE"))
        func fields(_ v:NSView)->[NSTextField]{(v as? NSTextField).map{[$0]} ?? v.subviews.flatMap(fields)}
        let contact=fields(coverPage).first{$0.placeholderString=="Contact information"}!
        contact.stringValue="Studio Office\nSuite 12";coverPage.controlTextDidChange(Notification(name:NSControl.textDidChangeNotification,object:contact));precondition(draft.cover?.contact=="Studio Office\nSuite 12")
        documentURL=roundtrip;saveDocument();precondition((try! ScriptFiles.read(roundtrip)).cover?.contact==contact.stringValue)
        print("Verified direct title click, dialogue font audition, on-page text change, Cancel, Apply, native file round trip, editable cover and paginated PDF.")
        nativeCheck()
        if #available(macOS 14.4, *) {
            try! openFile(URL(fileURLWithPath:path));go(row);if !inspector.isHidden{toggleInspector()}
            captureOwnWindow(window,to:folder.appendingPathComponent("Movie Writer WindowServer.png")){NSApp.terminate(nil)}
        }else{NSApp.terminate(nil)}
    }
    func checkFadeInImport(_ source:URL,in folder:URL){
        do{
            try openFile(source)
            guard let lines=draft.cover?.importedLines,!lines.isEmpty,!coverPage.isHidden else{fatalError("Missing imported cover")}
            let converted=folder.appendingPathComponent(source.deletingPathExtension().lastPathComponent+".moviewriter")
            try ScriptFiles.write(draft,to:converted)
            let restored=try ScriptFiles.read(converted)
            precondition(restored.cover?.importedLines==lines)
            let fdx=folder.appendingPathComponent("import-roundtrip.fdx")
            try ScriptFiles.write(draft,to:fdx)
            let back=try ScriptFiles.read(fdx)
            precondition(back.cover?.importedLines?.map(\.text)==lines.map(\.text))
            try openFile(converted);showCover()
            guard let view=TypeAuditionSession.first(NSTextView.self,in:coverPage) else {fatalError("Missing title page editor")}
            precondition(view.string==lines.map(\.text).joined(separator:"\n"))
            let testPDF=folder.appendingPathComponent("import-roundtrip.pdf")
            try ScreenplayPrint.pdf(draft,to:testPDF)
            let pdf=PDFDocument(url:testPDF)!
            let first=pdf.page(at:0)?.string ?? ""
            for line in lines where !line.text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                if lines.count==52 {precondition(first.contains(line.text),"Cover text moved off first PDF page")}
            }
            let body=ScreenplayPrint.bodyPageCount(draft)
            print("Imported",lines.count,"cover paragraphs;",draft.blocks.count,"body blocks;",body,"screenplay pages;",pdf.pageCount-body,"cover pages.")
            if #available(macOS 14.4, *) {
                captureOwnWindow(window,to:folder.appendingPathComponent("Imported title page.png")){NSApp.terminate(nil)}
            }else{NSApp.terminate(nil)}
        }catch{fatalError("Import check failed: "+error.localizedDescription)}
    }
    func preview(){
        let folder=URL(fileURLWithPath:CommandLine.arguments.last!,isDirectory:true)
        if let input=ProcessInfo.processInfo.environment["MOVIE_WRITER_OPENING_PREVIEW"],#available(macOS 14.4,*){
            try! openFile(URL(fileURLWithPath:input));showOpening()
            captureOwnWindow(startWindow!,to:folder.appendingPathComponent("Movie Writer Opening.png")){
                func buttons(_ view:NSView)->[NSButton]{(view as? NSButton).map{[$0]} ?? view.subviews.flatMap(buttons)}
                let controls=buttons(self.opening.view)
                let resume=controls.first{$0.keyEquivalent=="\r"}!
                precondition(resume.isEnabled && resume.title=="Resume")
                let recentTable=TypeAuditionSession.first(NSTableView.self,in:self.opening.view)!
                precondition(recentTable.numberOfRows>=1 && recentTable.selectedRow==0)
                let enter=NSEvent.keyEvent(with:.keyDown,location:.zero,modifierFlags:[],timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:self.startWindow!.windowNumber,context:nil,characters:"\r",charactersIgnoringModifiers:"\r",isARepeat:false,keyCode:36)!
                recentTable.keyDown(with:enter)
                precondition(self.window.isVisible && self.startWindow?.isVisible==false)
                self.showOpening()
                if let list=TypeAuditionSession.first(NSTableView.self,in:self.opening.view),let search=TypeAuditionSession.first(NSSearchField.self,in:self.opening.view){
                    search.stringValue="no matches for this title 97";self.opening.controlTextDidChange(Notification(name:NSControl.textDidChangeNotification))
                    precondition(list.numberOfRows==0 && !resume.isEnabled)
                    search.stringValue="";self.opening.controlTextDidChange(Notification(name:NSControl.textDidChangeNotification))
                }
                controls.first{$0.keyEquivalent=="n"}!.performClick(nil)
                precondition(self.draft.title=="Untitled Screenplay" && self.window.isVisible)
                NSApp.terminate(nil)
            }
            return
        }
        let scenePath=ProcessInfo.processInfo.environment["MOVIE_WRITER_SCENE_PREVIEW"]
        if let path=scenePath ?? ProcessInfo.processInfo.environment["MOVIE_WRITER_COVER_PREVIEW"], #available(macOS 14.4, *){
            try! openFile(URL(fileURLWithPath:path));if scenePath != nil{showOpeningScene()}else{showCover()}
            if let type=NSClassFromString("NSGlassEffectView"){
                func verify(_ node:NSView)->Int{
                    let native=node.isKind(of:type) && node.alphaValue==1 && node.value(forKey:"contentView") != nil
                    return (native ? 1:0)+node.subviews.reduce(0){$0+verify($1)}
                }
                if scenePath != nil {
                    let previous=graphite
                    precondition(appearanceButton != nil && !sidebar.isHidden)
                    appearanceButton?.performClick(nil);precondition(graphite != previous)
                    appearanceButton?.performClick(nil);precondition(graphite==previous)
                    window.contentView?.layoutSubtreeIfNeeded()
                }
                precondition(verify(rail)>0)
                precondition(verify(inspector)>0)
                print("Verified full-opacity native glass containing navigator and inspector controls.")
            }
            if CommandLine.arguments.contains("--page-break"){
                presentPageBreak()
                try! ScreenplayPrint.pdf(draft,to:folder.appendingPathComponent("Screenplay Pagination.pdf"))
                precondition(proof.document?.pageCount==ScreenplayPrint.bodyPageCount(draft)+1)
            }
            captureOwnWindow(window,to:folder.appendingPathComponent(scenePath == nil ? "Movie Writer Clear Glass.png":"Screenplay Window.png")){NSApp.terminate(nil)}
            return
        }
        if let path=ProcessInfo.processInfo.environment["MOVIE_WRITER_IMPORT_VERIFY"] {checkFadeInImport(URL(fileURLWithPath:path),in:folder);return}
        if let input=ProcessInfo.processInfo.environment["MOVIE_WRITER_AUDITION_SCRIPT"]{verifyLiveType(input,in:folder);return}
        capture(startWindow!,folder.appendingPathComponent("Movie Writer Studio.png"))
        print("Studio renderer:",StudioOptics.verifiedDevice ?? "AppKit fallback");opening.onNew?();precondition(draft.blocks.count==1 && draft.blocks[0].text.isEmpty && window.isVisible)
        DispatchQueue.main.asyncAfter(deadline:.now()+0.35){
            self.capture(self.window,folder.appendingPathComponent("Movie Writer First Scene.png"))
            try! self.openFile(Bundle.main.url(forResource:"Opening",withExtension:"moviewriter")!)
            DispatchQueue.main.asyncAfter(deadline:.now()+0.35){
                if let i=self.draft.blocks.firstIndex(where:{$0.type=="dialogue"}){self.editor.jump(i)};self.window.displayIfNeeded();self.capture(self.window,folder.appendingPathComponent("Movie Writer.png"));self.checkIllustratedCopy(folder:folder);self.nativeCheck();NSApp.terminate(nil)
            }
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
}
let app=NSApplication.shared
let studio=Studio();app.delegate=studio;app.run()
