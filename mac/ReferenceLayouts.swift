import Foundation
import WebKit
import CryptoKit

// Reproduce Classic’s JSONEncoder canonicalization for both key order and numbers.
private enum LayoutValue: Codable {
    case object([String:LayoutValue]), array([LayoutValue]), string(String)
    case integer(Int64), decimal(Double), boolean(Bool), null

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .boolean(v) }
        else if let v = try? c.decode(Int64.self) { self = .integer(v) }
        else if let v = try? c.decode(Double.self) { self = .decimal(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([LayoutValue].self) { self = .array(v) }
        else { self = .object(try c.decode([String:LayoutValue].self)) }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .object(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .string(let v): try c.encode(v)
        case .integer(let v): try c.encode(v)
        case .decimal(let v): try c.encode(v)
        case .boolean(let v): try c.encode(v)
        case .null: try c.encodeNil()
        }
    }
}

final class ReferenceLayouts: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let source = message.body as? String, let bytes = source.data(using:.utf8) else { replyHandler(nil,nil); return }
        DispatchQueue.global(qos:.userInitiated).async {
            let map = Self.lookup(bytes)
            DispatchQueue.main.async { replyHandler(map ?? NSNull(),nil) }
        }
    }
    static func lookup(_ bytes:Data) -> Any? {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        guard let doc = try? JSONDecoder().decode([String:LayoutValue].self, from:bytes),
              case .array? = doc["blocks"], let normalized = try? encoder.encode(doc) else { return nil }
        let key=SHA256.hash(data:normalized).map{String(format:"%02x",$0)}.joined()
        let base=FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0]
        let url=base.appendingPathComponent("Movie Writer/Page Layouts").appendingPathComponent(key+".json")
        guard let data=try? Data(contentsOf:url), let map=try? JSONSerialization.jsonObject(with:data) as? [String:Any], map["pages"] is [[Any]]
        else { return nil }
        return map
    }
}
