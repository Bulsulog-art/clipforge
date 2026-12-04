import Foundation

/// The chip a clinic's logo sits on, as the web draws it outside a video (web/src/lib/dentvid/
/// logo-chip.ts) and the videos' corner does: the colour its own background became, a near-black
/// chip for a white mark, none for a logo that brings its own background, else white.
///
/// The decision comes from the logo file itself. Since the logo pipeline (#299) the web cleans a
/// logo when it is chosen and writes its plate decision into the PNG as a tEXt chunk
/// ("dentvideo-logo", worker/src/remotion/logo-marker.ts); the worker draws a marked file exactly
/// as it says, whatever the database holds. The clinic's own original, when it chose to keep it,
/// is a marked PNG too. A logo picked in this app is sent unmarked: the worker cleans it at every
/// render, and its stored decision (logo_quality, by "worker") describes the worker's cleaned copy,
/// not the stored file, so the app shows that file on white, as the web's own form does.
public enum LogoPlate {
    public enum Treatment: String, Sendable, Equatable {
        case light, dark, none
    }

    /// What the marker says: whether the file is the cleaned logo or the clinic's original, how it
    /// is drawn, and its plate colour ("#C62828", upper case) when it is not the default chip.
    public struct Decision: Equatable, Sendable {
        public var cleaned: Bool
        public var treatment: Treatment
        public var plate: String?

        public init(cleaned: Bool, treatment: Treatment, plate: String? = nil) {
            self.cleaned = cleaned
            self.treatment = treatment
            self.plate = plate
        }
    }

    /// The chip behind the logo.
    public enum Fill: Equatable, Sendable {
        /// "#RRGGBB".
        case color(String)
        /// No chip: the logo on its own background.
        case clear
    }

    /// The web's APP_DARK_CHIP: the dark chip outside a video (no theme to take it from).
    public static let darkChip = "#0F172A"
    public static let white = "#FFFFFF"
    /// The tEXt keyword of the web's marker (LOGO_MARKER_KEYWORD).
    public static let markerKeyword = "dentvideo-logo"

    /// logoChipBackground: the logo's own plate first, then the dark chip, then white; none is no
    /// chip. No decision known: white, as before.
    public static func fill(_ decision: Decision?) -> Fill {
        guard let d = decision else { return .color(white) }
        if let p = d.plate, isHex(p) { return .color(p.uppercased()) }
        switch d.treatment {
        case .dark: return .color(darkChip)
        case .none: return .clear
        case .light: return .color(white)
        }
    }

    /// The decision written into a cleaned logo (readLogoDecision), or nil: not a PNG, no marker, a
    /// chunk whose checksum does not hold, or a value the web would not write. Only chunks before
    /// the image data are read, each at most 4 KB, as the web's reader does.
    public static func decision(inPNG data: Data) -> Decision? {
        let b = [UInt8](data)
        let signature: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
        guard b.count >= 33, Array(b[0..<8]) == signature else { return nil }
        let prefix = Array((markerKeyword + "\0").utf8)
        var i = 8
        while i + 12 <= b.count {
            let len = Int(u32(b, i))
            let type = String(decoding: b[(i + 4)..<(i + 8)], as: UTF8.self)
            if type == "IDAT" || type == "IEND" || len > 4096 || i + 12 + len > b.count { return nil }
            if type == "tEXt" {
                let body = Array(b[(i + 8)..<(i + 8 + len)])
                if body.starts(with: prefix), crc32(b[(i + 4)..<(i + 8 + len)]) == u32(b, i + 8 + len) {
                    return parse(Array(body[prefix.count...]))
                }
            }
            i += 12 + len
        }
        return nil
    }

    /// The marker's JSON: {"v":1,"mode":"cleaned"|"original","treatment":"light"|"dark"|"none","plate"?:"#RRGGBB"}.
    /// Other keys are ignored; a known key with another value (or a null plate) refuses it all.
    static func parse(_ json: [UInt8]) -> Decision? {
        guard let m = try? JSONDecoder().decode(Marker.self, from: Data(json)),
              m.v == 1, m.mode == "cleaned" || m.mode == "original",
              let t = Treatment(rawValue: m.treatment) else { return nil }
        if let p = m.plate, !isHex(p) { return nil }
        return Decision(cleaned: m.mode == "cleaned", treatment: t, plate: m.plate?.uppercased())
    }

    private struct Marker: Decodable {
        let v: Int
        let mode: String
        let treatment: String
        let plate: String?

        enum CodingKeys: String, CodingKey { case v, mode, treatment, plate }

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            v = try c.decode(Int.self, forKey: .v)
            mode = try c.decode(String.self, forKey: .mode)
            treatment = try c.decode(String.self, forKey: .treatment)
            // Absent is fine; present must be a string (the web refuses null).
            if c.contains(.plate) {
                plate = try c.decode(String.self, forKey: .plate)
            } else {
                plate = nil
            }
        }
    }

    /// "#C62828": exactly six hex digits after the hash (the web's /^#[0-9A-Fa-f]{6}$/).
    static func isHex(_ s: String) -> Bool {
        let u = Array(s.utf8)
        guard u.count == 7, u[0] == UInt8(ascii: "#") else { return false }
        return u.dropFirst().allSatisfy { (48...57).contains($0) || (65...70).contains($0) || (97...102).contains($0) }
    }

    private static func u32(_ b: [UInt8], _ i: Int) -> UInt32 {
        UInt32(b[i]) << 24 | UInt32(b[i + 1]) << 16 | UInt32(b[i + 2]) << 8 | UInt32(b[i + 3])
    }

    /// CRC-32 (ISO-HDLC, as PNG and zlib use it): a chunk's checksum over its type and data.
    public static func crc32<S: Sequence>(_ bytes: S) -> UInt32 where S.Element == UInt8 {
        var c: UInt32 = 0xFFFF_FFFF
        for byte in bytes {
            c ^= UInt32(byte)
            for _ in 0..<8 { c = c & 1 == 1 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 }
        }
        return c ^ 0xFFFF_FFFF
    }
}
