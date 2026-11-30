import Foundation
import JavaScriptCore

// Shared by the Load Bear app and its share extension (both targets compile this file).
//
// - BearGroup: the App Group container both can read and write. Captures, the latest sync from the app (her lists and places)
//   and the phone-only visit state live here.
// - BearCoreJS: runs Load Bear's own rules (bear-core.js, generated from lib/bear/native/core.ts) in JavaScriptCore, so the
//   share sheet preview and the visit decisions are the same code the server is tested with, and work offline.
// - SharedInbox: a share is written here (files first, payload.json last, atomically) BEFORE the share sheet closes, under the
//   id the phone gave it. The app hands it to the web app, which saves it once by that id and then asks for it to be removed.

enum BearGroup {
    static let id = "group.au.loadbear.app"
    static let defaultServer = "https://enough-public-zuue.vercel.app"

    static var container: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: id) }

    static func url(_ name: String) -> URL? {
        container?.appendingPathComponent("native", isDirectory: true).appendingPathComponent(name)
    }

    static func read(_ name: String) -> String? {
        guard let u = url(name) else { return nil }
        return try? String(contentsOf: u, encoding: .utf8)
    }

    static func write(_ name: String, _ text: String) {
        guard let u = url(name) else { return }
        try? FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? text.write(to: u, atomically: true, encoding: .utf8)
    }

    /// The live site the app opens (set by the app at each sync; the default until then).
    static var server: String {
        let s = read("server.txt")?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return s.hasPrefix("https://") ? s : defaultServer
    }

    static func isoNow() -> String { iso(Date()) }
    static func iso(_ d: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: d)
    }
}

/// Load Bear's own rules, run on the phone. Every call takes and returns JSON strings. One JSContext, used from one queue.
final class BearCoreJS {
    static let shared = BearCoreJS()
    private let queue = DispatchQueue(label: "au.loadbear.core")
    private var context: JSContext?

    private init() {
        queue.sync {
            let ctx = JSContext()
            ctx?.exceptionHandler = { _, exception in
                NSLog("Load Bear rules error: %@", exception?.toString() ?? "unknown")
            }
            if let url = Bundle.main.url(forResource: "bear-core", withExtension: "js"),
               let source = try? String(contentsOf: url, encoding: .utf8) {
                ctx?.evaluateScript(source, withSourceURL: url)
            } else {
                NSLog("Load Bear rules missing from the app bundle")
            }
            context = ctx
        }
    }

    var ready: Bool { call("regions", ["{\"v\":1,\"places\":[],\"timed\":[]}", ""]) != nil }

    func call(_ function: String, _ args: [String]) -> String? {
        queue.sync {
            guard let core = context?.objectForKeyedSubscript("BearCore"), !core.isUndefined,
                  let fn = core.objectForKeyedSubscript(function), !fn.isUndefined,
                  let result = fn.call(withArguments: args), result.isString else { return nil }
            return result.toString()
        }
    }

    func json(_ function: String, _ args: [String]) -> [String: Any]? {
        guard let text = call(function, args), let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    func jsonArray(_ function: String, _ args: [String]) -> [[String: Any]] {
        guard let text = call(function, args), let data = text.data(using: .utf8) else { return [] }
        return ((try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]]) ?? []
    }
}

/// The latest copy of her lists and places that the app synced (used offline by the share sheet and by arrivals).
enum BearSync {
    static func payload() -> [String: Any]? {
        guard let text = BearGroup.read("sync.json"), let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }
    static func digestJSON() -> String? {
        guard let p = payload(), let d = p["digest"], let data = try? JSONSerialization.data(withJSONObject: d) else { return nil }
        return String(data: data, encoding: .utf8)
    }
    static func routing() -> (lists: [[String: Any]], recent: Any?, today: String?) {
        let p = payload()
        let r = p?["routing"] as? [String: Any]
        return ((r?["lists"] as? [[String: Any]]) ?? [], r?["recent"], p?["today"] as? String)
    }
}

/// A share saved on the phone. `id` is the capture id the server dedupes on.
struct SharedCapture: Codable {
    struct File: Codable { var name: String; var mime: String }
    struct Source: Codable { var app: String?; var url: String?; var sharedAt: String; var originalAt: String?; var kind: String }
    struct Choice: Codable { var group: Int; var listId: String?; var title: String? }
    var id: String
    var createdAt: String
    var text: String
    var files: [File]
    var source: Source
    var choices: [Choice]
    var send: String          // "text" or "file"
    var headline: String
}

enum SharedInbox {
    static var root: URL? { BearGroup.container?.appendingPathComponent("inbox", isDirectory: true) }

    /// Files first, then payload.json atomically: an item only exists once it is complete.
    static func save(_ capture: SharedCapture, files: [(name: String, data: Data)]) throws {
        guard let root = root else { throw NSError(domain: "LoadBear", code: 1) }
        let dir = root.appendingPathComponent(capture.id, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        for f in files { try f.data.write(to: dir.appendingPathComponent(f.name), options: .atomic) }
        let data = try JSONEncoder().encode(capture)
        try data.write(to: dir.appendingPathComponent("payload.json"), options: .atomic)
    }

    static func remove(_ id: String) {
        guard let dir = root?.appendingPathComponent(id, isDirectory: true), !id.contains("/"), !id.contains("..") else { return }
        try? FileManager.default.removeItem(at: dir)
    }
}
