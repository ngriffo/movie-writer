import Foundation

enum ScriptFiles {
    fileprivate static let names = ["scene":"Scene Heading","action":"Action","character":"Character","parenthetical":"Parenthetical","dialogue":"Dialogue","transition":"Transition"]
    fileprivate static func error(_ message:String) -> NSError {
        NSError(domain:"Movie Writer.Files",code:1,userInfo:[NSLocalizedDescriptionKey:message])
    }
    static func isFadeIn(_ url:URL)->Bool{
        let name=url.lastPathComponent.lowercased()
        return ["osf","fadein"].contains(url.pathExtension.lowercased()) || name.hasSuffix(".fadein.template") || name.hasSuffix(".fadein.bak")
    }
    static func read(_ url:URL) throws -> Script {
        let ext = url.pathExtension.lowercased(), title = url.deletingPathExtension().lastPathComponent
        if isFadeIn(url){return try FadeInImport.read(url)}
        switch ext {
        case "moviewriter","scenehouse": return try JSONDecoder().decode(Script.self,from:Data(contentsOf:url))
        case "fountain","txt":
            return fountain(try String(contentsOf:url,encoding:.utf8),title:title)
        case "fdx":
            let data=try Data(contentsOf:url)
            let delegate = ScreenplayXML(), parser = XMLParser(data:data)
            parser.delegate = delegate
            guard parser.parse(),delegate.hasContent else { throw error("Could not read screenplay paragraphs from this file.") }
            var fields = delegate.fields
            let loose = delegate.titles
            if fields["title"] == nil { fields["title"] = loose.first }
            if let i = loose.firstIndex(where:{["written by","by","screenplay by","story by"].contains($0.lowercased())}) {
                fields["credit"] = fields["credit"] ?? loose[i]
                if i+1 < loose.count { fields["author"] = fields["author"] ?? loose[i+1] }
            }
            var result=withCover(fields,script:Script(title:title,author:"",blocks:delegate.blocks))
            if !delegate.coverLines.isEmpty {
                var cover=result.cover ?? CoverInfo()
                cover.importedLines=delegate.coverLines
                result.cover=cover
            }
            return result
        default: throw error("Choose a Movie Writer, Fade In, Final Draft, or Fountain file.")
        }
    }
    private static func withCover(_ fields:[String:String],script:Script)->Script {
        var doc=script
        if let title=fields["title"], !title.isEmpty {doc.title=title}
        doc.author=fields["author"] ?? fields["authors"] ?? ""
        if !fields.isEmpty {
            var cover=CoverInfo()
            cover.credit=fields["credit"] ?? "Written by"
            cover.source=fields["source"] ?? ""
            cover.date=fields["draft date"] ?? fields["date"] ?? fields["draft"] ?? ""
            cover.contact=fields["contact"] ?? ""
            doc.cover=cover
        }
        return doc
    }
    private static func textExport(_ block:Block) -> Block {
        block.type == "image" ? Block(type:"action",text:"[Picture]") : block
    }
    static func write(_ script:Script,to url:URL) throws {
        let data:Data
        switch url.pathExtension.lowercased() {
        case "moviewriter","scenehouse": data = try JSONEncoder().encode(script)
        case "fdx":
            func paragraph(_ type:String,_ text:String,_ attrs:String="") -> String {
                let safe = text.replacingOccurrences(of:"&",with:"&amp;").replacingOccurrences(of:"<",with:"&lt;").replacingOccurrences(of:">",with:"&gt;")
                return "<Paragraph Type=\""+type+"\""+attrs+"><Text>"+safe+"</Text></Paragraph>"
            }
            let body = script.blocks.map { input in
                let block = textExport(input)
                return paragraph(names[block.type] ?? "Action",block.text)
            }.joined(separator:"\n")
            let cover=script.cover ?? CoverInfo()
            let blank=paragraph("Action","")
            var title=String(repeating:blank,count:12)
            func group(_ key:String,_ value:String,_ alignment:String,_ gap:Int){
                guard !value.isEmpty else{return}
                title += String(repeating:blank,count:gap)
                for line in value.components(separatedBy:"\n") {
                    title += paragraph("Action",line," Alignment=\""+alignment+"\" Bookmark=\"MovieWriter."+key+"\"")
                }
            }
            group("title",script.title,"Center",0)
            if !script.author.isEmpty || script.cover != nil {group("credit",cover.credit,"Center",2)}
            group("author",script.author,"Center",1)
            group("source",cover.source,"Center",2)
            group("date",cover.date,"Right",5)
            group("contact",cover.contact,"Left",3)
            if let original=cover.importedLines {
                title=original.map{line in
                    let align=["left":"Left","center":"Center","right":"Right"][line.alignment.lowercased()] ?? "Left"
                    var attrs=" Alignment=\""+align+"\""
                    if let mark=line.bookmark,!mark.isEmpty {
                        let escaped=mark.replacingOccurrences(of:"&",with:"&amp;").replacingOccurrences(of:"\"",with:"&quot;").replacingOccurrences(of:"<",with:"&lt;").replacingOccurrences(of:">",with:"&gt;")
                        attrs+=" Bookmark=\""+escaped+"\""
                    }
                    return paragraph("Action",line.text,attrs)
                }.joined(separator:"\n")
            }
            data = Data(("<?xml version=\"1.0\" encoding=\"UTF-8\"?><FinalDraft DocumentType=\"Script\" Template=\"No\" Version=\"1\"><Content>"+body+"</Content><TitlePage><Content>"+title+"</Content></TitlePage></FinalDraft>").utf8)
        case "fountain","txt":
            var lines=[String]()
            func field(_ key:String,_ value:String){
                if value.contains("\n") {lines.append(key+":");lines += value.components(separatedBy:"\n").map{"    "+$0}}
                else {lines.append(key+": "+value)}
            }
            field("Title",script.title)
            if let cover=script.cover {field("Credit",cover.credit)}
            if !script.author.isEmpty {field("Author",script.author)}
            if let cover=script.cover {
                for (key,value) in [("Source",cover.source),("Draft date",cover.date),("Contact",cover.contact)] where !value.isEmpty {field(key,value)}
            }
            lines.append("")
            let force = ["action":"!","character":"@","scene":".","transition":">"]
            for input in script.blocks {
                let block = textExport(input)
                if block.type != "dialogue" && block.type != "parenthetical" { lines.append("") }
                if block.type == "parenthetical" && !block.text.hasPrefix("(") { lines.append("(" + block.text + ")") }
                else { lines.append((force[block.type] ?? "") + block.text) }
            }
            data = Data((lines.joined(separator:"\n")+"\n").utf8)
        default: throw error("Choose .moviewriter, .fdx, or .fountain to save.")
        }
        try data.write(to:url,options:.atomic)
    }
    private static func fountain(_ source:String,title:String) -> Script {
        let lines = source.replacingOccurrences(of:"\r\n",with:"\n").replacingOccurrences(of:"\r",with:"\n").components(separatedBy:"\n")
        var doc=Script(title:title,author:"",blocks:[]), dialogue=false, separated=true
        var fields=[String:String](), current="", start=0
        let known=["title","credit","author","authors","source","draft date","date","contact","copyright","notes"]
        for raw in lines {
            if !current.isEmpty && (raw.hasPrefix(" ") || raw.hasPrefix("\t")){
                let value=raw.trimmingCharacters(in:.whitespaces)
                fields[current,default:""] += (fields[current]?.isEmpty == false ? "\n":"")+value
            }else if let sep=raw.firstIndex(of:":"){
                let key=raw[..<sep].trimmingCharacters(in:.whitespaces).lowercased()
                if current.isEmpty && !known.contains(key){break}
                current=key;fields[key]=raw[raw.index(after:sep)...].trimmingCharacters(in:.whitespaces)
            }else{break}
            start+=1
        }
        doc=withCover(fields,script:doc)
        for i in start..<lines.count {
            var line=lines[i].trimmingCharacters(in:.whitespaces)
            if line.isEmpty {dialogue=false;separated=true;continue}
            let type:String, forced = ["!":"action","@":"character",".":"scene",">":"transition"][String(line.prefix(1))]
            if let forced = forced, !line.hasPrefix("..") { type=forced;line.removeFirst() }
            else if dialogue { type=line.hasPrefix("(") ? "parenthetical":"dialogue" }
            else if line.range(of:"^(INT\\.|EXT\\.|INT/EXT\\.|INT\\./EXT\\.|I/E\\.) ",options:[.regularExpression,.caseInsensitive]) != nil {type="scene"}
            else if line.uppercased()==line && line.hasSuffix("TO:") {type="transition"}
            else if separated && line.uppercased()==line && line.lowercased() != line && i+1 < lines.count && !lines[i+1].isEmpty {type="character"}
            else {type="action"}
            if !separated && forced == nil && ["action","dialogue"].contains(type) && doc.blocks.last?.type == type {
                doc.blocks[doc.blocks.count-1].text += "\n"+line
            } else {doc.blocks.append(Block(type:type,text:line))}
            separated=false; dialogue=["dialogue","character","parenthetical"].contains(type)
        }
        return doc
    }
}

private final class ScreenplayXML:NSObject,XMLParserDelegate {
    var blocks:[Block]=[],titles:[String]=[],fields:[String:String]=[:],hasContent=false
    var coverLines:[ImportedCoverLine]=[]
    private var align="left",originalMark:String?
    private var path:[String]=[], type="action",buffer="",paragraphDepth=0,textDepth=0,bookmark=""
    func parser(_ parser:XMLParser,didStartElement name:String,namespaceURI:String?,qualifiedName:String?,attributes attrs:[String:String]=[:]) {
        path.append(name)
        if path == ["FinalDraft","Content"] || path == ["document","paragraphs"] { hasContent=true }
        if (name=="Paragraph" && path.first=="FinalDraft" && path.contains("Content")) || (name=="para" && path.first=="document" && (path.contains("paragraphs") || path.contains("titlepage"))) {
            align=(attrs["Alignment"] ?? "Left").lowercased();originalMark=attrs["Bookmark"]
            paragraphDepth=path.count;buffer="";type=attrs["Type"] ?? "Action";bookmark=(attrs["bookmark"] ?? attrs["Bookmark"] ?? "").lowercased().replacingOccurrences(of:"moviewriter.",with:"")
        }
        if paragraphDepth>0 && name=="style" {type=attrs["basestylename"] ?? type}
        if paragraphDepth>0 && name.lowercased()=="text" {textDepth=path.count}
    }
    func parser(_ parser:XMLParser,foundCharacters string:String) {if textDepth>0 {buffer+=string}}
    func parser(_ parser:XMLParser,foundCDATA data:Data) {if textDepth>0 {buffer+=String(decoding:data,as:UTF8.self)}}
    func parser(_ parser:XMLParser,didEndElement name:String,namespaceURI:String?,qualifiedName:String?) {
        if textDepth==path.count {textDepth=0}
        if paragraphDepth==path.count {
            if path.contains("TitlePage") || path.contains("titlepage") {
                coverLines.append(ImportedCoverLine(text:buffer,alignment:align,bookmark:originalMark))
                if !buffer.isEmpty {titles.append(buffer)}
                if !bookmark.isEmpty {
                    fields[bookmark,default:""] += (fields[bookmark] == nil ? "" : "\n")+buffer
                }
            } else {blocks.append(Block(type:ScriptFiles.names.first{$0.value.lowercased()==type.lowercased()}?.key ?? "action",text:buffer))}
            paragraphDepth=0
        }
        path.removeLast()
    }
}
