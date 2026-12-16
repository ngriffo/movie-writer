import Foundation

// A single space between styled runs is screenplay text. DOM whitespace
// normalization can discard it, so construct the tree from parser events.
private final class FadeInXMLTree:NSObject,XMLParserDelegate {
    private(set) var root:XMLElement?
    private var stack:[XMLElement]=[]
    func parser(_ parser:XMLParser,didStartElement name:String,namespaceURI:String?,qualifiedName:String?,attributes:[String:String]=[:]){
        let node=XMLElement(name:name)
        node.setAttributesWith(attributes)
        if let parent=stack.last{parent.addChild(node)}else{root=node}
        stack.append(node)
    }
    func parser(_ parser:XMLParser,foundCharacters text:String){
        guard let node=stack.last else{return}
        if node.name?.lowercased()=="text" || !text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
            node.addChild(XMLNode.text(withStringValue:text) as! XMLNode)
        }
    }
    func parser(_ parser:XMLParser,foundCDATA data:Data){self.parser(parser,foundCharacters:String(decoding:data,as:UTF8.self))}
    func parser(_ parser:XMLParser,didEndElement name:String,namespaceURI:String?,qualifiedName:String?){stack.removeLast()}
}

enum FadeInImport {
    private static func invalid(_ reason:String)->NSError {
        NSError(domain:"Movie Writer.FadeIn",code:1,userInfo:[NSLocalizedDescriptionKey:reason])
    }
    private static func unzip(_ args:[String]) throws -> Data {
        let task=Process(), output=Pipe()
        task.executableURL=URL(fileURLWithPath:"/usr/bin/unzip");task.arguments=args
        task.standardOutput=output;task.standardError=FileHandle.nullDevice
        try task.run()
        let data=output.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        guard task.terminationStatus==0 else{throw invalid("Could not read the Fade In archive.")}
        return data
    }
    private static func documentData(_ url:URL)throws->(Data,[String],String){
        let file=try FileHandle(forReadingFrom:url)
        defer{try? file.close()}
        guard try file.read(upToCount:2)==Data([80,75]) else{return (try Data(contentsOf:url),[],"")}
        let listing=try unzip(["-Z1",url.path])
        let entries=String(decoding:listing,as:UTF8.self).components(separatedBy:.newlines)
        guard let member=entries.filter({$0.split(separator:"/").last?.lowercased()=="document.xml"}).min(by:{$0.split(separator:"/").count<$1.split(separator:"/").count}) else{throw invalid("This archive has no document.xml.")}
        return (try extract(member,url),entries,(member as NSString).deletingLastPathComponent)
    }
    private static func extract(_ member:String,_ url:URL)throws->Data{
        var literal=""
        for ch in member {if "*?[]\\".contains(ch){literal.append("\\")};literal.append(ch)}
        return try unzip(["-p",url.path,literal])
    }

    static func read(_ url:URL)throws->Script {
        let (data,members,directory)=try documentData(url)
        let parser=XMLParser(data:data),tree=FadeInXMLTree()
        parser.delegate=tree;parser.shouldProcessNamespaces=true;parser.shouldResolveExternalEntities=false
        guard parser.parse(),let root=tree.root else{throw parser.parserError ?? invalid("The screenplay XML is empty.")}
        func children(_ node:XMLElement)->[XMLElement]{(node.children ?? []).compactMap{$0 as? XMLElement}}
        func key(_ name:String?)->String{(name ?? "").lowercased().filter{$0.isLetter || $0.isNumber}}
        func find(_ node:XMLElement,_ name:String)->XMLElement?{children(node).first{key($0.localName)==name}}
        func attr(_ node:XMLElement,_ name:String)->String?{node.attributes?.first{key($0.name)==name}?.stringValue}
        func rows(_ node:XMLElement)->[XMLElement] {
            children(node).flatMap{ child -> [XMLElement] in
                switch key(child.localName){
                case "para","paragraph":return [child]
                case "paragraphs","content","dualdialogue":return rows(child)
                default:return []
                }
            }
        }
        func text(_ para:XMLElement)->String {
            var pieces:[String]=[]
            for child in children(para) {
                switch key(child.localName){
                case "text":pieces.append(child.stringValue ?? "")
                case "linebreak","br":pieces.append("\n")
                default:break
                }
            }
            return pieces.joined()
        }
        var bases:[String:String]=[:],alignments:[String:String]=[:]
        if let styles=find(root,"styles"){
            for style in children(styles){
                guard let name=attr(style,"name") else{continue}
                bases[key(name)]=attr(style,"basestylename") ?? attr(style,"basestyle") ?? attr(style,"base")
                alignments[key(name)]=attr(style,"align")
            }
        }
        func style(_ para:XMLElement)->String {
            if let s=find(para,"style"){return attr(s,"basestylename") ?? attr(s,"basestyle") ?? attr(s,"base") ?? attr(s,"name") ?? s.stringValue ?? ""}
            return attr(para,"type") ?? attr(para,"style") ?? ""
        }
        let aliases=["sceneheading":"scene","slugline":"scene","scene":"scene","character":"character","charactername":"character","speaker":"character","dialogue":"dialogue","dialog":"dialogue","parenthetical":"parenthetical","wryly":"parenthetical","parenthesis":"parenthetical","transition":"transition","action":"action","normaltext":"action","description":"action"]
        func type(_ para:XMLElement)->String{
            var s=key(style(para)),seen=Set<String>()
            while seen.insert(s).inserted{
                if let known=aliases[s]{return known}
                guard let base=bases[s] else{break};s=key(base)
            }
            return "action"
        }
        let body=find(root,"paragraphs") ?? find(root,"content")
        guard let body else{throw invalid("No screenplay paragraphs were found.")}
        let name=url.lastPathComponent.replacingOccurrences(of:"(?i)(?:\\.fadein\\.template|\\.[^.]+)$",with:"",options:.regularExpression)
        var blocks:[Block]=[]
        var resources:[String:String]=[:]
        for para in rows(body){
            let kind=type(para)
            var buffer="",hadImage=false
            for part in children(para){
                switch key(part.localName){
                case "text":buffer+=part.stringValue ?? ""
                case "linebreak","br":buffer+="\n"
                case "image":
                    if !buffer.isEmpty{blocks.append(Block(type:kind,text:buffer));buffer=""}
                    guard let src=attr(part,"src"),!src.isEmpty else{throw invalid("An embedded picture is missing its filename.")}
                    if resources[src]==nil{
                        let local=directory.isEmpty ? src : directory+"/"+src
                        guard let member=[local,src].first(where:{members.contains($0)}) else{throw invalid("The screenplay is missing an embedded picture: "+src)}
                        resources[src]=try extract(member,url).base64EncodedString()
                    }
                    let scale=attr(part,"scale").flatMap(Double.init)
                    let alignment=find(para,"style").flatMap{attr($0,"align")}
                    blocks.append(Block(type:"image",text:resources[src]!,pictureScale:scale,pictureAlignment:alignment))
                    hadImage=true
                default:break
                }
            }
            if !hadImage || !buffer.isEmpty{blocks.append(Block(type:kind,text:buffer))}
        }
        var script=Script(title:name,author:"",blocks:blocks.isEmpty ? [Block(type:"scene",text:"")] : blocks)
        if let settings=find(root,"settings"),let lpi=Double(attr(settings,"normallinesperinch") ?? ""),lpi>0,
           attr(settings,"pagewidth")=="2159",attr(settings,"pageheight")=="2794" {
            var format=FadeFormat.standard
            func points(_ node:XMLElement,_ name:String,_ fallback:CGFloat)->CGFloat {
                Double(attr(node,name) ?? "").map{$0*72/254} ?? fallback
            }
            format.pitch=72/lpi
            format.top=points(settings,"margintop",format.top);format.bottom=points(settings,"marginbottom",format.bottom)
            format.left=points(settings,"marginleft",format.left);format.right=points(settings,"marginright",format.right)
            format.splitDialogue=attr(settings,"dialoguepagebreaks") != "false"
            format.continued=attr(settings,"dialoguecontinues") != "false"
            format.more=attr(settings,"moretext") ?? format.more;format.cont=attr(settings,"conttext") ?? format.cont
            if let styles=find(root,"styles"){for node in children(styles){
                guard let name=attr(node,"name"),let kind=aliases[key(name)],key(name) != "normaltext" else{continue}
                format.elements[kind]=FadeFormat.Element(left:points(node,"leftindent",0),right:points(node,"rightindent",0),before:Double(attr(node,"spacebefore") ?? "") ?? 0)
            }}
            script.fadeFormat=format
        }
        guard let page=find(root,"titlepage") else{return script}
        let lines=rows(page).map{para -> ImportedCoverLine in
            let local=find(para,"style").flatMap{attr($0,"align")}
            let align=local ?? attr(para,"alignment") ?? attr(para,"align") ?? alignments[key(style(para))] ?? "left"
            var line=ImportedCoverLine(text:text(para),alignment:align.lowercased(),bookmark:attr(para,"bookmark"))
            if let run=find(para,"text"){
                line.fontName=attr(run,"font")
                if let size=attr(run,"size").flatMap(Double.init),size.isFinite && size>0{line.pointSize=size}
            }
            return line
        }
        guard !lines.isEmpty else{return script}
        var cover=CoverInfo();cover.importedLines=lines
        var fields:[String:[String]]=[:]
        for line in lines {
            guard let mark=line.bookmark else{continue}
            let field=key(mark.components(separatedBy:".").last)
            fields[field,default:[]].append(line.text)
        }
        func field(_ keys:[String])->String?{
            for key in keys {if let values=fields[key]{return values.joined(separator:"\n")}}
            return nil
        }
        let printed=lines.filter{!$0.text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty}
        let credit=printed.firstIndex{["writtenby","by","screenplayby","storyby"].contains(key($0.text))}
        script.title=field(["title","scripttitle"]) ?? printed.first?.text ?? name
        script.author=field(["author","authors","writer"]) ?? credit.flatMap{printed.indices.contains($0+1) ? printed[$0+1].text:nil} ?? ""
        cover.credit=field(["credit"]) ?? credit.map{printed[$0].text} ?? ""
        cover.date=field(["date","draft","draftdate"]) ?? ""
        cover.source=field(["source","sourcematerial"]) ?? ""
        cover.contact=field(["contact","contactinformation"]) ?? ""
        script.cover=cover
        return script
    }
}
